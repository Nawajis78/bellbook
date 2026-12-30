'use strict';
{
const TYPES = { homework: 'Homework', classwork: 'Classwork', material: 'Study material', worksheet: 'Worksheets', workbook: 'Workbooks', project: 'Projects', syllabus: 'Syllabus', event: 'Events', notice: 'Notices' };
const ONE = { homework: 'Homework', classwork: 'Classwork', material: 'Study material', worksheet: 'Worksheet', workbook: 'Workbook', project: 'Project', syllabus: 'Syllabus', event: 'Event', notice: 'Notice' };
const HAS_DUE = ['homework', 'worksheet', 'workbook', 'project'];
const app = document.getElementById('app'), toastBox = document.getElementById('toast');
let me = null, items = [], cls = null, tab = 'day', pickDay = iso(new Date()), editing = null, site = {}, room = null, since = 0, form = null, loaded = 0, lo = '', hi = '', uploading = 0, visit = 0, inDiary = false, day0 = iso(new Date());

/* ---------- small helpers ---------- */
// Every page is built with h(). Text always goes in as text, never as HTML, which is what stops XSS.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter(x => x != null && x !== false));
  return el;
}
function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const at = s => new Date(s + 'T12:00:00'), plus = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
const nice = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => at(s).toLocaleDateString(undefined, o);
const today = () => iso(new Date());
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('bellbook:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bellbook:' + k, JSON.stringify(v)); } catch {} } };
// Kept only in this tab, and gone when it closes: half-written posts and a registration that is waiting for its code.
const memo = {}, brief = { get(k) { try { return JSON.parse(sessionStorage.getItem('bellbook:' + k)); } catch { return memo[k] ?? null; } }, set(k, v) { memo[k] = v; try { v == null ? sessionStorage.removeItem('bellbook:' + k) : sessionStorage.setItem('bellbook:' + k, JSON.stringify(v)); } catch {} } };
const nameOf = (list, x) => me[list].find(i => i.id === x)?.name;
// Each subject keeps one colour everywhere, like covering a notebook. Whole-school posts use dark paper.
const paint = id => { const n = me.subjects.findIndex(x => x.id === id); return n < 0 ? 'c-all' : 'c' + n % 8; };
const art = (name, cls) => h('img', { src: `art/${name}.svg`, alt: '', class: cls });
const ICONS = {
  day: 'M3 5h4V2h3v3h4V2h3v3h4v16H3zm3 6v7h12v-7z', homework: 'M4 16L15 4l5 5L9 20l-6 1z', classwork: 'M2 4h20v12h-7l3 5h-3l-3-5-3 5H6l3-5H2z', material: 'M2 5l9 2v13l-9-2zm20 0l-9 2v13l9-2z',
  worksheet: 'M5 2h10l4 4v16H5zm3 8v2h8v-2zm0 4v2h8v-2z', workbook: 'M4 3h14l2 2v17H4zm4 4v4h8V7z', project: 'M12 2l6 3 2 6-4 5v2H8v-2l-4-5 2-6zM9 20h6v2H9z', syllabus: 'M3 4h4v4H3zm6 0h12v4H9zM3 10h4v4H3zm6 0h12v4H9zM3 16h4v4H3zm6 0h12v4H9z',
  event: 'M12 2l3 7 7 .5-5.400 4.700L18.500 22 12 17.700 5.500 22l1.900-7.800L2 9.500 9 9z', notice: 'M3 9h6l10-6v18L9 15H8l2 6H6l-1.500-6H3z', access: 'M8 6a6 6 0 1 0 5.600 8H16v3h3v-3h3v-4h-8.400A6 6 0 0 0 8 6zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  teachers: 'M12 2l4 2 1 5-5 4-5-4 1-5zM3 22l2-7 7 1 7-1 2 7z', lists: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z', post: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z', read: 'M2 5l9 2v13l-9-2zm20 0l-9 2v13l9-2z',
  office: 'M12 2l10 7v13h-7v-7H9v7H2V9z', account: 'M4 4h16v4H4zM4 10h16v4H4zM4 16h9v4H4z', file: 'M10 2h4v9h5l-7 7-7-7h5zM4 20h16v2H4z', camera: 'M8 4h8l2 3h4v13H2V7h4zm4 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', link: 'M13 3h8v8h-3V8l-8 8-2-2 8-8h-3zM3 6h6v3H6v9h9v-3h3v6H3z', copy: 'M8 2h13v15h-4v5H3V7h5zm2 5h7v8h2V4h-9zM5 9v11h10V9z', share: 'M17 2a4 4 0 1 1-3.200 6.400L9.900 10.600a4 4 0 0 1 0 2.800l3.900 2.200a4 4 0 1 1-1 1.700l-4-2.200a4 4 0 1 1 0-6.200l4-2.200A4 4 0 0 1 17 2z', done: 'M3 13l4-4 4 4 7-9 4 3-11 14z',
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  for (const [k, v] of [['viewBox', '0 0 24 24'], ['class', 'ic'], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
  path.setAttribute('d', ICONS[name]); path.setAttribute('fill', 'currentColor'); path.setAttribute('fill-rule', 'evenodd'); svg.append(path); return svg;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// A short message at the bottom of the screen. It can carry one button, such as Undo.
let timer; const toast = (m, label, fn) => { toastBox.replaceChildren(m, ...(label ? [h('button', { onclick() { toastBox.className = ''; fn(); } }, label)] : [])); toastBox.className = label ? 'on act' : 'on'; clearTimeout(timer); timer = setTimeout(() => toastBox.className = '', label ? 4500 : 3500); };

async function realApi(method, path, data, file) {
  let r;
  try {
    r = await fetch(path, { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'bellbook', ...(method !== 'GET' && { 'Content-Type': file ? 'application/octet-stream' : 'application/json' }) }, body: file || (method === 'GET' ? undefined : JSON.stringify(data || {})) });
  } catch { throw Object.assign(new Error('No internet connection. Please check and try again.'), { offline: true }); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && me?.role && !/\/(enter|login)$/.test(path)) { me = null; closeAll(); go('home', true); out.error = 'You were signed out. Please sign in again.'; toast(out.error); } throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { status: r.status }); }
  return out;
}
const api = window.demoApi || realApi;
const closeAll = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };

const field = (label, input, hint) => h('label', { for: input.id || input.querySelector?.('input')?.id }, label, hint && h('small', {}, hint), input);
function pw(id, auto) {
  const i = h('input', { id, name: id, type: 'password', required: true, autocomplete: auto, maxlength: 100 });
  const b = h('button', { type: 'button', onclick() { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; } }, 'Show');
  return h('div', { class: 'pw' }, i, b);
}
const choose = (id, opts, value, extra = {}) => h('select', { id, ...extra }, opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
function submit(kids, fn, label, danger) {                       // one shared form: shows errors, prevents double sending
  const err = h('p', { class: 'err', role: 'alert', hidden: true }), b = h('button', { class: danger ? 'warn' : 'main' }, label);
  const f = h('form', { async onsubmit(e) { e.preventDefault(); err.hidden = true; b.disabled = true; try { await fn(id => f.querySelector('#' + id)?.value ?? '', f); } catch (x) { err.textContent = x.message; err.hidden = false; } b.disabled = false; } }, kids, err, b);
  return f;
}
const ask = (b, q, fn) => { if (b.dataset.sure) { b.disabled = true; return fn().catch(x => { toast(x.message); b.disabled = false; }); } const t = b.textContent; b.dataset.sure = 1; b.textContent = q; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 8000); };

/* ---------- pages ---------- */
const foot = () => h('footer', {}, h('a', { href: '#home' }, 'Bellbook'), h('a', { href: '#privacy' }, 'Privacy policy'), h('a', { href: '#terms' }, 'Terms and conditions'), site.contactEmail && h('span', {}, 'Contact: ', site.contactEmail));
const show = (...x) => { app.replaceChildren(...x.flat().filter(Boolean)); };
const go = (page, quiet) => { if (location.hash.slice(1) === page) return route(); if (quiet) { history.replaceState(null, '', '#' + page); route(); } else location.hash = page; };   // quiet: does not add a step to the Back button
const DATES = { min: '2020-01-01', max: '2099-12-31' };
const safely = fn => async (...a) => { try { await fn(...a); } catch (x) { toast(x.message); } };

