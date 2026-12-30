import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { get as httpGet } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';

const execFileAsync = promisify(execFile);
import { decodeInviteInput } from '../packages/core/src/invite.mjs';
import {
  fetchBoardSummary,
  fetchMemberIdentity,
  pushSyncPayload,
  requestWebLoginTicket,
} from '../packages/core/src/sync.mjs';
import { SERVER_VERSION } from '../packages/server-core/src/http-utils.mjs';
import { createSqliteAdapter } from '../packages/server-node/src/db-sqlite.mjs';
import { createFleetApp, FLEET_SESSION_COOKIE_NAME } from '../packages/server-node/src/fleet/app.mjs';
import { createCarPool } from '../packages/server-node/src/fleet/pool.mjs';
import {
  CAR_SLUG_RE,
  createFleetRegistry,
  generateCarSlug,
  isValidCarSlug,
  RESERVED_CAR_SLUGS,
} from '../packages/server-node/src/fleet/registry.mjs';
import { renderFleetHtml } from '../packages/server-node/src/fleet/ui.mjs';
import { createNodeHttpServer } from '../packages/server-node/src/http-adapter.mjs';
import { startFleetServer } from '../packages/server-node/src/server.mjs';

function makeTempDir(t, prefix = 'agf-fleet-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {}
  });
  return dir;
}

function cookiePair(setCookieHeader) {
  assert.ok(setCookieHeader, 'expected Set-Cookie header');
  return setCookieHeader.split(';')[0];
}

function cookiePath(setCookieHeader) {
  assert.ok(setCookieHeader, 'expected Set-Cookie header');
  const part = setCookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => /^Path=/i.test(s));
  return part ? part.slice(5) : '';
}

function rawHttpGet(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpGet(url, { headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () =>
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        }),
      );
    });
    req.on('error', reject);
  });
}

test('db-sqlite cacheSizeKb clamping and http-adapter multi-Set-Cookie + Nginx keepAliveTimeout', async (t) => {
  const dir = makeTempDir(t);

  const dbDefault = createSqliteAdapter(join(dir, 'default.db'));
  const dbFleet = createSqliteAdapter(join(dir, 'fleet.db'), { cacheSizeKb: 4096 });
  const dbLow = createSqliteAdapter(join(dir, 'low.db'), { cacheSizeKb: 100 });
  const dbHigh = createSqliteAdapter(join(dir, 'high.db'), { cacheSizeKb: 200000 });
  t.after(() => {
    dbDefault.close();
    dbFleet.close();
    dbLow.close();
    dbHigh.close();
  });

  assert.equal((await dbDefault.get('PRAGMA cache_size')).cache_size, -16000);
  assert.equal((await dbFleet.get('PRAGMA cache_size')).cache_size, -4096);
  assert.equal((await dbLow.get('PRAGMA cache_size')).cache_size, -1024);
  assert.equal((await dbHigh.get('PRAGMA cache_size')).cache_size, -65536);

  const multiCookieApp = async () => {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    headers.append('Set-Cookie', 'agf_fleet_session=one; Path=/; HttpOnly');
    headers.append('Set-Cookie', 'agf_session=two; Path=/c/car1; HttpOnly');
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  };

  const server = createNodeHttpServer({ app: multiCookieApp, port: 0, trustProxy: '1' });
  assert.equal(server.headersTimeout, 15_000);
  assert.equal(server.requestTimeout, 30_000);
  assert.equal(server.keepAliveTimeout, 65_000);

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => new Promise((res) => server.close(res)));
  const { port } = server.address();

  const rawRes = await rawHttpGet(`http://127.0.0.1:${port}/multi`);
  assert.equal(rawRes.status, 200);
  assert.ok(Array.isArray(rawRes.headers['set-cookie']), 'expected set-cookie header array');
  assert.equal(rawRes.headers['set-cookie'].length, 2);
  assert.ok(rawRes.headers['set-cookie'][0].startsWith('agf_fleet_session=one;'));
  assert.ok(rawRes.headers['set-cookie'][1].startsWith('agf_session=two;'));
});

test('registry slug validation, high-entropy slug generator, path traversal guard, and session key-rotation invalidation', async (t) => {
  const dir = makeTempDir(t);
  const registry = createFleetRegistry({ fleetDataDir: dir });
  await registry.init();
  const pool = createCarPool({ fleetDataDir: dir, registry });
  t.after(() => {
    pool.closeAll();
    registry.close();
  });

  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const s = generateCarSlug();
    assert.equal(s.length, 14);
    assert.match(s, /^[a-z0-9]{14}$/);
    assert.equal(CAR_SLUG_RE.test(s), true);
    assert.equal(isValidCarSlug(s), true);
    assert.equal(seen.has(s), false);
    seen.add(s);
  }

  for (const reserved of RESERVED_CAR_SLUGS) {
    assert.equal(isValidCarSlug(reserved), false, `reserved slug "${reserved}" must be invalid`);
    await assert.rejects(() => registry.createCar({ slug: reserved, title: 'Bad' }));
  }
  for (const bad of ['', 'abc', 'A'.repeat(50), 'CarAlpha', '-start-dash', '../escape', 'a/b', 'a..b', 'slug with space']) {
    assert.equal(isValidCarSlug(bad), false, `invalid slug ${JSON.stringify(bad)} must be rejected`);
    assert.throws(() => pool.resolveCarDbPath(bad), /Invalid car slug/);
  }

  const safePath = pool.resolveCarDbPath('team-alpha-01');
  assert.equal(safePath, join(dir, 'cars', 'team-alpha-01.db'));

  const now = Date.UTC(2026, 11, 29, 10, 0, 0);
  const sess = await registry.createSession('fleet-key-v1', now);
  assert.ok(await registry.resolveSession(sess.rawSession, 'fleet-key-v1', now));
  assert.equal(await registry.resolveSession(sess.rawSession, 'fleet-key-v2', now), null);
});

