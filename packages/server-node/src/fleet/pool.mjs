import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import {
  fetchRemotePricingCache,
  PRICING_RETRY_COOLDOWN_MS,
  PRICING_TTL_MS,
} from '../../../core/src/pricing.mjs';
import { SERVER_VERSION } from '../../../server-core/src/http-utils.mjs';
import {
  checkOfflineMembersAndAlert,
  createApp,
  pruneStaleRecords,
} from '../../../server-core/src/index.mjs';
import { ensureSchemaVersioned, MAX_FAMILY_MEMBERS } from '../../../server-core/src/schema.mjs';
import { evaluateSubscriptionQuotaRow } from '../../../server-core/src/stats/quota-reconcile.mjs';
import { createSqliteAdapter } from '../db-sqlite.mjs';
import { isValidCarSlug } from './registry.mjs';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function sanitizePerCarEnvDefaults(envDefaults = {}, car = null) {
  const safe = { ...(envDefaults || {}) };
  delete safe.deployHookUrl;
  delete safe.deployHookToken;
  delete safe.boardTitle;
  delete safe.boardViewKey;
  delete safe.boardAccessMode;
  if (car) {
    safe.boardTitle = car.title;
    safe.boardAccessMode = car.accessMode === 'public' ? 'public' : 'cli-only';
    safe.boardViewKey = car.viewKey || '';
  }
  safe.deployHookUrl = '';
  safe.deployHookToken = '';
  return safe;
}

function emptyCarSummary(car) {
  return {
    memberCount: 0,
    activeMemberCount: 0,
    activeRiderCount: 0,
    lockedMemberCount: 0,
    maxMembers: MAX_FAMILY_MEMBERS,
    lastSeenAt: null,
    planTier: '',
    gemini5hPct: null,
    geminiWeeklyPct: null,
    thirdParty5hPct: null,
    thirdPartyWeeklyPct: null,
    quotaObservedAt: null,
    recentIntegrityCount: 0,
    webhookConfigured: false,
    boardAccessMode: car?.accessMode === 'public' ? 'public' : 'cli-only',
  };
}

