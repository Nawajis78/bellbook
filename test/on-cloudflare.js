// Starts Cloudflare's local runtime, reads test emails from its log, and looks into its database file.
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export async function start() {
  const dir = mkdtempSync(join(tmpdir(), 'bellbook-cf-')), port = 20000 + process.pid % 20000, outbox = [];
  const p = spawn('npx', ['wrangler', 'dev', '--port', port, '--persist-to', dir, '--var', 'NODE_ENV:development', '--show-interactive-dev-session=false'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const read = d => { log += d; if (process.env.SHOW) process.stderr.write(d); for (const m of log.matchAll(/--- Email to (\S+) ---\n([\s\S]*?)\n---(?=\s)/g)) outbox.push({ to: m[1], text: m[2] }); const e = log.lastIndexOf('\n---\n'); if (e >= 0) log = log.slice(e + 5); };
  p.stdout.on('data', read); p.stderr.on('data', read);
  const base = 'http://localhost:' + port, stop = () => { try { process.kill(-p.pid); } catch {} };
  for (let i = 0; ; i++) { if (await fetch(base + '/healthz').then(r => r.ok, () => false)) break; if (i > 120) { stop(); throw new Error('Cloudflare runtime did not start:\n' + log); } await new Promise(r => setTimeout(r, 500)); }
  const find = d => readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? find(join(d, f.name)) : join(d, f.name));
  const { DatabaseSync } = await import('node:sqlite'), file = find(dir).find(f => /Diary.*\/[0-9a-f]{64}\.sqlite$/.test(f));
  const all = async (q, ...a) => { const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare(q).all(...a); } finally { db.close(); } };
  // The email shows up in the log a moment after the answer.
  let seen = 0;
  const mailArrives = async () => { for (let i = 0; i < 60 && outbox.length <= seen; i++) await new Promise(r => setTimeout(r, 50)); seen = outbox.length; };
  return { mailArrives, base, outbox, all, one: async (...a) => (await all(...a))[0], stop };
}
