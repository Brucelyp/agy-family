import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

import { SERVER_VERSION } from '../packages/server-core/src/http-utils.mjs';
import { createSqliteAdapter } from '../packages/server-node/src/db-sqlite.mjs';
import { SEATS_SESSION_COOKIE_NAME } from '../packages/server-node/src/fleet/app.mjs';
import { resolveGuidePdfPath, selectLobbyTiers } from '../packages/server-node/src/fleet/lobby.mjs';
import { createFleetRegistry, SEATS_SESSION_TOKEN_RE } from '../packages/server-node/src/fleet/registry.mjs';
import { renderSeatsHtml } from '../packages/server-node/src/fleet/seats-ui.mjs';
import { renderFleetHtml } from '../packages/server-node/src/fleet/ui.mjs';
import { startFleetServer } from '../packages/server-node/src/server.mjs';

function makeTempDir(t, prefix = 'agf-seats-test-') {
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

const EXPECTED_TIER_KEYS = [
  'availableSeats',
  'label',
  'occupiedSeats',
  'price',
  'status',
  'tier',
  'tierName',
  'totalSeats',
];

test('selectLobbyTiers picks at most 1 nearly-full car per tier, rolls over full cars, shows full fallback, and leaks zero private metadata', () => {
  const cars = [
    {
      id: 'car_2_empty',
      slug: 'secret-slug-2a',
      title: 'Private 2P Car A',
      adminKey: 'adm_secret_1',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 2,
      lobbyLabel: '美区 Ultra A',
      lobbyPrice: '¥120/月',
      createdAt: 1000,
      updatedAt: 1000,
      summary: { activeRiderCount: 0, activeMemberCount: 1 },
    },
    {
      id: 'car_2_almost',
      slug: 'secret-slug-2b',
      title: 'Private 2P Car B',
      adminKey: 'adm_secret_2',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 2,
      lobbyLabel: '美区 Ultra B',
      lobbyPrice: '¥125/月',
      createdAt: 2000,
      updatedAt: 2000,
      summary: { activeRiderCount: 1, activeMemberCount: 2 },
    },
    {
      id: 'car_2_full',
      slug: 'secret-slug-2c',
      title: 'Private 2P Car C',
      adminKey: 'adm_secret_3',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 2,
      lobbyLabel: '美区 Ultra C',
      lobbyPrice: '¥110/月',
      createdAt: 500,
      updatedAt: 3000,
      summary: { activeRiderCount: 2, activeMemberCount: 3 },
    },
    {
      id: 'car_4_early',
      slug: 'secret-slug-4a',
      title: 'Private 4P Car Early',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 4,
      lobbyLabel: '美区 Pro 早车',
      lobbyPrice: '¥68/月',
      createdAt: 1000,
      updatedAt: 1000,
      summary: { activeRiderCount: 2 },
    },
    {
      id: 'car_4_late',
      slug: 'secret-slug-4b',
      title: 'Private 4P Car Late',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 4,
      lobbyLabel: '美区 Pro 晚车',
      lobbyPrice: '¥70/月',
      createdAt: 2000,
      updatedAt: 2000,
      summary: { activeRiderCount: 2 },
    },
    {
      id: 'car_3_full_old',
      slug: 'secret-slug-3a',
      title: 'Private 3P Full Old',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 3,
      lobbyLabel: '旧标签',
      lobbyPrice: '¥88/月',
      createdAt: 1000,
      updatedAt: 1000,
      summary: { activeRiderCount: 3 },
    },
    {
      id: 'car_3_full_new',
      slug: 'secret-slug-3b',
      title: 'Private 3P Full New',
      status: 'active',
      lobbyEnabled: true,
      lobbyTier: 3,
      lobbyLabel: '美区 Ultra 3人',
      lobbyPrice: '¥95/月',
      createdAt: 1500,
      updatedAt: 5000,
      summary: { activeRiderCount: 4 },
    },
    {
      id: 'car_5_unlisted',
      slug: 'secret-slug-5a',
      title: 'Unlisted 5P',
      status: 'active',
      lobbyEnabled: false,
      lobbyTier: 5,
      lobbyLabel: '不应展示',
      createdAt: 1000,
      updatedAt: 1000,
      summary: { activeRiderCount: 4 },
    },
    {
      id: 'car_5_disabled',
      slug: 'secret-slug-5b',
      title: 'Disabled 5P',
      status: 'disabled',
      lobbyEnabled: true,
      lobbyTier: 5,
      lobbyLabel: '已停用不应展示',
      createdAt: 1000,
      updatedAt: 1000,
      summary: { activeRiderCount: 4 },
    },
  ];

  const tiers = selectLobbyTiers(cars);
  assert.equal(tiers.length, 3, 'should emit exactly one card per active lobby-enabled tier (2, 3, 4)');
  assert.deepEqual(
    tiers.map((c) => c.tier),
    [2, 3, 4],
    'tiers must be sorted ascending',
  );

  assert.deepEqual(tiers[0], {
    tier: 2,
    tierName: '2人车',
    label: '美区 Ultra B',
    price: '¥125/月',
    totalSeats: 2,
    occupiedSeats: 1,
    availableSeats: 1,
    status: 'open',
  });

  assert.deepEqual(tiers[1], {
    tier: 3,
    tierName: '3人车',
    label: '美区 Ultra 3人',
    price: '¥95/月',
    totalSeats: 3,
    occupiedSeats: 3,
    availableSeats: 0,
    status: 'full',
  });

  assert.deepEqual(tiers[2], {
    tier: 4,
    tierName: '4人车',
    label: '美区 Pro 早车',
    price: '¥68/月',
    totalSeats: 4,
    occupiedSeats: 2,
    availableSeats: 2,
    status: 'open',
  });

  const serialized = JSON.stringify(tiers);
  for (const card of tiers) {
    assert.deepEqual(Object.keys(card).sort(), EXPECTED_TIER_KEYS);
  }
  for (const secret of ['secret-slug', 'Private ', 'adm_secret', 'car_2_', 'totalCarCount', 'availableCarCount']) {
    assert.equal(serialized.includes(secret), false, `lobby payload must never leak ${secret}`);
  }
});

test('resolveGuidePdfPath follows explicit -> fleetDataDir -> bundled priority', (t) => {
  const dir = makeTempDir(t, 'agf-guide-pdf-');
  const bundled = resolveGuidePdfPath({ fleetDataDir: ':memory:', guidePdfPath: '' });
  assert.ok(bundled.endsWith('onboarding-guide.pdf'), `expected bundled PDF, got ${bundled}`);

  const dataPdf = join(dir, 'onboarding-guide.pdf');
  writeFileSync(dataPdf, Buffer.from('%PDF-1.4\n%data\n'));
  assert.equal(resolveGuidePdfPath({ fleetDataDir: dir, guidePdfPath: '' }), dataPdf);

  const explicitPdf = join(dir, 'custom-guide.pdf');
  writeFileSync(explicitPdf, Buffer.from('%PDF-1.4\n%explicit\n'));
  assert.equal(resolveGuidePdfPath({ fleetDataDir: dir, guidePdfPath: explicitPdf }), explicitPdf);
  assert.equal(resolveGuidePdfPath({ fleetDataDir: dir, guidePdfPath: join(dir, 'missing.pdf') }), dataPdf);
});

test('idempotent additive migration upgrades pre-lobby fleet.db without losing existing cars', async (t) => {
  const dir = makeTempDir(t, 'agf-migrate-');
  const dbPath = join(dir, 'fleet.db');

  const legacyDb = createSqliteAdapter(dbPath);
  await legacyDb.batch([
    {
      sql: `CREATE TABLE cars (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        admin_key TEXT NOT NULL,
        view_key TEXT NOT NULL DEFAULT '',
        access_mode TEXT NOT NULL DEFAULT 'cli-only',
        status TEXT NOT NULL DEFAULT 'active',
        note TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      params: [],
    },
    {
      sql: `INSERT INTO cars (id, slug, title, admin_key, view_key, access_mode, status, note, created_at, updated_at)
            VALUES ('car_legacy_01', 'legacy-car-01', 'Production Car 01', 'adm_legacy_key_01', '', 'cli-only', 'active', 'keep me', 1700000000000, 1700000000000)`,
      params: [],
    },
  ]);
  legacyDb.close();

  const reg1 = createFleetRegistry({ fleetDataDir: dir });
  await reg1.init();
  const cars1 = await reg1.listCars();
  assert.equal(cars1.length, 1);
  assert.equal(cars1[0].slug, 'legacy-car-01');
  assert.equal(cars1[0].title, 'Production Car 01');
  assert.equal(cars1[0].adminKey, 'adm_legacy_key_01');
  assert.equal(cars1[0].note, 'keep me');
  assert.equal(cars1[0].lobbyEnabled, false);
  assert.equal(cars1[0].lobbyTier, 4);
  assert.equal(cars1[0].lobbyLabel, '');
  assert.equal(cars1[0].lobbyPrice, '');

  const updated = await reg1.updateCar('legacy-car-01', {
    lobbyEnabled: true,
    lobbyTier: 3,
    lobbyLabel: '美区 Ultra',
    lobbyPrice: '¥99/月',
  });
  assert.equal(updated.car.lobbyEnabled, true);
  assert.equal(updated.car.lobbyTier, 3);
  assert.equal(updated.car.lobbyLabel, '美区 Ultra');
  assert.equal(updated.car.lobbyPrice, '¥99/月');
  reg1.close();

  const reg2 = createFleetRegistry({ fleetDataDir: dir });
  await reg2.init();
  const car2 = await reg2.getCarBySlug('legacy-car-01');
  assert.equal(car2.lobbyEnabled, true);
  assert.equal(car2.lobbyTier, 3);
  assert.equal(car2.lobbyLabel, '美区 Ultra');
  assert.equal(car2.lobbyPrice, '¥99/月');
  reg2.close();
});

test('Seats lobby end-to-end: fail-closed gate, passcode auth, PDF stream, manager exclusion, rollover, kick-reopen, and passcode rotation', async (t) => {
  const dir = makeTempDir(t, 'agf-seats-e2e-');
  let now = Date.UTC(2026, 11, 30, 3, 0, 0);
  const fleetKey = 'flt_seats_master_key';
  const publicBase = 'https://seats.example.com';

  const inst = await startFleetServer({
    port: 0,
    host: '127.0.0.1',
    fleetDataDir: dir,
    fleetAdminKey: fleetKey,
    publicBaseUrl: publicBase,
    trustProxy: '1',
    disableBackgroundJobs: true,
    nowFn: () => now,
  });
  t.after(() => inst.close());

  const base = `http://127.0.0.1:${inst.port}`;
  const adminHeaders = { 'X-Fleet-Admin-Key': fleetKey, 'Content-Type': 'application/json' };

  const carA = (
    await (
      await fetch(`${base}/api/fleet/cars`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'Secret Two-Seat A',
          lobbyEnabled: true,
          lobbyTier: 2,
          lobbyLabel: '美区 Ultra A',
          lobbyPrice: '¥128/月',
        }),
      })
    ).json()
  ).car;
  now += 1000;
  const carB = (
    await (
      await fetch(`${base}/api/fleet/cars`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'Secret Two-Seat B',
          lobbyEnabled: true,
          lobbyTier: 2,
          lobbyLabel: '美区 Ultra B',
          lobbyPrice: '¥128/月',
        }),
      })
    ).json()
  ).car;
  now += 1000;
  const carUnlisted = (
    await (
      await fetch(`${base}/api/fleet/cars`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          title: 'Unlisted Private Car',
          lobbyEnabled: false,
          lobbyTier: 5,
          lobbyLabel: 'Private Five',
        }),
      })
    ).json()
  ).car;
  assert.equal(carA.lobbyEnabled, true);
  assert.equal(carA.lobbyTier, 2);
  assert.equal(carUnlisted.lobbyEnabled, false);

  const batchLobbyRes = await fetch(`${base}/api/fleet/cars`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({
      batch: true,
      count: 2,
      titlePrefix: 'Batch 4P #',
      startIndex: 1,
      lobbyEnabled: true,
      lobbyTier: 4,
      lobbyLabel: '美区 Pro',
      lobbyPrice: '¥68/月',
    }),
  });
  assert.equal(batchLobbyRes.status, 201);
  const batchLobby = await batchLobbyRes.json();
  assert.equal(batchLobby.cars.length, 2);
  assert.equal(batchLobby.cars.every((c) => c.lobbyEnabled === true && c.lobbyTier === 4 && c.lobbyLabel === '美区 Pro' && c.lobbyPrice === '¥68/月'), true);
  for (const c of batchLobby.cars) {
    await fetch(`${base}/api/fleet/cars/${c.slug}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ lobbyEnabled: false }),
    });
  }

  const rootGet = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(rootGet.status, 302);
  assert.equal(rootGet.headers.get('location'), '/seats');
  assert.equal(rootGet.headers.get('cache-control'), 'no-store');
  assert.equal(rootGet.headers.get('x-robots-tag'), 'noindex, nofollow');
  const rootHead = await fetch(`${base}/`, { method: 'HEAD', redirect: 'manual' });
  assert.equal(rootHead.status, 302);
  assert.equal(rootHead.headers.get('location'), '/seats');

  const meClosed = await (await fetch(`${base}/api/seats/auth/me`)).json();
  assert.deepEqual(meClosed, { enabled: false, authenticated: false });

  const loginClosed = await fetch(`${base}/api/seats/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: '' }),
  });
  assert.equal(loginClosed.status, 503);

  assert.equal((await fetch(`${base}/api/seats/overview`)).status, 401);
  assert.equal((await fetch(`${base}/api/seats/guide.pdf`)).status, 401);

  const optSeats = await fetch(`${base}/api/seats/overview`, { method: 'OPTIONS' });
  assert.equal(optSeats.status, 204);
  assert.equal(optSeats.headers.get('access-control-allow-origin'), null);

  const settingsRes = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({
      seatsEnabled: true,
      seatsPasscode: 'join-2026',
      seatsTitle: 'SOP 家庭组空位大厅',
      seatsContactQq: '987654321',
      seatsContactNote: '上车请加 QQ 并先看手册',
    }),
  });
  assert.equal(settingsRes.status, 200);
  const savedSettings = (await settingsRes.json()).settings;
  assert.equal(savedSettings.seatsPasscode, 'join-2026');
  assert.equal(savedSettings.seatsContactQq, '987654321');

  const seatsPageRes = await fetch(`${base}/seats`);
  assert.equal(seatsPageRes.status, 200);
  assert.equal(seatsPageRes.headers.get('cache-control'), 'no-store');
  assert.equal(seatsPageRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(seatsPageRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(seatsPageRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  const seatsHtml = await seatsPageRes.text();
  for (const forbidden of ['987654321', 'join-2026', carA.slug, 'Secret Two-Seat', '/admin', '美区 Ultra']) {
    assert.equal(seatsHtml.includes(forbidden), false, `unauthenticated /seats HTML must not contain ${forbidden}`);
  }

  const meOpen = await (await fetch(`${base}/api/seats/auth/me`)).json();
  assert.deepEqual(meOpen, { enabled: true, authenticated: false });

  const csrfBadLogin = await fetch(`${base}/api/seats/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ passcode: 'join-2026' }),
  });
  assert.equal(csrfBadLogin.status, 403);

  for (let i = 0; i < 5; i++) {
    const bad = await fetch(`${base}/api/seats/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.11' },
      body: JSON.stringify({ passcode: `wrong-${i}` }),
    });
    assert.equal(bad.status, 401);
  }
  const rateLocked = await fetch(`${base}/api/seats/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.11' },
    body: JSON.stringify({ passcode: 'join-2026' }),
  });
  assert.equal(rateLocked.status, 429);
  assert.ok(Number(rateLocked.headers.get('retry-after')) > 0);

  const loginOk = await fetch(`${base}/api/seats/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Real-IP': '198.51.100.22',
      'X-Forwarded-Proto': 'https',
    },
    body: JSON.stringify({ passcode: 'join-2026' }),
  });
  assert.equal(loginOk.status, 200);
  const setCookie = loginOk.headers.get('set-cookie');
  assert.ok(setCookie.startsWith(`${SEATS_SESSION_COOKIE_NAME}=agss_`));
  assert.equal(cookiePath(setCookie), '/');
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('SameSite=Lax'));
  assert.ok(setCookie.includes('Secure'));
  const seatsCookie = cookiePair(setCookie);
  const rawToken = decodeURIComponent(seatsCookie.slice(SEATS_SESSION_COOKIE_NAME.length + 1));
  assert.equal(SEATS_SESSION_TOKEN_RE.test(rawToken), true);

  assert.deepEqual(
    await (await fetch(`${base}/api/seats/auth/me`, { headers: { Cookie: seatsCookie } })).json(),
    { enabled: true, authenticated: true },
  );

  const pdfRes = await fetch(`${base}/api/seats/guide.pdf`, { headers: { Cookie: seatsCookie } });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
  assert.equal(pdfRes.headers.get('cache-control'), 'no-store');
  assert.equal(pdfRes.headers.get('x-content-type-options'), 'nosniff');
  assert.match(pdfRes.headers.get('content-disposition') || '', /inline; filename="antigravity-onboarding-guide\.pdf"/);
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdfBuf.byteLength > 1000);

  const addMember = async (car, name, role = 'member') => {
    const r = await fetch(`${base}/c/${car.slug}/api/admin/members`, {
      method: 'POST',
      headers: { 'X-Admin-Key': car.adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, role }),
    });
    assert.equal(r.status, 201);
    return r.json();
  };
  const kickMember = async (car, memberId) => {
    const r = await fetch(`${base}/c/${car.slug}/api/admin/members/${memberId}`, {
      method: 'DELETE',
      headers: { 'X-Admin-Key': car.adminKey },
    });
    assert.equal(r.status, 200);
  };
  const readLobby = async (cookie = seatsCookie) => {
    const r = await fetch(`${base}/api/seats/overview`, { headers: { Cookie: cookie } });
    return { status: r.status, body: await r.json() };
  };

  const ov0 = await readLobby();
  assert.equal(ov0.status, 200);
  assert.equal(ov0.body.title, 'SOP 家庭组空位大厅');
  assert.equal(ov0.body.contactQq, '987654321');
  assert.equal(ov0.body.hasGuidePdf, true);
  assert.equal(ov0.body.tiers.length, 1);
  assert.deepEqual(ov0.body.tiers[0], {
    tier: 2,
    tierName: '2人车',
    label: '美区 Ultra A',
    price: '¥128/月',
    totalSeats: 2,
    occupiedSeats: 0,
    availableSeats: 2,
    status: 'open',
  });

  await addMember(carA, 'CarHeadBoss', 'manager');
  const riderA1 = await addMember(carA, 'RiderA1', 'member');

  const ov1 = await readLobby();
  assert.equal(ov1.status, 200);
  assert.equal(ov1.body.tiers.length, 1);
  assert.equal(ov1.body.tiers[0].label, '美区 Ultra A');
  assert.equal(ov1.body.tiers[0].occupiedSeats, 1);
  assert.equal(ov1.body.tiers[0].availableSeats, 1);
  assert.equal(ov1.body.tiers[0].status, 'open');

  await addMember(carA, 'RiderA2', 'member');

  const ov2 = await readLobby();
  assert.equal(ov2.status, 200);
  assert.equal(ov2.body.tiers.length, 1);
  assert.equal(ov2.body.tiers[0].label, '美区 Ultra B');
  assert.equal(ov2.body.tiers[0].occupiedSeats, 0);
  assert.equal(ov2.body.tiers[0].availableSeats, 2);
  assert.equal(ov2.body.tiers[0].status, 'open');

  await kickMember(carA, riderA1.member.id);

  const ov3 = await readLobby();
  assert.equal(ov3.status, 200);
  assert.equal(ov3.body.tiers.length, 1);
  assert.equal(ov3.body.tiers[0].label, '美区 Ultra A');
  assert.equal(ov3.body.tiers[0].occupiedSeats, 1);
  assert.equal(ov3.body.tiers[0].availableSeats, 1);
  assert.equal(ov3.body.tiers[0].status, 'open');

  await addMember(carA, 'RiderA3', 'member');
  await addMember(carB, 'RiderB1', 'member');
  await addMember(carB, 'RiderB2', 'member');

  const ovFull = await readLobby();
  assert.equal(ovFull.status, 200);
  assert.equal(ovFull.body.tiers.length, 1);
  assert.equal(ovFull.body.tiers[0].occupiedSeats, 2);
  assert.equal(ovFull.body.tiers[0].availableSeats, 0);
  assert.equal(ovFull.body.tiers[0].status, 'full');

  const ovStr = JSON.stringify(ovFull.body);
  for (const secret of [carA.slug, carB.slug, carA.adminKey, 'Secret Two-Seat', 'CarHeadBoss', 'RiderA2', 'Private Five']) {
    assert.equal(ovStr.includes(secret), false, `/api/seats/overview must not leak ${secret}`);
  }

  const keepPassRes = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ seatsPasscode: 'join-2026', seatsContactQq: '1122334455' }),
  });
  assert.equal(keepPassRes.status, 200);
  const ovStillValid = await readLobby();
  assert.equal(ovStillValid.status, 200);
  assert.equal(ovStillValid.body.contactQq, '1122334455');

  const rotateRes = await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ seatsPasscode: 'new-pass-2027' }),
  });
  assert.equal(rotateRes.status, 200);
  assert.equal((await readLobby()).status, 401);
  assert.equal((await fetch(`${base}/api/seats/guide.pdf`, { headers: { Cookie: seatsCookie } })).status, 401);

  const login2 = await fetch(`${base}/api/seats/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.33' },
    body: JSON.stringify({ passcode: 'new-pass-2027' }),
  });
  assert.equal(login2.status, 200);
  const cookie2 = cookiePair(login2.headers.get('set-cookie'));
  assert.equal((await readLobby(cookie2)).status, 200);

  await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ seatsEnabled: false }),
  });
  assert.equal((await readLobby(cookie2)).status, 401);
  assert.equal((await fetch(`${base}/api/seats/guide.pdf`, { headers: { Cookie: cookie2 } })).status, 401);

  await fetch(`${base}/api/fleet/settings`, {
    method: 'PATCH',
    headers: adminHeaders,
    body: JSON.stringify({ seatsEnabled: true }),
  });
  assert.equal((await readLobby(cookie2)).status, 200);
  const logoutRes = await fetch(`${base}/api/seats/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie2, 'X-Requested-With': 'agy-family' },
  });
  assert.equal(logoutRes.status, 200);
  assert.ok(logoutRes.headers.get('set-cookie').includes('Max-Age=0'));
  assert.equal((await readLobby(cookie2)).status, 401);
});

