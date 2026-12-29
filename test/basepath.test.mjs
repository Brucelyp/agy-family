import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { decodeInviteInput } from '../packages/core/src/invite.mjs';
import {
  fetchBoardSummary,
  fetchMemberIdentity,
  pushSyncPayload,
  requestWebLoginTicket,
} from '../packages/core/src/sync.mjs';
import {
  buildSessionCookie,
  extractOriginOnly,
  inferPublicOrigin,
  normalizeBasePath,
  SERVER_VERSION,
  stripBasePath,
} from '../packages/server-core/src/http-utils.mjs';
import { createApp } from '../packages/server-core/src/index.mjs';
import { renderDashboardHtml, renderDashboardJs } from '../packages/server-core/src/ui.mjs';
import { createSqliteAdapter } from '../packages/server-node/src/db-sqlite.mjs';

function makeAppFetch(app) {
  return (input, init) => app(new Request(input, init));
}

function extractSessionCookiePair(setCookieHeader) {
  assert.ok(setCookieHeader, 'expected Set-Cookie header');
  return setCookieHeader.split(';')[0];
}

function extractCookiePath(setCookieHeader) {
  assert.ok(setCookieHeader, 'expected Set-Cookie header');
  const part = setCookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => /^Path=/i.test(s));
  return part ? part.slice(5) : '';
}

test('normalizeBasePath normalizes valid prefixes and rejects unsafe inputs', () => {
  assert.equal(normalizeBasePath(''), '');
  assert.equal(normalizeBasePath(null), '');
  assert.equal(normalizeBasePath(undefined), '');
  assert.equal(normalizeBasePath('/'), '');
  assert.equal(normalizeBasePath('/c/abc123'), '/c/abc123');
  assert.equal(normalizeBasePath('c/abc123'), '/c/abc123');
  assert.equal(normalizeBasePath('/c/abc123/'), '/c/abc123');
  assert.equal(normalizeBasePath('c/abc123/'), '/c/abc123');
  assert.equal(normalizeBasePath('/c/a..b'), '/c/a..b');

  const invalidCases = [
    ' ',
    ' /c/abc',
    '/c/a b',
    '/c/a\tb',
    '/c/a\nb',
    '/c/a\x00b',
    '/c/a\x1fb',
    '/c/a\x7fb',
    '..',
    '/..',
    '/c/..',
    '/c/../admin',
    '/c/abc?foo=1',
    '/c/abc#frag',
    '//',
    '/c//abc',
    '/c/abc//',
    '/c/abc;Path=/',
  ];
  for (const bad of invalidCases) {
    assert.throws(() => normalizeBasePath(bad), Error, `expected normalizeBasePath(${JSON.stringify(bad)}) to throw`);
  }
});

test('stripBasePath enforces exact segment boundaries and normalizes trailing slashes', () => {
  assert.equal(stripBasePath('/', ''), '/');
  assert.equal(stripBasePath('///', ''), '/');
  assert.equal(stripBasePath('/api/board', ''), '/api/board');
  assert.equal(stripBasePath('/api/board/', ''), '/api/board');

  assert.equal(stripBasePath('/c/car1', '/c/car1'), '/');
  assert.equal(stripBasePath('/c/car1/', '/c/car1'), '/');
  assert.equal(stripBasePath('/c/car1///', '/c/car1'), '/');
  assert.equal(stripBasePath('/c/car1/api/board', '/c/car1'), '/api/board');
  assert.equal(stripBasePath('/c/car1/api/board/', '/c/car1'), '/api/board');
  assert.equal(stripBasePath('/c/car1/api/board', '/c/car1/'), '/api/board');

  assert.equal(stripBasePath('/c/car10/api/board', '/c/car1'), null);
  assert.equal(stripBasePath('/c/car1x', '/c/car1'), null);
  assert.equal(stripBasePath('/c/car2/api/board', '/c/car1'), null);
  assert.equal(stripBasePath('/', '/c/car1'), null);
  assert.equal(stripBasePath('/api/board', '/c/car1'), null);
});