test('Fleet zero-leakage, CORS/CSRF, brute-force lock, XFF spoofing defense, cross-car isolation, and one-click admin ticket', async (t) => {
  const dir = makeTempDir(t);
  let now = Date.UTC(2026, 11, 29, 12, 0, 0);
  const fleetKey = 'flt_super_secret_master_key';
  const publicBase = 'https://gemini.sop.design';

  const inst = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    publicBaseUrl: publicBase,
    trustProxy: '1',
    envDefaults: {
      deployHookUrl: 'https://deploy.example.com/hook',
      deployHookToken: 'super-secret-deploy-token',
    },
    disableBackgroundJobs: true,
    nowFn: () => now,
  });
  t.after(() => inst.close());

  const base = `http://127.0.0.1:${inst.port}`;

  const createA = await fetch(`${base}/api/fleet/cars`, {
    method: 'POST',
    headers: { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Secret Car Alpha', note: 'VIP group A' }),
  });
  assert.equal(createA.status, 201);
  const carA = (await createA.json()).car;
  assert.equal(carA.slug.length, 14);
  assert.equal(carA.accessMode, 'cli-only');
  assert.equal(carA.url, `${publicBase}/c/${carA.slug}`);
  assert.ok(carA.adminKey.startsWith('adm_'));
  assert.ok(carA.hostLinkCmd.includes(`--url ${publicBase}/c/${carA.slug}`));
  assert.ok(carA.hostLinkCmd.includes(`--name ${carA.slug}`));

  const createB = await fetch(`${base}/api/fleet/cars`, {
    method: 'POST',
    headers: { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Secret Car Beta', note: 'VIP group B' }),
  });
  assert.equal(createB.status, 201);
  const carB = (await createB.json()).car;
  assert.notEqual(carA.slug, carB.slug);
  assert.notEqual(carA.adminKey, carB.adminKey);

  const robotsRes = await fetch(`${base}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  assert.equal(await robotsRes.text(), 'User-agent: *\nDisallow: /\n');

  const healthRes = await fetch(`${base}/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.mode, 'fleet');
  assert.equal(healthJson.runtime, 'node-sqlite');
  assert.equal(JSON.stringify(healthJson).includes(carA.slug), false);
  assert.equal(JSON.stringify(healthJson).includes('Secret Car'), false);
  assert.equal('totalCars' in healthJson, false);

  const rootRes = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(rootRes.status, 302);
  assert.equal(rootRes.headers.get('location'), '/seats');
  assert.equal(rootRes.headers.get('cache-control'), 'no-store');
  assert.equal(rootRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  const rootBody = await rootRes.text();
  assert.equal(rootBody.includes('/admin'), false);
  assert.equal(rootBody.includes(carA.slug), false);

  const adminRes = await fetch(`${base}/admin`);
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get('cache-control'), 'no-store');
  assert.equal(adminRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(adminRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(adminRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  const adminHtml = await adminRes.text();
  assert.equal(adminHtml.includes(carA.slug), false);
  assert.equal(adminHtml.includes('Secret Car Alpha'), false);
  assert.equal(adminHtml.includes('VIP group A'), false);

  const meUnauth = await (await fetch(`${base}/api/fleet/auth/me`)).json();
  assert.deepEqual(meUnauth, { authenticated: false });

  assert.equal((await fetch(`${base}/api/fleet/overview`)).status, 401);

  const filesBefore = readdirSync(join(dir, 'cars')).sort();
  for (const ghostPath of ['/c/nonexistentcar/health', '/c/nonexistentcar/api/board', '/c/admin/health', '/c/']) {
    const ghostRes = await fetch(`${base}${ghostPath}`);
    assert.equal(ghostRes.status, 404, `expected 404 for ${ghostPath}`);
    assert.equal(ghostRes.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(ghostRes.headers.get('access-control-allow-origin'), null);
  }
  const filesAfter = readdirSync(join(dir, 'cars')).sort();
  assert.deepEqual(filesAfter, filesBefore, 'probing nonexistent slugs must not create SQLite files');

  const optFleet = await fetch(`${base}/api/fleet/cars`, { method: 'OPTIONS' });
  assert.equal(optFleet.status, 204);
  assert.equal(optFleet.headers.get('access-control-allow-origin'), null);

  const optCarAdmin = await fetch(`${base}/c/${carA.slug}/api/admin/overview`, { method: 'OPTIONS' });
  assert.equal(optCarAdmin.status, 204);
  assert.equal(optCarAdmin.headers.get('access-control-allow-origin'), null);

  for (let i = 0; i < 5; i++) {
    const badLogin = await fetch(`${base}/api/fleet/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Real-IP': '198.51.100.77',
        'X-Forwarded-For': `203.0.113.${i + 10}, 198.51.100.77`,
      },
      body: JSON.stringify({ key: `wrong-${i}` }),
    });
    assert.equal(badLogin.status, 401);
  }
  const lockedLogin = await fetch(`${base}/api/fleet/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Real-IP': '198.51.100.77',
      'X-Forwarded-For': '203.0.113.250, 198.51.100.77',
    },
    body: JSON.stringify({ key: fleetKey }),
  });
  assert.equal(lockedLogin.status, 429, 'rotating forged leftmost X-Forwarded-For must not bypass Fleet login lock');
  assert.ok(Number(lockedLogin.headers.get('retry-after')) > 0);

  const goodLogin = await fetch(`${base}/api/fleet/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Real-IP': '198.51.100.88',
      'X-Forwarded-Proto': 'https',
    },
    body: JSON.stringify({ key: fleetKey }),
  });
  assert.equal(goodLogin.status, 200);
  const fleetSetCookie = goodLogin.headers.get('set-cookie');
  assert.ok(fleetSetCookie.startsWith(`${FLEET_SESSION_COOKIE_NAME}=agfs_`));
  assert.equal(cookiePath(fleetSetCookie), '/');
  assert.ok(fleetSetCookie.includes('HttpOnly'));
  assert.ok(fleetSetCookie.includes('SameSite=Lax'));
  assert.ok(fleetSetCookie.includes('Secure'));
  const fleetCookie = cookiePair(fleetSetCookie);

  const csrfCrossSite = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: fleetCookie,
      'Content-Type': 'application/json',
      'X-Requested-With': 'agy-family',
      'Sec-Fetch-Site': 'cross-site',
    },
    body: JSON.stringify({ fleetTitle: 'Hacked' }),
  });
  assert.equal(csrfCrossSite.status, 403);

  const csrfEvilOrigin = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: fleetCookie,
      'Content-Type': 'application/json',
      Origin: 'https://evil.example',
    },
    body: JSON.stringify({ fleetTitle: 'Hacked' }),
  });
  assert.equal(csrfEvilOrigin.status, 403);

  const csrfGoodOrigin = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: fleetCookie,
      'Content-Type': 'application/json',
      Origin: publicBase,
    },
    body: JSON.stringify({ fleetTitle: 'SOP Fleet Control' }),
  });
  assert.equal(csrfGoodOrigin.status, 200);
  assert.equal((await csrfGoodOrigin.json()).settings.fleetTitle, 'SOP Fleet Control');

  const unauthBoardA = await fetch(`${base}/c/${carA.slug}/api/board`);
  assert.equal(unauthBoardA.status, 401);
  assert.equal((await unauthBoardA.json()).authMode, 'cli-only');

  const wrongCarKey = await fetch(`${base}/c/${carA.slug}/api/admin/overview`, {
    headers: { 'X-Admin-Key': carB.adminKey },
  });
  assert.equal(wrongCarKey.status, 401);

  const rightCarKey = await fetch(`${base}/c/${carA.slug}/api/admin/overview`, {
    headers: { 'X-Admin-Key': carA.adminKey },
  });
  assert.equal(rightCarKey.status, 200);

  const upgradeBlocked = await fetch(`${base}/c/${carA.slug}/api/admin/upgrade`, {
    method: 'POST',
    headers: { 'X-Admin-Key': carA.adminKey },
  });
  assert.equal(upgradeBlocked.status, 403);
  assert.match((await upgradeBlocked.json()).error, /server level/i);

  const releaseCheck = await fetch(`${base}/c/${carA.slug}/api/release/latest`, {
    headers: { 'X-Admin-Key': carA.adminKey },
  });
  assert.equal(releaseCheck.status, 200);
  assert.equal((await releaseCheck.json()).deployHookConfigured, false);

  const openRes = await fetch(`${base}/api/fleet/cars/${carA.slug}/open`, {
    method: 'POST',
    headers: { Cookie: fleetCookie, 'X-Requested-With': 'agy-family', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(openRes.status, 200);
  const openJson = await openRes.json();
  assert.ok(openJson.enterUrl.startsWith(`${publicBase}/c/${carA.slug}/auth/enter?t=`));

  const enterPath = new URL(openJson.enterUrl).pathname + new URL(openJson.enterUrl).search;
  const enterRes = await fetch(`${base}${enterPath}`, {
    method: 'GET',
    redirect: 'manual',
    headers: { 'X-Forwarded-Proto': 'https' },
  });
  assert.equal(enterRes.status, 302);
  assert.equal(enterRes.headers.get('location'), `/c/${carA.slug}/`);
  const carASetCookie = enterRes.headers.get('set-cookie');
  assert.ok(carASetCookie.startsWith('agf_session=ags_'));
  assert.equal(cookiePath(carASetCookie), `/c/${carA.slug}`);
  assert.ok(carASetCookie.includes('HttpOnly'));
  assert.ok(carASetCookie.includes('SameSite=Lax'));
  assert.ok(carASetCookie.includes('Secure'));
  const carACookie = cookiePair(carASetCookie);

  const carAWithBothCookies = await fetch(`${base}/c/${carA.slug}/api/admin/overview`, {
    headers: { Cookie: `${fleetCookie}; ${carACookie}` },
  });
  assert.equal(carAWithBothCookies.status, 200);

  const carBWithCarACookie = await fetch(`${base}/c/${carB.slug}/api/board`, {
    headers: { Cookie: `${fleetCookie}; ${carACookie}` },
  });
  assert.equal(carBWithCarACookie.status, 401);

  const carACsrfBad = await fetch(`${base}/c/${carA.slug}/api/admin/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: carACookie,
      Origin: 'https://evil.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ boardTitle: 'Hijacked' }),
  });
  assert.equal(carACsrfBad.status, 403);

  const carACsrfGood = await fetch(`${base}/c/${carA.slug}/api/admin/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: carACookie,
      Origin: publicBase,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ warnPct: 75 }),
  });
  assert.equal(carACsrfGood.status, 200);

  const carALogout = await fetch(`${base}/c/${carA.slug}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: carACookie, Origin: publicBase },
  });
  assert.equal(carALogout.status, 200);
  const carAClearCookie = carALogout.headers.get('set-cookie');
  assert.equal(cookiePath(carAClearCookie), `/c/${carA.slug}`);
  assert.ok(carAClearCookie.includes('Max-Age=0'));

  const fleetLogout = await fetch(`${base}/api/fleet/auth/logout`, {
    method: 'POST',
    headers: { Cookie: fleetCookie, 'X-Requested-With': 'agy-family' },
  });
  assert.equal(fleetLogout.status, 200);
  assert.equal(cookiePath(fleetLogout.headers.get('set-cookie')), '/');
  assert.ok(fleetLogout.headers.get('set-cookie').includes('Max-Age=0'));
  assert.equal((await fetch(`${base}/api/fleet/overview`, { headers: { Cookie: fleetCookie } })).status, 401);
});

