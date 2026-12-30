import { config } from './config.js';
import { all, one, run, batch } from './db.js';
import { Refuse, hash, matches, id, sha, sixDigits, letters, hit, forgive, inspectFile, SHOWN } from './security.js';
import { send } from './mail.js';
import { openDemo } from './demo.js';
import { randomBytes } from 'node:crypto';

export const TYPES = ['homework', 'classwork', 'material', 'worksheet', 'workbook', 'project', 'syllabus', 'event', 'notice'];
const HOURS = { student: 24 * 30, staff: 12, school: 8 };

/* ---------- checking what people send ---------- */
const no = m => { throw new Refuse(400, m); };
function text(v, label, min, max) {
  if (v == null) v = '';
  if (typeof v !== 'string') no(`${label} is not valid.`);
  v = v.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (v.length < min) no(min === 1 ? `Please fill in: ${label}.` : `${label} needs at least ${min} characters.`);
  if (v.length > max) no(`${label} is too long (${max} characters at most).`);
  return v;
}
function password(v, label, min) {
  if (typeof v !== 'string' || v.length < min) no(`${label} needs at least ${min} characters.`);
  if (v.length > 100) no(`${label} is too long.`);
  if (/^(.)\1+$/.test(v) || /^(password|qwerty|12345|school123|abcd)/i.test(v)) no(`${label} is too easy to guess.`);
  return v;
}
const email = v => { v = text(v, 'Email', 5, 200).toLowerCase(); if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(v)) no('That email address does not look right.'); return v; };
function day(v, label, needed) {
  if (!v && !needed) return null;
  if (typeof v !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) no(`${label} is not a real date.`);
  return v;
}
function link(v) {
  v = text(v, 'Link', 0, 500); if (!v) return null;
  let u; try { u = new URL(v); } catch { no('The link does not look right. Copy the full address.'); }
  if (u.protocol !== 'https:' || u.username) no('Links must start with https://');
  return u.href;
}

/* ---------- sessions ---------- */
async function start(school, role, keep, short) {
  const hours = keep === true ? 24 * 30 : short || HOURS[role];        // "Keep me signed in" is only for a person's own phone or computer
  const token = randomBytes(32).toString('base64url');       // only a fingerprint of it is stored
  await run('INSERT INTO sessions(id,school,role,expires) VALUES(?,?,?,?)', sha(token), school, role, Date.now() + hours * 36e5);
  return { cookie: [token, hours * 3600] };
}
const need = (s, ...roles) => { if (!s) throw new Refuse(401, 'Please open the diary again with your code.'); if (!roles.includes(s.role)) throw new Refuse(403, 'You do not have permission to do that.'); };
const mine = async (table, rowId, s) => {                    // a row of another school looks exactly like a missing row
  const r = typeof rowId === 'string' && await one(`SELECT * FROM ${table} WHERE id=? AND school=?`, rowId, s.school);
  if (!r) throw new Refuse(404, 'That could not be found.');
  return r;
};

// Every code ever given out is remembered (scrambled), so no two schools can ever have the same one: not at the same
// time, not after a reset, and not after a school is deleted. The database itself decides, so two requests at once cannot clash.
export async function newCode(name, tag, random = letters) {
  const word = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10) || 'SCHOOL';
  for (let i = 0; i < 50; i++) {
    const code = `${tag}-${word}-${random(6)}`;
    if (await one('INSERT INTO used_codes VALUES(?) ON CONFLICT DO NOTHING RETURNING k', sha(code))) return code;
  }
  throw new Error('No free code found');
}

async function profile(s) {
  const school = await one('SELECT * FROM schools WHERE id=?', s.school);
  const out = {
    role: s.role, school: school.name,
    classes: await all('SELECT id,name FROM classes WHERE school=? ORDER BY pos,name', s.school),
    subjects: await all('SELECT id,name FROM subjects WHERE school=? ORDER BY pos,name', s.school),
  };
  if (s.role !== 'student') {
    out.teachers = (await all('SELECT * FROM teachers WHERE school=? ORDER BY name', s.school)).map(t => ({ id: t.id, name: t.name, classes: JSON.parse(t.classes), subjects: JSON.parse(t.subjects) }));
    out.me = s.teacher || null;
  }
  if (s.role === 'school') Object.assign(out, { email: school.email, studentCode: school.student_code, staffCode: school.staff_code, studentReady: !!school.student_pass, staffReady: !!school.staff_pass });
  return out;
}

