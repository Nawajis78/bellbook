// Runs Bellbook on Cloudflare. The pages in public/ are served by Cloudflare itself. Everything under /api/ goes to
// one Durable Object, which holds the whole diary database and has enough computing time to scramble passwords properly.
import { DurableObject } from 'cloudflare:workers';
import { config, workerProblems } from './config.js';
import { use, setup, sweep } from './db.js';
import { Refuse, headers } from './security.js';
import { answer } from './core.js';

export default {
  fetch(request, env) {
    if (config.prod && new URL(request.url).protocol !== 'https:') return Response.redirect(request.url.replace(/^http:/, 'https:'), 308);
    if (!new URL(request.url).pathname.startsWith('/api/') && ['GET', 'HEAD'].includes(request.method) && new URL(request.url).pathname !== '/healthz') return env.ASSETS.fetch(request);
    return env.DIARY.get(env.DIARY.idFromName('main')).fetch(request);
  },
};

const plain = v => v instanceof Uint8Array ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v ?? null;
const BIG = 3;                                                // uploads handled at the same time, so memory cannot run out

export class Diary extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql, all = (q, args) => sql.exec(q, ...args.map(plain)).toArray();
    use({ all, batch: list => ctx.storage.transactionSync(() => { for (const [q, ...args] of list) all(q, args); }), script: q => { sql.exec(q); } });
    this.bad = config.prod ? workerProblems() : [];
    if (this.bad.length) console.error('The diary stays closed until these are fixed:\n- ' + this.bad.join('\n- '));
    this.uploads = 0; this.waiting = [];
    ctx.blockConcurrencyWhile(async () => { await setup(); await this.clean(); });
  }
  async clean() { this.cleaned = Date.now(); await sweep(); }

  async fetch(request) {
    const url = new URL(request.url);
    if (this.bad.length && url.pathname.startsWith('/api/')) return Response.json({ error: 'Bellbook is not open yet. The person who runs this site still has to finish its settings.' }, { status: 503, headers: { ...headers, 'Cache-Control': 'no-store' } });
    if (Date.now() - this.cleaned > 36e5) await this.clean();
    const upload = url.pathname === '/api/files' && request.method === 'POST';
    if (upload && ++this.uploads > BIG) await new Promise(r => this.waiting.push(r));
    try {
      const h = Object.fromEntries(request.headers);
      const out = await answer({
        method: request.method, url: url.pathname + url.search, headers: h, site: url.origin,
        ip: h['cf-connecting-ip'] && config.prod ? h['cf-connecting-ip'] : h['x-forwarded-for'] || '?',   // Cloudflare sets the first one itself; visitors cannot fake it
        body: max => readBody(request, max),
      });
      const data = out.parts ? new ReadableStream({ i: 0, async pull(c) { if (this.i >= out.parts) return c.close(); c.enqueue(new Uint8Array(await out.part(this.i++))); } }) : out.data;
      return new Response(data, { status: out.status, headers: out.headers });
    } finally { if (upload) { this.uploads--; this.waiting.shift()?.(); } }
  }
}

async function readBody(request, max) {
  const large = () => new Refuse(413, 'That is too large. Files can be up to 10 MB.');
  if (Number(request.headers.get('content-length')) > max) throw large();
  const parts = []; let size = 0;
  if (request.body) for await (const p of request.body) { size += p.length; if (size > max) throw large(); parts.push(p); }
  return Buffer.concat(parts);
}
