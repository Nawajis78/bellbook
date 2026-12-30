import { config } from './config.js';
import { hit } from './security.js';

export const outbox = [];                                    // used by the tests and by local development only
export async function send(to, subject, text) {
  await hit('mail:day:' + new Date().toISOString().slice(0, 10), config.maxMailsPerDay, 1440, 'We cannot send more emails today. Please try again tomorrow.');
  if (!config.brevoKey) {
    if (config.prod) throw new Error('No email service is set up');
    outbox.push({ to, subject, text });
    if (!process.env.QUIET) console.log(`\n--- Email to ${to} ---\n${subject}\n${text}\n---`);
    return;
  }
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': config.brevoKey, 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { email: config.mailFrom, name: 'Bellbook' }, to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('The email service answered ' + r.status);
}
