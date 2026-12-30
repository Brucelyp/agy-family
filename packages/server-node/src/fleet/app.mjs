import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { timingSafeEqualStr } from '../../../server-core/src/crypto.mjs';
import {
  adminJsonRes,
  extractClientIp,
  extractOriginOnly,
  HttpError,
  isHttpsRequest,
  parseCookieValue,
  readJsonBody,
  safeDecodeURIComponent,
  SERVER_VERSION,
  SESSION_TTL_SEC,
} from '../../../server-core/src/http-utils.mjs';
import { FAVICON_SVG } from '../../../server-core/src/ui.mjs';
import { resolveGuidePdfPath, selectLobbyTiers } from './lobby.mjs';
import { isValidCarSlug } from './registry.mjs';
import { renderSeatsHtml } from './seats-ui.mjs';
import { renderFleetHtml } from './ui.mjs';

export const FLEET_SESSION_COOKIE_NAME = 'agf_fleet_session';
export const SEATS_SESSION_COOKIE_NAME = 'agf_seats_session';

const FLEET_HTML_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'";

function buildNamedSessionCookie(cookieName, value, request, url, maxAgeSec = SESSION_TTL_SEC, publicBaseUrl = '') {
  const parts = [
    `${cookieName}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
  ];
  if (isHttpsRequest(request, url, publicBaseUrl)) parts.push('Secure');
  return parts.join('; ');
}

function buildFleetSessionCookie(value, request, url, maxAgeSec = SESSION_TTL_SEC, publicBaseUrl = '') {
  return buildNamedSessionCookie(FLEET_SESSION_COOKIE_NAME, value, request, url, maxAgeSec, publicBaseUrl);
}

function buildSeatsSessionCookie(value, request, url, maxAgeSec = SESSION_TTL_SEC, publicBaseUrl = '') {
  return buildNamedSessionCookie(SEATS_SESSION_COOKIE_NAME, value, request, url, maxAgeSec, publicBaseUrl);
}

function inferFleetOrigin(request, url, publicBaseUrl = '') {
  const clean = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (clean) return clean;
  return `${url.protocol}//${url.host}`;
}

function formatCarPublicRecord(car, fleetOrigin) {
  return {
    id: car.id,
    slug: car.slug,
    title: car.title,
    status: car.status,
    accessMode: car.accessMode,
    hasViewKey: Boolean(car.viewKey),
    note: car.note,
    lobbyEnabled: Boolean(car.lobbyEnabled),
    lobbyTier: car.lobbyTier,
    lobbyLabel: car.lobbyLabel || '',
    lobbyPrice: car.lobbyPrice || '',
    url: `${fleetOrigin}/c/${car.slug}`,
    path: `/c/${car.slug}`,
    createdAt: car.createdAt,
    updatedAt: car.updatedAt,
  };
}

function formatCarCredentials(car, fleetOrigin) {
  const carUrl = `${fleetOrigin}/c/${car.slug}`;
  return {
    ...formatCarPublicRecord(car, fleetOrigin),
    adminKey: car.adminKey,
    viewKey: car.viewKey,
    hostLinkCmd: `agy-family host link --url ${carUrl} --admin-key ${car.adminKey} --name ${car.slug}`,
  };
}

function withNoIndexAndTransport(res, { reqIsHttps, isHead, addNoIndex = true }) {
  if (!res) return res;
  let headers;
  try {
    headers = res.headers;
    if (addNoIndex && !headers.has('X-Robots-Tag')) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    if (reqIsHttps && !headers.has('Strict-Transport-Security')) {
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (isHead && res.body !== null) {
      return new Response(null, { status: res.status, headers });
    }
    return res;
  } catch {
    headers = new Headers(res.headers);
    if (addNoIndex && !headers.has('X-Robots-Tag')) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    if (reqIsHttps && !headers.has('Strict-Transport-Security')) {
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    return new Response(isHead ? null : res.body, { status: res.status, headers });
  }
}

export function createFleetApp({
  registry,
  pool,
  fleetAdminKey = '',
  publicBaseUrl = '',
  fleetDataDir = '',
  guidePdfPath = '',
  envDefaults = {},
  serverVersion = SERVER_VERSION,
  nowFn = () => Date.now(),
  authRateLimit = { maxFailures: 5, windowMs: 120_000, lockMs: 60_000 },
} = {}) {
  const cleanPublicBaseUrl = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  const expectedPublicOrigin = extractOriginOnly(cleanPublicBaseUrl);
  const resolvedFleetDataDir =
    String(fleetDataDir || '').trim() ||
    (pool?.carsDir && pool.carsDir !== ':memory:' ? dirname(pool.carsDir) : '');

  function hasValidFleetCsrf(request, url) {
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return true;
    const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
    if (secFetchSite === 'cross-site') return false;
    const xrw = (request.headers.get('x-requested-with') || '').trim().toLowerCase();
    if (xrw === 'agy-family') return true;
    const origin = (request.headers.get('origin') || '').trim();
    if (origin && (origin === url.origin || (expectedPublicOrigin && origin === expectedPublicOrigin))) {
      const ct = (request.headers.get('content-type') || '').toLowerCase();
      if (!ct || ct.includes('application/json')) return true;
    }
    return false;
  }

  async function requireFleetAuth(request, url, now) {
    if (!fleetAdminKey) {
      return {
        ok: false,
        response: adminJsonRes({ error: 'Server has no AGY_FLEET_ADMIN_KEY configured.' }, 503),
      };
    }
    const ip = extractClientIp(request);
    const providedHeader = (request.headers.get('x-fleet-admin-key') || '').trim();
    if (providedHeader) {
      const blocked = await registry.checkRateLimit('fleet-admin', ip, now, authRateLimit);
      if (blocked) {
        return {
          ok: false,
          response: adminJsonRes(
            { error: `Too many failed fleet auth attempts. Retry in ${blocked.retrySec}s.` },
            429,
            { 'Retry-After': String(blocked.retrySec) },
          ),
        };
      }
      const ok = await timingSafeEqualStr(providedHeader, fleetAdminKey);
      if (ok) {
        await registry.clearAuthFailure('fleet-admin', ip);
        return { ok: true, via: 'admin-key' };
      }
      await registry.recordAuthFailure('fleet-admin', ip, now, authRateLimit);
      return {
        ok: false,
        response: adminJsonRes({ error: 'Invalid fleet admin key.' }, 401),
      };
    }

    const rawCookie = parseCookieValue(request, FLEET_SESSION_COOKIE_NAME);
    if (rawCookie) {
      const session = await registry.resolveSession(rawCookie, fleetAdminKey, now);
      if (session) {
        if (!hasValidFleetCsrf(request, url)) {
          return {
            ok: false,
            response: adminJsonRes({ error: 'Cross-site request blocked.' }, 403),
          };
        }
        return { ok: true, via: 'cookie', session };
      }
    }

    return {
      ok: false,
      response: adminJsonRes({ error: 'Fleet authentication required.' }, 401),
    };
  }

  async function requireSeatsAuth(request, url, now) {
    const settings = await registry.getFleetSettings();
    if (!settings.seatsEnabled || !settings.seatsPasscode) {
      return {
        ok: false,
        settings,
        response: adminJsonRes({ error: 'Seats lobby is currently unavailable.' }, 401),
      };
    }
    const rawCookie = parseCookieValue(request, SEATS_SESSION_COOKIE_NAME);
    if (rawCookie) {
      const session = await registry.resolveSeatsSession(rawCookie, settings.seatsPasscode, now);
      if (session) {
        if (!hasValidFleetCsrf(request, url)) {
          return {
            ok: false,
            settings,
            response: adminJsonRes({ error: 'Cross-site request blocked.' }, 403),
          };
        }
        return { ok: true, settings, session };
      }
    }
    return {
      ok: false,
      settings,
      response: adminJsonRes({ error: 'Seats authentication required.' }, 401),
    };
  }

  return async function fetch(request) {
    const url = new URL(request.url);
    const rawPathname = url.pathname || '/';
    const isHead = request.method === 'HEAD';
    const isGetOrHead = request.method === 'GET' || isHead;
    const reqIsHttps = isHttpsRequest(request, url, cleanPublicBaseUrl);
    const now = nowFn();

    const finish = (res, { addNoIndex = true } = {}) =>
      withNoIndexAndTransport(res, { reqIsHttps, isHead, addNoIndex });

    try {
      if (isGetOrHead && rawPathname === '/robots.txt') {
        return finish(
          new Response('User-agent: *\nDisallow: /\n', {
            status: 200,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'public, max-age=86400',
              'X-Content-Type-Options': 'nosniff',
            },
          }),
          { addNoIndex: false },
        );
      }

      if (isGetOrHead && rawPathname === '/health') {
        return finish(
          adminJsonRes({
            ok: true,
            mode: 'fleet',
            version: serverVersion,
            runtime: 'node-sqlite',
            time: now,
          }),
          { addNoIndex: true },
        );
      }

      if (isGetOrHead && (rawPathname === '/favicon.svg' || rawPathname === '/favicon.ico')) {
        return finish(
          new Response(FAVICON_SVG, {
            status: 200,
            headers: {
              'Content-Type': 'image/svg+xml; charset=utf-8',
              'Cache-Control': 'public, max-age=86400',
              'X-Content-Type-Options': 'nosniff',
            },
          }),
          { addNoIndex: false },
        );
      }

      if (rawPathname === '/c' || rawPathname.startsWith('/c/')) {
        const afterC = rawPathname.slice(3);
        const slashIdx = afterC.indexOf('/');
        const rawSlug = slashIdx === -1 ? afterC : afterC.slice(0, slashIdx);
        const restPath = slashIdx === -1 ? '/' : afterC.slice(slashIdx).replace(/\/+$/, '') || '/';

        if (!rawSlug || !isValidCarSlug(rawSlug)) {
          return finish(adminJsonRes({ error: 'Not found.' }, 404));
        }
        const car = await registry.getCarBySlug(rawSlug);
        if (!car || car.status !== 'active') {
          return finish(adminJsonRes({ error: 'Not found.' }, 404));
        }

        if (request.method === 'POST' && restPath.replace(/\/+/g, '/') === '/api/admin/upgrade') {
          return finish(
            adminJsonRes({ error: 'Fleet deployments are upgraded at the server level.' }, 403),
          );
        }

        const rt = pool.getOrOpen(car);
        rt.inFlight += 1;
        try {
          const carRes = await rt.app(request);
          return finish(carRes, { addNoIndex: true });
        } finally {
          rt.inFlight = Math.max(0, rt.inFlight - 1);
        }
      }

      const path = rawPathname.replace(/\/+$/, '') || '/';

      if (
        request.method === 'OPTIONS' &&
        (path === '/api/fleet' ||
          path.startsWith('/api/fleet/') ||
          path === '/api/seats' ||
          path.startsWith('/api/seats/'))
      ) {
        return finish(adminJsonRes(null, 204));
      }

      if (isGetOrHead && path === '/') {
        return finish(
          new Response(null, {
            status: 302,
            headers: {
              Location: '/seats',
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
              'X-Robots-Tag': 'noindex, nofollow',
            },
          }),
          { addNoIndex: true },
        );
      }

      if (isGetOrHead && path === '/admin') {
        return finish(
          new Response(renderFleetHtml({ serverVersion }), {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
              'X-Frame-Options': 'DENY',
              'X-Robots-Tag': 'noindex, nofollow',
              'Content-Security-Policy': FLEET_HTML_CSP,
            },
          }),
          { addNoIndex: true },
        );
      }

      if (isGetOrHead && path === '/seats') {
        return finish(
          new Response(renderSeatsHtml({ serverVersion }), {
            status: 200,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
              'X-Frame-Options': 'DENY',
              'X-Robots-Tag': 'noindex, nofollow',
              'Content-Security-Policy': FLEET_HTML_CSP,
            },
          }),
          { addNoIndex: true },
        );
      }

      if (isGetOrHead && path === '/api/seats/auth/me') {
        const settings = await registry.getFleetSettings();
        const enabled = Boolean(settings.seatsEnabled && settings.seatsPasscode);
        if (!enabled) {
          return finish(adminJsonRes({ enabled: false, authenticated: false }));
        }
        const rawCookie = parseCookieValue(request, SEATS_SESSION_COOKIE_NAME);
        const session = rawCookie
          ? await registry.resolveSeatsSession(rawCookie, settings.seatsPasscode, now)
          : null;
        return finish(adminJsonRes({ enabled: true, authenticated: Boolean(session) }));
      }

      if (request.method === 'POST' && path === '/api/seats/auth/login') {
        const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
        if (secFetchSite === 'cross-site') {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const loginOrigin = (request.headers.get('origin') || '').trim();
        if (loginOrigin && loginOrigin !== url.origin && (!expectedPublicOrigin || loginOrigin !== expectedPublicOrigin)) {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const settings = await registry.getFleetSettings();
        if (!settings.seatsEnabled || !settings.seatsPasscode) {
          return finish(adminJsonRes({ error: '暂未开放访问。' }, 503));
        }
        const ip = extractClientIp(request);
        const blocked = await registry.checkRateLimit('seats-login', ip, now, authRateLimit);
        if (blocked) {
          return finish(
            adminJsonRes(
              { error: `尝试次数过多，请 ${blocked.retrySec} 秒后重试。` },
              429,
              { 'Retry-After': String(blocked.retrySec) },
            ),
          );
        }
        const body = await readJsonBody(request, 8192);
        const provided = String(body?.passcode ?? '').trim();
        const ok = await timingSafeEqualStr(provided, settings.seatsPasscode);
        if (!ok) {
          await registry.recordAuthFailure('seats-login', ip, now, authRateLimit);
          return finish(adminJsonRes({ error: '访问口令错误。' }, 401));
        }
        await registry.clearAuthFailure('seats-login', ip);
        const sess = await registry.createSeatsSession(settings.seatsPasscode, now);
        return finish(
          adminJsonRes(
            { ok: true, authenticated: true },
            200,
            {
              'Set-Cookie': buildSeatsSessionCookie(
                sess.rawSession,
                request,
                url,
                SESSION_TTL_SEC,
                cleanPublicBaseUrl,
              ),
            },
          ),
        );
      }

      if (request.method === 'POST' && path === '/api/seats/auth/logout') {
        if (!hasValidFleetCsrf(request, url)) {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const rawCookie = parseCookieValue(request, SEATS_SESSION_COOKIE_NAME);
        if (rawCookie) {
          await registry.deleteSeatsSession(rawCookie);
        }
        return finish(
          adminJsonRes(
            { ok: true },
            200,
            { 'Set-Cookie': buildSeatsSessionCookie('', request, url, 0, cleanPublicBaseUrl) },
          ),
        );
      }

      if (isGetOrHead && path === '/api/seats/overview') {
        const auth = await requireSeatsAuth(request, url, now);
        if (!auth.ok) return finish(auth.response);

        const activeCars = await registry.listCars({ includeDisabled: false });
        const lobbyCars = activeCars.filter((car) => car.lobbyEnabled === true);
        const enrichedCars = [];
        for (const car of lobbyCars) {
          const summary = await pool.readCarSummary(car, now);
          enrichedCars.push({ ...car, summary });
        }
        const tiers = selectLobbyTiers(enrichedCars);
        const resolvedPdfPath = resolveGuidePdfPath({
          fleetDataDir: resolvedFleetDataDir,
          guidePdfPath,
        });

        return finish(
          adminJsonRes({
            ok: true,
            title: auth.settings.seatsTitle,
            contactQq: auth.settings.seatsContactQq,
            contactNote: auth.settings.seatsContactNote,
            hasGuidePdf: Boolean(resolvedPdfPath),
            tiers,
            generatedAt: now,
          }),
        );
      }

      if (isGetOrHead && path === '/api/seats/guide.pdf') {
        const auth = await requireSeatsAuth(request, url, now);
        if (!auth.ok) return finish(auth.response);

        const resolvedPdfPath = resolveGuidePdfPath({
          fleetDataDir: resolvedFleetDataDir,
          guidePdfPath,
        });
        if (!resolvedPdfPath) {
          return finish(adminJsonRes({ error: 'Onboarding guide PDF not found.' }, 404));
        }
        const pdfBytes = await readFile(resolvedPdfPath);
        return finish(
          new Response(isHead ? null : pdfBytes, {
            status: 200,
            headers: {
              'Content-Type': 'application/pdf',
              'Content-Disposition': 'inline; filename="antigravity-onboarding-guide.pdf"',
              'Content-Length': String(pdfBytes.byteLength),
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
              'X-Robots-Tag': 'noindex, nofollow',
            },
          }),
          { addNoIndex: true },
        );
      }

      if (isGetOrHead && path === '/api/fleet/auth/me') {
        const auth = await requireFleetAuth(request, url, now);
        if (!auth.ok) {
          if (auth.response.status === 429 || auth.response.status === 503) {
            return finish(auth.response);
          }
          return finish(adminJsonRes({ authenticated: false }));
        }
        return finish(
          adminJsonRes({
            authenticated: true,
            via: auth.via,
            version: serverVersion,
          }),
        );
      }

      if (request.method === 'POST' && path === '/api/fleet/auth/login') {
        if (!fleetAdminKey) {
          return finish(adminJsonRes({ error: 'Server has no AGY_FLEET_ADMIN_KEY configured.' }, 503));
        }
        const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
        if (secFetchSite === 'cross-site') {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const loginOrigin = (request.headers.get('origin') || '').trim();
        if (loginOrigin && loginOrigin !== url.origin && (!expectedPublicOrigin || loginOrigin !== expectedPublicOrigin)) {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const ip = extractClientIp(request);
        const blocked = await registry.checkRateLimit('fleet-login', ip, now, authRateLimit);
        if (blocked) {
          return finish(
            adminJsonRes(
              { error: `Too many failed fleet login attempts. Retry in ${blocked.retrySec}s.` },
              429,
              { 'Retry-After': String(blocked.retrySec) },
            ),
          );
        }
        const body = await readJsonBody(request, 8192);
        const provided = String(
          body?.key ?? body?.adminKey ?? request.headers.get('x-fleet-admin-key') ?? '',
        ).trim();
        const ok = await timingSafeEqualStr(provided, fleetAdminKey);
        if (!ok) {
          await registry.recordAuthFailure('fleet-login', ip, now, authRateLimit);
          return finish(adminJsonRes({ error: 'Invalid fleet admin key.' }, 401));
        }
        await registry.clearAuthFailure('fleet-login', ip);
        const sess = await registry.createSession(fleetAdminKey, now);
        return finish(
          adminJsonRes(
            { ok: true, authenticated: true },
            200,
            {
              'Set-Cookie': buildFleetSessionCookie(
                sess.rawSession,
                request,
                url,
                SESSION_TTL_SEC,
                cleanPublicBaseUrl,
              ),
            },
          ),
        );
      }

      if (request.method === 'POST' && path === '/api/fleet/auth/logout') {
        if (!hasValidFleetCsrf(request, url)) {
          return finish(adminJsonRes({ error: 'Cross-site request blocked.' }, 403));
        }
        const rawCookie = parseCookieValue(request, FLEET_SESSION_COOKIE_NAME);
        if (rawCookie) {
          await registry.deleteSession(rawCookie);
        }
        return finish(
          adminJsonRes(
            { ok: true },
            200,
            { 'Set-Cookie': buildFleetSessionCookie('', request, url, 0, cleanPublicBaseUrl) },
          ),
        );
      }

      if (path === '/api/fleet' || path.startsWith('/api/fleet/')) {
        const auth = await requireFleetAuth(request, url, now);
        if (!auth.ok) return finish(auth.response);

        const fleetOrigin = inferFleetOrigin(request, url, cleanPublicBaseUrl);

        if (isGetOrHead && path === '/api/fleet/overview') {
          const [settings, cars] = await Promise.all([registry.getFleetSettings(), registry.listCars()]);
          const enrichedCars = [];
          let activeCars = 0;
          let disabledCars = 0;
          let totalSeatsUsed = 0;
          let lowQuotaCars = 0;
          let alertCars = 0;

          for (const car of cars) {
            const summary = await pool.readCarSummary(car, now);
            if (car.status === 'active') {
              activeCars += 1;
              totalSeatsUsed += summary.activeMemberCount;
              const isLowQuota =
                (summary.geminiWeeklyPct !== null && summary.geminiWeeklyPct <= 20) ||
                (summary.thirdPartyWeeklyPct !== null && summary.thirdPartyWeeklyPct <= 20);
              if (isLowQuota) lowQuotaCars += 1;
              if (summary.recentIntegrityCount > 0 || summary.lockedMemberCount > 0) alertCars += 1;
            } else {
              disabledCars += 1;
            }
            enrichedCars.push({
              ...formatCarPublicRecord(car, fleetOrigin),
              summary,
            });
          }

          return finish(
            adminJsonRes({
              ok: true,
              serverVersion,
              origin: fleetOrigin,
              settings,
              kpis: {
                totalCars: cars.length,
                activeCars,
                disabledCars,
                totalSeatsUsed,
                totalSeatsCapacity: activeCars * 6,
                lowQuotaCars,
                alertCars,
              },
              cars: enrichedCars,
              generatedAt: now,
            }),
          );
        }

        if (request.method === 'POST' && path === '/api/fleet/cars') {
          const body = await readJsonBody(request, 32_768);
          const settings = await registry.getFleetSettings();

          const isBatchRequest =
            body?.batch === true ||
            (body?.count !== undefined && body?.count !== null && body?.count !== '');
          if (isBatchRequest) {
            const parsedCount = Number(body.count);
            if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 50) {
              throw new HttpError(400, 'Batch count must be an integer between 1 and 50.');
            }
            if (parsedCount === 1 && !body.batch && body.slug) {
              const car = await registry.createCar({
                slug: body.slug,
                title: body.title || body.titlePrefix || 'Antigravity 家庭组 #1',
                accessMode: body.accessMode,
                viewKey: body.viewKey,
                note: body.note,
                lobbyEnabled: body.lobbyEnabled,
                lobbyTier: body.lobbyTier,
                lobbyLabel: body.lobbyLabel,
                lobbyPrice: body.lobbyPrice,
                now,
              });
              await pool.provisionCar(car, { defaultWebhookUrl: settings.defaultWebhookUrl, now });
              return finish(adminJsonRes({ ok: true, car: formatCarCredentials(car, fleetOrigin) }, 201));
            }
            const created = await registry.createCarsBatch({
              count: parsedCount,
              titlePrefix: body.titlePrefix ?? body.title ?? 'Antigravity 家庭组 #',
              startIndex: body.startIndex ?? 1,
              accessMode: body.accessMode,
              viewKey: body.viewKey,
              note: body.note,
              lobbyEnabled: body.lobbyEnabled,
              lobbyTier: body.lobbyTier,
              lobbyLabel: body.lobbyLabel,
              lobbyPrice: body.lobbyPrice,
              now,
            });
            for (const car of created) {
              await pool.provisionCar(car, { defaultWebhookUrl: settings.defaultWebhookUrl, now });
            }
            return finish(
              adminJsonRes(
                {
                  ok: true,
                  batch: true,
                  count: created.length,
                  cars: created.map((c) => formatCarCredentials(c, fleetOrigin)),
                },
                201,
              ),
            );
          }

          const car = await registry.createCar({
            slug: body?.slug,
            title: body?.title,
            accessMode: body?.accessMode,
            viewKey: body?.viewKey,
            note: body?.note,
            lobbyEnabled: body?.lobbyEnabled,
            lobbyTier: body?.lobbyTier,
            lobbyLabel: body?.lobbyLabel,
            lobbyPrice: body?.lobbyPrice,
            now,
          });
          await pool.provisionCar(car, { defaultWebhookUrl: settings.defaultWebhookUrl, now });
          return finish(adminJsonRes({ ok: true, car: formatCarCredentials(car, fleetOrigin) }, 201));
        }

        const credsMatch = path.match(/^\/api\/fleet\/cars\/([^/]+)\/credentials$/);
        if (isGetOrHead && credsMatch) {
          const slug = safeDecodeURIComponent(credsMatch[1]);
          const car = await registry.getCarBySlug(slug);
          if (!car) return finish(adminJsonRes({ error: 'Car not found.' }, 404));
          return finish(adminJsonRes({ ok: true, ...formatCarCredentials(car, fleetOrigin) }));
        }

        const openMatch = path.match(/^\/api\/fleet\/cars\/([^/]+)\/open$/);
        if (request.method === 'POST' && openMatch) {
          const slug = safeDecodeURIComponent(openMatch[1]);
          const car = await registry.getCarBySlug(slug);
          if (!car) return finish(adminJsonRes({ error: 'Car not found.' }, 404));
          if (car.status !== 'active') {
            return finish(adminJsonRes({ error: 'Car is disabled. Enable it before opening.' }, 409));
          }
          const ticket = await pool.mintAdminTicket(car, request);
          return finish(
            adminJsonRes({
              ok: true,
              slug: car.slug,
              ticket: ticket.ticket,
              enterUrl: ticket.enterUrl,
              expiresInSec: ticket.expiresInSec,
            }),
          );
        }

        const carMatch = path.match(/^\/api\/fleet\/cars\/([^/]+)$/);
        if (carMatch) {
          const slug = safeDecodeURIComponent(carMatch[1]);

          if (request.method === 'PATCH') {
            const body = await readJsonBody(request, 16_384);
            const { car, rotatedAdminKey, settingsChanged } = await registry.updateCar(slug, body, { now });
            if (rotatedAdminKey) {
              pool.invalidate(car.slug);
            }
            if (settingsChanged) {
              await pool.syncCarSettings(car, { now });
            }
            if (car.status === 'disabled') {
              pool.invalidate(car.slug);
            }
            return finish(
              adminJsonRes({
                ok: true,
                car: formatCarPublicRecord(car, fleetOrigin),
                rotatedAdminKey,
                ...(rotatedAdminKey ? { adminKey: car.adminKey } : {}),
              }),
            );
          }

          if (request.method === 'DELETE') {
            const body = await readJsonBody(request, 8192);
            const existing = await registry.getCarBySlug(slug);
            if (!existing) return finish(adminJsonRes({ error: 'Car not found.' }, 404));
            if (String(body?.confirmSlug || '').trim() !== existing.slug) {
              return finish(adminJsonRes({ error: 'Confirmation slug does not match.' }, 400));
            }
            const purgeData = body?.purgeData !== false;
            await registry.deleteCar(existing.slug);
            if (purgeData) {
              pool.removeCarFiles(existing.slug);
            } else {
              pool.invalidate(existing.slug);
            }
            return finish(adminJsonRes({ ok: true, slug: existing.slug, purgedData: purgeData }));
          }
        }

        if (request.method === 'PATCH' && path === '/api/fleet/settings') {
          const body = await readJsonBody(request, 16_384);
          const settings = await registry.updateFleetSettings(body, { now });
          let appliedWebhookCars = null;
          if (body?.applyWebhookToAll === true) {
            const activeCars = await registry.listCars({ includeDisabled: false });
            const applied = await pool.applyWebhookToAll(activeCars, settings.defaultWebhookUrl, now);
            appliedWebhookCars = applied.updatedCount;
          }
          return finish(
            adminJsonRes({
              ok: true,
              settings,
              ...(appliedWebhookCars !== null ? { appliedWebhookCars } : {}),
            }),
          );
        }

        return finish(adminJsonRes({ error: 'Not found.' }, 404));
      }

      return finish(adminJsonRes({ error: 'Not found.' }, 404));
    } catch (err) {
      if (err instanceof HttpError) {
        return finish(adminJsonRes({ error: err.message }, err.status));
      }
      console.error('[agy-family:fleet] request failed', err);
      return finish(adminJsonRes({ error: 'Internal server error.' }, 500));
    }
  };
}
