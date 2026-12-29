import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const PROXY_HEADERS_ALL = new Set([
  'cf-connecting-ip',
  'cf-ipcountry',
  'x-forwarded-for',
  'x-real-ip',
  'x-forwarded-host',
  'x-forwarded-proto',
]);
const CLOUDFLARE_ONLY_HEADERS = new Set(['cf-connecting-ip', 'cf-ipcountry']);
const SAFE_HOST_RE = /^[A-Za-z0-9.\-:\[\]]{1,255}$/;
const COMPRESSIBLE_CT_RE = /^(?:text\/|application\/(?:json|javascript|xml)|image\/svg\+xml)/i;
const MIN_COMPRESS_BYTES = 1024;
const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

function negotiateEncoding(acceptHeader) {
  if (!acceptHeader) return '';
  const lower = String(acceptHeader).toLowerCase();
  if (/\bbr\b(?![^,]*;\s*q=0(?:\.0+)?\b)/.test(lower)) return 'br';
  if (/\bgzip\b(?![^,]*;\s*q=0(?:\.0+)?\b)/.test(lower)) return 'gzip';
  return '';
}

function appendVaryHeader(existing, token) {
  if (!existing) return token;
  const parts = String(existing)
    .split(',')
    .map((s) => s.trim().toLowerCase());
  if (parts.includes('*') || parts.includes(token.toLowerCase())) return existing;
  return `${existing}, ${token}`;
}

function lastForwardedHop(rawValue) {
  const parts = String(rawValue || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : '';
}

export function createNodeHttpServer({
  app,
  port = 8787,
  trustProxy = '',
  maxBodyBytes = DEFAULT_MAX_BODY_BYTES,
} = {}) {
  if (typeof app !== 'function') {
    throw new Error('createNodeHttpServer requires a Web Fetch app handler function.');
  }

  const trustProxyMode = String(trustProxy === true ? 'true' : trustProxy || '').trim().toLowerCase();
  const trustProxyEnabled = ['1', 'true', 'yes', 'cloudflare'].includes(trustProxyMode);
  const trustCloudflare = trustProxyMode === 'cloudflare';

  const server = createServer(async (req, res) => {
    try {
      const rawPath = req.url || '/';
      if (!rawPath.startsWith('/') || rawPath.startsWith('//') || /[\r\n\0]/.test(rawPath)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid request URL' }));
        return;
      }

      const rawProto = trustProxyEnabled
        ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase()
        : '';
      const proto = rawProto === 'https' || rawProto === 'http' ? rawProto : 'http';
      const candidateHost = String(
        (trustProxyEnabled ? req.headers['x-forwarded-host'] : '') || req.headers.host || '',
      )
        .split(',')[0]
        .trim();
      const reqHost = SAFE_HOST_RE.test(candidateHost) ? candidateHost : `127.0.0.1:${port}`;
      const url = new URL(rawPath, `${proto}://${reqHost}`);

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        const lk = k.toLowerCase();
        if (!trustProxyEnabled && PROXY_HEADERS_ALL.has(lk)) continue;
        if (trustProxyEnabled && !trustCloudflare && CLOUDFLARE_ONLY_HEADERS.has(lk)) continue;
        headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      }

      // Under single-hop TRUST_PROXY=1 (e.g. Nginx), prefer X-Real-IP or the rightmost
      // X-Forwarded-For hop so clients cannot spoof a forged leftmost X-Forwarded-For.
      if (trustProxyEnabled && !trustCloudflare) {
        const realIp = (headers.get('x-real-ip') || '').trim();
        if (realIp) {
          headers.set('x-forwarded-for', realIp);
        } else {
          const xff = headers.get('x-forwarded-for');
          if (xff) {
            const rightHop = lastForwardedHop(xff);
            if (rightHop) headers.set('x-forwarded-for', rightHop);
            else headers.delete('x-forwarded-for');
          }
        }
      }

      if (!headers.has('cf-connecting-ip') && !headers.has('x-forwarded-for') && !headers.has('x-real-ip')) {
        const rawAddr = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '').trim();
        if (rawAddr) headers.set('x-real-ip', rawAddr);
      }

      let body = undefined;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const declaredLength = Number(req.headers['content-length']);
        if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Payload too large' }));
          req.resume();
          return;
        }
        const chunks = [];
        let total = 0;
        for await (const chunk of req) {
          total += chunk.length;
          if (total > maxBodyBytes) {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Payload too large' }));
            return;
          }
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks);
      }

      const webReq = new Request(url.toString(), {
        method: req.method,
        headers,
        body,
      });

      const webRes = await app(webReq);
      const outHeaders = {};
      webRes.headers.forEach((v, k) => {
        if (k.toLowerCase() === 'set-cookie') return;
        outHeaders[k] = v;
      });
      if (typeof webRes.headers.getSetCookie === 'function') {
        const setCookies = webRes.headers.getSetCookie();
        if (setCookies.length > 0) outHeaders['set-cookie'] = setCookies;
      } else {
        const singleCookie = webRes.headers.get('set-cookie');
        if (singleCookie) outHeaders['set-cookie'] = singleCookie;
      }

      let buf = Buffer.from(await webRes.arrayBuffer());
      const contentType = String(outHeaders['content-type'] || '');
      if (COMPRESSIBLE_CT_RE.test(contentType) && !outHeaders['content-encoding']) {
        outHeaders.vary = appendVaryHeader(outHeaders.vary, 'Accept-Encoding');
        if (req.method !== 'HEAD' && buf.length >= MIN_COMPRESS_BYTES) {
          const enc = negotiateEncoding(req.headers['accept-encoding']);
          if (enc === 'br') {
            const compressed = await brotliCompressAsync(buf, {
              params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 },
            });
            if (compressed.length < buf.length) {
              buf = compressed;
              outHeaders['content-encoding'] = 'br';
              outHeaders['content-length'] = String(buf.length);
            }
          } else if (enc === 'gzip') {
            const compressed = await gzipAsync(buf, { level: 6 });
            if (compressed.length < buf.length) {
              buf = compressed;
              outHeaders['content-encoding'] = 'gzip';
              outHeaders['content-length'] = String(buf.length);
            }
          }
        }
      }

      res.writeHead(webRes.status, outHeaders);
      res.end(req.method === 'HEAD' || buf.length === 0 ? undefined : buf);
    } catch (err) {
      console.error('[agy-family] unhandled server error', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      } else {
        res.destroy();
      }
    }
  });

  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 65_000;

  return server;
}