test('both /admin and /seats UI HTML render cleanly and inline scripts compile via vm.Script', () => {
  const adminHtml = renderFleetHtml({ serverVersion: SERVER_VERSION });
  assert.ok(adminHtml.includes('id="btn-seats-preview"'));
  assert.ok(adminHtml.includes('href="/seats"'));
  const adminScript = adminHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(adminScript, 'expected inline <script> in Fleet admin HTML');
  assert.doesNotThrow(() => new vm.Script(adminScript[1]), '/admin inline JS must compile cleanly');
  assert.equal(adminScript[1].includes('window.confirm'), false);

  const seatsHtml = renderSeatsHtml({ serverVersion: SERVER_VERSION });
  assert.ok(seatsHtml.includes('<!doctype html>'));
  assert.ok(seatsHtml.includes('id="seats-gate"'));
  assert.ok(seatsHtml.includes('id="seats-app"'));
  assert.ok(seatsHtml.includes('noindex, nofollow'));
  assert.equal(seatsHtml.includes('/admin'), false, '/seats HTML must never reference /admin');

  const seatsScript = seatsHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(seatsScript, 'expected inline <script> in /seats HTML');
  assert.doesNotThrow(() => new vm.Script(seatsScript[1]), '/seats inline JS must compile cleanly');
  assert.ok(seatsScript[1].includes('function escHtml'));
  assert.ok(seatsScript[1].includes("'X-Requested-With': 'agy-family'"));
  assert.equal(seatsScript[1].includes('window.confirm'), false);
  assert.equal(seatsScript[1].includes('/admin'), false);
});