test('extractOriginOnly, inferPublicOrigin, and buildSessionCookie handle basePath cleanly', () => {
  assert.equal(extractOriginOnly('https://gemini.sop.design/c/car1'), 'https://gemini.sop.design');
  assert.equal(extractOriginOnly('https://gemini.sop.design:8443/c/car1/'), 'https://gemini.sop.design:8443');
  assert.equal(extractOriginOnly('http://localhost:8787/c/car1'), 'http://localhost:8787');
  assert.equal(extractOriginOnly(''), '');
  assert.equal(extractOriginOnly('not-a-url'), '');
  assert.equal(extractOriginOnly('mailto:alice@example.com'), '');

  const req = new Request('https://gemini.sop.design/c/car1/api/auth/ticket');
  assert.equal(
    inferPublicOrigin(req, 'https://gemini.sop.design/c/car1/', '/c/car1'),
    'https://gemini.sop.design/c/car1',
  );
  assert.equal(inferPublicOrigin(req, '', '/c/car1'), 'https://gemini.sop.design/c/car1');
  assert.equal(inferPublicOrigin(req, '', ''), 'https://gemini.sop.design');

  const url = new URL(req.url);
  const rootCookie = buildSessionCookie('ags_abc', req, url, 3600, 'https://gemini.sop.design');
  assert.equal(extractCookiePath(rootCookie), '/');
  assert.ok(rootCookie.includes('HttpOnly'));
  assert.ok(rootCookie.includes('SameSite=Lax'));
  assert.ok(rootCookie.includes('Secure'));

  const subCookie = buildSessionCookie(
    'ags_abc',
    req,
    url,
    3600,
    'https://gemini.sop.design/c/car1',
    '/c/car1',
  );
  assert.equal(extractCookiePath(subCookie), '/c/car1');
  assert.equal(subCookie.includes('Path=/;'), false);
  assert.ok(subCookie.includes('Secure'));
});