test('official client helpers across multiple cars with zero redirects + live Fleet overview summary KPIs', async (t) => {
  const dir = makeTempDir(t);
  const now = Date.UTC(2026, 11, 29, 14, 0, 0);
  const fleetKey = 'flt_helpers_key';

  const inst = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    publicBaseUrl: '',
    disableBackgroundJobs: true,
    nowFn: () => now,
  });
  t.after(() => inst.close());

  const base = `http://127.0.0.1:${inst.port}`;
  const fleetHeaders = { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' };

  const carA = (
    await (
      await fetch(`${base}/api/fleet/cars`, {
        method: 'POST',
        headers: fleetHeaders,
        body: JSON.stringify({ title: 'Car Alpha' }),
      })
    ).json()
  ).car;
  const carB = (
    await (
      await fetch(`${base}/api/fleet/cars`, {
        method: 'POST',
        headers: fleetHeaders,
        body: JSON.stringify({ title: 'Car Beta' }),
      })
    ).json()
  ).car;

  const urlA = `${base}/c/${carA.slug}`;
  const urlB = `${base}/c/${carB.slug}`;

  assert.equal((await fetch(`${urlA}/health`, { redirect: 'error' })).status, 200);
  assert.equal((await fetch(`${urlB}/health`, { redirect: 'error' })).status, 200);

  const alice = await (
    await fetch(`${urlA}/api/admin/members`, {
      method: 'POST',
      headers: { 'X-Admin-Key': carA.adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice', role: 'manager' }),
      redirect: 'error',
    })
  ).json();
  assert.equal(decodeInviteInput(alice.inviteUri).url, urlA);

  const bob = await (
    await fetch(`${urlB}/api/admin/members`, {
      method: 'POST',
      headers: { 'X-Admin-Key': carB.adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', role: 'manager' }),
      redirect: 'error',
    })
  ).json();
  assert.equal(decodeInviteInput(bob.inviteUri).url, urlB);

  const idA = await fetchMemberIdentity({ url: urlA, token: alice.token, deviceId: 'dev_a1' });
  assert.equal(idA.memberName, 'Alice');
  const idB = await fetchMemberIdentity({ url: urlB, token: bob.token, deviceId: 'dev_b1' });
  assert.equal(idB.memberName, 'Bob');

  const resetIso = new Date(now + 5 * 86_400_000).toISOString();
  const syncA = await pushSyncPayload({
    url: urlA,
    token: alice.token,
    payload: {
      deviceId: 'dev_a1',
      client: { kind: 'cli', version: SERVER_VERSION },
      buckets: [
        {
          hourMs: Date.UTC(2026, 11, 29, 13, 0, 0),
          source: 'cli',
          model: 'Gemini 4 Neon',
          inputTokens: 120_000,
          outputTokens: 20_000,
          cacheReadTokens: 0,
          steps: 5,
        },
      ],
      subscriptionQuota: {
        planTier: 'Google AI Ultra',
        observedAt: now,
        buckets: {
          'gemini-weekly': { remainingFraction: 0.15, resetTime: resetIso },
          '3p-weekly': { remainingFraction: 0.8, resetTime: resetIso },
        },
      },
    },
  });
  assert.equal(syncA.ok, true);

  const syncB = await pushSyncPayload({
    url: urlB,
    token: bob.token,
    payload: {
      deviceId: 'dev_b1',
      client: { kind: 'cli', version: SERVER_VERSION },
      buckets: [
        {
          hourMs: Date.UTC(2026, 11, 29, 13, 0, 0),
          source: 'cli',
          model: 'Claude Sonnet 4.6',
          inputTokens: 80_000,
          outputTokens: 10_000,
          cacheReadTokens: 0,
          steps: 3,
        },
      ],
      subscriptionQuota: {
        planTier: 'Google AI Pro',
        observedAt: now,
        buckets: {
          'gemini-weekly': { remainingFraction: 0.9, resetTime: resetIso },
          '3p-weekly': { remainingFraction: 0.75, resetTime: resetIso },
        },
      },
    },
  });
  assert.equal(syncB.ok, true);

  const lockB = await fetch(`${urlB}/api/admin/members/${bob.member.id}`, {
    method: 'PATCH',
    headers: { 'X-Admin-Key': carB.adminKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ lockMode: 'locked', lockReason: 'Audit hold' }),
  });
  assert.equal(lockB.status, 200);

  const sumA = await fetchBoardSummary({ url: urlA, token: alice.token, period: 'today' });
  assert.equal(sumA.members.length, 1);
  assert.equal(sumA.members[0].name, 'Alice');

  const sumB = await fetchBoardSummary({ url: urlB, token: bob.token, period: 'today' });
  assert.equal(sumB.members.length, 1);
  assert.equal(sumB.members[0].name, 'Bob');

  const ticketA = await requestWebLoginTicket({ url: urlA, token: alice.token });
  assert.ok(ticketA.enterUrl.startsWith(`${urlA}/auth/enter?t=`));
  const ticketB = await requestWebLoginTicket({ url: urlB, adminKey: carB.adminKey });
  assert.ok(ticketB.enterUrl.startsWith(`${urlB}/auth/enter?t=`));

  const overview = await (
    await fetch(`${base}/api/fleet/overview`, { headers: { 'X-Fleet-Admin-Key': fleetKey } })
  ).json();
  assert.equal(overview.kpis.totalCars, 2);
  assert.equal(overview.kpis.activeCars, 2);
  assert.equal(overview.kpis.totalSeatsUsed, 2);
  assert.equal(overview.kpis.totalSeatsCapacity, 12);
  assert.equal(overview.kpis.lowQuotaCars, 1);
  assert.equal(overview.kpis.alertCars, 1);
  assert.equal(JSON.stringify(overview).includes(carA.adminKey), false);
  assert.equal(JSON.stringify(overview).includes(carB.adminKey), false);

  const rowA = overview.cars.find((c) => c.slug === carA.slug);
  const rowB = overview.cars.find((c) => c.slug === carB.slug);
  assert.equal(rowA.summary.activeMemberCount, 1);
  assert.equal(rowA.summary.geminiWeeklyPct, 15);
  assert.equal(rowA.summary.thirdPartyWeeklyPct, 80);
  assert.equal(rowA.summary.planTier, 'Google AI Ultra');
  assert.equal(rowB.summary.lockedMemberCount, 1);
  assert.equal(rowB.summary.geminiWeeklyPct, 90);
  assert.equal(rowB.summary.planTier, 'Google AI Pro');
});

