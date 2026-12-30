# The 20 checks

| # | Check | What was done | Where |
|---|---|---|---|
| 1 | Hide API keys | Keys live only in the host's settings, never in browser code | `server/config.js` |
| 2 | Check env variables | The live diary stays closed if a setting is missing or unsafe | `workerProblems()` |
| 3 | Check keys in git | `.gitignore` blocks them; `npm run check` scans files and history | `scripts/check.js` |
| 4 | Protect admin routes | Every school action checks the role on the server | `need()` in `routes.js` |
| 5 | Add auth | scrypt password hashing, confirmed email, random sessions | `security.js` |
| 6 | Check user permissions | Students read only; teachers only their classes, subjects and own posts | `readPost()`, `ownPost()` |
| 7 | Clean user input | Type, length, date, link and hidden-character checks | top of `routes.js` |
| 8 | Protect against XSS | Text is never treated as HTML, plus a strict content security policy | `h()` in `app.js` |
| 9 | SQL injection | Values always travel apart from the SQL | `db.js` |
| 10 | Check DB rules | Browsers never reach the database; every query is limited to one school | `mine()` |
| 11 | Rate limiting | Limits on sign-ins, codes, emails, posts and uploads | `hit()` |
| 12 | Spend cap | Daily caps on emails, posts and uploads; caps on storage | `config.js` |
| 13 | Secure uploads | Type read from the file's contents. Photos, PDF, Office, OpenDocument, text, audio and video are allowed. Programs, web pages, SVG, ZIP, macros and PDFs with scripts are refused. 10 MB limit. Only JPG, PNG, WEBP and GIF are shown in the page, inside a sandbox; everything else is download only | `inspectFile()` |
| 14 | CSRF | Strict cookies, origin check and a custom header | `sameSite()` |
| 15 | CORS | No other website is allowed | no CORS header is sent |
| 16 | HTTPS | Redirect plus HSTS when live. Cloudflare supplies the certificate | `worker.js` |
| 17 | Security headers | CSP, nosniff, frame, referrer and permission rules | `headers` |
| 18 | Secure cookies | `__Host-`, HttpOnly, Secure, SameSite=Strict | `makeCookie()` |
| 19 | Debug mode off | Visitors see a plain message; details stay in the private log | end of `core.js` |
| 20 | Production settings | `npm run check` on the live server | `scripts/check.js` |

Also set a spending limit in your hosting, database and email accounts, because code cannot do that for you.

## Extra protection
- **Codes are never reused:** every code ever given out is remembered in scrambled form, so two schools can never have the same one, even after a reset.
- **Teacher names are not proof:** all teachers share the staff password and pick their name, so anyone with that password can post, edit or remove under any name.
- **Announcements:** only a signed-in school can post to every class or mark something as important. The server checks this, not just the page.

No website can promise that it will never be broken into. Keep libraries updated, change the shared passwords each term, and have someone experienced review the site before real schools rely on it.
