// A quick health check of the live site. It changes nothing. Run "npm run smoke", or let GitHub run it every day.
const B = (process.argv[2] || 'https://bellbook.bellbook-diary.workers.dev').replace(/\/$/, ''); let bad = 0;
const check = async (name, fn) => { const t = Date.now(); try { const why = await fn(); if (why) throw new Error(why); console.log(`OK   ${name} (${Date.now() - t} ms)`); } catch (e) { bad++; console.log(`FAIL ${name}: ${e.message}`); } };
const get = (p, o) => fetch(B + p, { signal: AbortSignal.timeout(15000), ...o });
await check('front page', async () => { const r = await get('/'); return r.status !== 200 ? 'status ' + r.status : !(await r.text()).includes('app.js') && 'wrong page'; });
await check('safety headers', async () => { const h = (await get('/')).headers; return ['content-security-policy', 'strict-transport-security', 'x-frame-options', 'x-content-type-options'].filter(k => !h.get(k)).join(', '); });
await check('page files', async () => { for (const p of ['/app.js', '/legal.js', '/styles.css', '/fonts/bellbook-sans-400.woff2', '/art/bell.svg']) { const r = await get(p); if (r.status !== 200) return `${p} gave ${r.status}`; } });
await check('diary and database answer', async () => { const r = await get('/api/me'); return r.status !== 200 ? 'status ' + r.status : (await r.json()).role !== null && 'unexpected answer'; });
await check('sign-in works and refuses a wrong password', async () => { const r = await get('/api/enter', { method: 'POST', headers: { origin: B, 'x-requested-with': 'bellbook', 'content-type': 'application/json' }, body: JSON.stringify({ role: 'student', code: 'S-SMOKE-' + Date.now(), password: 'x' }) }); return ![401, 429].includes(r.status) && 'status ' + r.status; });
await check('private things stay private', async () => { for (const [p, s] of [['/.env', 404], ['/server/config.js', 404], ['/api/school/export', 401], ['/api/items', 401]]) { const r = await get(p); if (r.status !== s) return `${p} gave ${r.status}`; } });
process.exit(bad ? 1 : 0);