test('mounted app under /c/car1: routing, HTML/assets, official client helpers, cookies, CSRF, and logout', async (t) => {
  const db = createSqliteAdapter(':memory:');
  t.after(() => db.close());

  const now = Date.UTC(2026, 11, 29, 10, 0, 0);
  const baseUrl = 'https://gemini.sop.design/c/car1';
  const adminKey = 'adm_car1_secret_key';
  const app = createApp({
    db,
    adminKey,
    basePath: '/c/car1',
    publicBaseUrl: baseUrl,
    nowFn: () => now,
  });

  assert.throws(() => createApp({ db, adminKey, basePath: '/c/../escape' }), Error);

  const req = (fullPath, { method = 'GET', headers = {}, body } = {}) =>
    app(
      new Request(`https://gemini.sop.design${fullPath}`, {
        method,
        headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
    );

  for (const outside of ['/', '/health', '/api/board', '/c/car10/api/board', '/c/car2/health']) {
    const res = await req(outside);
    assert.equal(res.status, 404, `expected 404 for ${outside}`);
    assert.deepEqual(await res.json(), { error: 'Not found.' });
  }

  for (const entryPath of ['/c/car1', '/c/car1/']) {
    const htmlRes = await req(entryPath);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('<meta name="agf-base-path" content="/c/car1" />'));
    assert.ok(html.includes('href="/c/car1/favicon.svg"'));
  }

  const extHtml = await (await req('/c/car1/?assets=external')).text();
  assert.ok(extHtml.includes(`href="/c/car1/assets/app.${SERVER_VERSION}.css"`));
  assert.ok(extHtml.includes(`src="/c/car1/assets/app.${SERVER_VERSION}.js"`));

  const cssRes = await req(`/c/car1/assets/app.${SERVER_VERSION}.css`);
  assert.equal(cssRes.status, 200);
  const jsRes = await req(`/c/car1/assets/app.${SERVER_VERSION}.js`);
  assert.equal(jsRes.status, 200);
  const jsSource = await jsRes.text();
  assert.doesNotThrow(() => new vm.Script(jsSource), 'rendered dashboard JS must be syntactically valid');
  assert.equal(jsSource.includes("fetch('/api/"), false, 'all /api/ fetches must route through apiUrl()');
  assert.equal(jsSource.includes("fetch('/health'"), false, '/health fetch must route through apiUrl()');

  assert.equal((await req('/c/car1/favicon.svg')).status, 200);
  assert.equal((await req('/c/car1/health')).status, 200);

  const adminHeaders = { 'X-Admin-Key': adminKey };
  assert.equal(
    (await req('/c/car1/api/admin/settings', { method: 'PATCH', headers: adminHeaders, body: { boardAccessMode: 'public' } })).status,
    200,
  );
  const boardRes = await req('/c/car1/api/board');
  assert.equal(boardRes.status, 200);
  const boardJson = await boardRes.json();
  assert.ok(Array.isArray(boardJson.members));

  const createRes = await req('/c/car1/api/admin/members', {
    method: 'POST',
    headers: adminHeaders,
    body: { name: 'Alice', color: '#3b7dd8' },
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  const decodedInvite = decodeInviteInput(created.inviteUri);
  assert.equal(decodedInvite.url, baseUrl);
  assert.equal(decodedInvite.token, created.token);

  const extraDevRes = await req(`/c/car1/api/admin/members/${created.member.id}/device-invite`, {
    method: 'POST',
    headers: adminHeaders,
    body: { label: 'laptop' },
  });
  assert.equal(extraDevRes.status, 201);
  const extraDev = await extraDevRes.json();
  assert.equal(decodeInviteInput(extraDev.inviteUri).url, baseUrl);

  const fetchFn = makeAppFetch(app);
  const identity = await fetchMemberIdentity({
    url: baseUrl,
    token: created.token,
    deviceId: 'dev_car1_mac',
    fetchFn,
  });
  assert.equal(identity.memberId, created.member.id);
  assert.equal(identity.memberName, 'Alice');

  const syncResult = await pushSyncPayload({
    url: baseUrl,
    token: created.token,
    fetchFn,
    payload: {
      deviceId: 'dev_car1_mac',
      client: { kind: 'cli', version: SERVER_VERSION },
      buckets: [
        {
          hourMs: Date.UTC(2026, 11, 29, 9, 0, 0),
          source: 'cli',
          model: 'Gemini 4 Neon',
          inputTokens: 100_000,
          outputTokens: 20_000,
          cacheReadTokens: 0,
          steps: 4,
        },
      ],
    },
  });
  assert.equal(syncResult.ok, true);
  assert.equal(syncResult.acceptedBuckets, 1);

  const summary = await fetchBoardSummary({
    url: baseUrl,
    token: created.token,
    period: 'today',
    fetchFn,
  });
  assert.equal(summary.members.length, 1);
  assert.equal(summary.members[0].name, 'Alice');
  assert.ok(summary.members[0].steps >= 4);

  const ticketRes = await requestWebLoginTicket({
    url: baseUrl,
    adminKey,
    fetchFn,
  });
  assert.ok(ticketRes.enterUrl.startsWith(`${baseUrl}/auth/enter?t=`));

  const enterRes = await app(new Request(ticketRes.enterUrl, { method: 'GET', redirect: 'manual' }));
  assert.equal(enterRes.status, 302);
  assert.equal(enterRes.headers.get('location'), '/c/car1/');
  const enterSetCookie = enterRes.headers.get('set-cookie');
  assert.equal(extractCookiePath(enterSetCookie), '/c/car1');
  assert.equal(enterSetCookie.includes('Path=/;'), false);

  const expiredEnterRes = await app(new Request(ticketRes.enterUrl, { method: 'GET' }));
  assert.equal(expiredEnterRes.status, 401);
  assert.ok((await expiredEnterRes.text()).includes('href="/c/car1/"'));

  const adminCookie = extractSessionCookiePair(enterSetCookie);
  const csrfOkRes = await app(
    new Request('http://127.0.0.1:8787/c/car1/api/admin/settings', {
      method: 'PATCH',
      headers: {
        Cookie: adminCookie,
        Origin: 'https://gemini.sop.design',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ boardTitle: 'Car 1 Updated' }),
    }),
  );
  assert.equal(csrfOkRes.status, 200);

  const csrfBlockedRes = await app(
    new Request('http://127.0.0.1:8787/c/car1/api/admin/settings', {
      method: 'PATCH',
      headers: {
        Cookie: adminCookie,
        Origin: 'https://evil.example.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ boardTitle: 'Hacked' }),
    }),
  );
  assert.equal(csrfBlockedRes.status, 403);

  const adminSessionRes = await req('/c/car1/api/auth/admin-session', {
    method: 'POST',
    headers: adminHeaders,
    body: {},
  });
  assert.equal(adminSessionRes.status, 200);
  assert.equal(extractCookiePath(adminSessionRes.headers.get('set-cookie')), '/c/car1');

  const logoutBlockedRes = await app(
    new Request('http://127.0.0.1:8787/c/car1/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: adminCookie, Origin: 'https://evil.example.com' },
    }),
  );
  assert.equal(logoutBlockedRes.status, 403);

  const logoutRes = await app(
    new Request('http://127.0.0.1:8787/c/car1/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: adminCookie, Origin: 'https://gemini.sop.design' },
    }),
  );
  assert.equal(logoutRes.status, 200);
  const clearSetCookie = logoutRes.headers.get('set-cookie');
  assert.equal(extractCookiePath(clearSetCookie), '/c/car1');
  assert.ok(clearSetCookie.includes('Max-Age=0'));

  const afterLogoutRes = await req('/c/car1/api/admin/overview', {
    headers: { Cookie: adminCookie },
  });
  assert.equal(afterLogoutRes.status, 401);
});

test('mounted app without publicBaseUrl infers origin + basePath for invites and tickets', async (t) => {
  const db = createSqliteAdapter(':memory:');
  t.after(() => db.close());

  const adminKey = 'adm_inferred_key';
  const app = createApp({ db, adminKey, basePath: '/c/auto1' });

  const createRes = await app(
    new Request('https://fleet.example.com/c/auto1/api/admin/members', {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob' }),
    }),
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(decodeInviteInput(created.inviteUri).url, 'https://fleet.example.com/c/auto1');

  const rotateRes = await app(
    new Request(`https://fleet.example.com/c/auto1/api/admin/members/${created.member.id}/rotate`, {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey },
    }),
  );
  assert.equal(rotateRes.status, 200);
  const rotated = await rotateRes.json();
  assert.equal(decodeInviteInput(rotated.inviteUri).url, 'https://fleet.example.com/c/auto1');

  const ticketRes = await app(
    new Request('https://fleet.example.com/c/auto1/api/auth/ticket', {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  );
  assert.equal(ticketRes.status, 200);
  const ticketJson = await ticketRes.json();
  assert.ok(ticketJson.enterUrl.startsWith('https://fleet.example.com/c/auto1/auth/enter?t='));
});

test('two mounted apps (/c/car1 and /c/car2) have isolated cookie paths, HTML cache entries, and shared JS bundle', async (t) => {
  const db1 = createSqliteAdapter(':memory:');
  const db2 = createSqliteAdapter(':memory:');
  t.after(() => {
    db1.close();
    db2.close();
  });

  const app1 = createApp({
    db: db1,
    adminKey: 'adm_1',
    basePath: '/c/car1',
    publicBaseUrl: 'https://gemini.sop.design/c/car1',
  });
  const app2 = createApp({
    db: db2,
    adminKey: 'adm_2',
    basePath: '/c/car2',
    publicBaseUrl: 'https://gemini.sop.design/c/car2',
  });

  const dispatch = (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/c/car1' || pathname.startsWith('/c/car1/')) return app1(request);
    if (pathname === '/c/car2' || pathname.startsWith('/c/car2/')) return app2(request);
    return new Response(JSON.stringify({ error: 'Not found.' }), { status: 404 });
  };

  const html1 = await (await dispatch(new Request('https://gemini.sop.design/c/car1/'))).text();
  const html2 = await (await dispatch(new Request('https://gemini.sop.design/c/car2/'))).text();
  assert.ok(html1.includes('<meta name="agf-base-path" content="/c/car1" />'));
  assert.ok(html2.includes('<meta name="agf-base-path" content="/c/car2" />'));
  assert.equal(html1.includes('content="/c/car2"'), false);
  assert.equal(html2.includes('content="/c/car1"'), false);

  assert.ok(renderDashboardHtml({ basePath: '/c/car1' }).includes('content="/c/car1"'));
  assert.ok(renderDashboardHtml({ basePath: '/c/car2' }).includes('content="/c/car2"'));
  assert.ok(renderDashboardHtml({ basePath: '' }).includes('content=""'));
  assert.equal(renderDashboardJs(), renderDashboardJs({ serverVersion: SERVER_VERSION }));

  const login1 = await dispatch(
    new Request('https://gemini.sop.design/c/car1/api/auth/admin-session', {
      method: 'POST',
      headers: { 'X-Admin-Key': 'adm_1', 'Content-Type': 'application/json' },
      body: '{}',
    }),
  );
  const login2 = await dispatch(
    new Request('https://gemini.sop.design/c/car2/api/auth/admin-session', {
      method: 'POST',
      headers: { 'X-Admin-Key': 'adm_2', 'Content-Type': 'application/json' },
      body: '{}',
    }),
  );
  assert.equal(login1.status, 200);
  assert.equal(login2.status, 200);
  assert.equal(extractCookiePath(login1.headers.get('set-cookie')), '/c/car1');
  assert.equal(extractCookiePath(login2.headers.get('set-cookie')), '/c/car2');
});

test('frontend runtime helper scopes apiUrl and per-board storage keys while keeping preferences global', () => {
  const js = renderDashboardJs();
  const snippetMatch = js.match(
    /const BASE_PATH =[\s\S]*?function apiUrl\(p\) \{ return BASE_PATH \+ p; \}/,
  );
  assert.ok(snippetMatch, 'expected BASE_PATH, STORAGE_SCOPE, and apiUrl definitions in rendered JS');

  const evalForMeta = (metaContent) =>
    vm.runInNewContext(
      `${snippetMatch[0]}\n({ BASE_PATH, STORAGE_SCOPE, apiBoard: apiUrl('/api/board'), health: apiUrl('/health') })`,
      {
        document: {
          querySelector: (sel) =>
            sel === 'meta[name="agf-base-path"]' ? { getAttribute: () => metaContent } : null,
        },
      },
    );

  const rootRes = evalForMeta('');
  assert.equal(rootRes.BASE_PATH, '');
  assert.equal(rootRes.STORAGE_SCOPE, '');
  assert.equal(rootRes.apiBoard, '/api/board');
  assert.equal(rootRes.health, '/health');

  const subRes = evalForMeta('/c/car1/');
  assert.equal(subRes.BASE_PATH, '/c/car1');
  assert.equal(subRes.STORAGE_SCOPE, ':/c/car1');
  assert.equal(subRes.apiBoard, '/c/car1/api/board');
  assert.equal(subRes.health, '/c/car1/health');

  assert.ok(js.includes("localStorage.getItem('agf_view_key' + STORAGE_SCOPE)"));
  assert.ok(js.includes("localStorage.getItem('agf_me_id' + STORAGE_SCOPE)"));
  assert.ok(js.includes("sessionStorage.removeItem('agf_admin_key' + STORAGE_SCOPE)"));
  assert.ok(js.includes("localStorage.getItem('agf_lang')"));
  assert.ok(js.includes("localStorage.getItem('agf_theme')"));
  assert.ok(js.includes("localStorage.getItem('agf_refresh_sec')"));
});