/* ---------- posts ---------- */
async function readPost(b, s) {
  const type = TYPES.includes(b.type) ? b.type : no('Choose what you are adding.');
  const general = type === 'event' || type === 'notice';
  const cls = b.class ? (await mine('classes', b.class, s)).id : null;
  const subject = b.subject && !general ? (await mine('subjects', b.subject, s)).id : null;
  if (!general && !cls) no('Choose a class.');
  if (!general && !subject) no('Choose a subject.');
  if (s.role === 'staff') {
    const t = await one('SELECT * FROM teachers WHERE id=? AND school=?', s.teacher || '', s.school);
    if (!t) throw new Refuse(403, 'Choose your name first.');
    if (!cls) throw new Refuse(403, 'Only the school can post to every class.');
    if (!JSON.parse(t.classes).includes(cls)) throw new Refuse(403, 'You are not listed for that class. Ask the school to add it.');
    if (subject && !JSON.parse(t.subjects).includes(subject)) throw new Refuse(403, 'You are not listed for that subject. Ask the school to add it.');
  }
  const d = day(b.day, 'Date', true), due = general ? null : day(b.due, 'Due date');
  if (due && due < d) no('The due date is before the date it was given.');
  const pin = b.pin ? day(b.pin, 'Last day', true) : null;       // an important announcement stays on top until this day
  if (pin && s.role !== 'school') throw new Refuse(403, 'Only the school can make an important announcement.');
  if (pin && !general) no('Only events and notices can be marked as important.');
  return { pin, type, cls, subject, title: text(b.title, 'Title', 1, 150), details: text(b.details, 'Details', 0, 4000), link: link(b.link), day: d, due };
}
async function ready(ids, s) {                               // a file that is gone must not vanish from a post without a word
  if (!Array.isArray(ids)) return;
  for (const f of ids.slice(0, 10)) if (typeof f !== 'string' || !await one('SELECT id FROM files WHERE id=? AND school=? AND session=? AND item IS NULL', f, s.school, s.id)) no('A file you added is no longer available. Remove it and add it again.');
}
async function attach(ids, item, s) {
  if (!Array.isArray(ids)) return;
  for (const f of ids.slice(0, 10)) if (typeof f === 'string') await run('UPDATE files SET item=? WHERE id=? AND school=? AND session=? AND item IS NULL', item, f, s.school, s.id);
}
async function ownPost(itemId, s) {
  const it = await mine('items', itemId, s);
  if (s.role === 'staff' && (!s.teacher || it.teacher !== s.teacher)) throw new Refuse(403, 'You can only change what you posted.');
  return it;
}
const dropFiles = where => [`DELETE FROM chunks WHERE file IN (SELECT id FROM files WHERE ${where})`, `DELETE FROM files WHERE ${where}`];

