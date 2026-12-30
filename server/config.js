// All settings come from environment variables. Nothing secret is written in the code.
const e = process.env;
export const prod = e.NODE_ENV === 'production';
export const config = {
  prod,
  port: Number(e.PORT || 3000),
  siteUrl: (e.SITE_URL || '').replace(/\/$/, ''),        // e.g. https://my-diary.onrender.com
  dbUrl: e.DATABASE_URL || 'file:data/bellbook.db',
  dbToken: e.DATABASE_TOKEN || undefined,
  brevoKey: e.BREVO_API_KEY || '',
  mailFrom: e.MAIL_FROM || '',
  contactEmail: e.CONTACT_EMAIL || '',
  operatorName: e.OPERATOR_NAME || '',
  proxyHops: Number(e.PROXY_HOPS ?? (prod ? 1 : 0)),     // how many proxies sit in front of the server
  // Spending caps: these stop a bug or an attacker from running up a bill.
  maxMailsPerDay: Number(e.MAX_MAILS_PER_DAY || 200),
  maxFileBytes: 10 * 1024 * 1024,
  maxSchoolBytes: Number(e.MAX_SCHOOL_MB || 300) * 1024 * 1024,
  maxTotalBytes: Number(e.MAX_TOTAL_MB || 4000) * 1024 * 1024,
  maxPostsPerDay: 400,
};

// Refuse to start a live site with unsafe settings.
export function productionProblems(c = config) {
  const p = [];
  if (!c.siteUrl.startsWith('https://')) p.push('SITE_URL must be set and start with https://');
  if (c.dbUrl.startsWith('file:') && e.ALLOW_FILE_DB !== '1') p.push('DATABASE_URL points to a local file. Many hosts erase local files on restart. Use a hosted database, or set ALLOW_FILE_DB=1 if your disk is permanent');
  if (!c.dbUrl.startsWith('file:') && !c.dbToken) p.push('DATABASE_TOKEN is missing');
  return [...p, ...workerProblems(c)];
}

// On Cloudflare the address and the database are built in, so only these are needed.
export function workerProblems(c = config) {
  const p = [];
  if (!c.brevoKey) p.push('BREVO_API_KEY is missing, so verification emails cannot be sent');
  if (!c.mailFrom) p.push('MAIL_FROM is missing');
  if (!c.contactEmail) p.push('CONTACT_EMAIL is missing (shown in the privacy policy)');
  if (!c.operatorName) p.push('OPERATOR_NAME is missing (shown in the privacy policy)');
  return p;
}
