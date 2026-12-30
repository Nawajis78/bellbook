import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, productionProblems } from './config.js';
import { setup, sweep, one } from './db.js';
import { Refuse, headers, sameSite, readCookie, makeCookie, sha, ip } from './security.js';
import { routes } from './routes.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PAGES = { '/': 'index.html', '/app.js': 'app.js', '/legal.js': 'legal.js', '/styles.css': 'styles.css' };   // only these files are ever served
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

function body(req, max) {
  return new Promise((ok, fail) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > max) { fail(new Refuse(413, 'That is too large. Files can be up to 10 MB.')); req.pause(); } else parts.push(d); });
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', fail);
  });
}

// A light overall limit per address, kept in memory so ordinary reading costs no database writes.
const seen = new Map();
setInterval(() => seen.clear(), 3e5).unref();
function busy(who) { const n = (seen.get(who) || 0) + 1; seen.set(who, n); if (n > 6000) throw new Refuse(429, 'Too many requests. Please slow down.'); }

async function handle(req, res) {
  const reply = (status, type, data, more = {}) => { res.writeHead(status, { ...headers, 'Content-Type': type, ...more }); res.end(data); };
  let path = '?';
  try {
    if (!URL.canParse(req.url, 'http://x')) throw new Refuse(400, 'Bad address.');
    const url = new URL(req.url, 'http://x'); path = url.pathname;
    if (config.prod && path !== '/healthz' && req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'].split(',')[0] !== 'https')
      return reply(308, 'text/plain', '', { Location: config.siteUrl + '/' });
    if (path === '/healthz') return reply(200, 'text/plain', 'ok');

    if (!path.startsWith('/api/')) {
      const file = PAGES[path] || (/^\/(fonts\/[a-z0-9-]+\.woff2|art\/[a-z]+\.svg)$/.test(path) && path.slice(1));
      if (req.method !== 'GET' || !file) return reply(404, 'text/plain; charset=utf-8', 'Not found');
      const data = await readFile(join(PUBLIC, file)).catch(() => null);
      if (!data) return reply(404, 'text/plain; charset=utf-8', 'Not found');
      return reply(200, MIME[extname(file)], data, { 'Cache-Control': file.startsWith('fonts') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    }

    const who = ip(req);
    busy(who);
    const write = req.method !== 'GET';
    if (write && !sameSite(req)) throw new Refuse(403, 'This request did not come from the diary website.');
    const m = path.match(/^(\/api\/(?:items|files))\/([a-f0-9]{24})$/);
    const route = routes[`${req.method} ${m ? m[1] + '/:id' : path}`];
    if (!Object.hasOwn(routes, `${req.method} ${m ? m[1] + '/:id' : path}`)) throw new Refuse(404, 'Not found.');

    const token = readCookie(req);
    const s = token && await one('SELECT * FROM sessions WHERE id=? AND expires>?', sha(token), Date.now()) || null;
    let b = {}, raw;
    if (write) {
      const upload = path === '/api/files';
      if (upload && (!s || s.role === 'student')) throw new Refuse(s ? 403 : 401, 'You do not have permission to do that.');
      raw = await body(req, upload ? config.maxFileBytes : 64 * 1024);
      if (!upload) {
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Refuse(415, 'Expected JSON.');
        try { b = JSON.parse(raw.toString() || '{}'); } catch { throw new Refuse(400, 'That could not be read.'); }
        if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Refuse(400, 'That could not be read.');
      }
    }
    const out = await route({ b, raw, q: url.searchParams, s, ip: who, param: m?.[2] });
    const more = { 'Cache-Control': 'no-store' };
    if (out.file) return reply(200, out.file.mime, out.file.data, { ...more, 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': out.file.show ? 'private, max-age=600' : 'no-store', Vary: 'Cookie', 'Content-Disposition': `${out.file.show ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(out.file.name)}` });
    if (out.cookie) { more['Set-Cookie'] = makeCookie(...out.cookie); delete out.cookie; }
    reply(200, MIME['.html'].replace('text/html', 'application/json'), JSON.stringify(out), more);
  } catch (e) {
    if (!(e instanceof Refuse)) console.error(new Date().toISOString(), req.method, path, e);   // details go to the private log, never to the visitor
    if (!res.headersSent) reply(e.status || 500, 'application/json; charset=utf-8', JSON.stringify({ error: e instanceof Refuse ? e.message : 'Something went wrong on our side. Please try again.' }), { 'Cache-Control': 'no-store', ...(e.status === 413 && { Connection: 'close' }) });
  }
}

if (config.prod) {
  const bad = productionProblems();
  if (bad.length) { console.error('The site will not start until these are fixed:\n- ' + bad.join('\n- ')); process.exit(1); }
}
await setup(); await sweep();
setInterval(() => sweep().catch(console.error), 36e5).unref();
export const server = http.createServer({ requestTimeout: 60000, headersTimeout: 15000 }, handle);
server.listen(config.port, () => { if (!process.env.QUIET) console.log(`Open http://localhost:${config.port}`); });