test('25-car batch creation, LRU pool eviction (maxOpen: 5), webhook propagation, edit/rotate/disable/delete, and shared pricing maintenance', async (t) => {
  const dir = makeTempDir(t);
  const now = Date.UTC(2026, 11, 29, 16, 0, 0);
  const fleetKey = 'flt_batch_key';

  let pricingFetchCalls = 0;
  const mockFetch = async (url) => {
    if (String(url).includes('models.dev')) {
      pricingFetchCalls += 1;
      return new Response(
        JSON.stringify({
          google: {
            models: {
              'gemini-4-neon': { name: 'Gemini 4 Neon', cost: { input: 3, output: 15, cache_read: 0.15 } },
              'gemini-4-carbon': { name: 'Gemini 4 Carbon', cost: { input: 4, output: 20, cache_read: 0.2 } },
              'gemini-3-flash': { name: 'Gemini 3 Flash', cost: { input: 0.5, output: 3, cache_read: 0.05 } },
              'gemini-2-5-pro': { name: 'Gemini 2.5 Pro', cost: { input: 1.25, output: 10, cache_read: 0.125 } },
              'gemini-2-5-flash': { name: 'Gemini 2.5 Flash', cost: { input: 0.3, output: 2.5, cache_read: 0.03 } },
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const inst = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    publicBaseUrl: 'https://gemini.sop.design',
    maxOpenCars: 5,
    cacheSizeKb: 4096,
    disableBackgroundJobs: true,
    nowFn: () => now,
    fetchFn: mockFetch,
  });
  t.after(() => inst.close());

  const base = `http://127.0.0.1:${inst.port}`;
  const headers = { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' };

  const batchRes = await fetch(`${base}/api/fleet/cars`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      batch: true,
      count: 25,
      titlePrefix: 'SOP 车队 #',
      startIndex: 1,
      note: 'Batch wave 1',
    }),
  });
  assert.equal(batchRes.status, 201);
  const batchJson = await batchRes.json();
  assert.equal(batchJson.count, 25);
  assert.equal(batchJson.cars.length, 25);
  assert.equal(batchJson.cars[0].title, 'SOP 车队 #1');
  assert.equal(batchJson.cars[24].title, 'SOP 车队 #25');
  assert.equal(new Set(batchJson.cars.map((c) => c.slug)).size, 25);
  assert.equal(new Set(batchJson.cars.map((c) => c.adminKey)).size, 25);
  assert.ok(inst.pool.size() <= 5, `expected LRU pool size <= 5 after 25-car batch, got ${inst.pool.size()}`);

  const tooBig = await fetch(`${base}/api/fleet/cars`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ count: 51, titlePrefix: 'Overflow #' }),
  });
  assert.equal(tooBig.status, 400);

  const ovRes = await fetch(`${base}/api/fleet/overview`, { headers });
  assert.equal(ovRes.status, 200);
  const ov = await ovRes.json();
  assert.equal(ov.cars.length, 25);
  assert.equal(ov.kpis.totalSeatsCapacity, 25 * 6);
  assert.ok(inst.pool.size() <= 5, `expected LRU pool size <= 5 after 25-car overview, got ${inst.pool.size()}`);

  const badWebhook = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ defaultWebhookUrl: 'http://127.0.0.1:9000/hook' }),
  });
  assert.equal(badWebhook.status, 400);

  const goodWebhookUrl = 'https://open.feishu.cn/open-apis/bot/v2/hook/fleet-global-123';
  const applyRes = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ defaultWebhookUrl: goodWebhookUrl, applyWebhookToAll: true }),
  });
  assert.equal(applyRes.status, 200);
  const applyJson = await applyRes.json();
  assert.equal(applyJson.appliedWebhookCars, 25);
  assert.ok(inst.pool.size() <= 5);

  const ovAfterHook = await (await fetch(`${base}/api/fleet/overview`, { headers })).json();
  assert.equal(
    ovAfterHook.cars.every((c) => c.summary.webhookConfigured === true),
    true,
    'every active car should report webhookConfigured=true after applyWebhookToAll',
  );

  const target = batchJson.cars[0];
  const oldKey = target.adminKey;
  const patchRes = await fetch(`${base}/api/fleet/cars/${target.slug}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      title: 'SOP 车队 #1 (Renamed)',
      accessMode: 'public',
      viewKey: 'view-pass-01',
      rotateAdminKey: true,
    }),
  });
  assert.equal(patchRes.status, 200);
  const patchJson = await patchRes.json();
  assert.equal(patchJson.rotatedAdminKey, true);
  assert.ok(patchJson.adminKey && patchJson.adminKey !== oldKey);

  assert.equal(
    (await fetch(`${base}/c/${target.slug}/api/admin/overview`, { headers: { 'X-Admin-Key': oldKey } })).status,
    401,
  );
  assert.equal(
    (await fetch(`${base}/c/${target.slug}/api/admin/overview`, { headers: { 'X-Admin-Key': patchJson.adminKey } })).status,
    200,
  );
  assert.equal((await fetch(`${base}/c/${target.slug}/api/board`)).status, 401);
  const boardWithViewKey = await fetch(`${base}/c/${target.slug}/api/board`, {
    headers: { 'X-View-Key': 'view-pass-01' },
  });
  assert.equal(boardWithViewKey.status, 200);
  assert.equal((await boardWithViewKey.json()).boardTitle, 'SOP 车队 #1 (Renamed)');

  const creds = await (
    await fetch(`${base}/api/fleet/cars/${target.slug}/credentials`, { headers })
  ).json();
  assert.equal(creds.adminKey, patchJson.adminKey);
  assert.equal(creds.viewKey, 'view-pass-01');

  const disRes = await fetch(`${base}/api/fleet/cars/${target.slug}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status: 'disabled' }),
  });
  assert.equal(disRes.status, 200);
  assert.equal((await fetch(`${base}/c/${target.slug}/health`)).status, 404);
  assert.equal(
    (await fetch(`${base}/api/fleet/cars/${target.slug}/open`, { method: 'POST', headers, body: '{}' })).status,
    409,
  );

  const delBad = await fetch(`${base}/api/fleet/cars/${target.slug}`, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ confirmSlug: 'wrong-slug' }),
  });
  assert.equal(delBad.status, 400);

  const targetDbPath = join(dir, 'cars', `${target.slug}.db`);
  assert.equal(existsSync(targetDbPath), true);

  const delOk = await fetch(`${base}/api/fleet/cars/${target.slug}`, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ confirmSlug: target.slug, purgeData: true }),
  });
  assert.equal(delOk.status, 200);
  assert.equal(existsSync(targetDbPath), false);
  assert.equal(existsSync(`${targetDbPath}-wal`), false);
  assert.equal(existsSync(`${targetDbPath}-shm`), false);

  const activeCars = await inst.registry.listCars({ includeDisabled: false });
  assert.equal(activeCars.length, 24);
  const maintRes = await inst.pool.runMaintenance(activeCars, {}, { now, fetchFn: mockFetch, staggerMs: 0 });
  assert.equal(maintRes.processed, 24);
  assert.equal(maintRes.pricingSynced, true);
  assert.equal(pricingFetchCalls, 1, 'shared pricing sync must hit upstream at most once across the Fleet');
  assert.ok(inst.pool.size() <= 5);
});

