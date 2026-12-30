// Run "npm run check" before going live. It looks for leaked keys (files and git history), checks the live settings and known holes in libraries.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { productionProblems } from '../server/config.js';
let bad = 0; const say = (ok, t, more = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FIX '} ${t}${more ? '\n     ' + more : ''}`); };
const run = (c, a) => { try { return { ok: true, out: execFileSync(c, a, { encoding: 'utf8', maxBuffer: 2e8, stdio: ['ignore', 'pipe', 'ignore'] }) }; } catch (e) { return { ok: false, out: String(e.stdout || '') }; } };
const KEY = /xkeysib-[a-f0-9]{20,}|eyJ[\w-]{15,}\.[\w-]{15,}\.[\w-]{10,}|sk-[\w-]{20,}|AKIA[A-Z0-9]{16}|ghp_\w{30,}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:DATABASE_TOKEN|BREVO_API_KEY)=\S{6,}/;
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(f => ['node_modules', '.git', 'data', 'fonts'].includes(f.name) || (/^\.env/.test(f.name) && f.name !== '.env.example') ? [] : f.isDirectory() ? walk(`${d}/${f.name}`) : [`${d}/${f.name}`]);
const leaks = walk('.').filter(f => KEY.test(readFileSync(f, 'utf8'))); say(!leaks.length, 'No keys written in the code', leaks.join(', '));
if (existsSync('.git')) {
  const tracked = run('git', ['ls-files']).out.split('\n').filter(f => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example') || /\.db/.test(f)); say(!tracked.length, 'No .env or database file is saved in git', tracked.join(', '));
  say(!KEY.test(run('git', ['log', '-p', '--all']).out), 'No keys anywhere in the git history', 'If this fails, replace the key at its provider first. Deleting the line is not enough.');
}
const audit = run('npm', ['audit', '--omit=dev', '--audit-level=high']); say(audit.ok, 'No known serious holes in the libraries', audit.ok ? '' : 'Run npm audit, or check your internet connection.');
if (process.env.NODE_ENV === 'production') { const p = productionProblems(); say(!p.length, 'Live settings are safe', p.join('\n     ')); } else console.log('--   Live settings not checked. Run this again on the live server, where NODE_ENV=production.');
process.exit(bad ? 1 : 0);