// Who is signed in on this browser, and how to stop. Without this, a signed-in browser would have no way back to the other doors.
const leave = safely(async () => { await api('POST', '/api/leave'); toastBox.className = ''; closeAll(); brief.set('draft', null); me = null; go('home', true); });
const AS = () => me.role === 'student' ? 'a student' : me.role === 'school' ? 'the school' : me.teachers.find(t => t.id === me.me)?.name || 'a teacher';
const DOORS = { student: 'student', teacher: 'staff', school: 'school' };
const swapNote = () => me?.role ? h('p', { class: 'swap' }, `This browser is signed in to ${me.school} as ${AS()}. Signing in here will replace that.`) : null;
function home() {
  // The example on the front page works: pick a day and its sheets change.
  const example = (c, subject, t, x) => h('div', { class: 'sheet ' + c }, h('p', { class: 'subj' }, subject), h('div', {}, h('div', { class: 'entry' }, h('div', {}, h('b', {}, t), h('p', { class: 'meta' }, x)))));
  const DAYS = { Monday: [['c1', 'Mathematics', 'Equations, questions 1 to 6', 'Homework, due Tuesday'], ['c2', 'Science', 'Friction, notes and diagram', 'Classwork, 1 file']], Tuesday: [['c0', 'English', 'Write a letter to the editor', 'Homework, due Friday'], ['c4', 'History', 'Map of ancient trade routes', 'Worksheet, 1 file'], ['c-all', 'Whole school', 'Bring your ID card', 'Notice']], Wednesday: [['c2', 'Science', 'Build a simple pulley', 'Project, due next week'], ['c-all', 'Whole school', 'Science fair', 'Event']] };
  const box = h('div', { class: 'sample', 'aria-live': 'polite' }), pick = d => { box.replaceChildren(...DAYS[d].map(x => example(...x))); if (picker.isConnected) box.classList.remove('turn'), void box.offsetWidth, box.classList.add('turn'); for (const b of picker.children) b.setAttribute('aria-pressed', String(b.textContent === d)); };
  const picker = h('div', { class: 'quick', role: 'group', 'aria-label': 'Example days' }, Object.keys(DAYS).map(d => h('button', { onclick: () => pick(d) }, d))); pick('Monday');
  const step = (t, x) => h('li', {}, h('h3', {}, t), h('p', {}, x));
  show(h('main', { class: 'home' }, me?.role ? h('div', { class: 'signed' }, h('p', {}, 'Signed in to ', h('b', {}, me.school), ` as ${AS()}.`), h('div', { class: 'row' }, h('button', { class: 'main', id: 'carry-on', onclick: () => go(start()) }, 'Continue'), h('button', { id: 'home-leave', onclick: leave }, 'Sign out'))) : null, h('div', { class: 'doors' },
    h('section', { class: 'door student' }, h('p', { class: 'mark' }, 'Bellbook'), h('h1', {}, ['Missed ', 'a day? ', 'It\u2019s all ', 'in here.'].map(x => h('span', {}, x))), h('p', {}, 'Every class\u2019s homework, notes and school events, saved under the day they were given.'), h('button', { class: 'main', id: 'open-student', onclick: () => go('student') }, 'Open as a student'), h('button', { id: 'open-demo', onclick: () => go('demo') }, 'Try the demo'), art('bell', 'bell')),
    h('button', { class: 'door teacher', id: 'open-teacher', onclick: () => go('teacher') }, h('b', {}, 'Teacher'), h('span', {}, 'Post work for your classes.'), h('span', { class: 'go' }, 'Open as a teacher'), art('pencil')),
    h('button', { class: 'door school', id: 'open-school', onclick: () => go('school') }, h('b', {}, 'School'), h('span', {}, 'Register, or manage your diary.'), h('span', { class: 'go' }, 'Open as a school'), art('school'))),
  h('div', { class: 'below' },
    h('section', {}, h('h2', {}, 'A day in the diary'), h('p', {}, 'Try it: say you were absent on Tuesday. Press Tuesday to see what you missed. (Made-up example.)'), picker, box),
    h('section', {}, h('h2', {}, 'Starting your school'), h('ol', { class: 'how' }, step('Register the school', 'Sign up with the school\u2019s email. We send a 6-digit code to check it is yours.'), step('Hand out two codes', 'One code lets students read. A separate, secret one lets teachers post.'), step('Post after every lesson', 'Teachers choose the class, subject and day. Anyone who was absent opens that day and catches up.'))))), foot());
}

const gate = (kind, title, line, ...kids) => show(h('main', { class: 'gate card ' + kind }, h('div', { class: 'cover' }, h('button', { class: 'plain back', onclick: () => go('home') }, 'Back'), h('h1', {}, title), h('p', {}, line), art({ student: 'bell', teacher: 'pencil', school: 'school' }[kind])), h('div', { class: 'inner' }, h('div', {}, kids))), foot());

