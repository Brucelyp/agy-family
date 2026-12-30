import { join } from 'node:path';
import { randomId, randomToken, sha256Hex, timingSafeEqualStr } from '../../../server-core/src/crypto.mjs';
import { HttpError, SESSION_TTL_MS } from '../../../server-core/src/http-utils.mjs';
import { validateWebhookUrl } from '../../../server-core/src/webhooks.mjs';
import { createSqliteAdapter } from '../db-sqlite.mjs';

export const CAR_SLUG_RE = /^[a-z0-9][a-z0-9-]{3,48}$/;
export const RESERVED_CAR_SLUGS = Object.freeze(
  new Set([
    'fleet',
    'api',
    'auth',
    'health',
    'assets',
    'admin',
    'robots',
    'favicon',
    'login',
    'logout',
    'static',
    'c',
    'seats',
  ]),
);
export const FLEET_SESSION_TOKEN_RE = /^agfs_[a-f0-9]{32,96}$/;
export const SEATS_SESSION_TOKEN_RE = /^agss_[a-f0-9]{32,96}$/;
export const ALLOWED_LOBBY_TIERS = Object.freeze([2, 3, 4, 5]);

const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SLUG_LENGTH = 14;
const SLUG_UNBIASED_LIMIT = Math.floor(256 / SLUG_ALPHABET.length) * SLUG_ALPHABET.length;
const INTERNAL_FLEET_SETTING_KEYS = new Set(['sharedPricingCache']);

export const DEFAULT_FLEET_SETTINGS = Object.freeze({
  fleetTitle: 'Antigravity Fleet Console',
  defaultWebhookUrl: '',
  defaultBoardAccessMode: 'cli-only',
  seatsEnabled: true,
  seatsPasscode: '',
  seatsTitle: 'Antigravity 家庭组 · 空位查询',
  seatsContactQq: '',
  seatsContactNote: '看中空位请加 QQ 联系车主，备注你想上的车型（如 4 人车），上车前请先阅读《上车手册》。',
});

const CAR_MIGRATION_COLUMNS = Object.freeze([
  ['lobby_enabled', 'INTEGER NOT NULL DEFAULT 0'],
  ['lobby_tier', 'INTEGER NOT NULL DEFAULT 4'],
  ['lobby_label', "TEXT NOT NULL DEFAULT ''"],
  ['lobby_price', "TEXT NOT NULL DEFAULT ''"],
]);

const FLEET_SCHEMA_STATEMENTS = Object.freeze([
  `CREATE TABLE IF NOT EXISTS cars (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    admin_key TEXT NOT NULL,
    view_key TEXT NOT NULL DEFAULT '',
    access_mode TEXT NOT NULL DEFAULT 'cli-only',
    status TEXT NOT NULL DEFAULT 'active',
    note TEXT NOT NULL DEFAULT '',
    lobby_enabled INTEGER NOT NULL DEFAULT 0,
    lobby_tier INTEGER NOT NULL DEFAULT 4,
    lobby_label TEXT NOT NULL DEFAULT '',
    lobby_price TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cars_status_created ON cars (status, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS fleet_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS fleet_sessions (
    session_hash TEXT PRIMARY KEY,
    admin_key_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_fleet_sessions_expires ON fleet_sessions (expires_at)`,
  `CREATE TABLE IF NOT EXISTS seats_sessions (
    session_hash TEXT PRIMARY KEY,
    passcode_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_seats_sessions_expires ON seats_sessions (expires_at)`,
  `CREATE TABLE IF NOT EXISTS fleet_auth_failures (
    bucket TEXT PRIMARY KEY,
    failures INTEGER NOT NULL,
    last_failure_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_fleet_auth_failures_time ON fleet_auth_failures (last_failure_at)`,
]);

export function isValidCarSlug(raw) {
  if (typeof raw !== 'string') return false;
  if (!CAR_SLUG_RE.test(raw)) return false;
  if (RESERVED_CAR_SLUGS.has(raw)) return false;
  return true;
}

