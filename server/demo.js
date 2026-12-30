// A made-up school that anyone can open and read. It has no email, codes or passwords, so nobody can sign in to manage it.
// Its posts are written again once a day, so there is always work for today.
import { one, batch } from './db.js';
import { sha } from './sha.js';

export const DEMO = 'demo';
const key = (...x) => sha('demo:' + x.join(':')).slice(0, 24), DAY = 864e5;
const SUBJECTS = ['English', 'Mathematics', 'Science', 'History', 'Geography', 'Computer Science'];
const TEACHER = { English: 'Mr Okafor', Mathematics: 'Ms Carter', Science: 'Ms Carter', History: 'Ms Rivera', Geography: 'Ms Rivera', 'Computer Science': 'Mr Okafor' };
// type, subject, title, details, days until it is due
const WORK = {
  'Grade 7': [
    ['homework', 'Mathematics', 'Fractions: questions 1 to 8', 'Write each answer in its simplest form.', 1], ['classwork', 'Science', 'Parts of a plant cell', 'We drew and labelled the cell. Copy the diagram if you were absent.'], ['homework', 'English', 'Describe your street in 100 words', 'Use at least five adjectives.', 2],
    ['worksheet', 'Mathematics', 'Fractions practice sheet', 'Six questions. The last one is a challenge.', 3, 'fractions'], ['classwork', 'History', 'Life in a medieval town', 'Make a list of six jobs people did.'], ['homework', 'Geography', 'Label the seven continents', 'Use a blank world map.', 2],
    ['homework', 'Science', 'Three things plants need', 'One sentence for each, with a reason.', 1], ['classwork', 'Computer Science', 'Writing clear instructions', 'We wrote steps for making a sandwich, then followed them exactly.'], ['material', 'English', 'Adjectives: a one-page reminder', 'An adjective describes a noun. Example: the quiet, narrow street.'],
    ['workbook', 'English', 'Workbook pages 18 and 19', '', 3], ['homework', 'Mathematics', 'Draw and measure five angles', 'Say if each is acute, right or obtuse.', 1], ['classwork', 'Geography', 'Reading a weather map', 'Copy the table of symbols into your notebook.'],
    ['homework', 'English', 'Read chapter 3 of your story book', 'Write two sentences about what changed.', 2], ['classwork', 'Mathematics', 'Turning fractions into decimals', 'We did ten examples together. Copy them from the board notes.'], ['homework', 'History', 'Draw a castle and label six parts', '', 3],
    ['classwork', 'Science', 'Looking at onion skin under a microscope', 'Draw what the cells looked like.'], ['homework', 'Mathematics', 'Decimals: questions 1 to 10', 'Line up the decimal points.', 1], ['classwork', 'English', 'Finding adjectives in a poem', 'We underlined eleven of them.'],
    ['homework', 'Computer Science', 'Write instructions for tying a shoe', 'Ask someone at home to follow them exactly.', 2], ['classwork', 'Geography', 'Using a map key', 'We found a school, a bridge and a railway.'], ['homework', 'Science', 'What does a seed need to start growing?', 'Write your guess and one reason.', 1],
    ['material', 'History', 'Medieval jobs: word list', 'Blacksmith, baker, weaver, mason, miller, carpenter.'], ['homework', 'English', 'Learn ten spellings', 'There is a short quiz next lesson.', 1], ['classwork', 'Mathematics', 'Angles inside a triangle', 'They always add up to 180 degrees.'],
  ],
  'Grade 8': [
    ['homework', 'Mathematics', 'Linear equations: questions 1 to 6', 'Show every step. Check each answer by putting it back into the equation.', 1], ['classwork', 'Science', 'Friction: notes and diagram', 'We drew the forces on a sliding box. Copy the diagram if you were absent.'], ['homework', 'English', 'Write a letter to the editor', '120 to 150 words about keeping your street clean.', 3],
    ['worksheet', 'Mathematics', 'Equations practice sheet', 'Six questions. The last one is a challenge.', 2, 'equations'], ['classwork', 'History', 'Map work: ancient trade routes', 'Mark three routes and the goods carried on each.'], ['homework', 'Computer Science', 'Find five spreadsheet formulas', 'Write what each one does in one line.', 2],
    ['homework', 'Science', 'Three uses of friction at home', 'Say what would happen without it.', 1], ['classwork', 'Geography', 'How rivers shape the land', 'Copy the labelled drawing of a valley.'], ['material', 'English', 'Letter format, one page', 'Your address, the date, the greeting, three short paragraphs, then your name.'],
    ['workbook', 'English', 'Workbook pages 34 and 35', '', 4], ['homework', 'Mathematics', 'Word problems 1 to 4', 'Write the equation before you solve it.', 1], ['classwork', 'Computer Science', 'Sorting a list by hand', 'We sorted number cards and counted the swaps.'],
    ['homework', 'History', 'Write a trader\u2019s diary entry', 'Half a page. Say what you carried and where you slept.', 3], ['classwork', 'Mathematics', 'Equations with brackets', 'Multiply out the bracket first. We did eight examples.'], ['homework', 'Science', 'Which shoe grips best?', 'Test three shoes on a slope and write what you saw.', 2],
    ['classwork', 'English', 'Turning notes into paragraphs', 'One idea in each paragraph.'], ['homework', 'Mathematics', 'Brackets: questions 1 to 8', 'Show the step where you multiply out.', 1], ['classwork', 'Geography', 'Where cities grow', 'We listed five reasons a city starts near a river.'],
    ['homework', 'Computer Science', 'Plan a table for class birthdays', 'Name each column and what goes in it.', 2], ['classwork', 'Science', 'Balanced and unbalanced forces', 'Copy the two arrow drawings.'], ['homework', 'Geography', 'Draw a river from start to sea', 'Label the source, a bend and the mouth.', 2],
    ['material', 'History', 'Trade routes: word list', 'Caravan, port, spice, silk, merchant, toll.'], ['homework', 'English', 'Learn ten spellings', 'There is a short quiz next lesson.', 1], ['classwork', 'Mathematics', 'Balancing both sides', 'Whatever you do to one side, do to the other.'],
  ],
};
const SHEETS = {
  fractions: ['Fractions practice sheet', '1.  1/2 + 1/4 =', '2.  3/5 - 1/5 =', '3.  2/3 + 1/6 =', '4.  Write 6/8 in its simplest form.', '5.  Which is bigger, 3/4 or 5/8?', '6.  Challenge: 1/2 + 1/3 + 1/4 ='],
  equations: ['Equations practice sheet', '1.  x + 7 = 12', '2.  3x = 21', '3.  2x - 5 = 9', '4.  4(x + 1) = 20', '5.  5x + 3 = 2x + 15', '6.  Challenge: 3(x - 2) = 2(x + 1)'],
};
function pdf([title, ...lines]) {                              // a real one-page PDF, written by hand
  const page = `BT /F1 24 Tf 60 760 Td (${title}) Tj /F1 14 Tf 0 -16 Td${lines.map(l => ` 0 -44 Td (${l.replace(/[()\\]/g, '\\$&')}) Tj`).join('')} ET`;
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${page.length}>>stream\n${page}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n'; const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return n; }), x = out.length;
  return Buffer.from(out + `xref\n0 6\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
}

export async function openDemo(now = Date.now()) {
  const today = Math.floor(now / DAY), date = n => new Date((today + n) * DAY).toISOString().slice(0, 10);
  if ((await one('SELECT created FROM schools WHERE id=?', DEMO))?.created === today * DAY) return DEMO;
  const q = [
    ['DELETE FROM chunks WHERE file IN (SELECT id FROM files WHERE school=?)', DEMO], ...['files', 'items', 'classes', 'subjects'].map(t => [`DELETE FROM ${t} WHERE school=?`, DEMO]),
    ['INSERT OR REPLACE INTO schools(id,name,created) VALUES(?,?,?)', DEMO, 'Greenfield High (demo)', today * DAY],
    ...Object.keys(WORK).map((c, i) => ['INSERT INTO classes VALUES(?,?,?,?)', key('class', c), DEMO, c, i]), ...SUBJECTS.map((s, i) => ['INSERT INTO subjects VALUES(?,?,?,?)', key('subject', s), DEMO, s, i]),
  ];
  const post = (cls, subject, type, title, details, n, due, by, pin = null) => {
    const iid = key(cls, title, type === 'event' || type === 'syllabus' ? '' : today + n);
    q.push(['INSERT INTO items(id,school,class,subject,type,title,details,link,day,due,teacher,teacher_name,created,pin) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', iid, DEMO, cls && key('class', cls), subject && key('subject', subject), type, title, details, null, date(n), due == null ? null : date(n + due), null, by, (today + n) * DAY, pin && date(pin)]);
    return iid;
  };
  for (const [cls, work] of Object.entries(WORK)) {
    for (let n = -14; n <= 1; n++) for (let k = 0; k < 3; k++) {   // tomorrow too, because it is already tomorrow in some countries
      const [type, subject, title, details, due, sheet] = work[((today + n) * 3 + k) % work.length], iid = post(cls, subject, type, title, details, n, n + due < 0 ? null : due, TEACHER[subject]);   // old work has no due date, so nobody is greeted by a list of late homework
      if (sheet) { const data = pdf(SHEETS[sheet]), fid = key('file', iid); q.push(['INSERT INTO files VALUES(?,?,?,?,?,?,?,?)', fid, DEMO, iid, null, SHEETS[sheet][0] + '.pdf', 'application/pdf', data.length, now], ['INSERT INTO chunks VALUES(?,?,?)', fid, 0, data]); }
    }
    post(cls, 'History', 'project', 'Interview an elder about their school days', 'Ask five questions. Write one page and add one drawing.', -4, 10, 'Ms Rivera');
    post(cls, 'Science', 'project', 'Build a simple machine', 'Use things you have at home. Bring it to class and explain how it works.', -9, 14, 'Ms Carter');
    for (const [s, list] of [['Mathematics', 'Fractions\nLinear equations\nShapes and angles\nHandling data'], ['Science', 'Cells\nForces and friction\nSound\nSimple machines'], ['English', 'Letters\nDescriptions\nShort stories\nPoetry']]) post(cls, s, 'syllabus', `This term in ${s}`, list, -20, null, TEACHER[s]);
  }
  post(null, null, 'notice', 'Welcome to the demo school', 'Everything here is made up. Pick any day to see what an absent student missed.', 0, null, 'School office', 5);
  post(null, null, 'notice', 'Bring your ID card every day', '', -3, null, 'School office');
  post(null, null, 'event', 'Science fair', 'Visitors are welcome from 10 am.', 6, null, 'School office');
  post(null, null, 'event', 'Parent and teacher meeting', '9 am to 12 noon, in your own classroom.', 12, null, 'School office');
  await batch(q);
  return DEMO;
}