function parseSettingJson(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function createCarPool({
  fleetDataDir,
  publicBaseUrl = '',
  envDefaults = {},
  maxOpen = 48,
  cacheSizeKb = 4096,
  serverVersion = SERVER_VERSION,
  fetchFn = globalThis.fetch,
  nowFn = () => Date.now(),
  authRateLimit = undefined,
  registry = null,
} = {}) {
  const isMemory = !fleetDataDir || fleetDataDir === ':memory:';
  const carsDir = isMemory ? ':memory:' : resolve(join(fleetDataDir, 'cars'));
  const maxOpenClamped = Math.max(1, Math.min(512, Math.floor(Number(maxOpen) || 48)));
  const cacheKbClamped = Math.max(1024, Math.min(65536, Math.round(Number(cacheSizeKb) || 4096)));
  const cleanPublicBase = String(publicBaseUrl || '').trim().replace(/\/+$/, '');

  const openMap = new Map();
  let memoryPricingCache = null;

  function resolveCarDbPath(slug) {
    if (!isValidCarSlug(slug)) {
      throw new Error(`Invalid car slug: ${String(slug)}`);
    }
    if (isMemory) return ':memory:';
    const target = resolve(carsDir, `${slug}.db`);
    if (!target.startsWith(`${carsDir}${sep}`) || dirname(target) !== carsDir) {
      throw new Error(`Resolved car DB path escaped cars directory: ${slug}`);
    }
    return target;
  }

  function buildPerCarPublicBaseUrl(slug) {
    if (!cleanPublicBase) return '';
    return `${cleanPublicBase}/c/${slug}`;
  }

  function evictIfNeeded() {
    if (openMap.size < maxOpenClamped) return;
    for (const [key, entry] of openMap.entries()) {
      if (openMap.size < maxOpenClamped) break;
      if (entry.inFlight > 0) continue;
      openMap.delete(key);
      try {
        entry.db.close();
      } catch {
      }
    }
  }

  function invalidate(slug) {
    const entry = openMap.get(slug);
    if (!entry) return false;
    openMap.delete(slug);
    try {
      entry.db.close();
    } catch {
    }
    return true;
  }

  function getOrOpen(car) {
    if (!car || !isValidCarSlug(car.slug)) {
      throw new Error('Cannot open car runtime without a valid registered car record.');
    }
    const existing = openMap.get(car.slug);
    if (existing) {
      if (existing.adminKey === car.adminKey) {
        openMap.delete(car.slug);
        existing.lastUsedAt = nowFn();
        openMap.set(car.slug, existing);
        return existing;
      }
      invalidate(car.slug);
    }

    evictIfNeeded();
    const dbPath = resolveCarDbPath(car.slug);
    if (!isMemory) {
      mkdirSync(carsDir, { recursive: true, mode: 0o700 });
    }
    const db = createSqliteAdapter(dbPath, { cacheSizeKb: cacheKbClamped });
    const perCarEnv = sanitizePerCarEnvDefaults(envDefaults, car);
    const app = createApp({
      db,
      adminKey: car.adminKey,
      publicBaseUrl: buildPerCarPublicBaseUrl(car.slug),
      basePath: `/c/${car.slug}`,
      envDefaults: perCarEnv,
      runtime: 'node-sqlite',
      serverVersion,
      fetchFn,
      nowFn,
      autoMigrate: true,
      ...(authRateLimit ? { authRateLimit } : {}),
    });
    const now = nowFn();
    const runtime = {
      slug: car.slug,
      adminKey: car.adminKey,
      dbPath,
      db,
      app,
      openedAt: now,
      lastUsedAt: now,
      inFlight: 0,
    };
    openMap.set(car.slug, runtime);
    return runtime;
  }

  async function provisionCar(car, { defaultWebhookUrl = '', now = nowFn() } = {}) {
    const rt = getOrOpen(car);
    rt.inFlight += 1;
    try {
      await ensureSchemaVersioned(rt.db);
      const accessMode = car.accessMode === 'public' ? 'public' : 'cli-only';
      const stmts = [
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardTitle', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(car.title), now],
        },
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardAccessMode', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(accessMode), now],
        },
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardViewKey', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(car.viewKey || ''), now],
        },
      ];
      if (defaultWebhookUrl) {
        stmts.push({
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('webhookUrl', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(String(defaultWebhookUrl).trim()), now],
        });
      }
      const cachedPricing = registry ? await registry.getSharedPricingCache() : memoryPricingCache;
      if (cachedPricing && typeof cachedPricing === 'object') {
        stmts.push({
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('pricingCache', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(cachedPricing), now],
        });
      }
      await rt.db.batch(stmts);
    } finally {
      rt.inFlight = Math.max(0, rt.inFlight - 1);
    }
  }

  async function syncCarSettings(car, { now = nowFn() } = {}) {
    if (!car || !isValidCarSlug(car.slug)) return;
    if (!isMemory && !openMap.has(car.slug) && !existsSync(resolveCarDbPath(car.slug))) {
      return;
    }
    const rt = getOrOpen(car);
    rt.inFlight += 1;
    try {
      await ensureSchemaVersioned(rt.db);
      const accessMode = car.accessMode === 'public' ? 'public' : 'cli-only';
      await rt.db.batch([
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardTitle', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(car.title), now],
        },
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardAccessMode', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(accessMode), now],
        },
        {
          sql: `INSERT INTO settings (key, value, updated_at) VALUES ('boardViewKey', ?, ?)
                ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          params: [JSON.stringify(car.viewKey || ''), now],
        },
      ]);
    } finally {
      rt.inFlight = Math.max(0, rt.inFlight - 1);
    }
  }

  async function readCarSummary(car, now = nowFn()) {
    if (!car || !isValidCarSlug(car.slug)) return emptyCarSummary(car);
    if (!isMemory && !openMap.has(car.slug) && !existsSync(resolveCarDbPath(car.slug))) {
      return emptyCarSummary(car);
    }
    const rt = getOrOpen(car);
    rt.inFlight += 1;
    try {
      await ensureSchemaVersioned(rt.db);
      const sevenDaysAgo = now - SEVEN_DAYS_MS;
      const [memberRows, quotaRows, integrityRows, settingRows] = await rt.db.batchRead([
        {
          sql: `SELECT
                  COUNT(*) AS member_count,
                  COALESCE(SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END), 0) AS active_member_count,
                  COALESCE(SUM(CASE WHEN active = 1 AND COALESCE(role, 'member') != 'manager' THEN 1 ELSE 0 END), 0) AS active_rider_count,
                  COALESCE(SUM(CASE WHEN active = 1 AND lock_mode = 'locked' AND (lock_until IS NULL OR lock_until > ?) THEN 1 ELSE 0 END), 0) AS locked_member_count,
                  MAX(CASE WHEN active = 1 THEN last_seen_at ELSE NULL END) AS last_seen_at
                FROM members`,
          params: [now],
        },
        {
          sql: `SELECT scope, plan_tier, gemini_5h_pct, gemini_5h_reset_at, gemini_weekly_pct, gemini_weekly_reset_at,
                       third_party_5h_pct, third_party_5h_reset_at, third_party_weekly_pct, third_party_weekly_reset_at,
                       observed_at, updated_at
                FROM subscription_quotas
                ORDER BY CASE WHEN scope = 'master' THEN 0 ELSE 1 END, observed_at DESC
                LIMIT 8`,
          params: [],
        },
        {
          sql: 'SELECT COUNT(*) AS cnt FROM integrity_events WHERE detected_at >= ?',
          params: [sevenDaysAgo],
        },
        {
          sql: "SELECT key, value FROM settings WHERE key IN ('webhookUrl', 'boardAccessMode')",
          params: [],
        },
      ]);

      const memRow = memberRows?.[0] || {};
      const intRow = integrityRows?.[0] || {};
      const settingsMap = new Map();
      for (const sRow of settingRows || []) {
        if (sRow?.key) settingsMap.set(sRow.key, parseSettingJson(sRow.value, ''));
      }

      let planTier = '';
      let gemini5hPct = null;
      let geminiWeeklyPct = null;
      let thirdParty5hPct = null;
      let thirdPartyWeeklyPct = null;
      let quotaObservedAt = null;

      for (const qRow of quotaRows || []) {
        const evaluated = evaluateSubscriptionQuotaRow(qRow, now);
        if (!planTier && evaluated.planTier) planTier = evaluated.planTier;
        if (gemini5hPct === null && evaluated.gemini.fiveHourPct !== null) gemini5hPct = evaluated.gemini.fiveHourPct;
        if (geminiWeeklyPct === null && evaluated.gemini.weeklyPct !== null) geminiWeeklyPct = evaluated.gemini.weeklyPct;
        if (thirdParty5hPct === null && evaluated.thirdParty.fiveHourPct !== null) {
          thirdParty5hPct = evaluated.thirdParty.fiveHourPct;
        }
        if (thirdPartyWeeklyPct === null && evaluated.thirdParty.weeklyPct !== null) {
          thirdPartyWeeklyPct = evaluated.thirdParty.weeklyPct;
        }
        if (evaluated.observedAt && (quotaObservedAt === null || evaluated.observedAt > quotaObservedAt)) {
          quotaObservedAt = evaluated.observedAt;
        }
      }

      const webhookUrl = String(settingsMap.get('webhookUrl') || '').trim();
      const rawAccessMode = settingsMap.has('boardAccessMode')
        ? settingsMap.get('boardAccessMode')
        : car.accessMode;

      return {
        memberCount: Number(memRow.member_count || 0),
        activeMemberCount: Number(memRow.active_member_count || 0),
        activeRiderCount: Number(memRow.active_rider_count || 0),
        lockedMemberCount: Number(memRow.locked_member_count || 0),
        maxMembers: MAX_FAMILY_MEMBERS,
        lastSeenAt: memRow.last_seen_at ? Number(memRow.last_seen_at) : null,
        planTier,
        gemini5hPct,
        geminiWeeklyPct,
        thirdParty5hPct,
        thirdPartyWeeklyPct,
        quotaObservedAt,
        recentIntegrityCount: Number(intRow.cnt || 0),
        webhookConfigured: Boolean(webhookUrl),
        boardAccessMode: rawAccessMode === 'public' ? 'public' : 'cli-only',
      };
    } finally {
      rt.inFlight = Math.max(0, rt.inFlight - 1);
    }
  }

  async function mintAdminTicket(car, request) {
    const rt = getOrOpen(car);
    rt.inFlight += 1;
    try {
      const reqUrl = new URL(request.url);
      const headers = new Headers({
        'Content-Type': 'application/json',
        'X-Admin-Key': car.adminKey,
      });
      for (const hName of ['host', 'x-forwarded-proto', 'x-forwarded-host', 'x-real-ip', 'x-forwarded-for']) {
        const val = request.headers.get(hName);
        if (val) headers.set(hName, val);
      }
      const ticketReq = new Request(`${reqUrl.origin}/c/${car.slug}/api/auth/ticket`, {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      const res = await rt.app(ticketReq);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ticket || !data?.enterUrl) {
        throw new Error(data?.error || `Failed to mint admin ticket (HTTP ${res.status})`);
      }
      return {
        ticket: data.ticket,
        enterUrl: data.enterUrl,
        expiresInSec: data.expiresInSec || 60,
      };
    } finally {
      rt.inFlight = Math.max(0, rt.inFlight - 1);
    }
  }

  async function applyWebhookToAll(cars, webhookUrl, now = nowFn()) {
    const cleanUrl = String(webhookUrl || '').trim();
    let updatedCount = 0;
    const failedSlugs = [];
    for (const car of cars || []) {
      if (!car || car.status !== 'active' || !isValidCarSlug(car.slug)) continue;
      try {
        const rt = getOrOpen(car);
        rt.inFlight += 1;
        try {
          await ensureSchemaVersioned(rt.db);
          await rt.db.run(
            `INSERT INTO settings (key, value, updated_at) VALUES ('webhookUrl', ?, ?)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            [JSON.stringify(cleanUrl), now],
          );
          updatedCount += 1;
        } finally {
          rt.inFlight = Math.max(0, rt.inFlight - 1);
        }
      } catch {
        failedSlugs.push(car.slug);
      }
    }
    return { updatedCount, failedSlugs };
  }

  function removeCarFiles(slug) {
    invalidate(slug);
    if (isMemory) return;
    const dbPath = resolveCarDbPath(slug);
    for (const filePath of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
      try {
        rmSync(filePath, { force: true });
      } catch {
      }
    }
  }

  async function refreshSharedPricingOnce({ now = nowFn(), fetchFn: mFetch = fetchFn, force = false } = {}) {
    const existing = registry ? await registry.getSharedPricingCache() : memoryPricingCache;
    if (!force && existing && typeof existing === 'object') {
      if (typeof existing.fetchedAt === 'number' && now - existing.fetchedAt < PRICING_TTL_MS) {
        return { cache: existing, updated: false };
      }
      if (typeof existing.lastAttemptAt === 'number' && now - existing.lastAttemptAt < PRICING_RETRY_COOLDOWN_MS) {
        return { cache: existing, updated: false };
      }
    }
    const res = await fetchRemotePricingCache({ existing, source: 'auto', force, now, fetchFn: mFetch });
    if (res.cache) {
      memoryPricingCache = res.cache;
      if (registry) {
        await registry.setSharedPricingCache(res.cache, now);
      }
    }
    return { cache: res.cache || existing, updated: Boolean(res.updated) };
  }

  async function runMaintenance(
    cars,
    maintenanceEnvDefaults = envDefaults,
    { now = nowFn(), fetchFn: mFetch = fetchFn, staggerMs = 50, syncPricing = true } = {},
  ) {
    const activeCars = (cars || []).filter((c) => c && c.status === 'active' && isValidCarSlug(c.slug));
    let sharedPricing = null;
    if (syncPricing && activeCars.length > 0) {
      try {
        const pricingRes = await refreshSharedPricingOnce({ now, fetchFn: mFetch });
        sharedPricing = pricingRes.cache || null;
      } catch {
        sharedPricing = null;
      }
    }

    let processed = 0;
    const failedSlugs = [];
    for (let i = 0; i < activeCars.length; i++) {
      const car = activeCars[i];
      if (!isMemory && !openMap.has(car.slug) && !existsSync(resolveCarDbPath(car.slug))) {
        continue;
      }
      try {
        const rt = getOrOpen(car);
        rt.inFlight += 1;
        try {
          await ensureSchemaVersioned(rt.db);
          const perCarEnv = sanitizePerCarEnvDefaults(maintenanceEnvDefaults, car);
          await checkOfflineMembersAndAlert(rt.db, { envDefaults: perCarEnv, now, fetchFn: mFetch });
          await pruneStaleRecords(rt.db, { now });
          if (sharedPricing && sharedPricing.rates) {
            const row = await rt.db.get("SELECT value FROM settings WHERE key = 'pricingCache'");
            let existingFetchedAt = 0;
            if (row?.value) {
              try {
                existingFetchedAt = Number(JSON.parse(row.value)?.fetchedAt) || 0;
              } catch {}
            }
            if ((Number(sharedPricing.fetchedAt) || 0) > existingFetchedAt) {
              await rt.db.run(
                `INSERT INTO settings (key, value, updated_at) VALUES ('pricingCache', ?, ?)
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
                [JSON.stringify(sharedPricing), now],
              );
            }
          }
          processed += 1;
        } finally {
          rt.inFlight = Math.max(0, rt.inFlight - 1);
        }
      } catch {
        failedSlugs.push(car.slug);
      }
      if (staggerMs > 0 && i + 1 < activeCars.length) {
        await new Promise((r) => setTimeout(r, staggerMs));
      }
    }
    return { processed, failedSlugs, pricingSynced: Boolean(sharedPricing) };
  }

  function closeAll() {
    const entries = Array.from(openMap.values());
    openMap.clear();
    for (const entry of entries) {
      try {
        entry.db.close();
      } catch {
      }
    }
  }

  return {
    carsDir,
    maxOpen: maxOpenClamped,
    cacheSizeKb: cacheKbClamped,
    resolveCarDbPath,
    getOrOpen,
    provisionCar,
    syncCarSettings,
    readCarSummary,
    mintAdminTicket,
    applyWebhookToAll,
    invalidate,
    removeCarFiles,
    runMaintenance,
    closeAll,
    size: () => openMap.size,
    openSlugs: () => Array.from(openMap.keys()),
  };
}