test('graceful shutdown checkpoints WAL files and preserves data cleanly across restart', async (t) => {
  const dir = makeTempDir(t);
  const fleetKey = 'flt_wal_restart_key';
  const now = Date.UTC(2026, 11, 29, 18, 0, 0);

  const inst1 = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    disableBackgroundJobs: true,
    nowFn: () => now,
  });

  const base1 = `http://127.0.0.1:${inst1.port}`;
  const car1 = (
    await (
      await fetch(`${base1}/api/fleet/cars`, {
        method: 'POST',
        headers: { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'persist-car-01', title: 'Persist Car 01' }),
      })
    ).json()
  ).car;

  const member = await (
    await fetch(`${base1}/c/${car1.slug}/api/admin/members`, {
      method: 'POST',
      headers: { 'X-Admin-Key': car1.adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'PersistentAlice' }),
    })
  ).json();
  assert.ok(member.token);

  await pushSyncPayload({
    url: `${base1}/c/${car1.slug}`,
    token: member.token,
    payload: {
      deviceId: 'dev_persist',
      buckets: [
        {
          hourMs: Date.UTC(2026, 11, 29, 17, 0, 0),
          source: 'cli',
          model: 'Gemini 4 Neon',
          inputTokens: 250_000,
          outputTokens: 50_000,
          cacheReadTokens: 0,
          steps: 9,
        },
      ],
    },
  });

  await inst1.close();
  assert.equal(inst1.pool.size(), 0);

  for (const dbFile of [join(dir, 'fleet.db'), join(dir, 'cars', `${car1.slug}.db`)]) {
    assert.equal(existsSync(dbFile), true);
    const walPath = `${dbFile}-wal`;
    if (existsSync(walPath)) {
      assert.equal(statSync(walPath).size, 0, `expected ${walPath} to be truncated to 0 bytes after close()`);
    }
  }

  const inst2 = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    disableBackgroundJobs: true,
    nowFn: () => now,
  });
  t.after(() => inst2.close());

  const base2 = `http://127.0.0.1:${inst2.port}`;
  const ov2 = await (
    await fetch(`${base2}/api/fleet/overview`, { headers: { 'X-Fleet-Admin-Key': fleetKey } })
  ).json();
  assert.equal(ov2.cars.length, 1);
  assert.equal(ov2.cars[0].slug, 'persist-car-01');
  assert.equal(ov2.cars[0].summary.activeMemberCount, 1);

  const board2 = await fetchBoardSummary({
    url: `${base2}/c/${car1.slug}`,
    token: member.token,
    period: 'today',
  });
  assert.equal(board2.members.length, 1);
  assert.equal(board2.members[0].name, 'PersistentAlice');
  assert.equal(board2.members[0].steps, 9);
});