export function validateCarSlug(raw) {
  const slug = String(raw ?? '').trim();
  if (!CAR_SLUG_RE.test(slug)) {
    throw new HttpError(
      400,
      'Invalid car slug. Must be 4-49 lowercase letters, digits, or hyphens and start with a letter or digit.',
    );
  }
  if (RESERVED_CAR_SLUGS.has(slug)) {
    throw new HttpError(400, `Car slug "${slug}" is reserved.`);
  }
  return slug;
}

export function generateCarSlug() {
  let out = '';
  const buf = new Uint8Array(32);
  while (out.length < SLUG_LENGTH) {
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < SLUG_LENGTH; i++) {
      const b = buf[i];
      if (b < SLUG_UNBIASED_LIMIT) {
        out += SLUG_ALPHABET[b % SLUG_ALPHABET.length];
      }
    }
  }
  if (!isValidCarSlug(out)) {
    return generateCarSlug();
  }
  return out;
}

export function formatBatchCarTitle(prefix, index) {
  const cleanPrefix = String(prefix ?? '').trim() || 'Antigravity 家庭组 #';
  const suffix = String(index);
  const combined = /[#\-_\s]$/.test(cleanPrefix) ? `${cleanPrefix}${suffix}` : `${cleanPrefix} #${suffix}`;
  return combined.slice(0, 80);
}

function normalizeAccessMode(raw, fallback = 'cli-only') {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const s = String(raw).trim().toLowerCase();
  if (s === 'cli-only' || s === 'public') return s;
  throw new HttpError(400, 'accessMode must be "cli-only" or "public".');
}

function normalizeCarStatus(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'active' || s === 'disabled') return s;
  throw new HttpError(400, 'status must be "active" or "disabled".');
}

function normalizeTitle(raw) {
  const s = String(raw ?? '').trim();
  if (!s) throw new HttpError(400, 'Car title is required.');
  if (s.length > 80) throw new HttpError(400, 'Car title must be 80 characters or fewer.');
  return s;
}

function normalizeNote(raw) {
  return String(raw ?? '').trim().slice(0, 240);
}

function normalizeViewKey(raw) {
  return String(raw ?? '').trim().slice(0, 128);
}

function normalizeLobbyEnabled(raw, fallback = false) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === 'boolean') return raw;
  if (raw === 0 || raw === 1) return Boolean(raw);
  throw new HttpError(400, 'lobbyEnabled must be a boolean.');
}

function normalizeLobbyTier(raw, fallback = 4) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (Number.isInteger(n) && ALLOWED_LOBBY_TIERS.includes(n)) return n;
  throw new HttpError(400, 'lobbyTier must be 2, 3, 4, or 5.');
}

function normalizeLobbyLabel(raw, fallback = '') {
  if (raw === undefined || raw === null) return fallback;
  const s = String(raw).trim();
  if (s.length > 40) throw new HttpError(400, 'lobbyLabel must be 40 characters or fewer.');
  return s;
}

function normalizeLobbyPrice(raw, fallback = '') {
  if (raw === undefined || raw === null) return fallback;
  const s = String(raw).trim();
  if (s.length > 60) throw new HttpError(400, 'lobbyPrice must be 60 characters or fewer.');
  return s;
}

