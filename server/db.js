import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { config } from './config.js';

if (config.dbUrl === 'file:data/bellbook.db') mkdirSync('data', { recursive: true });
const db = createClient({ url: config.dbUrl, authToken: config.dbToken });

// Every value travels separately from the SQL text, which is what stops SQL injection.
export const all = async (sql, ...args) => (await db.execute({ sql, args })).rows;
export const one = async (sql, ...args) => (await all(sql, ...args))[0];
export const run = (sql, ...args) => db.execute({ sql, args });
export const batch = list => db.batch(list.map(([sql, ...args]) => ({ sql, args })), 'write');

export async function setup() {
  await db.executeMultiple(`
  CREATE TABLE IF NOT EXISTS pending(id TEXT PRIMARY KEY, kind TEXT, name TEXT, email TEXT, pass TEXT, code TEXT, tries INTEGER DEFAULT 0, expires INTEGER);
  CREATE TABLE IF NOT EXISTS schools(id TEXT PRIMARY KEY, name TEXT, email TEXT UNIQUE, pass TEXT,
    student_code TEXT UNIQUE, student_pass TEXT, staff_code TEXT UNIQUE, staff_pass TEXT, created INTEGER);
  CREATE TABLE IF NOT EXISTS classes(id TEXT PRIMARY KEY, school TEXT, name TEXT, pos INTEGER, UNIQUE(school,name));
  CREATE TABLE IF NOT EXISTS subjects(id TEXT PRIMARY KEY, school TEXT, name TEXT, pos INTEGER, UNIQUE(school,name));
  CREATE TABLE IF NOT EXISTS teachers(id TEXT PRIMARY KEY, school TEXT, name TEXT, classes TEXT, subjects TEXT);
  CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, school TEXT, role TEXT, teacher TEXT, expires INTEGER);
  CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, school TEXT, class TEXT, subject TEXT, type TEXT, title TEXT, details TEXT,
    link TEXT, day TEXT, due TEXT, teacher TEXT, teacher_name TEXT, created INTEGER);
  CREATE INDEX IF NOT EXISTS items_day ON items(school,day);
  CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, school TEXT, item TEXT, session TEXT, name TEXT, mime TEXT, size INTEGER, created INTEGER);
  CREATE INDEX IF NOT EXISTS files_item ON files(item);
  CREATE TABLE IF NOT EXISTS chunks(file TEXT, n INTEGER, data BLOB, PRIMARY KEY(file,n));
  CREATE TABLE IF NOT EXISTS hits(k TEXT PRIMARY KEY, n INTEGER, expires INTEGER);`);
  // Added later: important announcements, and a private PIN for each teacher.
  for (const [table, col] of [['items', 'pin'], ['teachers', 'pin']])
    if (!(await all(`PRAGMA table_info(${table})`)).some(c => c.name === col)) await run(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT`);
}

export async function sweep() {
  const now = Date.now(), dayAgo = now - 864e5;
  await batch([
    ['DELETE FROM pending WHERE expires<?', now],
    ['DELETE FROM sessions WHERE expires<?', now],
    ['DELETE FROM hits WHERE expires<?', now],
    ['DELETE FROM chunks WHERE file IN (SELECT id FROM files WHERE item IS NULL AND created<?)', dayAgo],
    ['DELETE FROM files WHERE item IS NULL AND created<?', dayAgo],
  ]);
}