// Browsers remember the sign-in either way. This only makes it last longer.
const keepBox = short => h('label', { class: 'tick', for: 'keep' }, h('input', { type: 'checkbox', id: 'keep' }), h('span', {}, 'Keep me signed in for 30 days', h('small', {}, `Only on your own phone or computer. Otherwise you are signed out after ${short} hours.`)));
function enter(role) {
  const staff = role === 'staff';
  gate(staff ? 'teacher' : 'student', staff ? 'Teacher' : 'Student', staff ? 'Use the staff code and password from your school.' : 'Use the school code and password your school gave to everyone. You do not need an account.',
    swapNote(), submit([field(staff ? 'Staff code' : 'School code', h('input', { id: 'code', name: 'username', required: true, autocomplete: 'username', autocapitalize: 'characters', spellcheck: 'false', maxlength: 40, placeholder: staff ? 'T-NAME-XXXXXX' : 'S-NAME-XXXXXX' })), field(staff ? 'Staff password' : 'School password', pw('password', 'current-password')), staff && keepBox(12)],
      async (v, f) => { const c = v('code').trim().toUpperCase(); if (staff && c.startsWith('S-')) throw new Error('That is the student code. The staff code starts with T.'); if (!staff && c.startsWith('T-')) throw new Error('That is the staff code. Go back and choose Teacher.'); await api('POST', '/api/enter', { role, code: v('code'), password: v('password'), keep: !!f.querySelector('#keep')?.checked }); await inside(); }, 'Open the diary'), h('details', {}, h('summary', {}, 'Where do I get the code?'), h('p', {}, staff ? 'From your school office. A staff code starts with T. If yours starts with S, it is the student code.' : 'From your class teacher or the school office. A school code starts with S. Everyone in your school uses the same one.')));
}
function demo() {
  gate('student', 'Try the demo', 'Look around a made-up school as a student. You need no code, password or account.', swapNote(), submit([h('p', { class: 'lead' }, 'Choose a class, then press any day to see the homework, notes and events a student would have missed. Nothing in it is real, and you cannot break anything.')],
    async () => { await api('POST', '/api/demo'); await inside(); }, 'Open the demo diary'));
}
function school(mode, ticket, mail) {
  if (!mode) { const w = brief.get('waiting'); if (w && w.until > Date.now()) return school(w.mode, w.ticket, w.mail); mode = 'in'; }
  brief.set('waiting', mode === 'code' || mode === 'reset' ? { mode, ticket, mail, ...(brief.get('waiting')?.ticket === ticket ? { until: brief.get('waiting').until, sent: brief.get('waiting').sent } : { until: Date.now() + 15 * 6e4, sent: Date.now() }) } : null);
  // Counts down from two minutes, also after a refresh. The server checks the same two minutes.
  const resend = () => {
    const b = h('button', { type: 'button', id: 'resend', onclick: async () => { b.disabled = true; try { await api('POST', '/api/school/resend', { ticket }); brief.set('waiting', { mode, ticket, mail, until: Date.now() + 15 * 6e4, sent: Date.now() }); toast('We sent a new code. The old one no longer works.'); } catch (x) { toast(x.message); if (!x.offline) brief.set('waiting', { ...brief.get('waiting'), sent: Date.now() }); } tick(); } });
    const tick = () => { const left = Math.ceil(((brief.get('waiting')?.sent || 0) + 12e4 - Date.now()) / 1000); b.disabled = left > 0; b.textContent = left > 0 ? `Send a new code in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Send a new code'; };
    tick(); const t = setInterval(() => { if (b.isConnected) tick(); else if (seen) clearInterval(t); seen ||= b.isConnected; }, 500); let seen = false; return b;
  };
  const mailBox = field('School email', h('input', { id: 'email', type: 'email', required: true, autocomplete: 'username', maxlength: 200, value: mail || '' })), sw = (t, m) => h('button', { class: 'plain', onclick: () => school(m) }, t);
  if (mode === 'in') return gate('school', 'School', 'For the person who manages the school diary.', swapNote(), submit([mailBox, field('Password', pw('password', 'current-password')), keepBox(8)], async (v, f) => { await api('POST', '/api/school/login', { email: v('email'), password: v('password'), keep: f.querySelector('#keep').checked }); await inside(); }, 'Sign in'), h('div', { class: 'row' }, sw('Register a new school', 'new'), sw('Forgot password', 'forgot')));
  if (mode === 'new') return gate('school', 'Register a school', 'We will send a 6-digit code to the school email to confirm it.', swapNote(), submit([field('School name', h('input', { id: 'name', required: true, minlength: 3, maxlength: 100, autocomplete: 'organization' })), mailBox, field('Choose a password', pw('password', 'new-password'), 'At least 10 characters. Keep it with the school office only.'),
    h('label', { class: 'tick', for: 'agree' }, h('input', { type: 'checkbox', id: 'agree', required: true }), h('span', {}, 'I am 18 or older, I am allowed to act for this school, and I accept the ', h('a', { href: '#terms', target: '_blank' }, 'terms'), ' and ', h('a', { href: '#privacy', target: '_blank' }, 'privacy policy'), '.'))],
    async (v, f) => { const r = await api('POST', '/api/school/register', { name: v('name'), email: v('email'), password: v('password'), agree: f.querySelector('#agree').checked }); school('code', r.ticket, v('email')); }, 'Send my code'), h('div', { class: 'row' }, sw('I already have a school diary', 'in')));
  if (mode === 'forgot') return gate('school', 'Forgot password', 'We will send a code to the school email if it has a diary.', submit([mailBox], async v => { const r = await api('POST', '/api/school/forgot', { email: v('email') }); school('reset', r.ticket, v('email')); }, 'Send my code'));
  const code = field('6-digit code', h('input', { id: 'code', required: true, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]{6}' }), 'It works for 15 minutes. Check the spam folder too.');
  if (mode === 'code') return gate('school', 'Check your email', `We sent a code to ${mail}.`, submit([code], async v => { await api('POST', '/api/school/verify', { ticket, code: v('code') }); brief.set('waiting', null); await inside(); }, 'Confirm and open'), resend(), h('div', { class: 'row' }, sw('Wrong email? Start again', 'new'), sw('I already have a school diary', 'in')));
  gate('school', 'Choose a new password', `If ${mail} has a diary, a code is on its way.`, submit([code, field('New password', pw('password', 'new-password'), 'At least 10 characters.')], async v => { await api('POST', '/api/school/reset', { ticket, code: v('code'), password: v('password') }); brief.set('waiting', null); await inside(); }, 'Save and sign in'), resend(), h('div', { class: 'row' }, sw('Wrong email? Start again', 'forgot'), sw('Back to sign in', 'in')));
}
function legal(which) {
  const [title, date, parts] = LEGAL[which], fill = s => s.replaceAll('{op}', site.operatorName || 'The site owner').replaceAll('{mail}', site.contactEmail || 'the contact address on this site');
  show(h('main', { class: 'legal' }, h('div', { class: 'cover' }, h('a', { class: 'btn plain', href: me?.role ? '#diary' : '#home' }, 'Back'), h('h1', {}, title), h('p', {}, date)), h('article', {}, parts.map(([t, x, list]) => [h('h2', {}, t), h('p', {}, fill(x)), list && h('ul', {}, list.map(l => h('li', {}, fill(l))))]))), foot());
}

/* ---------- inside the diary ---------- */
async function inside() { picked = false; me = await api('GET', '/api/me'); room = null; editing = null; form = null; brief.set('waiting', null); tab = 'day'; pickDay = day0 = today(); items = []; loaded = 0; cls = null; go('diary', true); }
// The first time a student opens the diary on this device, ask for the class instead of guessing.
let picked = false;                                            // still works when the browser refuses to remember things
const chosen = () => picked || me.classes.length < 2 || me.classes.some(c => c.id === store.get('class:' + me.school, null));
function whichClass() {
  gate('student', 'Which class are you in?', 'You only choose once. You can change it at the top of the diary.', h('div', { class: 'chips big' }, me.classes.map(c => h('button', { onclick: safely(async () => { store.set('class:' + me.school, c.id); cls = c.id; loaded = 0; picked = true; await route(); }) }, c.name))), h('button', { class: 'plain', id: 'gate-leave', onclick: leave }, 'Close diary'));
}
async function load(again) {
  if (!me.classes.length) { loaded = Date.now(); return items = []; }
  if (!me.classes.some(c => c.id === cls)) cls = store.get('class:' + me.school, null);
  if (!me.classes.some(c => c.id === cls)) cls = me.classes.find(c => me.role !== 'staff' || me.teachers.find(t => t.id === me.me)?.classes.includes(c.id))?.id || me.classes[0].id;
  since = store.get('seen:' + cls, 0);
  lo = plus(today(), -200); hi = plus(today(), 200);
  try { items = (await api('GET', `/api/items?class=${cls}&from=${lo}&to=${hi}`)).items; }
  catch (x) { if (x.status !== 404 || again) throw x; me = await api('GET', '/api/me'); if (!me.role) throw x; cls = null; return load(true); }   // the school removed this class a moment ago
  if (pickDay < lo || pickDay > hi) await fetchMore(plus(pickDay, -30), plus(pickDay, 30));
  loaded = Date.now();
  store.set('seen:' + cls, Date.now());
}
async function fetchMore(from, to) {                              // older or later days are fetched only when someone opens them
  const have = new Set(items.map(i => i.id)), more = (await api('GET', `/api/items?class=${cls}&from=${from}&to=${to}`)).items;
  items = items.concat(more.filter(i => !have.has(i.id))).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : b.created - a.created);
}
const reach = d => d < lo || d > hi ? fetchMore(plus(d, -30), plus(d, 30)) : null;
const doneSet = () => new Set(store.get('done', []));
const SHOWN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const isPhoto = f => SHOWN.includes(f.mime) && (f.src || !window.demoApi), fileUrl = f => f.src || `/api/files/${f.id}?view=1`;
function album(list, n) {                                      // opens a photo large, with Next and Previous
  const img = h('img', { alt: '' }), cap = h('p', {}), get = h('a', { class: 'btn' }, icon('file'), 'Download'), turn = k => { n = (n + k + list.length) % list.length; const f = list[n]; img.src = fileUrl(f); img.alt = f.name; cap.textContent = list.length > 1 ? `${f.name} (${n + 1} of ${list.length})` : f.name; get.href = f.src || '/api/files/' + f.id; get.download = f.name; };
  const d = h('dialog', { class: 'album', 'aria-label': 'Photo', onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove(), onkeydown: e => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); } }, img, cap, h('div', { class: 'row' }, h('button', { id: 'album-close', class: 'main', onclick: () => d.close() }, 'Close'), list.length > 1 ? [h('button', { id: 'album-prev', onclick: () => turn(-1) }, 'Previous'), h('button', { id: 'album-next', onclick: () => turn(1) }, 'Next')] : null, get));
  turn(0); document.body.append(d); d.showModal();
}
// Photos are made smaller before sending. Saving them again also removes the hidden place and camera details.
async function shrink(f) {
  if (!/^image\/(?!gif|svg)/.test(f.type) && !/\.(jpe?g|png|webp|heic|heif|avif|bmp|tiff?)$/i.test(f.name)) return f;
  try {
    const pic = await createImageBitmap(f), k = Math.min(1, 2200 / Math.max(pic.width, pic.height)), c = h('canvas', { width: Math.round(pic.width * k), height: Math.round(pic.height * k) }), x = c.getContext('2d');
    if (f.type === 'image/png' && k === 1 && f.size < 15e5) return f;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(pic, 0, 0, c.width, c.height);
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); return out ? new File([out], f.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }                                         // this browser cannot open that photo type, so send it as it is
}
function mark(i, on, row, small) {
  const set = x => { const s = doneSet(); x ? s.add(i.id) : s.delete(i.id); store.set('done', [...s].slice(-2000)); }, v = visit;
  set(on);
  if (on) toast('Marked as finished.', 'Undo', () => { set(false); if (me?.role) redraw(v); });
  if (on && small && !calm.matches) { row.classList.add('leaving'); setTimeout(() => redraw(v), 280); } else draw();
}
function entry(i, small, shown) {                              // shown: the date already written above the entry
  const done = doneSet().has(i.id), tickable = me.role === 'student' && HAS_DUE.includes(i.type), late = i.due && i.due < today() && !done;
  const mayEdit = !small && (me.role === 'school' || me.role === 'staff' && i.teacher && i.teacher === me.me), fresh = !small && since && i.created > since && me.role === 'student';
  const due = i.due && h('p', {}, h('span', { class: 'due' + (late ? ' late' : '') }, late ? 'Was due ' : 'Due ', nice(i.due)));
  return h('div', { class: 'entry' + (done ? ' done' : '') },
    tickable && h('label', { class: 'tick' }, h('input', { type: 'checkbox', class: small ? paint(i.subject) : null, id: (small ? 'todo-' : 'tick-') + i.id, checked: done, 'aria-label': 'Mark as done: ' + i.title, onchange: e => mark(i, e.target.checked, e.target.closest('.entry'), small) })),
    h('div', {}, h('h4', {}, i.title, fresh ? h('span', { class: 'new' }, 'New') : null),
      h('p', { class: 'meta' }, small ? `${nameOf('subjects', i.subject)}, ${ONE[i.type].toLowerCase()}` : i.type === 'event' && i.day !== shown ? `Event on ${nice(i.day)}, from ${i.by}` : `${ONE[i.type]} from ${i.by}` + (i.day === shown ? '' : `, given ${nice(i.day)}`)), due,
      !small && [i.details && h('p', { class: 'det' }, i.details),
        i.files.some(isPhoto) && h('div', { class: 'photos' }, i.files.filter(isPhoto).map((f, n, all) => h('button', { 'aria-label': 'Open photo ' + f.name, onclick: () => album(all, n) }, h('img', { src: fileUrl(f), alt: '', loading: 'lazy' })))),
        (i.files.some(f => !isPhoto(f)) || i.link) && h('div', { class: 'files' }, i.files.filter(f => !isPhoto(f)).map(f => h('a', { class: 'btn', href: '/api/files/' + f.id, download: f.name, onclick: window.demoApi && (e => { e.preventDefault(); toast('Files download on the real website. This is only a preview.'); }) }, icon('file'), `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`)), i.link && h('a', { class: 'btn', href: i.link, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), 'Open ' + new URL(i.link).hostname)),
        mayEdit && h('div', { class: 'row' }, h('button', { class: 'plain', onclick() { editing = i; form = null; room === 'post' ? draw() : go('post'); scrollTo(0, 0); } }, 'Edit'), h('button', { class: 'plain warn', onclick(e) { ask(e.target, 'Tap again to remove', async () => { const v = visit; await api('DELETE', '/api/items/' + i.id); await load(); if (v === visit) form = null; redraw(v); toast('Removed.'); }); } }, 'Remove'))]));
}
// One sheet of coloured paper per subject, in the school's own subject order.
const sheets = (list, d) => [...new Set(list.map(i => i.subject))].sort((a, b) => me.subjects.findIndex(x => x.id === a) - me.subjects.findIndex(x => x.id === b)).map(s => h('div', { class: 'sheet ' + paint(s) }, h('p', { class: 'subj' }, nameOf('subjects', s) || 'Whole school'), h('div', {}, list.filter(i => i.subject === s).map(i => entry(i, false, d)))));
const part = (t, list, d) => list.length ? h('section', { class: 'part' }, h('h3', {}, t), sheets(list, d)) : null;

let slide = '';
// On a phone, swipe the page left or right to change the day.
function swipe(el, back, on) {
  let x = null, y = 0;
  el.addEventListener('touchstart', e => { const t = e.touches[0]; x = e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 && !e.target.closest('input,select') ? t.clientX : null; y = t.clientY; }, { passive: true });
  el.addEventListener('touchend', e => { if (x === null) return; const t = e.changedTouches[0], dx = t.clientX - x; if (Math.abs(dx) > 70 && Math.abs(t.clientY - y) < 45) (dx < 0 ? on : back)(); x = null; }, { passive: true });
  return el;
}
const pending = (type, done = doneSet()) => items.filter(i => i.due && (!type || i.type === type) && !done.has(i.id) && i.due >= plus(today(), -7) && i.due <= plus(today(), 14));
function dayView() {
  const mon = plus(pickDay, -((at(pickDay).getDay() + 6) % 7)), move = d => safely(async () => { const v = visit; if (d < DATES.min || d > DATES.max) return toast('That date is too far away.'); await reach(d); slide = d > pickDay ? 'next' : d < pickDay ? 'prev' : ''; pickDay = d; redraw(v); slide = ''; });
  const on = items.filter(i => i.day === pickDay && i.type !== 'syllabus'), due = items.filter(i => i.due === pickDay && i.day !== pickDay), done = doneSet();
  const span = pending(null, new Set()), quick = [['Yesterday', -1], ['Today', 0], ['Tomorrow', 1]], before = items.filter(i => i.day < pickDay && i.type !== 'syllabus').reduce((m, i) => i.day > m ? i.day : m, '');
  const todo = pending(null, done).sort((a, b) => a.due < b.due ? -1 : 1), soon = items.filter(i => i.type === 'event' && i.day >= today()).sort((a, b) => a.day < b.day ? -1 : 1).slice(0, 6);
  return [h('div', { class: 'week', role: 'group', 'aria-label': 'Days of this week' }, h('button', { class: 'arrow', id: 'wk-prev', 'aria-label': 'Week before', onclick: move(plus(pickDay, -7)) }, '‹'),
    [0, 1, 2, 3, 4, 5, 6].map(n => { const d = plus(mon, n); return h('button', { id: 'd' + d, 'aria-pressed': String(d === pickDay), 'aria-label': nice(d, { weekday: 'long', day: 'numeric', month: 'long' }), class: d === today() ? 'now' : '', onclick: move(d) }, h('span', {}, nice(d, { weekday: 'short' })), h('b', {}, at(d).getDate()), h('span', { class: 'pips', 'aria-hidden': 'true' }, [...new Set(items.filter(i => i.day === d && i.type !== 'syllabus').map(i => i.subject))].slice(0, 5).map(x => h('i', { class: paint(x) })))); }), h('button', { class: 'arrow', id: 'wk-next', 'aria-label': 'Week after', onclick: move(plus(pickDay, 7)) }, '›')),
  h('div', { class: 'quick', role: 'group', 'aria-label': 'Quick days' }, quick.map(([t, n]) => h('button', { id: 'q' + n, 'aria-pressed': String(pickDay === plus(today(), n)), onclick: move(plus(today(), n)) }, t))),
  h('div', { class: 'cols' }, swipe(h('div', { class: slide && 'slide-' + slide }, h('div', { class: 'day' }, h('h2', {}, pickDay === today() ? 'Today, ' + nice(pickDay, { day: 'numeric', month: 'long' }) : nice(pickDay, { weekday: 'long', day: 'numeric', month: 'long' })), h('label', { for: 'jump' }, 'Go to a date', h('input', { type: 'date', id: 'jump', ...DATES, value: pickDay, onchange: e => e.target.value && move(e.target.value)() }))),
    part('Due on this day', due), part('Events and notices', on.filter(i => i.type === 'event' || i.type === 'notice'), pickDay), part('Given on this day', on.filter(i => i.type !== 'event' && i.type !== 'notice'), pickDay),
    !on.length && !due.length && h('div', { class: 'none' }, h('p', {}, 'Nothing is written for this day.'), before && h('button', { id: 'last-work', onclick: move(before) }, 'Go back to ' + nice(before)))), move(plus(pickDay, -1)), move(plus(pickDay, 1))),
    h('aside', { class: 'side' + (me.role === 'student' && pickDay === today() ? ' first' : '') }, h('h3', {}, me.role === 'student' ? `Still to do (${todo.length})` : 'Due in the next 2 weeks'), me.role === 'student' && span.length ? h('div', { class: 'bar' }, h('progress', { value: span.length - todo.length, max: span.length, 'aria-label': 'Finished work' }), h('span', {}, `${span.length - todo.length} of ${span.length} finished`)) : null,
      todo.length ? todo.map(i => entry(i, true)) : h('p', { class: 'none' }, me.role === 'student' && span.length ? 'All finished. Well done.' : 'Nothing is pending.'),
      h('h3', {}, 'Coming events'), soon.length ? soon.map(i => h('div', { class: 'entry when' }, h('p', { class: 'date' }, h('b', {}, at(i.day).getDate()), nice(i.day, { month: 'short' })), h('div', {}, h('h4', {}, i.title), h('p', { class: 'meta' }, nice(i.day, { weekday: 'long' }))))) : h('p', { class: 'none' }, 'No events yet.')))];
}
let fSub = '', fText = '', fDay = '';
function listView() {
  const out = h('div', {}), fill = () => {
    const l = items.filter(i => i.type === tab && (!fSub || i.subject === fSub) && (!fDay || i.day === fDay || i.due === fDay) && (!fText || (i.title + ' ' + i.details).toLowerCase().includes(fText.toLowerCase())));
    const days = [...new Set(l.map(i => i.day))]; if (tab === 'event') days.sort();
    out.replaceChildren(...(l.length ? days.map(d => part(nice(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), l.filter(i => i.day === d), d)) : [h('p', { class: 'none' }, fSub || fDay || fText ? 'Nothing matches. Clear a filter to see more.' : `No ${TYPES[tab].toLowerCase()} yet for ${nameOf('classes', cls)}.`)]));
  }; fill();
  const plain = tab === 'event' || tab === 'notice';
  return [h('h2', {}, TYPES[tab]), h('div', { class: 'two filters' }, !plain && field('Subject', choose('fsub', [['', 'All subjects'], ...me.subjects.map(s => [s.id, s.name])], fSub, { onchange: e => { fSub = e.target.value; fill(); } })), field('Date', h('input', { type: 'date', id: 'fday', ...DATES, value: fDay, onchange: safely(async e => { fDay = e.target.value; if (fDay >= DATES.min && fDay <= DATES.max) await reach(fDay); fill(); }) })), field('Search', h('input', { type: 'search', id: 'ftext', value: fText, oninput: e => { fText = e.target.value; fill(); } }))), out,
    tab !== 'syllabus' && h('p', { class: 'more' }, h('button', { id: 'older', onclick: safely(async e => { const b = e.currentTarget; b.disabled = true; try { const to = lo; lo = plus(lo, -200); await fetchMore(lo, to); fill(); toast('Showing posts back to ' + nice(lo, { day: 'numeric', month: 'long', year: 'numeric' }) + '.'); } finally { b.disabled = false; } }) }, 'Show older posts'))];
}
function diary() {
  const t = (k, name) => { const n = me.role === 'student' && HAS_DUE.includes(k) ? pending(k).length : 0; return h('button', { id: 'tab-' + k, 'aria-current': tab === k ? 'page' : null, onclick: () => go(k) }, icon(k), name, n ? h('span', { class: 'count', 'aria-label': `, ${n} to do` }, n) : null); };
  return [h('nav', { class: 'tabs sections', 'aria-label': 'Diary sections' }, h('div', { class: 'in' }, t('day', 'Day by day'), Object.entries(TYPES).map(([k, v]) => t(k, v)))), h('main', { class: 'band' }, h('div', { class: 'in' }, tab === 'day' ? dayView() : listView()))];
}

/* ---------- teacher and school: adding work ---------- */
function postForm() {
  const boss = me.role === 'school', order = boss ? ['notice', 'event', ...Object.keys(ONE).filter(k => k !== 'notice' && k !== 'event')] : Object.keys(ONE), t = me.teachers.find(x => x.id === me.me), i = editing || {};
  const cs = me.classes.filter(c => boss || t.classes.includes(c.id)), ss = me.subjects.filter(s => boss || t.subjects.includes(s.id)), last = store.get('last', {});
  if (!cs.length || !ss.length) return h('main', { class: 'band' }, h('div', { class: 'in' }, h('p', { class: 'alert' }, boss ? 'Add at least one class and one subject first. You will find both in the School office.' : 'You have no class or subject right now. Ask the school office to add them to your name.')));
  // What is typed and added here is remembered until it is posted, even after a refresh or a look at the diary.
  const mine = me.school + '|' + (me.me || me.role), old = !editing && brief.get('draft'), draft = old?.mine === mine && (old.title || old.details || old.link || old.files.length) ? old : null, files = draft?.files || [], drop = [];
  const keep = () => { if (i.id) return; const g = x => f.querySelector('#' + x).value; brief.set('draft', { mine, type: now(), class: g('class'), subject: g('subject'), title: g('title'), details: g('details'), day: g('day'), made: today(), due: g('due'), link: g('link'), pin: pinTick.checked, until: g('until'), files: files.map(({ id, name, size, mime }) => ({ id, name, size, mime })) }); };
  const list = h('div', { class: 'chips' }), chip = (f, off, id) => h('span', { class: 'chip' }, f.thumb || id && isPhoto(f) ? h('img', { src: f.thumb || fileUrl(f), alt: '' }) : icon('file'), f.name, h('button', { type: 'button', 'aria-label': 'Remove ' + f.name, id, onclick: off }, '×'));
  const drawFiles = () => list.replaceChildren(...(i.files || []).filter(f => !drop.includes(f.id)).map(f => chip(f, () => { drop.push(f.id); drawFiles(); }, 'drop-' + f.id)), ...files.map(f => chip(f, () => { files.splice(files.indexOf(f), 1); drawFiles(); keep(); })));
  const subj = field('Subject', choose('subject', ss.map(s => [s.id, s.name]), i.subject || last.subject)), dueBox = field('Due date', h('input', { type: 'date', id: 'due', ...DATES, value: i.due || '' }), 'Leave empty if there is none.');
  const kind = i.type || (boss ? 'notice' : last.type) || 'homework', type = h('fieldset', { id: 'types' }, h('legend', {}, 'What are you adding?'), h('div', { class: 'tiles' }, order.map(k => [k, ONE[k]]).map(([k, t]) => h('label', { class: 'tile' }, h('input', { type: 'radio', name: 'type', id: 'type-' + k, value: k, checked: k === kind, onchange: () => sync() }), icon(k), h('span', {}, t)))));
  const pinTick = h('input', { type: 'checkbox', id: 'pin', checked: !!i.pin, onchange: () => sync() }), pinDay = field('Keep it on top until', h('input', { type: 'date', id: 'until', ...DATES, value: i.pin || plus(today(), 7) })), pinBox = h('div', { class: 'important' }, h('label', { class: 'tick', for: 'pin' }, pinTick, h('span', {}, h('b', {}, 'Important announcement'), h('small', {}, 'Shows at the top of the diary for every student and teacher it is for.'))), pinDay);
  const now = () => type.querySelector('input:checked').value, sync = () => { subj.hidden = now() === 'event' || now() === 'notice'; dueBox.hidden = !HAS_DUE.includes(now()); pinBox.hidden = !boss || !subj.hidden; pinDay.hidden = !pinTick.checked; };
  const busy = h('p', { class: 'busy', role: 'status', hidden: true });
  async function add(picked) {
    uploading++;
    for (const raw of picked) {
      if (files.length + (i.files || []).length - drop.length >= 10) { toast('You can add up to 10 files.'); break; }
      busy.hidden = false; busy.textContent = `Adding ${raw.name}…`;
      const f = await shrink(raw).catch(() => raw);
      if (f.size > 10 * 1024 * 1024) { toast(`${raw.name} is larger than 10 MB.`); continue; }
      try { const got = await api('POST', '/api/files?name=' + encodeURIComponent(f.name), null, f); if (SHOWN.includes(got.mime)) got.thumb = URL.createObjectURL(f); files.push(got); drawFiles(); keep(); if (form && !form.isConnected && !i.id) form = null; toast('Added.'); } catch (x) { toast(`${raw.name}: ${x.message}`); }
    }
    uploading--; if (!uploading) busy.hidden = true;
  }
  const taker = (id, label, ic, props) => { const box = h('input', { type: 'file', id, multiple: true, ...props, async onchange() { const l = [...box.files]; box.value = ''; await add(l); } }); return h('label', { class: 'btn pick ' + id, for: id }, icon(ic), label, box); };
  const drop0 = h('div', { class: 'drop', role: 'group', 'aria-label': 'Photos and files', ondragover: e => { e.preventDefault(); drop0.classList.add('over'); }, ondragleave: () => drop0.classList.remove('over'), ondrop: e => { e.preventDefault(); drop0.classList.remove('over'); add([...e.dataTransfer.files]); } },
    h('b', {}, 'Photos and files'), h('div', { class: 'row' }, taker('camera', 'Take a photo', 'camera', { accept: 'image/*', capture: 'environment', multiple: false }), taker('files', 'Choose photos or files', 'file', { accept: 'image/*,audio/*,video/mp4,video/quicktime,video/webm,.heic,.heif,.pdf,.docx,.pptx,.xlsx,.odt,.odp,.ods,.txt,.csv' })),
    h('p', { class: 'hint' }, 'Photos, PDF, Word, PowerPoint, Excel, text, audio or short video. Up to 10 files of 10 MB each. On a computer you can also drag them here.'), busy, list);
  const f = submit([type, h('div', { class: 'two' }, field('Class', choose('class', [...(boss ? [['', 'Whole school (events and notices)']] : []), ...cs.map(c => [c.id, c.name])], i.class || (editing || boss ? '' : last.class || cls))), subj), pinBox,
    field('Title', h('input', { id: 'title', required: true, maxlength: 150, value: i.title || '', placeholder: boss ? 'School closes early on Friday' : 'Exercise 2.3, questions 1 to 5' })), field('Details', h('textarea', { id: 'details', maxlength: 4000, value: i.details || '' })),
    h('div', { class: 'two' }, field('Date', h('input', { type: 'date', id: 'day', ...DATES, required: true, value: i.day || today() }), 'The day it was given, or the day of the event.'), dueBox),
    field('Link', h('input', { type: 'url', id: 'link', maxlength: 500, value: i.link || '', placeholder: 'https://' }), 'For example, a video lesson.'), drop0,
    h('p', { class: 'hint' }, 'Everyone in the school can read this. Do not post marks, phone numbers or photos of students.')],
  async v => {
    const n = visit; if (uploading) throw new Error('A file is still uploading. Please wait a moment, then press the button again.');
    const b = { class: v('class'), subject: v('subject'), type: now(), title: v('title'), details: v('details'), day: v('day'), due: HAS_DUE.includes(now()) ? v('due') : '', link: v('link'), pin: !pinBox.hidden && pinTick.checked ? v('until') : '', files: files.map(x => x.id), dropFiles: drop };
    try { await api(i.id ? 'PUT' : 'POST', '/api/items' + (i.id ? '/' + i.id : ''), b); }
    catch (x) { if ([403, 404].includes(x.status) && me?.role) { const w = JSON.stringify(me); me = await api('GET', '/api/me'); if (JSON.stringify(me) !== w && n === visit) { form = null; loaded = 0; await load(); draw(); toast(x.message); return; } } throw x; }
    if (!i.id) brief.set('draft', null);
    toast(i.id ? 'Changes saved.' : 'Posted to the diary.', 'See it', () => { if (!me?.role) return; pickDay = b.day; tab = 'day'; if (b.class && b.class !== cls) { cls = b.class; loaded = 0; } go('day'); }); store.set('last', { class: b.class, subject: b.subject, type: b.type }); if (n === visit) { if (b.class) cls = b.class; editing = null; form = null; } await load(); await reach(b.day); redraw(n);
  }, editing ? 'Save changes' : 'Post to the diary');
  if (draft) {
    const set = (x, v) => { const el = f.querySelector('#' + x); if (el.tagName !== 'SELECT' || [...el.options].some(o => o.value === v)) el.value = v; };
    if (type.querySelector('#type-' + draft.type)) type.querySelector('#type-' + draft.type).checked = true;
    for (const x of ['class', 'subject', 'title', 'details', 'due', 'link', 'until']) set(x, draft[x]); set('day', draft.day === draft.made ? today() : draft.day); pinTick.checked = draft.pin;
  }
  sync(); drawFiles(); f.addEventListener('input', keep); f.addEventListener('change', keep);
  f.addEventListener('paste', e => { const l = [...e.clipboardData?.files || []]; if (l.length) { e.preventDefault(); add(l); } });
  const recent = items.filter(x => boss || x.teacher === me.me).sort((a, b) => b.created - a.created).slice(0, 6);
  return h('main', { class: 'band' }, h('div', { class: 'in cols' }, h('div', {}, h('h2', {}, editing ? 'Edit this post' : boss ? 'Make an announcement' : 'Add to the diary'), draft && h('p', { class: 'swap kept' }, 'We kept what you were writing. ', h('button', { class: 'plain', id: 'fresh', onclick() { brief.set('draft', null); form = null; draw(); } }, 'Start fresh')), f, editing && h('button', { class: 'plain', onclick() { editing = null; form = null; draw(); } }, 'Cancel editing')),
    h('aside', {}, h('h3', {}, `${boss ? 'Latest posts' : 'Your latest posts'} in ${nameOf('classes', cls) || 'this class'}`), recent.length ? recent.map(x => h('div', { class: 'sheet one ' + paint(x.subject) }, h('p', { class: 'subj' }, nameOf('subjects', x.subject) || 'Whole school'), entry(x))) : h('p', { class: 'none' }, 'What you post will show here.'))));
}
function whoAreYou() {
  const use = async t => { me = await api('POST', '/api/staff/name', { teacher: t.id }); form = null; editing = null; if (!t.classes.includes(cls)) { cls = null; store.set('class:' + me.school, null); } await load(); go('post', true); };
  gate('teacher', 'Who is teaching?', 'Choose your name. It will show beside the work you post.', me.teachers.length ? h('div', { class: 'chips big' }, me.teachers.map(t => h('button', { onclick: safely(() => use(t)) }, t.name))) : h('p', { class: 'alert' }, 'Your school has not added any teachers yet. Ask the school office to add your name.'), h('button', { class: 'plain', id: 'gate-leave', onclick: leave }, 'Not a teacher? Sign out'));
}

/* ---------- school control room ---------- */
const again = fn => async (...a) => { const v = visit; me = await fn(...a); if (v === visit) form = null; redraw(v); };
// Every job has its own page, and saving brings the school back to the office page.
const done = (n, m) => { toast(m); if (n === visit) go('office'); };
const copy = (t, m) => navigator.clipboard.writeText(t).then(() => toast(m), () => toast('Please copy it by hand.'));
// Phones open their own share menu with every app on them. Computers get a short list instead. The password is never in the message.
async function share(who, code) {
  const text = `${me.school}: school diary on Bellbook\n\n${who === 'staff' ? 'For teachers only. Please do not pass this on to students.\nStaff code' : 'School code'}: ${code}\n\n1. Open ${location.origin}/#${who === 'staff' ? 'teacher' : 'student'}\n2. Type the code and the password from the school office.`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ text }); } catch (x) { if (x.name === 'AbortError') return; } }
  const to = (id, url, t) => h('a', { class: 'btn', id, href: url, target: '_blank', rel: 'noopener noreferrer', onclick: () => d.close() }, t), e = encodeURIComponent;
  const d = h('dialog', { class: 'share', 'aria-labelledby': 'share-t', onclose: () => { d.remove(); document.getElementById('share-code')?.focus(); }, onclick: x => { if (x.target === d) d.close(); } }, h('div', {}, h('h3', { id: 'share-t' }, who === 'staff' ? 'Share with teachers' : 'Share with students'), who === 'staff' ? h('p', { class: 'warnline' }, 'Send this only to teachers. This code lets people post.') : null, h('pre', {}, text),
    h('div', { class: 'ways' }, to('via-whatsapp', 'https://wa.me/?text=' + e(text), 'WhatsApp'), to('via-telegram', `https://t.me/share/url?url=${e(location.origin)}&text=${e(text)}`, 'Telegram'), to('via-email', `mailto:?subject=${e(me.school + ' school diary')}&body=${e(text)}`, 'Email'), h('button', { id: 'via-copy', onclick: () => { copy(text, 'Message copied. Paste it anywhere.'); d.close(); } }, 'Copy message')),
    h('p', { class: 'hint' }, 'For Instagram, copy the message and paste it into a chat. The password is not included, so give it separately.'), h('button', { class: 'plain', id: 'share-close', onclick: () => d.close() }, 'Close')));
  document.body.append(d); d.showModal();
}
const codePage = (who, title, code, line) => () => [h('h2', {}, title), h('div', { class: 'set only ' + who }, h('div', { class: 'slip' }, h('p', {}, line), h('p', { class: 'which' }, who === 'staff' ? 'Staff code' : 'School code'), h('div', { class: 'codeline' }, h('div', { class: 'code' }, me[code]), h('button', { id: 'copy-code', onclick: () => copy(me[code], 'Code copied.') }, icon('copy'), 'Copy'), h('button', { id: 'share-code', onclick: () => share(who, me[code]) }, icon('share'), 'Share'))),
  h('div', { class: 'row' }, h('button', { class: 'plain', onclick: e => ask(e.target, 'Tap again: the old code will stop working', again(() => api('POST', '/api/school/access', { who, newCode: true }))) }, 'Make a new code')),
  submit([field(me[who + 'Ready'] ? 'Change the password' : 'Set the password', pw('pass-' + who, 'new-password'), `At least 8 characters. We cannot show it again, so write it down.${me[who + 'Ready'] ? ' Changing it signs everyone out.' : ''}`)], async v => { const n = visit; me = await api('POST', '/api/school/access', { who, password: v('pass-' + who) }); done(n, 'Password saved.'); }, 'Save password'))];
let editT = null;
function addTeacher() {
  const t = editT || { classes: [], subjects: [] }, ticks = (k, label) => h('fieldset', {}, h('legend', {}, label), h('div', { class: 'chips' }, me[k].map(c => h('label', { class: 'chip' }, h('input', { type: 'checkbox', name: k, value: c.id, checked: t[k].includes(c.id) }), c.name))));
  return [h('h2', {}, editT ? 'Edit teacher' : 'Add a teacher'), submit([field("Teacher's name", h('input', { id: 'tname', required: true, maxlength: 60, value: t.name || '' })), ticks('classes', 'Classes'), ticks('subjects', 'Subjects')], async (v, f) => { const n = visit, got = k => [...f.querySelectorAll(`input[name=${k}]:checked`)].map(x => x.value); me = await api('POST', '/api/teachers', { id: editT?.id, name: v('tname'), classes: got('classes'), subjects: got('subjects') }); toast(editT ? 'Changes saved.' : 'Teacher added.'); if (n === visit) { editT = null; go('teachers'); } }, editT ? 'Save changes' : 'Add teacher')];
}
const teachers = () => [h('h2', {}, `Teachers (${me.teachers.length})`), h('button', { class: 'main', id: 'new-teacher', onclick: () => go('add-teacher') }, 'Add a teacher'), me.teachers.length ? h('ul', { class: 'people' }, me.teachers.map(x => h('li', {}, h('div', {}, h('b', {}, x.name), h('div', { class: 'hint' }, x.subjects.map(s => nameOf('subjects', s)).filter(Boolean).join(', '), h('br'), x.classes.map(c => nameOf('classes', c)).filter(Boolean).join(', '))), h('div', { class: 'row' }, h('button', { class: 'plain', onclick() { go('add-teacher'); editT = x; } }, 'Edit'), h('button', { class: 'plain warn', onclick: e => ask(e.target, 'Tap again to remove', again(() => api('POST', '/api/teachers', { remove: x.id }))) }, 'Remove'))))) : h('p', { class: 'none' }, 'No teachers yet. Add your first one to get started.')];
const listPage = (list, title, line, eg) => () => [h('h2', {}, title), h('p', { class: 'lead' }, line), h('div', { class: 'set only' }, h('div', { class: 'chips' }, me[list].map(c => h('span', { class: 'chip' }, c.name, h('button', { 'aria-label': 'Remove ' + c.name, onclick: e => ask(e.target, 'Remove?', again(() => api('POST', '/api/lists', { list, remove: c.id }))) }, '×')))),
  submit([field('Add one', h('input', { id: 'add-' + list, required: true, maxlength: 40, placeholder: eg }))], async v => { const n = visit; me = await api('POST', '/api/lists', { list, name: v('add-' + list) }); redraw(n); }, 'Add'))];
const account = () => [h('h2', {}, 'Account'), h('p', { class: 'lead' }, me.school, h('br'), me.email), h('div', { class: 'sets' }, h('section', { class: 'set' }, h('h3', {}, 'Keep a copy'), h('p', {}, 'Download a list of every post. It opens in Excel or Google Sheets. Photos and files are named in it, but not included.'), h('a', { class: 'btn', id: 'export', href: '/api/school/export', download: '', onclick: window.demoApi && (e => { e.preventDefault(); toast('Downloads work on the real website. This is only a preview.'); }) }, icon('file'), 'Download the list')), h('section', { class: 'set' }, h('h3', {}, 'Delete this school diary'), h('p', {}, 'This removes every post, file and teacher name for good. It cannot be undone.'), submit([field('School password', pw('delpass', 'current-password'))], async v => { await api('POST', '/api/school/delete', { password: v('delpass') }); me = null; go('home', true); toast('The school diary was deleted.'); }, 'Delete everything', true)))];

function office() {
  const tile = (to, pic, t, x, ok) => h('li', { class: ok ? 'ok' : null }, h('button', { id: 'do-' + to, onclick: () => go(to) }, h('span', { class: 'box' }, icon(ok ? 'done' : pic)), h('span', {}, h('b', {}, t), h('small', {}, x))));
  const first = [
    ['student-code', 'access', 'Student code and password', me.studentReady ? 'Password is set' : 'Set the password students will use', me.studentReady],
    ['teacher-code', 'access', 'Teacher code and password', me.staffReady ? 'Password is set' : 'Set a different, secret password', me.staffReady],
    ['add-teacher', 'teachers', 'Add a teacher', me.teachers.length ? `${me.teachers.length} added` : 'With their classes and subjects', me.teachers.length > 0],
    ['post', 'notice', 'Make an announcement', items.length ? 'Events and news for the school' : 'A welcome notice is a good start', items.length > 0]];
  const rest = [['teachers', 'teachers', 'See all teachers', 'Edit or remove'], ['classes', 'lists', 'Classes', `${me.classes.length} in your school`], ['subjects', 'workbook', 'Subjects', `${me.subjects.length} in your school`], ['read', 'read', 'Read the diary', 'See what students see'], ['account', 'account', 'Account', 'School email, or delete the diary']];
  const left = first.filter(x => !x[4]).length, list = (a, ticks) => h('ol', {}, a.map(x => tile(...x.slice(0, 4), ticks && x[4])));
  return [h('h2', {}, 'School office'), left ? h('section', { class: 'setup' }, h('h3', {}, 'Get your diary ready'), h('p', {}, left === 1 ? '1 thing left to do.' : `${left} things left to do. Press one to open it.`), list(first, true)) : null,
    h('section', { class: 'jobs' }, left ? h('h3', {}, 'More') : null, list(left ? rest : [...first, ...rest]))];
}
const ROOMS = {
  office: ['School office', office], post: ['Add to the diary', postForm, 'Announcements'], read: ['Read the diary', diary],
  'student-code': ['Student code', codePage('student', 'Student code and password', 'studentCode', 'Give this code and password to every student. They can only read.')],
  'teacher-code': ['Teacher code', codePage('staff', 'Teacher code and password', 'staffCode', 'Give this only to teachers. It lets them post, so keep it secret from students.')],
  'add-teacher': ['Add a teacher', addTeacher], teachers: ['Teachers', teachers],
  classes: ['Classes', listPage('classes', 'Classes', 'Add or remove classes to match your school.', 'Grade 8 B')], subjects: ['Subjects', listPage('subjects', 'Subjects', 'Add or remove subjects to match your school.', 'Spanish')], account: ['Account', account],
};
const MENU = ['office', 'post', 'read'];
// A slow reply must not wipe a page the person has since moved to. Diary pages keep their own state, so they may always be refreshed.
const redraw = v => { const p = location.hash.slice(1); if (v === visit || me?.role && (p === 'read' || VIEWS.includes(p))) draw(); };
const page = (side, main) => show(h('div', { class: 'shell' }, h('div', { class: 'spine' }, side), h('div', { class: 'page' }, main, foot())));
function draw() {
  if (!me?.role) return go('home', true);
  const had = document.activeElement?.id, y = scrollY;
  if (me.role === 'staff' && !me.teachers.some(t => t.id === me.me)) return whoAreYou();
  if (me.role !== 'student' && !room) room = start();
  const reading = me.role === 'student' || room === 'read' || room === 'post';
  const top = h('header', { class: 'top' }, h('div', { class: 'in' }, h('b', {}, me.school), h('button', { id: 'help', onclick: () => tour() }, 'Help'), reading && me.classes.length ? h('label', { for: 'cls' }, 'Class', choose('cls', me.classes.map(c => [c.id, c.name]), cls, { async onchange(e) { const v = visit; cls = e.target.value; store.set('class:' + me.school, cls); if (!editing) form = null; try { await load(); } catch (x) { toast(x.message); } redraw(v); } })) : null,
    me.role === 'staff' && h('button', { id: 'who', 'aria-label': 'Change teacher. Now: ' + me.teachers.find(t => t.id === me.me).name, onclick: safely(async () => { me = await api('POST', '/api/staff/name', {}); form = null; editing = null; go('post', true); }) }, me.teachers.find(t => t.id === me.me).name), h('button', { id: 'leave', onclick: leave }, me.role === 'student' ? 'Close diary' : 'Sign out')));
  const keys = me.role === 'staff' ? ['post', 'read'] : MENU, menu = me.role !== 'student' && h('nav', { class: 'tabs', 'aria-label': 'Menu' }, h('div', { class: 'in' }, keys.map(k => h('button', { id: 'room-' + k, 'aria-current': (MENU.includes(room) ? room : 'office') === k ? 'page' : null, onclick() { editing = null; form = null; editT = null; room === k && k !== 'read' ? (visit++, draw()) : go(k); } }, icon(k), me.role === 'school' && ROOMS[k][2] || ROOMS[k][0]))));
  if (!me.classes.length && reading) return page([top, menu], h('main', { class: 'band' }, h('p', { class: 'alert' }, 'This school has no classes yet.')));
  if (me.role === 'student' || room === 'read') { const [nav, body] = diary(), hidden = store.get('hidden', []), pins = items.filter(i => i.pin && i.pin >= today() && !hidden.includes(i.id)); if (pins.length && tab === 'day') body.prepend(h('section', { class: 'pins', 'aria-label': 'Important announcements' }, pins.map(i => h('div', { class: 'pinned' }, icon('notice'), h('div', {}, h('h3', {}, i.title), i.details && h('p', { class: 'det' }, i.details), h('p', { class: 'meta' }, i.type === 'event' ? `Event on ${nice(i.day)}, from ${i.by}` : `From ${i.by}, ${nice(i.day)}`), i.files.some(isPhoto) && h('div', { class: 'photos' }, i.files.filter(isPhoto).map((f, n, all) => h('button', { 'aria-label': 'Open photo ' + f.name, onclick: () => album(all, n) }, h('img', { src: fileUrl(f), alt: '' }))))), h('button', { 'aria-label': 'I have read it: ' + i.title, onclick() { store.set('hidden', [...store.get('hidden', []), i.id].slice(-300)); draw(); toast('Hidden from the top. It is still in Notices or Events.', 'Undo', () => { store.set('hidden', store.get('hidden', []).filter(x => x !== i.id)); if (me?.role) draw(); }); } }, 'I have read it'))))); page([top, menu, nav], body); }
  else if (room === 'post') page([top, menu], form ||= postForm());
  else page([top, menu], h('main', { class: 'band' }, h('div', { class: 'in job' }, room === 'office' ? null : h('button', { class: 'plain back', id: 'to-office', onclick: () => go(room === 'add-teacher' && me.teachers.length ? 'teachers' : 'office') }, room === 'add-teacher' && me.teachers.length ? 'Back to teachers' : 'Back to school office'), ROOMS[room][1]())));
  const cur = document.querySelectorAll('.tabs [aria-current]'); cur.forEach(c => { c.closest('.tabs').scrollLeft = c.offsetLeft - 60; });
  document.title = (me.role === 'student' || room === 'read' ? tab === 'day' ? 'Day by day' : TYPES[tab] : ROOMS[room][0]) + ', ' + me.school;
  if (had) document.getElementById(had)?.focus({ preventScroll: true });   // keep a keyboard user's place
  scrollTo(0, y);
  if (!store.get('tour:' + me.role, false) && !guide) setTimeout(() => { if (me?.role && !guide && document.getElementById('help')) tour(); }, 500);
}

/* ---------- a short tour: points at the real buttons and says what they do ---------- */
const TOURS = {
  student: [['day', '.week', 'Pick a day', 'Were you absent? Press that day to see everything that was given. The coloured dots show which subjects had work.'], ['day', '.side', 'Tick off your work', 'Everything still due is listed here. Press the coloured box when you finish something.'], ['day', '.sections', 'Find one kind of work', 'Open only homework, projects, events and so on. A number means you still have work to do there.'], ['day', '#cls', 'Change class here', 'The diary always shows the class written here.']],
  staff: [['post', '#types', 'Say what it is', 'Start here each time. Choose homework, a worksheet, a notice or anything else.'], ['post', '#title', 'Write it like the board', 'A short title is enough. Add details, a due date or files below if you need them.'], ['post', 'form > .main', 'Post it', 'Students see it straight away. You can edit or remove your own posts later.'], ['post', '#room-read', 'See what students see', 'Open the diary to check any class and any day.']],
  school: [['office', '#do-student-code', 'Student code', 'Set one password here. Give it to every student with the code. They can only read.'], ['office', '#do-teacher-code', 'Teacher code', 'Set a different, secret password for teachers. It lets them post.'], ['office', '#do-add-teacher', 'Teachers', 'Add each teacher and tick their classes and subjects.'], ['office', '#do-post', 'Announcements', 'Tell the whole school about events and news. Important ones stay on top of the diary.'], ['office', '#room-office', 'Come back here', 'Each job opens its own page. This button always brings you back.']],
};
let guide = null;
function endTour() { if (!guide) return; removeEventListener('resize', guide.place); guide.el.remove(); app.inert = false; guide = null; if (me?.role) store.set('tour:' + me.role, true); document.getElementById('help')?.focus({ preventScroll: true }); }
async function tour() {
  if (guide || !me?.role) return;
  const steps = TOURS[me.role]; let n = 0, el = null;
  const spot = h('div', { class: 'spot' }), title = h('h3', { id: 'tour-t' }), text = h('p', { id: 'tour-x' }), next = h('button', { class: 'main', id: 'tour-next', onclick: () => step(n + 1) }), back = h('button', { class: 'plain', id: 'tour-back', onclick: () => step(n - 1) }, 'Back'), skip = h('button', { class: 'plain', id: 'tour-skip', onclick: endTour }, 'Skip');
  const note = h('div', { class: 'note', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-t', 'aria-describedby': 'tour-x' }, title, text, h('div', { class: 'row' }, next, back, skip)), root = h('div', { class: 'tour', onkeydown: e => { if (e.key === 'Escape') endTour(); } }, spot, note);
  const place = () => {
    if (!el?.isConnected) return;
    const r = el.getBoundingClientRect(), pad = 6, y0 = Math.max(4, r.top - pad), y1 = Math.min(innerHeight - 4, r.bottom + pad), x0 = Math.max(4, r.left - pad), x1 = Math.min(document.documentElement.clientWidth - 4, r.right + pad);
    Object.assign(spot.style, { top: y0 + 'px', left: x0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
    const H = note.offsetHeight, W = note.offsetWidth, room = innerHeight - y1; let y = room > H + 20 ? y1 + 12 : y0 > H + 20 ? y0 - H - 12 : innerHeight - H - 12, x = Math.min(Math.max(12, x0), innerWidth - W - 12);
    if (innerWidth > 1039 && x1 < 300) { x = x1 + 16; y = Math.min(y0, innerHeight - H - 12); }
    Object.assign(note.style, { top: y + 'px', left: x + 'px' });
  };
  guide = { el: root, place };
  async function step(k) {
    if (k >= steps.length) return endTour();
    n = k; const [page, sel, t, x] = steps[n];
    if (location.hash.slice(1) !== page) { history.replaceState(null, '', '#' + page); await route(); }
    if (!guide) return;
    el = document.querySelector(sel); if (!el) return step(k + 1);
    app.inert = true; title.textContent = t; text.textContent = x; next.textContent = n === steps.length - 1 ? 'Start using it' : `Next (${n + 1} of ${steps.length})`; back.hidden = n === 0;
    if (!root.isConnected) document.body.append(root);
    const tall = el.offsetHeight > innerHeight * .5; el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'center' }); if (tall) scrollBy(0, -20); place(); next.focus({ preventScroll: true });
  }
  addEventListener('resize', place); await step(0);
}

const start = () => me.role === 'student' ? 'day' : me.role === 'staff' ? 'post' : 'office';
const VIEWS = ['day', ...Object.keys(TYPES)];
addEventListener('hashchange', () => { endTour(); closeAll(); });
async function route() {
  const p = location.hash.slice(1) || (me?.role ? 'diary' : 'home'), top = () => { scrollTo(0, 0); requestAnimationFrame(() => scrollTo(0, 0)); };
  document.title = 'Bellbook school diary'; const v = ++visit; inDiary = false;
  if (p === 'privacy' || p === 'terms') { legal(p); document.title = LEGAL[p][0] + ', Bellbook'; return top(); }
  if (p === 'demo') { if (me?.school === 'Greenfield High (demo)') return go(start(), true); demo(); return top(); }
  if (me?.role && DOORS[p] === me.role) return go(start(), true);      // already in: this door opens straight away
  if (me?.role && p !== 'home' && !DOORS[p]) {
    const staff = me.role === 'staff', view = VIEWS.includes(p), menu = me.role !== 'student' && Object.hasOwn(ROOMS, p) && (!staff || p === 'post' || p === 'read');
    if (!view && !menu) return go(start(), true);
    if (view) { if (tab !== p) fSub = fText = fDay = ''; tab = p; if (me.role !== 'student') room = 'read'; } else { room = p; if (p === 'read') tab = 'day'; }
    if (room !== 'post') { editing = null; form = null; } if (room !== 'add-teacher') editT = null;
    if (me.role === 'student' && !chosen()) { whichClass(); return top(); }
    inDiary = true; if (!loaded) {
      try { await load(); } catch (x) { if (v !== visit || !me?.role) return; inDiary = false; show(h('main', { class: 'gate card' }, h('div', { class: 'inner' }, h('div', {}, h('h2', {}, 'The diary did not open'), h('p', { class: 'lead' }, x.message), h('div', { class: 'row' }, h('button', { class: 'main', id: 'retry', onclick: () => route() }, 'Try again'), h('button', { class: 'plain', id: 'gate-leave', onclick: leave }, 'Sign out')))))); return top(); }
      if (v !== visit) return;
    }
    draw(); return top();
  }
  if (p === 'student') enter('student'); else if (p === 'teacher') enter('staff'); else if (p === 'school') school(); else if (p !== 'home') return go('home', true); else home();
  top();
}
addEventListener('hashchange', () => { if (site.ready) route(); });
// Coming back to an open tab: another tab may have signed in as someone else, and there may be new posts.
document.addEventListener('visibilitychange', safely(async () => {
  if (document.hidden || !me?.role) return;
  const v = visit, was = [me.role, me.school, me.me || ''].join(), now = await api('GET', '/api/me');
  if (v !== visit || !me?.role) return;
  if ([now.role, now.school, now.me || ''].join() !== was) { me = now.role ? now : null; closeAll(); room = null; editing = null; form = null; items = []; loaded = 0; cls = null; picked = false; toast(me ? `This browser is now signed in as ${AS()}.` : 'You were signed out. Please sign in again.'); return !me && inDiary ? go('home', true) : inDiary ? go('diary', true) : route(); }
  const listsChanged = JSON.stringify(now) !== JSON.stringify(me); me = now;
  if (day0 !== today()) { if (pickDay === day0) pickDay = today(); day0 = today(); loaded &&= 1; }        // left open overnight
  if (listsChanged && inDiary) { if (!editing) form = null; if (!me.classes.some(c => c.id === cls)) loaded = 0; if (!loaded) await load(); if (v === visit && !document.querySelector('.job input:focus, .job form')) draw(); }
  if (inDiary && loaded && Date.now() - loaded > 12e4 && room !== 'post' && (me.role === 'student' || room === 'read')) { await load(); redraw(v); }
}));
(async function begin() {
  try { [site, me] = await Promise.all([api('GET', '/api/site'), api('GET', '/api/me')]); }
  catch (x) { return show(h('main', { class: 'gate card' }, h('div', { class: 'inner' }, h('div', {}, h('h1', {}, 'Bellbook did not load'), h('p', { class: 'lead' }, x.message), h('button', { class: 'main', id: 'retry', onclick: begin }, 'Try again'))))); }
  site.ready = true; route();
})();
}
