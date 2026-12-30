import { test, after } from 'node:test';
import assert from 'node:assert/strict';
// "npm test" checks the ordinary server. "npm run test:cloudflare" checks the same things inside Cloudflare's own runtime.
const { base, outbox, one, all, stop, mailArrives, run, newCode } = await (await import(process.env.TARGET === 'cloudflare' ? './on-cloudflare.js' : './on-node.js')).start();
let n = 0;
after(stop);

function browser(ip = `10.0.0.${++n}`) {
  let cookie = '';
  const go = async (method, path, body, extra = {}) => {
    const isFile = Buffer.isBuffer(body);
    const r = await fetch(base + path, { method, headers: { cookie, 'x-forwarded-for': ip, origin: base, 'x-requested-with': 'bellbook', 'content-type': isFile ? 'application/octet-stream' : 'application/json', ...extra }, body: method === 'GET' ? undefined : isFile ? body : JSON.stringify(body ?? {}) });
    if (r.ok && /register|forgot/.test(path)) await mailArrives?.();
    const c = r.headers.get('set-cookie'); if (c) { go.setCookie = c; cookie = c.split(';')[0]; }
    const buf = Buffer.from(await r.arrayBuffer()); let json = {}; try { json = JSON.parse(buf); } catch {}
    return { status: r.status, json, buf, headers: r.headers };
  };
  return go;
}
async function makeSchool(name) {
  const boss = browser(), email = `${name.toLowerCase()}@school.example`;
  const reg = await boss('POST', '/api/school/register', { name: name + ' School', email, password: 'a-long-secret-1', agree: true });
  assert.equal(reg.status, 200, JSON.stringify(reg.json));
  const code = outbox.at(-1).text.match(/\d{6}/)[0];
  assert.equal((await boss('POST', '/api/school/verify', { ticket: reg.json.ticket, code })).status, 200);
  await boss('POST', '/api/school/access', { who: 'student', password: 'student-pass' });
  let me = (await boss('POST', '/api/school/access', { who: 'staff', password: 'teacher-pass' })).json;
  me = (await boss('POST', '/api/teachers', { name: 'Ms Roy', classes: [me.classes[0].id], subjects: [me.subjects[0].id] })).json;
  me = (await boss('POST', '/api/teachers', { name: 'Mr Ali', classes: [me.classes[0].id], subjects: [me.subjects[0].id] })).json;
  const student = browser(), teacher = browser();
  assert.equal((await student('POST', '/api/enter', { role: 'student', code: me.studentCode, password: 'student-pass' })).status, 200);
  assert.equal((await teacher('POST', '/api/enter', { role: 'staff', code: me.staffCode, password: 'teacher-pass' })).status, 200);
  await teacher('POST', '/api/staff/name', { teacher: me.teachers.find(t => t.name === 'Ms Roy').id });
  const post = { class: me.classes[0].id, subject: me.subjects[0].id, type: 'homework', title: 'Read page 4', details: '', day: '2027-01-05', due: '2027-01-06' };
  return { boss, student, teacher, me, post, email, list: `/api/items?class=${me.classes[0].id}&from=2027-01-01&to=2027-01-31` };
}
let A, B;
test('a school can register, share codes, and teachers can post for students to read', async () => {
  A = await makeSchool('Lotus'); B = await makeSchool('Neem');
  const f = await A.teacher('POST', '/api/files?name=' + encodeURIComponent('../नोट्स<b>.exe'), Buffer.concat([Buffer.from('%PDF-1.7 '), Buffer.alloc(1300000, 7)]));
  assert.equal(f.status, 200); assert.equal(f.json.name, '..नोट्सb.pdf');
  const p = await A.teacher('POST', '/api/items', { ...A.post, files: [f.json.id] }); assert.equal(p.status, 200, JSON.stringify(p.json)); A.item = p.json.id; A.file = f.json.id;
  const seen = (await A.student('GET', A.list)).json.items; assert.equal(seen.length, 1); assert.equal(seen[0].by, 'Ms Roy');
  const d = await A.student('GET', '/api/files/' + f.json.id); assert.equal(d.buf.length, 1300009); assert.match(d.headers.get('content-disposition'), /^attachment/);
});
test('students can only read', async () => {
  for (const [m, p, b] of [['POST', '/api/items', A.post], ['DELETE', '/api/items/' + A.item], ['PUT', '/api/items/' + A.item, A.post], ['POST', '/api/teachers', {}], ['POST', '/api/lists', {}], ['POST', '/api/school/access', { who: 'student', password: 'hacked-pass' }], ['POST', '/api/school/delete', {}], ['POST', '/api/staff/name', {}]]) assert.equal((await A.student(m, p, b)).status, 403, p);
  assert.equal((await A.student('POST', '/api/files?name=a.pdf', Buffer.from('%PDF-'))).status, 403);
  const me = (await A.student('GET', '/api/me')).json; assert.equal(me.staffCode, undefined); assert.equal(me.teachers, undefined);
});
test('teachers cannot reach the school controls, other teachers\' posts, or classes that are not theirs', async () => {
  for (const p of ['/api/teachers', '/api/lists', '/api/school/access', '/api/school/delete']) assert.equal((await A.teacher('POST', p, {})).status, 403);
  assert.equal((await A.teacher('POST', '/api/items', { ...A.post, class: A.me.classes[1].id })).status, 403);
  assert.equal((await A.teacher('POST', '/api/items', { ...A.post, subject: A.me.subjects[1].id })).status, 403);
  await A.teacher('POST', '/api/staff/name', { teacher: A.me.teachers.find(t => t.name === 'Mr Ali').id });
  assert.equal((await A.teacher('DELETE', '/api/items/' + A.item)).status, 403);
  await A.teacher('POST', '/api/staff/name', { teacher: A.me.teachers.find(t => t.name === 'Ms Roy').id });
});
test('one school can never see or change another', async () => {
  assert.equal((await B.student('GET', A.list)).status, 404);
  assert.equal((await B.student('GET', '/api/files/' + A.file)).status, 404);
  assert.equal((await B.boss('DELETE', '/api/items/' + A.item)).status, 404);
  assert.equal((await B.boss('PUT', '/api/items/' + A.item, B.post)).status, 404);
  assert.equal((await B.boss('POST', '/api/items', { ...B.post, class: A.me.classes[0].id })).status, 404);
  assert.equal((await B.boss('POST', '/api/teachers', { remove: A.me.teachers[0].id })).status, 404);
  assert.equal((await B.teacher('POST', '/api/staff/name', { teacher: A.me.teachers[0].id })).status, 404);
});
test('nobody gets in without a session', async () => { const x = browser(); assert.equal((await x('GET', A.list)).status, 401); assert.equal((await x('GET', '/api/files/' + A.file)).status, 401); assert.equal((await x('POST', '/api/items', A.post)).status, 401); });
test('requests from another website are refused', async () => {
  assert.equal((await A.boss('POST', '/api/lists', { list: 'classes', name: 'Evil' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await A.boss('POST', '/api/lists', { list: 'classes', name: 'Evil' }, { 'x-requested-with': '' })).status, 403);
  const r = await A.boss('GET', '/api/me', null, { origin: 'https://evil.example' }); assert.equal(r.headers.get('access-control-allow-origin'), null);
});
test('SQL and script text is stored as plain text', async () => {
  const title = `'); DROP TABLE items;-- <img src=x onerror=alert(1)>`;
  assert.equal((await A.teacher('POST', '/api/items', { ...A.post, title })).status, 200);
  assert.ok((await A.student('GET', A.list)).json.items.some(i => i.title === title));
  assert.equal((await browser()('POST', '/api/enter', { role: 'student', code: `' OR 1=1 --`, password: 'x' })).status, 401);
});
test('bad links, dates and files are refused', async () => {
  for (const x of [{ link: 'javascript:alert(1)' }, { link: 'http://a.example' }, { day: '2027-02-31' }, { due: '2026-01-01' }, { title: '' }, { type: 'virus' }, { title: 'a'.repeat(200) }]) assert.equal((await A.teacher('POST', '/api/items', { ...A.post, ...x })).status, 400, JSON.stringify(x));
  for (const x of ['<html><script>1</script>', '<svg onload=1>', 'MZ program', 'PK\x03\x04 word/ vbaProject']) assert.equal((await A.teacher('POST', '/api/files?name=a.pdf', Buffer.from(x, 'latin1'))).status, 415);
  assert.equal((await A.teacher('POST', '/api/files?name=a.pdf', Buffer.alloc(10 * 1024 * 1024 + 9, 1)).catch(() => ({ status: 413 }))).status, 413);
});
const L = (t, pad = 80) => Buffer.concat([Buffer.from(t, 'latin1'), Buffer.alloc(pad, 32)]);
test('every ordinary photo and file type can be uploaded, and is named by what it really is', async () => {
  const good = { jpg: L('\xff\xd8\xff\xe0'), png: L('\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x0a\0\0\0\x0a'), gif: L('GIF89a\x0a\0\x0a\0'), webp: L('RIFF1234WEBP'), avif: L('\0\0\0 ftypavif'), heic: L('\0\0\0 ftypheic'), bmp: L('BM1234\0\0\0\0'), tiff: L('II*\0'), pdf: L('%PDF-1.7'), docx: L('PK\x03\x04 word/document.xml'), pptx: L('PK\x03\x04 ppt/slides'), xlsx: L('PK\x03\x04 xl/workbook.xml'), odt: L('PK\x03\x04' + 'x'.repeat(26) + 'mimetypeapplication/vnd.oasis.opendocument.text'), mp3: L('ID3'), m4a: L('\0\0\0 ftypM4A '), wav: L('RIFF1234WAVE'), ogg: L('OggS'), mp4: L('\0\0\0 ftypisom'), mov: L('\0\0\0 ftypqt  '), webm: L('\x1a\x45\xdf\xa3') };
  for (const [ext, buf] of Object.entries(good)) { const r = await A.teacher('POST', '/api/files?name=thing.exe', buf); assert.equal(r.status, 200, ext + JSON.stringify(r.json)); assert.equal(r.json.name, 'thing.' + ext); }
  assert.equal((await A.teacher('POST', '/api/files?name=notes.txt', Buffer.from('Bring a ruler. é'))).json.name, 'notes.txt'); assert.equal((await A.teacher('POST', '/api/files?name=m.csv', Buffer.from('a,b\n1,2'))).json.name, 'm.csv');
});
test('files that can hide programs are refused, whatever they are called', async () => {
  const bad = ['MZ\x90\0', '\x7fELF', '#!/bin/sh\nrm', '<?xml version="1.0"?><svg onload="x">', 'hello <script>x</script>', '<!DOCTYPE html>', 'PK\x03\x04 evil.exe', 'PK\x03\x04 classes.dex AndroidManifest.xml', 'PK\x03\x04 word/ vbaProject.bin', 'PK\x03\x04 xl/ activeX/', '\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1', '%PDF-1.7 /JavaScript (x)', '%PDF-1.7 /Launch', '\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\x0f\0\0\0\x0f\0\0', 'text\0binary', ''];
  for (const b of bad) for (const n of ['photo.jpg', 'a.pdf', 'a.txt']) assert.equal((await A.teacher('POST', '/api/files?name=' + n, L(b, b ? 40 : 0))).status, 415, b.slice(0, 12) + n);
});
test('photos show in the page inside a sandbox; other files are download only; other schools get nothing', async () => {
  const jpg = (await A.teacher('POST', '/api/files?name=p.jpg', L('\xff\xd8\xff\xe0'))).json, pdf = (await A.teacher('POST', '/api/files?name=p.pdf', L('%PDF-1.4'))).json;
  assert.equal((await A.student('GET', `/api/files/${jpg.id}?view=1`)).status, 404, 'not posted yet');
  await A.teacher('POST', '/api/items', { ...A.post, title: 'With photo', files: [jpg.id, pdf.id] });
  const ten = []; for (let i = 0; i < 10; i++) ten.push((await A.teacher('POST', `/api/files?name=${i}.pdf`, L('%PDF-1.4'))).json.id);
  const t10 = (await A.teacher('POST', '/api/items', { ...A.post, title: 'Ten', files: ten })).json.id; assert.equal((await A.student('GET', A.list)).json.items.find(i => i.id === t10).files.length, 10);
  const v = await A.student('GET', `/api/files/${jpg.id}?view=1`); assert.equal(v.status, 200); assert.match(v.headers.get('content-disposition'), /^inline/); assert.match(v.headers.get('content-security-policy'), /sandbox/); assert.equal(v.headers.get('x-content-type-options'), 'nosniff');
  assert.match((await A.student('GET', `/api/files/${pdf.id}?view=1`)).headers.get('content-disposition'), /^attachment/);
  assert.equal((await B.student('GET', `/api/files/${jpg.id}?view=1`)).status, 404); assert.equal((await browser()('GET', `/api/files/${jpg.id}?view=1`)).status, 401);
  assert.equal((await A.student('POST', '/api/files?name=p.jpg', L('\xff\xd8\xff\xe0'))).status, 403);
});
test('only the school can make important or whole-school announcements', async () => {
  const n = { class: '', subject: '', type: 'notice', title: 'School closes early', details: '', day: '2026-06-01', pin: '2027-01-15' };
  assert.equal((await A.teacher('POST', '/api/items', n)).status, 403); assert.equal((await A.teacher('POST', '/api/items', { ...n, class: A.post.class })).status, 403); assert.equal((await A.teacher('PUT', '/api/items/' + A.item, { ...A.post, type: 'notice', pin: '2027-01-15' })).status, 403); assert.equal((await A.student('POST', '/api/items', n)).status, 403);
  assert.equal((await A.boss('POST', '/api/items', { ...A.post, pin: '2027-01-15' })).status, 400);
  const r = await A.boss('POST', '/api/items', n); assert.equal(r.status, 200);
  assert.ok((await A.student('GET', A.list)).json.items.some(i => i.id === r.json.id && i.pin === '2027-01-15'), 'an old post still shows while it is pinned'); assert.ok(!(await B.student('GET', B.list)).json.items.some(i => i.id === r.json.id));
  assert.equal((await A.teacher('DELETE', '/api/items/' + r.json.id)).status, 403);
});
test('a teacher only needs the staff password and their name', async () => {
  const roy = A.me.teachers.find(t => t.name === 'Ms Roy').id, t = browser(); assert.equal((await t('POST', '/api/staff/name', { teacher: roy })).status, 401, 'the password comes first');
  await t('POST', '/api/enter', { role: 'staff', code: A.me.staffCode, password: 'teacher-pass' }); assert.equal((await t('POST', '/api/items', A.post)).status, 403, 'then a name');
  assert.equal((await t('POST', '/api/staff/name', { teacher: roy })).status, 200); assert.equal((await t('POST', '/api/items', A.post)).status, 200);
});
test('password guessing is slowed down, but correct sign-ins are not blocked', async () => {
  const x = browser(); let last; for (let i = 0; i < 12; i++) last = await x('POST', '/api/enter', { role: 'student', code: B.me.studentCode, password: 'wrong-' + i }); assert.equal(last.status, 429);
  const lab = '10.9.9.9'; for (let i = 0; i < 25; i++) assert.equal((await browser(lab)('POST', '/api/enter', { role: 'student', code: B.me.studentCode, password: 'student-pass' })).status, 200);
});
test('changing IPv6 address inside one home does not reset the guessing limit', async () => {
  let last; for (let i = 0; i < 12; i++) last = await browser(`2001:db8:1:2:${i + 1}::${i + 7}`)('POST', '/api/enter', { role: 'student', code: 'S-NOBODY-1', password: 'x' }); assert.equal(last.status, 429);
  assert.equal((await browser('2001:db8:1:3::7')('POST', '/api/enter', { role: 'student', code: 'S-NOBODY-1', password: 'x' })).status, 401);
});
test('email codes: five tries only, and registration does not reveal who has an account', async () => {
  const x = browser(), r = await x('POST', '/api/school/register', { name: 'Third School', email: 'third@school.example', password: 'a-long-secret-1', agree: true }), good = outbox.at(-1).text.match(/\d{6}/)[0], bad = good === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await x('POST', '/api/school/verify', { ticket: r.json.ticket, code: bad })).status, 400);
  assert.equal((await x('POST', '/api/school/verify', { ticket: r.json.ticket, code: good })).status, 400);
  const again = await browser()('POST', '/api/school/register', { name: 'Fake', email: A.email, password: 'a-long-secret-1', agree: true }); assert.equal(again.status, 200); assert.deepEqual(Object.keys(again.json), ['ticket']);
});
test('a new code can be asked for after two minutes, and the old one stops working', async () => {
  const x = browser(), last = () => outbox.at(-1).text.match(/\d{6}/)[0], again = t => x('POST', '/api/school/resend', { ticket: t });
  const r = (await x('POST', '/api/school/register', { name: 'Later School', email: 'later@school.example', password: 'a-long-secret-1', agree: true })).json, old = last(), sent = outbox.length;
  const early = await again(r.ticket); assert.equal(early.status, 429); assert.match(early.json.error, /2 minutes/); assert.equal(outbox.length, sent, 'nothing sent early');
  const known = (await browser()('POST', '/api/school/register', { name: 'Copycat', email: A.email, password: 'a-long-secret-1', agree: true })).json; assert.equal((await again(known.ticket)).status, 429, 'same answer for an email that already has a school');
  assert.equal((await again('nope')).status, 400); assert.equal((await again({ a: 1 })).status, 400);
  if (!run) return;                                          // moving the clock forward needs the database
  const later = () => run('UPDATE hits SET expires=1 WHERE expires<?', Date.now() + 121e3); await later();
  await x('POST', '/api/school/verify', { ticket: r.ticket, code: old === '000000' ? '111111' : '000000' }); const n = outbox.length;
  assert.equal((await again(r.ticket)).status, 200); assert.equal(outbox.length, n + 1); const fresh = last();
  assert.equal((await again(r.ticket)).status, 429, 'two more minutes each time');
  if (fresh !== old) assert.equal((await x('POST', '/api/school/verify', { ticket: r.ticket, code: old })).status, 400, 'old code is dead');
  await later(); const m = outbox.length; assert.equal((await again(known.ticket)).status, 200); assert.equal(outbox.length, m, 'no email, but the same answer');
  assert.equal((await x('POST', '/api/school/verify', { ticket: r.ticket, code: fresh })).status, 200); assert.equal((await x('POST', '/api/school/delete', { password: 'a-long-secret-1' })).status, 200);
});
test('forgotten password works and signs out the old session', async () => {
  const x = browser(), r = await x('POST', '/api/school/forgot', { email: B.email }), code = outbox.at(-1).text.match(/\d{6}/)[0];
  assert.equal((await x('POST', '/api/school/reset', { ticket: r.json.ticket, code, password: 'brand-new-secret' })).status, 200);
  assert.equal((await B.boss('GET', '/api/me')).json.role, null); B.boss = x;
});
test('signing in as someone else ends the first sign-in, and a wrong password does not', async () => {
  const x = browser(); await x('POST', '/api/enter', { role: 'staff', code: A.me.staffCode, password: 'teacher-pass' }); const old = x.setCookie.split(';')[0];
  assert.equal((await x('POST', '/api/enter', { role: 'student', code: A.me.studentCode, password: 'wrong' })).status, 401); assert.equal((await x('GET', '/api/me')).json.role, 'staff');
  await x('POST', '/api/enter', { role: 'student', code: A.me.studentCode, password: 'student-pass' }); assert.equal((await x('GET', '/api/me')).json.role, 'student');
  assert.equal((await fetch(base + '/api/me', { headers: { cookie: old } }).then(r => r.json())).role, null, 'the old one no longer works');
});
test('a sign-in lasts 30 days for students, and for others only when they ask', async () => {
  const days = b => Number(b.setCookie.match(/Max-Age=(\d+)/)[1]) / 86400, x = browser(), t = browser(), k = browser(), s = browser();
  for (const [b, keep] of [[t, undefined], [k, true]]) assert.equal((await b('POST', '/api/enter', { role: 'staff', code: A.me.staffCode, password: 'teacher-pass', keep })).status, 200);
  assert.equal((await s('POST', '/api/enter', { role: 'student', code: A.me.studentCode, password: 'student-pass' })).status, 200);
  assert.equal(days(t), .5); assert.equal(days(k), 30); assert.equal(days(s), 30);
  await x('POST', '/api/school/login', { email: A.email, password: 'a-long-secret-1' }); assert.ok(days(x) < 1); await x('POST', '/api/school/login', { email: A.email, password: 'a-long-secret-1', keep: true }); assert.equal(days(x), 30);
  await k('POST', '/api/leave'); assert.equal((await k('GET', '/api/me')).json.role, null); assert.equal((await t('GET', '/api/me')).json.role, 'staff', 'other browsers stay signed in');
});
test('changing the student password signs every student out', async () => { await B.boss('POST', '/api/school/access', { who: 'student', password: 'another-pass' }); assert.equal((await B.student('GET', '/api/me')).json.role, null); });
test('two schools can never have the same code, even after many resets', async () => {
  const twin = await makeSchool('Twin'), C = await makeSchool('Twins'), seen = new Set(), add = c => { assert.ok(!seen.has(c), 'repeated ' + c); seen.add(c); };
  for (const x of [A, B, twin, C]) { const me = (await x.boss('GET', '/api/me')).json; add(me.studentCode); add(me.staffCode); }
  for (let i = 0; i < 40; i++) {                              // both schools reset at the same moment
    const r = await Promise.all([twin, C].flatMap(x => ['student', 'staff'].map(who => x.boss('POST', '/api/school/access', { who, newCode: true }).then(y => { assert.equal(y.status, 200); return y.json; }))));
    const now = await all('SELECT student_code a, staff_code b FROM schools'), flat = now.flatMap(s => [s.a, s.b]); assert.equal(new Set(flat).size, flat.length);
  }
  assert.ok((await one('SELECT COUNT(*) n FROM used_codes')).n >= 168, 'every code is remembered');
  if (!newCode) { for (const x of [twin, C]) await x.boss('POST', '/api/school/delete', { password: 'a-long-secret-1' }); return; }
  const first = await newCode('Clash', 'S', () => 'AAAAAA'); let n = 0;
  assert.equal(first, 'S-CLASH-AAAAAA'); assert.equal(await newCode('Clash', 'S', () => ++n < 5 ? 'AAAAAA' : 'BBBBBB'), 'S-CLASH-BBBBBB', 'a clash quietly picks another');
  const two = await Promise.all(Array.from({ length: 10 }, () => { let k = 0; return newCode('Race', 'S', () => 'R' + k++); })); assert.equal(new Set(two).size, 10, 'ten at once all differ');
  await assert.rejects(run('UPDATE schools SET student_code=(SELECT student_code FROM schools WHERE email=?) WHERE email=?', twin.email, C.email), /UNIQUE/, 'the database refuses a copy');
  for (const x of [twin, C]) assert.equal((await x.boss('POST', '/api/school/delete', { password: 'a-long-secret-1' })).status, 200);
});
test('students and teachers cannot share one password', async () => assert.equal((await A.boss('POST', '/api/school/access', { who: 'staff', password: 'student-pass' })).status, 400));
test('a school can download its own posts, and nobody else can', async () => {
  await A.boss('POST', '/api/items', { class: '', type: 'notice', title: '=HYPERLINK("http://evil")', details: 'Say "hi", then\nleave', day: '2027-01-09' });
  const r = await A.boss('GET', '/api/school/export'); assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), /^attachment.*\.csv/); const t = r.buf.toString();
  assert.ok(t.includes('"Read page 4"')); assert.ok(t.includes(`"'=HYPERLINK(""http://evil"")"`), 'formulas are switched off'); assert.ok(t.includes('"Say ""hi"", then\nleave"')); assert.ok(t.includes('Whole school'));
  assert.equal((await A.teacher('GET', '/api/school/export')).status, 403); assert.equal((await A.student('GET', '/api/school/export')).status, 403); assert.equal((await browser()('GET', '/api/school/export')).status, 401); assert.ok(!(await B.boss('GET', '/api/school/export')).buf.toString().includes('Read page 4'));
});
test('removing a post removes its files too', async () => {
  const f = (await A.teacher('POST', '/api/files?name=a.pdf', L('%PDF-1.4'))).json.id, i = (await A.teacher('POST', '/api/items', { ...A.post, title: 'Short life', files: [f] })).json.id; assert.equal((await one('SELECT COUNT(*) n FROM chunks WHERE file=?', f)).n, 1);
  await A.teacher('DELETE', '/api/items/' + i); assert.equal((await one('SELECT COUNT(*) n FROM chunks WHERE file=?', f)).n, 0); assert.equal((await one('SELECT COUNT(*) n FROM files WHERE id=?', f)).n, 0); assert.equal((await A.student('GET', '/api/files/' + f)).status, 404);
});
test('the front page can be found and shared, and a wrong address gets a real page', async () => {
  for (const [p, t] of [['/robots.txt', /Disallow: \/api\//], ['/sitemap.xml', /<urlset/], ['/', /og:image/]]) { const r = await browser()('GET', p); assert.equal(r.status, 200, p); assert.match(r.buf.toString(), t); }
  for (const p of ['/art/share.png', '/art/touch.png']) assert.equal((await browser()('GET', p)).buf.subarray(1, 4).toString(), 'PNG');
  const r = await browser()('GET', '/no-such-page'); assert.equal(r.status, 404); assert.match(r.buf.toString(), /not in the diary/); assert.ok(r.headers.get('content-security-policy'));
});
test('the usual tricks hackers try on a new app do not work', async () => {
  const x = browser(), evil = { role: 'school', admin: true, isAdmin: true, school: B.me.id, id: 'a'.repeat(24) };
  for (const p of ['/admin', '/api/admin', '/api/users', '/.git/config', '/.env', '/wp-admin', '/api/school', '/server/routes.js', '/api/items/../school/access']) assert.equal((await x('GET', p)).status, 404, p);
  await x('POST', '/api/enter', { ...evil, code: A.me.studentCode, password: 'student-pass', role: 'student' }); assert.equal((await x('GET', '/api/me')).json.role, 'student'); assert.equal((await x('POST', '/api/teachers', { ...evil, name: 'Me' })).status, 403);
  for (const role of ['school', 'admin', ['staff'], { a: 1 }]) assert.equal((await browser()('POST', '/api/enter', { role, code: A.me.staffCode, password: 'teacher-pass' })).status, 401, 'made-up role');
  for (const id of [A.item, A.file, 'f'.repeat(24)]) for (const k of ['items', 'files']) assert.ok([401, 404].includes((await browser()('GET', `/api/${k}/${id}`)).status));
  assert.equal((await A.teacher('POST', '/api/items', { ...A.post, ...evil, teacher: 'someone', by: 'Principal', school: 'x' })).status, 200); assert.equal((await A.student('GET', A.list)).json.items.some(i => i.by === 'Principal'), false, 'a teacher cannot sign as someone else through hidden fields');
  assert.equal((await A.teacher('POST', '/api/files?name=selfie.jpg.php', Buffer.from('<?php system($_GET[1]); ?>'))).status, 415);
  // the right code sent 25 times at once makes one school; wrong codes sent at once still get only five tries
  const r = await browser()('POST', '/api/school/register', { name: 'Race School', email: 'race@school.example', password: 'a-long-secret-1', agree: true }), code = outbox.at(-1).text.match(/\d{6}/)[0];
  const many = await Promise.all(Array.from({ length: 25 }, () => browser()('POST', '/api/school/verify', { ticket: r.json.ticket, code }))); assert.equal(many.filter(m => m.status === 200).length, 1, many.map(m => m.status).join()); assert.ok(many.every(m => [200, 400].includes(m.status)));
  assert.equal((await one('SELECT COUNT(*) n FROM schools WHERE email=?', 'race@school.example')).n, 1);
  const f = await browser()('POST', '/api/school/forgot', { email: 'race@school.example' }), c2 = outbox.at(-1).text.match(/\d{6}/)[0], wrong = Array.from({ length: 20 }, (_, i) => String((Number(c2) + 1 + i) % 1e6).padStart(6, '0'));
  await Promise.all(wrong.map(code => browser()('POST', '/api/school/verify', { ticket: f.json.ticket, code }))); await Promise.all(wrong.map(code => browser()('POST', '/api/school/reset', { ticket: f.json.ticket, code, password: 'a-long-secret-2' })));
  assert.equal((await browser()('POST', '/api/school/reset', { ticket: f.json.ticket, code: c2, password: 'a-long-secret-2' })).status, 400, 'locked after five wrong tries');
  const boss = browser(); await boss('POST', '/api/school/login', { email: 'race@school.example', password: 'a-long-secret-1' }); assert.equal((await boss('POST', '/api/school/delete', { password: 'a-long-secret-1' })).status, 200);
});
test('anyone can read the demo school, and nobody can change it or see another school from it', async () => {
  const all5 = await Promise.all(Array.from({ length: 5 }, () => { const x = browser(); return x('POST', '/api/demo').then(r => [x, r]); })); for (const [, r] of all5) assert.equal(r.status, 200, JSON.stringify(r.json));
  const v = all5[0][0], me = (await v('GET', '/api/me')).json, d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); assert.equal(me.role, 'student'); assert.equal(me.teachers, undefined);
  for (const c of me.classes) { const { items } = (await v('GET', `/api/items?class=${c.id}&from=${d(-20)}&to=${d(20)}`)).json; for (let n = -14; n <= 0; n++) assert.ok(items.filter(i => i.day === d(n)).length >= 3, c.name + n);
    const f = items.find(i => i.files.length).files[0], got = await v('GET', '/api/files/' + f.id); assert.equal(got.status, 200); assert.equal(got.buf.length, f.size); assert.equal((await A.student('GET', '/api/files/' + f.id)).status, 404); }
  assert.equal((await v('GET', A.list)).status, 404); assert.equal((await v('GET', '/api/files/' + A.file)).status, 404);
  for (const [m, p] of [['POST', '/api/items'], ['POST', '/api/files?name=a.pdf'], ['POST', '/api/teachers'], ['POST', '/api/lists'], ['POST', '/api/school/access'], ['POST', '/api/school/delete'], ['POST', '/api/staff/name']]) assert.equal((await v(m, p, {})).status, 403, p);
  for (const code of ['null', 'demo', 'DEMO', 'Greenfield']) assert.notEqual((await browser()('POST', '/api/enter', { role: 'staff', code, password: 'null' })).status, 200);
  assert.equal((await one("SELECT COUNT(*) n FROM schools WHERE id='demo'")).n, 1);
});
test('nothing secret is stored in readable form', async () => { const s = JSON.stringify([await all('SELECT * FROM schools'), await all('SELECT * FROM sessions'), await all('SELECT * FROM pending'), await all('SELECT * FROM hits')]); for (const x of ['a-long-secret-1', 'student-pass', 'teacher-pass', '10.0.0.']) assert.ok(!s.includes(x), x); });
test('safe headers and cookies, and private files are not served', async () => {
  const r = await browser()('GET', '/'); assert.equal(r.status, 200); for (const k of ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy']) assert.ok(r.headers.get(k), k);
  assert.match(A.boss.setCookie, /HttpOnly; SameSite=Strict/);
  for (const p of ['/.env', '/server/config.js', '/../server/db.js', '/%2e%2e/package.json', '/fonts/../app.js/x', '/data/bellbook.db', '/api/__proto__', '/api/constructor']) assert.equal((await browser()('GET', p)).status, 404, p);
});
test('deleting a school removes everything it had', async () => {
  const sid = (await one('SELECT id FROM schools WHERE email=?', A.email)).id; assert.ok((await one('SELECT COUNT(*) n FROM items WHERE school=?', sid)).n > 0);
  assert.equal((await A.boss('POST', '/api/school/delete', { password: 'nope' })).status, 403);
  assert.equal((await A.boss('POST', '/api/school/delete', { password: 'a-long-secret-1' })).status, 200);
  for (const t of ['items', 'files', 'teachers', 'classes', 'subjects', 'sessions']) assert.equal((await one(`SELECT COUNT(*) n FROM ${t} WHERE school=?`, sid)).n, 0);
  assert.equal((await one("SELECT COUNT(*) n FROM chunks WHERE file NOT IN (SELECT id FROM files WHERE school='demo')")).n, 0);
});