test('Fleet Control Console HTML renders cleanly and its inline script compiles via vm.Script', () => {
  const html = renderFleetHtml({ serverVersion: SERVER_VERSION });
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('id="login-gate"'));
  assert.ok(html.includes('id="fleet-app"'));
  assert.ok(html.includes('noindex, nofollow'));

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'expected inline <script> block in Fleet UI HTML');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1]), 'Fleet UI inline JS must compile cleanly');
  assert.ok(scriptMatch[1].includes("'X-Requested-With': 'agy-family'"));
  assert.ok(scriptMatch[1].includes('function escHtml'));
  assert.equal(scriptMatch[1].includes('window.confirm'), false, 'Fleet UI should avoid browser confirm() dialogs');
});

test('unpatched official agy-family CLI works end-to-end against two Fleet cars and FLEET_MODE=1 process handles SIGTERM cleanly', async (t) => {
  const dir = makeTempDir(t, 'agf-fleet-cli-');
  const fakeHome = join(dir, 'home');
  const dataDir = join(dir, 'data');
  const serverEntry = resolve(fileURLToPath(new URL('../packages/server-node/src/server.mjs', import.meta.url)));
  const cliBin = resolve(fileURLToPath(new URL('../packages/cli/bin/agy-family.mjs', import.meta.url)));
  const fleetKey = 'flt_e2e_process_key';

  const child = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      FLEET_MODE: '1',
      HOST: '127.0.0.1',
      PORT: '0',
      FLEET_DATA_DIR: dataDir,
      AGY_FLEET_ADMIN_KEY: fleetKey,
      DISABLE_UPDATE_CHECK: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdoutBuf = '';
  let stderrBuf = '';
  child.stdout.on('data', (c) => {
    stdoutBuf += c.toString('utf8');
  });
  child.stderr.on('data', (c) => {
    stderrBuf += c.toString('utf8');
  });
  t.after(() => {
    if (child.exitCode === null && !child.killed) {
      child.kill('SIGKILL');
    }
  });

  const port = await new Promise((resolvePort, rejectPort) => {
    const timeout = setTimeout(() => {
      rejectPort(new Error(`Fleet process timed out starting. stdout=${stdoutBuf} stderr=${stderrBuf}`));
    }, 10_000);
    const onData = () => {
      const m = stdoutBuf.match(/listening on http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timeout);
        child.stdout.off('data', onData);
        child.off('exit', onExit);
        resolvePort(Number(m[1]));
      }
    };
    const onExit = (code) => {
      clearTimeout(timeout);
      rejectPort(new Error(`Fleet process exited early (${code}). stderr=${stderrBuf}`));
    };
    child.stdout.on('data', onData);
    child.once('exit', onExit);
    onData();
  });

  const base = `http://127.0.0.1:${port}`;
  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'fleet');

  const mkCar = async (title) =>
    (
      await (
        await fetch(`${base}/api/fleet/cars`, {
          method: 'POST',
          headers: { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title }),
        })
      ).json()
    ).car;

  const carA = await mkCar('CLI Car A');
  const carB = await mkCar('CLI Car B');

  if (process.platform !== 'win32') {
    assert.equal(statSync(join(dataDir, 'fleet.db')).mode & 0o777, 0o600);
    assert.equal(statSync(join(dataDir, 'cars', `${carA.slug}.db`)).mode & 0o777, 0o600);
  }

  const runCli = async (args) => {
    const { stdout, stderr } = await execFileAsync(process.execPath, [cliBin, ...args], {
      env: { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome },
      encoding: 'utf8',
      timeout: 15_000,
    });
    return { stdout, stderr };
  };

  await runCli(['host', 'link', '--url', `${base}/c/${carA.slug}`, '--admin-key', carA.adminKey, '--name', 'car-a']);
  await runCli(['host', 'link', '--url', `${base}/c/${carB.slug}`, '--admin-key', carB.adminKey, '--name', 'car-b']);

  const invA = await runCli(['invite', 'AliceA', '--group', 'car-a', '--email', 'alice.a@gmail.com']);
  const uriA = invA.stdout.match(/agyfam:\/\/join\?d=[A-Za-z0-9_-]+/)?.[0];
  assert.ok(uriA, `expected invite URI for car-a, got: ${invA.stdout}`);
  assert.equal(decodeInviteInput(uriA).url, `${base}/c/${carA.slug}`);
  await runCli(['join', uriA, '--no-hook']);

  const invB = await runCli(['invite', 'BobB', '--group', 'car-b', '--email', 'bob.b@gmail.com']);
  const uriB = invB.stdout.match(/agyfam:\/\/join\?d=[A-Za-z0-9_-]+/)?.[0];
  assert.ok(uriB, `expected invite URI for car-b, got: ${invB.stdout}`);
  assert.equal(decodeInviteInput(uriB).url, `${base}/c/${carB.slug}`);
  await runCli(['join', uriB, '--no-hook']);

  const lsOut = await runCli(['ls']);
  assert.ok(lsOut.stdout.includes(`/c/${carA.slug}`));
  assert.ok(lsOut.stdout.includes(`/c/${carB.slug}`));

  const openOut = await runCli(['open', '--link']);
  assert.match(openOut.stdout, new RegExp(`/c/(?:${carA.slug}|${carB.slug})/auth/enter\\?t=agt_`));

  const backupPath = join(dir, 'car-a-backup.sqlite');
  await runCli(['backup', '--group', 'car-a', '--out', backupPath]);
  assert.equal(existsSync(backupPath), true);

  const exitCode = await new Promise((resolveExit, rejectExit) => {
    const timer = setTimeout(() => rejectExit(new Error('Fleet process did not exit on SIGTERM')), 8_000);
    child.once('exit', (code) => {
      clearTimeout(timer);
      resolveExit(code);
    });
    child.kill('SIGTERM');
  });
  assert.equal(exitCode, 0, `expected exit code 0 on SIGTERM, got ${exitCode}. stderr=${stderrBuf}`);
});
