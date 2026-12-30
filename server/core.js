// What happens to every request, whichever server it arrives through.
import { config } from './config.js';
import { one, run } from './db.js';
import { Refuse, headers, sameSite, readCookie, makeCookie, sha, sameVisitor } from './security.js';
import { routes } from './routes.js';

// A light overall limit per address, kept in memory so ordinary reading costs no database writes.
const seen = new Map();
let since = Date.now();
function busy(who) { if (Date.now() - since > 3e5) { seen.clear(); since = Date.now(); } const n = (seen.get(who) || 0) + 1; seen.set(who, n); if (n > 6000) throw new Refuse(429, 'Too many requests. Please slow down.'); }

// req: { method, url, headers, ip, body(max) }. Returns { status, headers, data } or { status, headers, parts, part(i) } for a file.
export async function answer(req) {
  const reply = (status, type, data, more = {}) => ({ status, headers: { ...headers, 'Content-Type': type, ...more }, data });
  let path = '?';
  try {
    if (!URL.canParse(req.url, 'http://x')) throw new Refuse(400, 'Bad address.');
    const url = new URL(req.url, 'http://x'); path = url.pathname;
    if (path === '/healthz') return reply(200, 'text/plain', 'ok');

    if (!path.startsWith('/api/')) return reply(404, 'text/plain; charset=utf-8', 'Not found');

    const who = sameVisitor(req.ip);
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
      raw = await req.body(upload ? config.maxFileBytes : 64 * 1024);
      if (!upload) {
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Refuse(415, 'Expected JSON.');
        try { b = JSON.parse(raw.toString() || '{}'); } catch { throw new Refuse(400, 'That could not be read.'); }
        if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Refuse(400, 'That could not be read.');
      }
    }
    const out = await route({ b, raw, q: url.searchParams, s, ip: who, param: m?.[2] });
    const more = { 'Cache-Control': 'no-store' };
    if (out.file) return { ...reply(200, out.file.mime, null, { ...more, 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': out.file.show ? 'private, max-age=600' : 'no-store', Vary: 'Cookie', 'Content-Disposition': `${out.file.show ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(out.file.name)}`, 'Content-Length': String(out.file.size) }), parts: out.file.parts, part: out.file.part };
    if (out.cookie && s) await run('DELETE FROM sessions WHERE id=?', s.id);   // a new sign-in replaces the old one
    if (out.cookie) { more['Set-Cookie'] = makeCookie(...out.cookie); delete out.cookie; }
    return reply(200, 'application/json; charset=utf-8', JSON.stringify(out), more);
  } catch (e) {
    if (!(e instanceof Refuse)) console.error(new Date().toISOString(), req.method, path, e);   // details go to the private log, never to the visitor
    return reply(e.status || 500, 'application/json; charset=utf-8', JSON.stringify({ error: e instanceof Refuse ? e.message : 'Something went wrong on our side. Please try again.' }), { 'Cache-Control': 'no-store', ...(e.status === 413 && { Connection: 'close' }) });
  }
}