function mapCarRow(row) {
  if (!row) return null;
  const rawTier = Number(row.lobby_tier);
  const lobbyTier = Number.isInteger(rawTier) && ALLOWED_LOBBY_TIERS.includes(rawTier) ? rawTier : 4;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    adminKey: row.admin_key,
    viewKey: row.view_key || '',
    accessMode: row.access_mode === 'public' ? 'public' : 'cli-only',
    status: row.status === 'disabled' ? 'disabled' : 'active',
    note: row.note || '',
    lobbyEnabled: Boolean(Number(row.lobby_enabled)),
    lobbyTier,
    lobbyLabel: String(row.lobby_label || ''),
    lobbyPrice: String(row.lobby_price || ''),
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

export function createFleetRegistry({ fleetDataDir, dbPath = null, cacheSizeKb = 4096 } = {}) {
  const resolvedPath =
    dbPath || (fleetDataDir === ':memory:' || !fleetDataDir ? ':memory:' : join(fleetDataDir, 'fleet.db'));
  const db = createSqliteAdapter(resolvedPath, { cacheSizeKb });
  const checkedEmptyBuckets = new Set();
  let initialized = false;

  async function init() {
    if (initialized) return;
    await db.batch(FLEET_SCHEMA_STATEMENTS.map((sql) => ({ sql, params: [] })));
    const carCols = await db.all('PRAGMA table_info(cars)');
    const existingCarCols = new Set((carCols || []).map((c) => c.name));
    const alterStmts = [];
    for (const [colName, colDef] of CAR_MIGRATION_COLUMNS) {
      if (!existingCarCols.has(colName)) {
        alterStmts.push({
          sql: `ALTER TABLE cars ADD COLUMN ${colName} ${colDef}`,
          params: [],
        });
      }
    }
    if (alterStmts.length > 0) {
      await db.batch(alterStmts);
    }
    initialized = true;
  }

  async function ensureInit() {
    if (!initialized) await init();
  }

  async function getFleetSettings() {
    await ensureInit();
    const rows = await db.all('SELECT key, value FROM fleet_settings');
    const merged = { ...DEFAULT_FLEET_SETTINGS };
    for (const row of rows || []) {
      if (!row || !row.key || INTERNAL_FLEET_SETTING_KEYS.has(row.key)) continue;
      try {
        merged[row.key] = JSON.parse(row.value);
      } catch {
        merged[row.key] = row.value;
      }
    }
    merged.defaultBoardAccessMode = merged.defaultBoardAccessMode === 'public' ? 'public' : 'cli-only';
    merged.fleetTitle = String(merged.fleetTitle || DEFAULT_FLEET_SETTINGS.fleetTitle).trim() || DEFAULT_FLEET_SETTINGS.fleetTitle;
    merged.defaultWebhookUrl = String(merged.defaultWebhookUrl || '').trim();
    merged.seatsEnabled = Boolean(merged.seatsEnabled);
    merged.seatsPasscode = String(merged.seatsPasscode ?? '').trim().slice(0, 64);
    merged.seatsTitle = String(merged.seatsTitle || DEFAULT_FLEET_SETTINGS.seatsTitle).trim().slice(0, 80) || DEFAULT_FLEET_SETTINGS.seatsTitle;
    merged.seatsContactQq = String(merged.seatsContactQq ?? '').trim().slice(0, 40);
    merged.seatsContactNote = String(merged.seatsContactNote ?? DEFAULT_FLEET_SETTINGS.seatsContactNote).trim().slice(0, 240);
    return merged;
  }

  async function updateFleetSettings(patch = {}, { now = Date.now() } = {}) {
    await ensureInit();
    if (!patch || typeof patch !== 'object') {
      throw new HttpError(400, 'Settings payload must be a JSON object.');
    }
    const stmts = [];
    if (patch.fleetTitle !== undefined) {
      const title = String(patch.fleetTitle ?? '').trim();
      if (!title) throw new HttpError(400, 'fleetTitle cannot be empty.');
      if (title.length > 80) throw new HttpError(400, 'fleetTitle must be 80 characters or fewer.');
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('fleetTitle', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(title), now],
      });
    }
    if (patch.defaultWebhookUrl !== undefined) {
      const check = validateWebhookUrl(patch.defaultWebhookUrl);
      if (!check.ok) {
        throw new HttpError(400, check.error || 'Invalid defaultWebhookUrl.');
      }
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('defaultWebhookUrl', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(check.url), now],
      });
    }
    if (patch.defaultBoardAccessMode !== undefined) {
      const mode = normalizeAccessMode(patch.defaultBoardAccessMode);
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('defaultBoardAccessMode', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(mode), now],
      });
    }
    if (patch.seatsEnabled !== undefined) {
      if (typeof patch.seatsEnabled !== 'boolean') {
        throw new HttpError(400, 'seatsEnabled must be a boolean.');
      }
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('seatsEnabled', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(patch.seatsEnabled), now],
      });
    }
    if (patch.seatsPasscode !== undefined) {
      if (typeof patch.seatsPasscode !== 'string') {
        throw new HttpError(400, 'seatsPasscode must be a string.');
      }
      const code = patch.seatsPasscode.trim();
      if (code.length > 64) {
        throw new HttpError(400, 'seatsPasscode must be 64 characters or fewer.');
      }
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('seatsPasscode', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(code), now],
      });
      if (!code) {
        stmts.push({ sql: 'DELETE FROM seats_sessions', params: [] });
      } else {
        const nextPasscodeHash = await sha256Hex(code);
        stmts.push({
          sql: 'DELETE FROM seats_sessions WHERE passcode_hash != ?',
          params: [nextPasscodeHash],
        });
      }
    }
    if (patch.seatsTitle !== undefined) {
      const seatsTitle = String(patch.seatsTitle ?? '').trim();
      if (!seatsTitle) throw new HttpError(400, 'seatsTitle cannot be empty.');
      if (seatsTitle.length > 80) throw new HttpError(400, 'seatsTitle must be 80 characters or fewer.');
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('seatsTitle', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(seatsTitle), now],
      });
    }
    if (patch.seatsContactQq !== undefined) {
      if (typeof patch.seatsContactQq !== 'string') {
        throw new HttpError(400, 'seatsContactQq must be a string.');
      }
      const qq = patch.seatsContactQq.trim();
      if (qq.length > 40) throw new HttpError(400, 'seatsContactQq must be 40 characters or fewer.');
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('seatsContactQq', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(qq), now],
      });
    }
    if (patch.seatsContactNote !== undefined) {
      if (typeof patch.seatsContactNote !== 'string') {
        throw new HttpError(400, 'seatsContactNote must be a string.');
      }
      const contactNote = patch.seatsContactNote.trim();
      if (contactNote.length > 240) throw new HttpError(400, 'seatsContactNote must be 240 characters or fewer.');
      stmts.push({
        sql: `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('seatsContactNote', ?, ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        params: [JSON.stringify(contactNote), now],
      });
    }
    if (stmts.length > 0) {
      await db.batch(stmts);
    }
    return getFleetSettings();
  }

  async function getSharedPricingCache() {
    await ensureInit();
    const row = await db.get("SELECT value FROM fleet_settings WHERE key = 'sharedPricingCache'");
    if (!row?.value) return null;
    try {
      const parsed = JSON.parse(row.value);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  async function setSharedPricingCache(cacheObj, now = Date.now()) {
    await ensureInit();
    if (!cacheObj || typeof cacheObj !== 'object') return;
    await db.run(
      `INSERT INTO fleet_settings (key, value, updated_at) VALUES ('sharedPricingCache', ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [JSON.stringify(cacheObj), now],
    );
  }

  async function listCars({ includeDisabled = true } = {}) {
    await ensureInit();
    const rows = includeDisabled
      ? await db.all('SELECT * FROM cars ORDER BY created_at ASC, rowid ASC')
      : await db.all("SELECT * FROM cars WHERE status = 'active' ORDER BY created_at ASC, rowid ASC");
    return (rows || []).map(mapCarRow);
  }

  async function getCarBySlug(slug) {
    await ensureInit();
    if (!isValidCarSlug(slug)) return null;
    const row = await db.get('SELECT * FROM cars WHERE slug = ?', [slug]);
    return mapCarRow(row);
  }

  async function allocateUniqueRandomSlug(takenSet = null) {
    for (let attempt = 0; attempt < 16; attempt++) {
      const candidate = generateCarSlug();
      if (takenSet && takenSet.has(candidate)) continue;
      const existing = await db.get('SELECT 1 AS hit FROM cars WHERE slug = ?', [candidate]);
      if (!existing) {
        if (takenSet) takenSet.add(candidate);
        return candidate;
      }
    }
    throw new HttpError(500, 'Unable to allocate unique car slug.');
  }

  async function createCar({
    slug,
    title,
    accessMode,
    viewKey = '',
    note = '',
    lobbyEnabled = false,
    lobbyTier = 4,
    lobbyLabel = '',
    lobbyPrice = '',
    now = Date.now(),
  } = {}) {
    await ensureInit();
    const cleanTitle = normalizeTitle(title);
    const settings = await getFleetSettings();
    const cleanAccessMode = normalizeAccessMode(accessMode, settings.defaultBoardAccessMode);
    const cleanViewKey = normalizeViewKey(viewKey);
    const cleanNote = normalizeNote(note);
    const cleanLobbyEnabled = normalizeLobbyEnabled(lobbyEnabled, false);
    const cleanLobbyTier = normalizeLobbyTier(lobbyTier, 4);
    const cleanLobbyLabel = normalizeLobbyLabel(lobbyLabel, '');
    const cleanLobbyPrice = normalizeLobbyPrice(lobbyPrice, '');

    const hasCustomSlug = slug !== undefined && slug !== null && String(slug).trim() !== '';
    const cleanSlug = hasCustomSlug ? validateCarSlug(slug) : await allocateUniqueRandomSlug();

    const id = randomId('car');
    const adminKey = randomToken('adm', 24);
    try {
      await db.run(
        `INSERT INTO cars (id, slug, title, admin_key, view_key, access_mode, status, note, lobby_enabled, lobby_tier, lobby_label, lobby_price, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          cleanSlug,
          cleanTitle,
          adminKey,
          cleanViewKey,
          cleanAccessMode,
          cleanNote,
          cleanLobbyEnabled ? 1 : 0,
          cleanLobbyTier,
          cleanLobbyLabel,
          cleanLobbyPrice,
          now,
          now,
        ],
      );
    } catch (err) {
      if (/UNIQUE constraint failed/i.test(String(err?.message || err || ''))) {
        throw new HttpError(409, `Car slug "${cleanSlug}" already exists.`);
      }
      throw err;
    }
    return {
      id,
      slug: cleanSlug,
      title: cleanTitle,
      adminKey,
      viewKey: cleanViewKey,
      accessMode: cleanAccessMode,
      status: 'active',
      note: cleanNote,
      lobbyEnabled: cleanLobbyEnabled,
      lobbyTier: cleanLobbyTier,
      lobbyLabel: cleanLobbyLabel,
      lobbyPrice: cleanLobbyPrice,
      createdAt: now,
      updatedAt: now,
    };
  }

  async function createCarsBatch({
    count,
    titlePrefix = 'Antigravity 家庭组 #',
    startIndex = 1,
    accessMode,
    viewKey = '',
    note = '',
    lobbyEnabled = false,
    lobbyTier = 4,
    lobbyLabel = '',
    lobbyPrice = '',
    now = Date.now(),
  } = {}) {
    await ensureInit();
    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 50) {
      throw new HttpError(400, 'Batch count must be an integer between 1 and 50.');
    }
    const parsedStart = Number(startIndex);
    if (!Number.isInteger(parsedStart) || parsedStart < 1 || parsedStart > 99999) {
      throw new HttpError(400, 'startIndex must be an integer between 1 and 99999.');
    }
    const settings = await getFleetSettings();
    const cleanAccessMode = normalizeAccessMode(accessMode, settings.defaultBoardAccessMode);
    const cleanViewKey = normalizeViewKey(viewKey);
    const cleanNote = normalizeNote(note);
    const cleanLobbyEnabled = normalizeLobbyEnabled(lobbyEnabled, false);
    const cleanLobbyTier = normalizeLobbyTier(lobbyTier, 4);
    const cleanLobbyLabel = normalizeLobbyLabel(lobbyLabel, '');
    const cleanLobbyPrice = normalizeLobbyPrice(lobbyPrice, '');

    const takenSlugs = new Set();
    const created = [];
    const stmts = [];
    for (let i = 0; i < parsedCount; i++) {
      const slug = await allocateUniqueRandomSlug(takenSlugs);
      const id = randomId('car');
      const title = formatBatchCarTitle(titlePrefix, parsedStart + i);
      const adminKey = randomToken('adm', 24);
      created.push({
        id,
        slug,
        title,
        adminKey,
        viewKey: cleanViewKey,
        accessMode: cleanAccessMode,
        status: 'active',
        note: cleanNote,
        lobbyEnabled: cleanLobbyEnabled,
        lobbyTier: cleanLobbyTier,
        lobbyLabel: cleanLobbyLabel,
        lobbyPrice: cleanLobbyPrice,
        createdAt: now,
        updatedAt: now,
      });
      stmts.push({
        sql: `INSERT INTO cars (id, slug, title, admin_key, view_key, access_mode, status, note, lobby_enabled, lobby_tier, lobby_label, lobby_price, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          id,
          slug,
          title,
          adminKey,
          cleanViewKey,
          cleanAccessMode,
          cleanNote,
          cleanLobbyEnabled ? 1 : 0,
          cleanLobbyTier,
          cleanLobbyLabel,
          cleanLobbyPrice,
          now,
          now,
        ],
      });
    }
    await db.batch(stmts);
    return created;
  }

  async function updateCar(slug, patch = {}, { now = Date.now() } = {}) {
    await ensureInit();
    if (!patch || typeof patch !== 'object') {
      throw new HttpError(400, 'Update payload must be a JSON object.');
    }
    const existing = await getCarBySlug(slug);
    if (!existing) {
      throw new HttpError(404, 'Car not found.');
    }

    let nextTitle = existing.title;
    let nextNote = existing.note;
    let nextStatus = existing.status;
    let nextAccessMode = existing.accessMode;
    let nextViewKey = existing.viewKey;
    let nextAdminKey = existing.adminKey;
    let nextLobbyEnabled = existing.lobbyEnabled;
    let nextLobbyTier = existing.lobbyTier;
    let nextLobbyLabel = existing.lobbyLabel;
    let nextLobbyPrice = existing.lobbyPrice;
    let rotatedAdminKey = false;
    let settingsChanged = false;

    if (patch.title !== undefined) {
      nextTitle = normalizeTitle(patch.title);
      if (nextTitle !== existing.title) settingsChanged = true;
    }
    if (patch.note !== undefined) {
      nextNote = normalizeNote(patch.note);
    }
    if (patch.status !== undefined) {
      nextStatus = normalizeCarStatus(patch.status);
    }
    if (patch.accessMode !== undefined) {
      nextAccessMode = normalizeAccessMode(patch.accessMode);
      if (nextAccessMode !== existing.accessMode) settingsChanged = true;
    }
    if (patch.viewKey !== undefined) {
      nextViewKey = normalizeViewKey(patch.viewKey);
      if (nextViewKey !== existing.viewKey) settingsChanged = true;
    }
    if (patch.lobbyEnabled !== undefined) {
      nextLobbyEnabled = normalizeLobbyEnabled(patch.lobbyEnabled, existing.lobbyEnabled);
    }
    if (patch.lobbyTier !== undefined) {
      nextLobbyTier = normalizeLobbyTier(patch.lobbyTier, existing.lobbyTier);
    }
    if (patch.lobbyLabel !== undefined) {
      nextLobbyLabel = normalizeLobbyLabel(patch.lobbyLabel, existing.lobbyLabel);
    }
    if (patch.lobbyPrice !== undefined) {
      nextLobbyPrice = normalizeLobbyPrice(patch.lobbyPrice, existing.lobbyPrice);
    }
    if (patch.rotateAdminKey === true) {
      nextAdminKey = randomToken('adm', 24);
      rotatedAdminKey = true;
    }

    await db.run(
      `UPDATE cars
       SET title = ?, note = ?, status = ?, access_mode = ?, view_key = ?, admin_key = ?,
           lobby_enabled = ?, lobby_tier = ?, lobby_label = ?, lobby_price = ?, updated_at = ?
       WHERE slug = ?`,
      [
        nextTitle,
        nextNote,
        nextStatus,
        nextAccessMode,
        nextViewKey,
        nextAdminKey,
        nextLobbyEnabled ? 1 : 0,
        nextLobbyTier,
        nextLobbyLabel,
        nextLobbyPrice,
        now,
        existing.slug,
      ],
    );

    const updated = {
      ...existing,
      title: nextTitle,
      note: nextNote,
      status: nextStatus,
      accessMode: nextAccessMode,
      viewKey: nextViewKey,
      adminKey: nextAdminKey,
      lobbyEnabled: nextLobbyEnabled,
      lobbyTier: nextLobbyTier,
      lobbyLabel: nextLobbyLabel,
      lobbyPrice: nextLobbyPrice,
      updatedAt: now,
    };
    return { car: updated, rotatedAdminKey, settingsChanged };
  }

  async function deleteCar(slug) {
    await ensureInit();
    const existing = await getCarBySlug(slug);
    if (!existing) {
      throw new HttpError(404, 'Car not found.');
    }
    await db.run('DELETE FROM cars WHERE slug = ?', [existing.slug]);
    return existing;
  }

  async function checkRateLimit(scope, ip, now, rateLimit) {
    await ensureInit();
    if (!rateLimit || !rateLimit.maxFailures) return null;
    const bucketHash = await sha256Hex(`${scope}:${ip}`);
    const row = await db.get('SELECT failures, last_failure_at FROM fleet_auth_failures WHERE bucket = ?', [bucketHash]);
    if (!row) {
      if (checkedEmptyBuckets.size >= 4096) checkedEmptyBuckets.clear();
      checkedEmptyBuckets.add(bucketHash);
      return null;
    }
    checkedEmptyBuckets.delete(bucketHash);
    if (row.failures < rateLimit.maxFailures) return null;
    const remaining = row.last_failure_at + rateLimit.lockMs - now;
    return remaining > 0 ? { retrySec: Math.ceil(remaining / 1000) } : null;
  }

  async function recordAuthFailure(scope, ip, now, rateLimit) {
    await ensureInit();
    if (!rateLimit || !rateLimit.maxFailures) return;
    const bucketHash = await sha256Hex(`${scope}:${ip}`);
    checkedEmptyBuckets.delete(bucketHash);
    const pruneBefore = now - Math.max(rateLimit.windowMs, rateLimit.lockMs);
    await db.batch([
      { sql: 'DELETE FROM fleet_auth_failures WHERE last_failure_at < ?', params: [pruneBefore] },
      {
        sql: `INSERT INTO fleet_auth_failures (bucket, failures, last_failure_at) VALUES (?, 1, ?)
              ON CONFLICT (bucket) DO UPDATE SET
                failures = CASE WHEN last_failure_at >= ? THEN failures + 1 ELSE 1 END,
                last_failure_at = MAX(last_failure_at, excluded.last_failure_at)`,
        params: [bucketHash, now, now - rateLimit.windowMs],
      },
    ]);
  }

  async function clearAuthFailure(scope, ip) {
    await ensureInit();
    const bucketHash = await sha256Hex(`${scope}:${ip}`);
    if (checkedEmptyBuckets.has(bucketHash)) return;
    await db.run('DELETE FROM fleet_auth_failures WHERE bucket = ?', [bucketHash]);
    if (checkedEmptyBuckets.size >= 4096) checkedEmptyBuckets.clear();
    checkedEmptyBuckets.add(bucketHash);
  }

  async function createSession(fleetAdminKey, now = Date.now(), ttlMs = SESSION_TTL_MS) {
    await ensureInit();
    const rawSession = randomToken('agfs', 24);
    const sessionHash = await sha256Hex(rawSession);
    const adminKeyHash = await sha256Hex(fleetAdminKey);
    const expiresAt = now + ttlMs;
    await db.batch([
      { sql: 'DELETE FROM fleet_sessions WHERE expires_at <= ?', params: [now] },
      {
        sql: 'INSERT INTO fleet_sessions (session_hash, admin_key_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        params: [sessionHash, adminKeyHash, expiresAt, now],
      },
    ]);
    return { rawSession, sessionHash, expiresAt, createdAt: now };
  }

  async function resolveSession(rawSession, fleetAdminKey, now = Date.now()) {
    await ensureInit();
    if (!rawSession || !FLEET_SESSION_TOKEN_RE.test(rawSession) || !fleetAdminKey) return null;
    const sessionHash = await sha256Hex(rawSession);
    const row = await db.get(
      'SELECT session_hash, admin_key_hash, expires_at, created_at FROM fleet_sessions WHERE session_hash = ? AND expires_at > ?',
      [sessionHash, now],
    );
    if (!row) return null;
    const currentAdminHash = await sha256Hex(fleetAdminKey);
    const matches = await timingSafeEqualStr(row.admin_key_hash, currentAdminHash);
    if (!matches) {
      await db.run('DELETE FROM fleet_sessions WHERE session_hash = ?', [sessionHash]).catch(() => {});
      return null;
    }
    return {
      sessionHash: row.session_hash,
      expiresAt: Number(row.expires_at),
      createdAt: Number(row.created_at),
    };
  }

  async function deleteSession(rawSession) {
    await ensureInit();
    if (!rawSession || !FLEET_SESSION_TOKEN_RE.test(rawSession)) return;
    const sessionHash = await sha256Hex(rawSession);
    await db.run('DELETE FROM fleet_sessions WHERE session_hash = ?', [sessionHash]).catch(() => {});
  }

  async function createSeatsSession(passcode, now = Date.now(), ttlMs = SESSION_TTL_MS) {
    await ensureInit();
    const rawSession = randomToken('agss', 24);
    const sessionHash = await sha256Hex(rawSession);
    const passcodeHash = await sha256Hex(String(passcode || ''));
    const expiresAt = now + ttlMs;
    await db.batch([
      { sql: 'DELETE FROM seats_sessions WHERE expires_at <= ?', params: [now] },
      {
        sql: 'INSERT INTO seats_sessions (session_hash, passcode_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        params: [sessionHash, passcodeHash, expiresAt, now],
      },
    ]);
    return { rawSession, sessionHash, expiresAt, createdAt: now };
  }

  async function resolveSeatsSession(rawSession, currentPasscode, now = Date.now()) {
    await ensureInit();
    if (!rawSession || !SEATS_SESSION_TOKEN_RE.test(rawSession) || !currentPasscode) return null;
    const sessionHash = await sha256Hex(rawSession);
    const row = await db.get(
      'SELECT session_hash, passcode_hash, expires_at, created_at FROM seats_sessions WHERE session_hash = ? AND expires_at > ?',
      [sessionHash, now],
    );
    if (!row) return null;
    const currentPasscodeHash = await sha256Hex(String(currentPasscode));
    const matches = await timingSafeEqualStr(row.passcode_hash, currentPasscodeHash);
    if (!matches) {
      await db.run('DELETE FROM seats_sessions WHERE session_hash = ?', [sessionHash]).catch(() => {});
      return null;
    }
    return {
      sessionHash: row.session_hash,
      expiresAt: Number(row.expires_at),
      createdAt: Number(row.created_at),
    };
  }

  async function deleteSeatsSession(rawSession) {
    await ensureInit();
    if (!rawSession || !SEATS_SESSION_TOKEN_RE.test(rawSession)) return;
    const sessionHash = await sha256Hex(rawSession);
    await db.run('DELETE FROM seats_sessions WHERE session_hash = ?', [sessionHash]).catch(() => {});
  }

  async function pruneExpired(now = Date.now()) {
    await ensureInit();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    await db.batch([
      { sql: 'DELETE FROM fleet_sessions WHERE expires_at <= ?', params: [now] },
      { sql: 'DELETE FROM seats_sessions WHERE expires_at <= ?', params: [now] },
      { sql: 'DELETE FROM fleet_auth_failures WHERE last_failure_at < ?', params: [dayAgo] },
    ]);
  }

  function close() {
    db.close();
  }

  return {
    db,
    init,
    listCars,
    getCarBySlug,
    createCar,
    createCarsBatch,
    updateCar,
    deleteCar,
    getFleetSettings,
    updateFleetSettings,
    getSharedPricingCache,
    setSharedPricingCache,
    checkRateLimit,
    recordAuthFailure,
    clearAuthFailure,
    createSession,
    resolveSession,
    deleteSession,
    createSeatsSession,
    resolveSeatsSession,
    deleteSeatsSession,
    pruneExpired,
    close,
  };
}
