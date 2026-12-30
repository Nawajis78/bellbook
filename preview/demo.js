// Preview only: answers the website's requests from memory with sample data. It is not part of the real website.
'use strict';
{
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); if (d.getDay() === 0) d.setDate(d.getDate() + (n < 0 ? -1 : 1)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let n = 0; const id = () => 'x' + ++n, L = names => names.map(name => ({ id: id(), name }));
const db = { school: 'Sample High School', email: 'office@school.example', studentCode: 'S-SAMPL-7KQ2WD', staffCode: 'T-SAMPL-M4XR9H', ready: true, classes: L(['Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11']), subjects: L(['English', 'French', 'Mathematics', 'Science', 'History', 'Computer Science']), items: [] };
const [, , , c8] = db.classes, [en, hi, ma, sc, ss, co] = db.subjects, all = db.classes.map(c => c.id);
db.teachers = [{ id: id(), name: 'Ms Carter', classes: [c8.id, all[4]], subjects: [ma.id, sc.id] }, { id: id(), name: 'Mr Okafor', classes: [c8.id, all[2]], subjects: [en.id, hi.id] }, { id: id(), name: 'Ms Rivera', classes: all, subjects: [ss.id, co.id] }];
const [sh, kh, da] = db.teachers;
const add = (type, sub, t, title, details, day, due, files = [], cls = c8.id) => db.items.push({ id: id(), class: cls, subject: sub?.id || null, type, title, details, link: null, day: D(day), due: due == null ? null : D(due), teacher: t?.id || null, by: t?.name || 'School office', created: Date.now() - (30 - day) * 1e6 - (day < -1 ? 9e8 : 0), files: files.map(([name, size]) => ({ id: id(), name, size: size * 1024 })) });
add('homework', ma, sh, 'Linear equations: questions 1 to 6', 'Show every step. Check each answer by putting it back into the equation.', 0, 1);
add('classwork', sc, sh, 'Friction: notes and diagram', 'We drew the forces on a sliding box. Copy the diagram if you were absent.', 0, null, [['Friction notes.pdf', 840]]);
add('homework', en, kh, 'Write a letter to the editor', '120 to 150 words about keeping your street clean.', 0, 3);
add('classwork', hi, kh, 'Les verbes en -er', 'Copy the table of endings, then write five sentences.', 0, null);
add('notice', null, null, 'Bring your ID card every day', '', 0, null, [], null);
add('notice', null, null, 'School closes at 1 pm on Thursday', 'Buses leave at 1:15 pm. Please tell your family today.', -1, null, [], null); db.items.at(-1).pin = D(5);
add('worksheet', ma, sh, 'Practice sheet: equations with brackets', 'Ten questions. The last two are a challenge.', -1, 2, [['Equations sheet.pdf', 210]]);
add('classwork', ss, da, 'Map work: ancient trade routes', '', -1, null, [['Trade routes map.jpg', 620]]);
add('homework', sc, sh, 'Give three uses of friction at home', '', -2, -1);
add('material', en, kh, 'Letter format, one page', 'Keep this for revision.', -3, null, [['Letter format.docx', 48]]);
add('material', co, da, 'What a spreadsheet does', '', -4, null, [['Spreadsheets.pptx', 1300]]);
add('workbook', hi, kh, 'Workbook pages 34 and 35', '', -3, 4);
add('project', ss, da, 'Interview an elder about their school days', 'Ask five questions. Write one page and add one drawing.', -5, 9);
add('syllabus', ma, sh, 'This term in Mathematics', 'Rational numbers\nLinear equations\nQuadrilaterals\nData handling', -20, null);
add('syllabus', sc, sh, 'This term in Science', 'Friction\nSound\nForce and pressure', -20, null);
add('event', null, null, 'Science fair', 'Visitors are welcome from 10 am.', 6, null, [], null);
add('event', null, null, 'Parent and teacher meeting', '9 am to 12 noon, in your own classroom.', 12, null, [], null);
for (const i of [...db.items]) if (i.class) for (const c of all) if (c !== c8.id) db.items.push({ ...i, id: id(), class: c });   // every class shows the same sample work
const kept = new Map();
let role = null, name = null;
const cut = x => JSON.parse(JSON.stringify(x)), me = () => role ? cut({ role, school: db.school, classes: db.classes, subjects: db.subjects, teachers: db.teachers, me: name, ...(role === 'school' && { email: db.email, studentCode: db.studentCode, staffCode: db.staffCode, studentReady: true, staffReady: true }) }) : { role: null };
window.demoApi = async (method, path, b = {}, file) => {
  await new Promise(r => setTimeout(r, 120));
  const u = new URL(path, 'https://x'), k = method + ' ' + u.pathname.replace(/\/items\/.+/, '/items/:'), last = u.pathname.split('/').pop();
  switch (k) {
    case 'GET /api/site': return { contactEmail: '', operatorName: '' };
    case 'GET /api/me': return me();
    case 'POST /api/enter': role = b.role === 'staff' ? 'staff' : 'student'; name = null; return {};
    case 'POST /api/leave': role = name = null; return {};
    case 'POST /api/staff/name': name = b.teacher || null; return me();
    case 'POST /api/school/register': case 'POST /api/school/forgot': return { ticket: 'x' };
    case 'POST /api/school/verify': case 'POST /api/school/login': case 'POST /api/school/reset': role = 'school'; name = null; return {};
    case 'POST /api/school/access': if (b.newCode) { const c = (b.who === 'staff' ? 'T' : 'S') + '-SAMPL-' + Math.random().toString(36).slice(2, 8).toUpperCase(); db[b.who === 'staff' ? 'staffCode' : 'studentCode'] = c; } return me();
    case 'POST /api/lists': if (b.remove) { if (db.items.some(i => i.class === b.remove || i.subject === b.remove)) throw new Error('This still has posts in it. Remove those first.'); db[b.list] = db[b.list].filter(x => x.id !== b.remove); } else db[b.list].push({ id: id(), name: b.name }); return me();
    case 'POST /api/teachers': if (b.pinFor) { const t = db.teachers.find(x => x.id === b.pinFor); t.locked = !b.off; return { ...me(), newPin: b.off ? null : { id: t.id, pin: '482913' } }; } if (b.remove) db.teachers = db.teachers.filter(t => t.id !== b.remove); else { if (!b.classes.length || !b.subjects.length) throw new Error('Choose at least one class and one subject.'); const t = { id: b.id || id(), name: b.name, classes: b.classes, subjects: b.subjects }, at = db.teachers.findIndex(x => x.id === t.id); at < 0 ? db.teachers.push(t) : db.teachers[at] = t; } return me();
    case 'POST /api/school/delete': role = null; return {};
    case 'GET /api/items': return { items: cut(db.items.filter(i => !i.class || i.class === u.searchParams.get('class')).sort((a, z) => a.day < z.day ? 1 : a.day > z.day ? -1 : z.created - a.created)) };
    case 'POST /api/files': { const f = { id: 'f' + id(), name: u.searchParams.get('name'), size: file.size, mime: file.type, src: URL.createObjectURL(file) }; kept.set(f.id, f); return f; }
    case 'POST /api/items': case 'PUT /api/items/:': { const general = b.type === 'event' || b.type === 'notice'; if (!general && !b.class) throw new Error('Choose a class.'); const old = db.items.find(i => i.id === last), it = old || { id: id(), files: [], created: Date.now(), teacher: name, by: db.teachers.find(t => t.id === name)?.name || 'School office' }; Object.assign(it, { class: b.class || null, subject: general ? null : b.subject, type: b.type, title: b.title, details: b.details, link: b.link || null, day: b.day, due: b.due || null, pin: b.pin || null, files: [...it.files.filter(f => !(b.dropFiles || []).includes(f.id)), ...(b.files || []).map(x => kept.get(x)).filter(Boolean)] }); if (!old) db.items.push(it); return { id: it.id }; }
    case 'DELETE /api/items/:': db.items = db.items.filter(i => i.id !== last); return {};
  }
  throw new Error('This is not part of the preview.');
};
// Fill the sign-in boxes, so nobody types a real password into the preview.
new MutationObserver(() => { for (const [q, v] of [['#code[autocapitalize]', 'SAMPLE'], ['#code[inputmode]', '123456'], ['#email', 'office@school.example'], ['#password', 'sample-password'], ['#mypin', '482913']]) { const e = document.querySelector(q); if (e && !e.value) e.value = v; } }).observe(document.getElementById('app'), { childList: true, subtree: true });
const note = document.createElement('p'); note.className = 'demo'; note.textContent = 'Preview with made-up data. The sign-in boxes are already filled, so just press the button. Changes vanish on reload.'; document.body.prepend(note);
}
