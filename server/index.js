// Runs Bellbook on an ordinary computer or Node host. worker.js does the same job on Cloudflare.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, productionProblems } from './config.js';
import { use, setup, sweep } from './db.js';
import { openDatabase } from './db-libsql.js';
import { Refuse, headers, ip } from './security.js';
import { answer } from './core.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PAGES = { '/': 'index.html', '/app.js': 'app.js', '/legal.js': 'legal.js', '/styles.css': 'styles.css', '/robots.txt': 'robots.txt', '/sitemap.xml': 'sitemap.xml', '/art/share.png': 'art/share.png', '/art/touch.png': 'art/touch.png' };   // only these files are ever served
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };

function body(req, max) {
  return new Promise((ok, fail) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > max) { fail(new Refuse(413, 'That is too large. Files can be up to 10 MB.')); req.pause(); } else parts.push(d); });
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', fail);
  });
}

async function handle(req, res) {
  const send = (status, more, data) => { res.writeHead(status, { ...headers, ...more }); res.end(data); };
  try {
    const path = URL.canParse(req.url, 'http://x') ? new URL(req.url, 'http://x').pathname : '';
    if (config.prod && path !== '/healthz' && req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'].split(',')[0] !== 'https')
      return send(308, { Location: config.siteUrl + '/' });
    const file = Object.hasOwn(PAGES, path) ? PAGES[path] : /^\/(fonts\/[a-z0-9-]+\.woff2|art\/[a-z]+\.svg)$/.test(path) && path.slice(1);
    const data = req.method === 'GET' && file && await readFile(join(PUBLIC, file)).catch(() => null);
    if (data) return send(200, { 'Content-Type': MIME[extname(file)], 'Cache-Control': file.startsWith('fonts') ? 'public, max-age=31536000, immutable' : 'no-cache' }, data);

    if (!path.startsWith('/api/') && path !== '/healthz') return send(404, { 'Content-Type': MIME['.html'] }, req.method === 'GET' ? await readFile(join(PUBLIC, '404.html')) : '');

    const out = await answer({ method: req.method, url: req.url, headers: req.headers, ip: ip(req), site: config.siteUrl || `http://${req.headers.host}`, body: max => body(req, max) });
    res.writeHead(out.status, out.headers);
    if (out.parts) for (let i = 0; i < out.parts && !res.destroyed; i++) { if (!res.write(await out.part(i))) await Promise.race([new Promise(r => res.once('drain', r)), new Promise(r => res.once('close', r))]); }
    res.end(out.data ?? undefined);
  } catch (e) { console.error(new Date().toISOString(), e); if (!res.headersSent) send(500, {}, ''); else res.destroy(); }
}

if (config.prod) {
  const bad = productionProblems();
  if (bad.length) { console.error('The site will not start until these are fixed:\n- ' + bad.join('\n- ')); process.exit(1); }
}
use(openDatabase());
await setup(); await sweep();
setInterval(() => sweep().catch(console.error), 36e5).unref();
export const server = http.createServer({ requestTimeout: 60000, headersTimeout: 15000 }, handle);
server.listen(config.port, () => { if (!process.env.QUIET) console.log(`Open http://localhost:${config.port}`); });