/* ---------- the list of everything the site can do ---------- */
export const routes = {
  'GET /api/site': async () => ({ contactEmail: config.contactEmail, operatorName: config.operatorName }),
  'GET /api/me': async ({ s }) => s ? profile(s) : { role: null },

  /* students and teachers: one shared code and password per school */
  async 'POST /api/enter'({ b, ip }) {
    const staff = b.role === 'staff', code = text(b.code, staff ? 'Staff code' : 'School code', 1, 40).toUpperCase().replace(/\s/g, '');
    const a = `enter:${ip}:${code}`, c = `enter:${code}`, d = `enter:${ip}`;
    await hit(a, 10, 15); await hit(c, 300, 15); await hit(d, 200, 15);
    const col = staff ? 'staff' : 'student';
    const school = await one(`SELECT id,${col}_pass AS pass FROM schools WHERE ${col}_code=?`, code);
    if (!await matches(b.password ?? '', school?.pass)) throw new Refuse(401, 'The code or password is wrong. Check with your school.');
    await Promise.all([a, c, d].map(forgive));               // only wrong tries count, because a whole school may share one internet address
    return start(school.id, col, b.keep);
  },
  /* the made-up school: anyone may read it, nobody can change it */
  async 'POST /api/demo'({ ip }) { await hit(`demo:${ip}`, 40, 15); return start(await openDemo(), 'student', false, 12); },
  async 'POST /api/leave'({ s }) { if (s) await run('DELETE FROM sessions WHERE id=?', s.id); return { cookie: ['', 0] }; },
  async 'POST /api/staff/name'({ b, s }) {
    need(s, 'staff');
    const who = b.teacher ? await mine('teachers', b.teacher, s) : null, t = who?.id || null;
    await run('UPDATE sessions SET teacher=? WHERE id=?', t, s.id);
    return profile({ ...s, teacher: t });
  },

  /* schools: a real account with a checked email */
  async 'POST /api/school/register'({ b, ip }) {
    await hit(`reg:${ip}`, 6, 60);
    const name = text(b.name, 'School name', 3, 100), mail = email(b.email), pass = await hash(password(b.password, 'Password', 10));
    if (b.agree !== true) no('Please read and accept the terms and the privacy policy.');
    await hit(`mail:${mail}`, 4, 60, 'We have already sent several emails to that address. Please wait an hour.');
    const pid = id(), code = sixDigits();
    if (await one('SELECT id FROM schools WHERE email=?', mail))      // same answer on screen either way, so nobody can test who has an account
      await send(mail, 'You already have a school diary', 'Someone tried to register a school with this email, but it already has one. If it was you, open the site, choose School and sign in, or use "Forgot password".');
    else {
      await run('INSERT INTO pending(id,kind,name,email,pass,code,expires) VALUES(?,?,?,?,?,?,?)', pid, 'new', name, mail, pass, sha(pid + code), Date.now() + 15 * 6e4);
      await send(mail, `${code} is your school diary code`, `Your verification code is ${code}. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email.`);
    }
    await hit(`again:${pid}`, 1, 2);
    return { ticket: pid };
  },
  async 'POST /api/school/verify'({ b, ip }) {
    await hit(`verify:${ip}`, 30, 15);
    const p = await takeCode(b, 'new'), sid = id();
    if (await one('SELECT id FROM schools WHERE email=?', p.email)) no('This email already has a school. Please sign in.');
    await batch([
      ['INSERT INTO schools(id,name,email,pass,student_code,staff_code,created) VALUES(?,?,?,?,?,?,?)', sid, p.name, p.email, p.pass, await newCode(p.name, 'S'), await newCode(p.name, 'T'), Date.now()],
      ...['Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'].map((n, i) => ['INSERT INTO classes VALUES(?,?,?,?)', id(), sid, n, i]),
      ...['English', 'Mathematics', 'Science', 'History', 'Geography', 'Computer Science', 'Languages'].map((n, i) => ['INSERT INTO subjects VALUES(?,?,?,?)', id(), sid, n, i]),
    ]);
    return start(sid, 'school');
  },
  async 'POST /api/school/login'({ b, ip }) {
    const mail = email(b.email), a = `login:${ip}:${mail}`, c = `login:${mail}`;
    await hit(a, 8, 15); await hit(c, 60, 15);
    const school = await one('SELECT id,pass FROM schools WHERE email=?', mail);
    if (!await matches(b.password ?? '', school?.pass)) throw new Refuse(401, 'The email or password is wrong.');
    await forgive(a); await forgive(c);
    return start(school.id, 'school', b.keep);
  },
  async 'POST /api/school/forgot'({ b, ip }) {
    await hit(`reg:${ip}`, 6, 60);
    const mail = email(b.email), pid = id(), code = sixDigits();
    await hit(`mail:${mail}`, 4, 60, 'We have already sent several emails to that address. Please wait an hour.');
    if (await one('SELECT id FROM schools WHERE email=?', mail)) {
      await run('INSERT INTO pending(id,kind,email,code,expires) VALUES(?,?,?,?,?)', pid, 'reset', mail, sha(pid + code), Date.now() + 15 * 6e4);
      await send(mail, `${code} is your password reset code`, `Use ${code} to choose a new password. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email.`);
    }
    await hit(`again:${pid}`, 1, 2);
    return { ticket: pid };
  },
  async 'POST /api/school/resend'({ b, ip }) {                // a new code, two minutes after the last one at the earliest
    const pid = typeof b.ticket === 'string' && /^[a-f0-9]{24}$/.test(b.ticket) ? b.ticket : no('Please start again.');
    await hit(`resend:${ip}`, 20, 60); await hit(`again:${pid}`, 1, 2, 'Please wait 2 minutes before asking for another code.'); await hit(`resends:${pid}`, 3, 60, 'We have already sent several codes. Please wait an hour.');
    const p = await one('SELECT * FROM pending WHERE id=? AND expires>?', pid, Date.now());
    if (p) {                                                   // no row: same answer on screen, so nobody can test who has an account
      await hit(`mail:${p.email}`, 4, 60, 'We have already sent several emails to that address. Please wait an hour.');
      const code = sixDigits();
      await run('UPDATE pending SET code=?,tries=0,expires=? WHERE id=?', sha(pid + code), Date.now() + 15 * 6e4, pid);
      await send(p.email, p.kind === 'new' ? `${code} is your school diary code` : `${code} is your password reset code`, `Your new code is ${code}. It works for 15 minutes. The code before it no longer works.\n\nIf you did not ask for this, ignore this email.`);
    }
    return {};
  },
  async 'POST /api/school/reset'({ b, ip }) {
    await hit(`verify:${ip}`, 30, 15);
    const pass = await hash(password(b.password, 'Password', 10)), p = await takeCode(b, 'reset');
    const school = await one('SELECT id FROM schools WHERE email=?', p.email);
    await batch([['UPDATE schools SET pass=? WHERE id=?', pass, school.id], ["DELETE FROM sessions WHERE school=? AND role='school'", school.id]]);
    return start(school.id, 'school');
  },

  /* school control room */
  async 'POST /api/school/access'({ b, s }) {                 // set a password, or replace a code; everyone using the old one is signed out
    need(s, 'school');
    const who = b.who === 'staff' ? 'staff' : b.who === 'student' ? 'student' : no('Choose students or teachers.');
    const me = await one('SELECT * FROM schools WHERE id=?', s.school);
    if (b.password !== undefined) {
      const p = password(b.password, 'Password', 8), other = who === 'staff' ? me.student_pass : me.staff_pass;
      if (other && await matches(p, other)) no('The student and teacher passwords must be different.');
      await run(`UPDATE schools SET ${who}_pass=? WHERE id=?`, await hash(p), s.school);
    }
    if (b.newCode === true) await run(`UPDATE schools SET ${who}_code=? WHERE id=?`, await newCode(me.name, who === 'staff' ? 'T' : 'S'), s.school);
    await run('DELETE FROM sessions WHERE school=? AND role=?', s.school, who);
    return profile(s);
  },
  async 'POST /api/lists'({ b, s }) {                         // add or remove a class or a subject
    need(s, 'school');
    const table = b.list === 'classes' ? 'classes' : b.list === 'subjects' ? 'subjects' : no('Unknown list.');
    if (b.remove) {
      const r = await mine(table, b.remove, s), col = table === 'classes' ? 'class' : 'subject';
      if (await one(`SELECT id FROM items WHERE school=? AND ${col}=? LIMIT 1`, s.school, r.id)) no(`${r.name} still has posts in it. Remove those first.`);
      await run(`DELETE FROM ${table} WHERE id=? AND school=?`, r.id, s.school);
    } else {
      const name = text(b.name, 'Name', 1, 40), rows = await all(`SELECT name FROM ${table} WHERE school=?`, s.school);
      if (rows.length >= 80) no('That is the most you can add.');
      if (rows.some(r => r.name.toLowerCase() === name.toLowerCase())) no(`${name} is already there.`);
      await run(`INSERT INTO ${table} VALUES(?,?,?,?)`, id(), s.school, name, rows.length);
    }
    return profile(s);
  },
  async 'POST /api/teachers'({ b, s }) {
    need(s, 'school');
    if (b.remove) {
      const t = await mine('teachers', b.remove, s);
      await batch([['DELETE FROM teachers WHERE id=? AND school=?', t.id, s.school], ['DELETE FROM sessions WHERE teacher=? AND school=?', t.id, s.school]]);
      return profile(s);
    }
    const name = text(b.name, "Teacher's name", 2, 60);
    const pick = async (list, table) => { const ok = new Set((await all(`SELECT id FROM ${table} WHERE school=?`, s.school)).map(r => r.id)); return JSON.stringify((Array.isArray(list) ? list : []).filter(x => ok.has(x))); };
    const c = await pick(b.classes, 'classes'), j = await pick(b.subjects, 'subjects');
    if (c === '[]' || j === '[]') no('Choose at least one class and one subject.');
    if (b.id) { await mine('teachers', b.id, s); await run('UPDATE teachers SET name=?,classes=?,subjects=? WHERE id=? AND school=?', name, c, j, b.id, s.school); }
    else {
      if ((await one('SELECT COUNT(*) n FROM teachers WHERE school=?', s.school)).n >= 300) no('That is the most teachers you can add.');
      await run('INSERT INTO teachers(id,school,name,classes,subjects) VALUES(?,?,?,?,?)', id(), s.school, name, c, j);
    }
    return profile(s);
  },
  async 'GET /api/school/export'({ s, ip }) {                 // opens in Excel or Google Sheets. A leading ' stops text from being run as a formula.
    need(s, 'school'); await hit(`export:${s.school}`, 20, 60);
    const rows = await all(`SELECT i.day,i.due,i.type,c.name AS class,u.name AS subject,i.title,i.details,i.link,i.teacher_name AS by,(SELECT GROUP_CONCAT(name,'; ') FROM files WHERE item=i.id) AS files
      FROM items i LEFT JOIN classes c ON c.id=i.class LEFT JOIN subjects u ON u.id=i.subject WHERE i.school=? ORDER BY i.day,i.created`, s.school);
    const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replaceAll('"', '""') + '"'; };
    const text = '\ufeff' + [['Date', 'Due', 'Type', 'Class', 'Subject', 'Title', 'Details', 'Link', 'Posted by', 'Files'], ...rows.map(r => [r.day, r.due, r.type, r.class ?? 'Whole school', r.subject, r.title, r.details, r.link, r.by, r.files])].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n', data = Buffer.from(text);
    return { file: { show: false, name: `bellbook-${new Date().toISOString().slice(0, 10)}.csv`, mime: 'text/csv; charset=utf-8', size: data.length, parts: 1, part: async () => data } };
  },
  async 'POST /api/school/delete'({ b, s, ip }) {
    need(s, 'school'); await hit(`del:${ip}`, 5, 15);
    const me = await one('SELECT pass FROM schools WHERE id=?', s.school);
    if (!await matches(b.password ?? '', me.pass)) throw new Refuse(403, 'The password is wrong.');
    const [c, f] = dropFiles('school=?');
    await batch([[c, s.school], [f, s.school], ...['items', 'teachers', 'classes', 'subjects', 'sessions'].map(t => [`DELETE FROM ${t} WHERE school=?`, s.school]), ['DELETE FROM schools WHERE id=?', s.school]]);
    return { cookie: ['', 0] };
  },

  /* the diary */
  async 'GET /api/items'({ q, s }) {
    need(s, 'student', 'staff', 'school');
    const cls = (await mine('classes', q.get('class'), s)).id, from = day(q.get('from'), 'Start date', true), to = day(q.get('to'), 'End date', true);
    if ((Date.parse(to) - Date.parse(from)) / 864e5 > 400) no('Choose a shorter time.');
    const rows = await all(`SELECT id,class,subject,type,title,details,link,day,due,teacher,teacher_name AS by,created,pin FROM items
      WHERE school=? AND (class=? OR class IS NULL) AND (day BETWEEN ? AND ? OR due BETWEEN ? AND ? OR type='syllabus' OR pin BETWEEN ? AND ?) ORDER BY day DESC,created DESC LIMIT 4000`, s.school, cls, from, to, from, to, from, to);
    const files = await all('SELECT id,item,name,size,mime FROM files WHERE school=? AND item IN (SELECT value FROM json_each(?))', s.school, JSON.stringify(rows.map(r => r.id)));
    return { items: rows.map(r => ({ ...r, files: files.filter(f => f.item === r.id).map(({ id, name, size, mime }) => ({ id, name, size, mime })) })) };
  },
  async 'POST /api/items'({ b, s }) {
    need(s, 'staff', 'school');
    await hit(`post:${s.school}`, config.maxPostsPerDay, 1440, 'Your school has reached today\'s posting limit.');
    const p = await readPost(b, s); await ready(b.files, s); const iid = id(), t = s.teacher && await one('SELECT name FROM teachers WHERE id=?', s.teacher);
    await run('INSERT INTO items(id,school,class,subject,type,title,details,link,day,due,teacher,teacher_name,created,pin) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', iid, s.school, p.cls, p.subject, p.type, p.title, p.details, p.link, p.day, p.due, s.teacher || null, t?.name || 'School office', Date.now(), p.pin);
    await attach(b.files, iid, s);
    return { id: iid };
  },
  async 'PUT /api/items/:id'({ b, s, param }) {
    need(s, 'staff', 'school');
    await ownPost(param, s); const p = await readPost(b, s); await ready(b.files, s);
    await run('UPDATE items SET class=?,subject=?,type=?,title=?,details=?,link=?,day=?,due=?,pin=? WHERE id=? AND school=?', p.cls, p.subject, p.type, p.title, p.details, p.link, p.day, p.due, p.pin, param, s.school);
    if (Array.isArray(b.dropFiles)) for (const f of b.dropFiles.slice(0, 10)) if (typeof f === 'string') await batch(dropFiles('id=? AND item=? AND school=?').map(q => [q, f, param, s.school]));
    await attach(b.files, param, s);
    return { id: param };
  },
  async 'DELETE /api/items/:id'({ s, param }) {
    need(s, 'staff', 'school'); await ownPost(param, s);
    const [c, f] = dropFiles('item=? AND school=?');
    await batch([[c, param, s.school], [f, param, s.school], ['DELETE FROM items WHERE id=? AND school=?', param, s.school]]);
    return {};
  },

  /* files */
  async 'POST /api/files'({ raw, q, s }) {
    need(s, 'staff', 'school');
    if (s.role === 'staff' && !s.teacher) throw new Refuse(403, 'Choose your name first.');
    await hit(`file:${s.school}`, config.maxPostsPerDay, 1440, 'Your school has reached today\'s upload limit.');
    const f = inspectFile(raw, q.get('name') || 'file');
    const used = await one('SELECT COALESCE(SUM(size),0) total, COALESCE(SUM(CASE WHEN school=? THEN size END),0) school FROM files', s.school);
    if (used.school + raw.length > config.maxSchoolBytes) no('Your school has used all its storage. Remove old files first.');
    if (used.total + raw.length > config.maxTotalBytes) throw new Refuse(503, 'Storage is full right now. Please tell the site owner.');
    const fid = id(), PART = 512 * 1024;
    await run('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)', fid, s.school, null, s.id, f.name, f.mime, raw.length, Date.now());
    for (let i = 0; i * PART < raw.length; i++) await run('INSERT INTO chunks VALUES(?,?,?)', fid, i, raw.subarray(i * PART, (i + 1) * PART));
    return { id: fid, name: f.name, size: raw.length, mime: f.mime };
  },
  async 'GET /api/files/:id'({ s, param, q }) {
    need(s, 'student', 'staff', 'school');
    const f = await mine('files', param, s);
    if (!f.item) throw new Refuse(404, 'That could not be found.');
    // Sent piece by piece, so a big file never has to fit in memory at once.
    const { n } = await one('SELECT COUNT(*) n FROM chunks WHERE file=?', f.id);
    return { file: { show: q.get('view') === '1' && SHOWN.includes(f.mime), name: f.name, mime: f.mime, size: f.size, parts: n, part: async i => Buffer.from((await one('SELECT data FROM chunks WHERE file=? AND n=?', f.id, i)).data) } };
  },
};

async function takeCode(b, kind) {                            // five tries, fifteen minutes, one use
  const p = typeof b.ticket === 'string' && await one('UPDATE pending SET tries=tries+1 WHERE id=? AND kind=? AND expires>? RETURNING *', b.ticket, kind, Date.now());
  if (!p || p.tries > 5 || sha(p.id + String(b.code ?? '').trim()) !== p.code) throw new Refuse(400, 'That code is wrong or too old.');
  if (!await one('DELETE FROM pending WHERE id=? RETURNING id', p.id)) throw new Refuse(400, 'That code has already been used.');   // sent many times at once, it still works only once
  return p;
}
