import { scrypt, randomBytes, randomInt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { one, run } from './db.js';
const kdf = promisify(scrypt);

export class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }

/* ---------- passwords ---------- */
const COST = { N: 2 ** 15, r: 8, p: 2, maxmem: 80 * 1024 * 1024 };
export async function hash(password) {
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + (await kdf(password.normalize('NFKC'), salt, 32, COST)).toString('hex');
}
const dummy = '00'.repeat(16) + ':' + '00'.repeat(32);
export async function matches(password, stored) {           // a missing account takes the same time as a wrong password
  const [salt, want] = (stored || dummy).split(':');
  const got = await kdf(String(password).normalize('NFKC'), Buffer.from(salt, 'hex'), 32, COST);
  return timingSafeEqual(got, Buffer.from(want, 'hex')) && !!stored;
}

/* ---------- random values ---------- */
export const id = () => randomBytes(12).toString('hex');
export const sha = s => createHash('sha256').update(s).digest('hex');
export const sixDigits = () => String(randomInt(0, 1e6)).padStart(6, '0');
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O or 1/I/L, so codes are easy to copy from a board
export const letters = n => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/* ---------- limits ---------- */
// Counts events per key in a time window. Kept in the database so a restart does not reset it.
export async function hit(key, max, minutes, message = 'Too many tries. Please wait a while and try again.', add = 1) {
  const now = Date.now(), k = sha(key);                      // hashed, so no IP address is stored in readable form
  const r = await one(`INSERT INTO hits(k,n,expires) VALUES(?,?,?)
    ON CONFLICT(k) DO UPDATE SET n=CASE WHEN expires<? THEN ? ELSE n+? END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END
    RETURNING n`, k, add, now + minutes * 6e4, now, add, add, now);
  if (r.n > max) throw new Refuse(429, message);
}
export const forgive = key => run('UPDATE hits SET n=MAX(0,n-1) WHERE k=?', sha(key));

/* ---------- request details ---------- */
export function ip(req) {
  const list = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return (config.proxyHops && list.at(-config.proxyHops)) || req.socket.remoteAddress || '?';
}
// One home or phone can switch between billions of IPv6 addresses, so all of them count as one visitor.
export function sameVisitor(a) {
  if (!a.includes(':') || a.includes('.')) return a;
  const [l, r = []] = a.split('::').map(x => x.split(':').filter(Boolean));
  return [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).map(x => parseInt(x, 16).toString(16)).join(':');
}
export const cookieName = config.prod ? '__Host-sid' : 'sid';
export const readCookie = req => (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
export const makeCookie = (value, seconds) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${config.prod ? '; Secure' : ''}`;

// Another website must not be able to send changes using a visitor's session (CSRF).
export function sameSite(req) {
  const origin = req.headers.origin, host = req.site;
  if (req.headers['x-requested-with'] !== 'bellbook') return false;
  return origin === host;
}

export const headers = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  ...(config.prod && { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' }),
};

/* ---------- uploads ---------- */
// The type is decided by the file's own contents, never by its name or by what the browser claims.
// Programs, web pages, SVG, ZIP and Office files with macros are refused, because they can carry harmful code.
const at = (b, i, t) => b.subarray(i, i + t.length).toString('latin1') === t;
const zipWith = part => b => at(b, 0, 'PK\x03\x04') && b.includes(part) && !['vbaProject', 'activeX/', 'macrosheets/'].some(x => b.includes(x));
const odf = kind => b => at(b, 0, 'PK\x03\x04') && b.subarray(0, 120).includes('mimetypeapplication/vnd.oasis.opendocument.' + kind) && !b.includes('Basic/');
const brand = (...names) => b => at(b, 4, 'ftyp') && names.includes(b.subarray(8, 12).toString('latin1'));
const plainText = b => { if (b.includes(0)) return false; let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return false; } return !/[\x00-\x08\x0b\x0e-\x1f\x7f]/.test(t) && !/^\s*(#!|<|MZ|PK)|<\s*(script|html|svg|iframe|object|embed)\b/i.test(t); };
const KINDS = [
  ['pdf', 'application/pdf', b => at(b, 0, '%PDF-')],
  ['png', 'image/png', b => at(b, 0, '\x89PNG\r\n\x1a\n')],
  ['jpg', 'image/jpeg', b => at(b, 0, '\xff\xd8\xff')],
  ['gif', 'image/gif', b => at(b, 0, 'GIF87a') || at(b, 0, 'GIF89a')],
  ['webp', 'image/webp', b => at(b, 0, 'RIFF') && at(b, 8, 'WEBP')],
  ['avif', 'image/avif', brand('avif', 'avis')],
  ['heic', 'image/heic', brand('heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1')],
  ['bmp', 'image/bmp', b => at(b, 0, 'BM') && b.length > 54 && b.readUInt32LE(6) === 0],
  ['tiff', 'image/tiff', b => at(b, 0, 'II*\0') || at(b, 0, 'MM\0*')],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', zipWith('word/')],
  ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', zipWith('ppt/')],
  ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zipWith('xl/')],
  ['odt', 'application/vnd.oasis.opendocument.text', odf('text')], ['odp', 'application/vnd.oasis.opendocument.presentation', odf('presentation')], ['ods', 'application/vnd.oasis.opendocument.spreadsheet', odf('spreadsheet')],
  ['m4a', 'audio/mp4', brand('M4A ', 'M4B ')], ['mov', 'video/quicktime', brand('qt  ')],
  ['mp4', 'video/mp4', brand('isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V ', '3gp4', '3gp5')],
  ['webm', 'video/webm', b => at(b, 0, '\x1a\x45\xdf\xa3')],
  ['mp3', 'audio/mpeg', b => at(b, 0, 'ID3') || b[0] === 255 && [0xfb, 0xf3, 0xf2, 0xfa].includes(b[1])],
  ['wav', 'audio/wav', b => at(b, 0, 'RIFF') && at(b, 8, 'WAVE')], ['ogg', 'audio/ogg', b => at(b, 0, 'OggS')],
];
// Only these photo types may be shown inside the page. Everything else can only be downloaded.
export const SHOWN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export function inspectFile(buf, name) {
  const given = String(name).normalize('NFC'), end = given.split('.').pop().toLowerCase();
  const kind = KINDS.find(k => k[2](buf)) || (['txt', 'csv'].includes(end) && buf.length && plainText(buf) && [end, end === 'csv' ? 'text/csv' : 'text/plain']);
  if (!kind) throw new Refuse(415, at(buf, 0, '\xd0\xcf\x11\xe0') ? 'Old Office files can hide programs. Save it as DOCX, PPTX or XLSX and try again.' : 'This file is not allowed. Use a photo, PDF, Word, PowerPoint, Excel, text, audio or video file.');
  if (kind[0] === 'pdf' && (buf.includes('/JavaScript') || buf.includes('/Launch'))) throw new Refuse(415, 'This PDF has a program inside it. Print it to a new PDF and upload that one.');
  const size = kind[0] === 'png' ? [buf.length > 24 ? buf.readUInt32BE(16) : 0, buf.length > 24 ? buf.readUInt32BE(20) : 0] : kind[0] === 'gif' && buf.length > 10 ? [buf.readUInt16LE(6), buf.readUInt16LE(8)] : [1, 1];
  if (size[0] * size[1] > 60e6) throw new Refuse(415, 'This picture is too large to open safely. Make it smaller and try again.');
  const base = given.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 80) || 'file';
  return { name: `${base}.${kind[0]}`, mime: kind[1] };
}
