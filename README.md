# Bellbook

Bellbook is a shared school diary. It gives a school one shared place for homework, classwork, study material, worksheets, workbooks, projects, syllabus, events and notices, sorted by class and date.

## Try it online
Open https://bellbook.bellbook-diary.workers.dev/#demo and press **Open the demo diary**. It is a made-up school, so you need no code or account.

## Try it on a computer
Install Node.js 20 or newer, then:

    npm install
    npm start

Open http://localhost:3000. Verification codes are printed in the terminal instead of being emailed.

    npm test        # 31 security and permission tests
    npm run check   # looks for leaked keys and unsafe settings

## Put it online with Cloudflare
The live site runs on Cloudflare: its network serves the pages, and one Durable Object holds the database, files and rules.
1. In Cloudflare, open Workers & Pages, choose Create application, and connect this GitHub repository. Deploy command: `npx wrangler deploy`.
2. In Brevo, confirm the sender email and create an API key.
3. In the project's settings on Cloudflare, add `BREVO_API_KEY` as a secret. `MAIL_FROM`, `CONTACT_EMAIL` and `OPERATOR_NAME` are in `wrangler.jsonc`. The diary stays closed until all four are there.

Every push to GitHub then updates the site by itself. `npm run dev:cloudflare` runs the same thing on your computer, and `npm run test:cloudflare` runs all tests inside Cloudflare's runtime.

It can also run on any Node.js host with a libSQL database. The settings for that are listed in `.env.example`.

## Looking after it
- **Every push** runs all tests and a library check on GitHub (`.github/workflows/tests.yml`). `npm run smoke` checks the live site in a few seconds.
- **A bad update:** in Cloudflare open bellbook, Deployments, and roll back to the version before. Then fix the code.
- **Errors and logs:** Cloudflare, bellbook, Observability. Visitors never see the details.
- **Costs:** the free plan stops at its daily limits instead of charging. The site has its own caps on emails, posts, uploads and storage.
- **A leaked key:** delete the key in Brevo first, make a new one, then replace `BREVO_API_KEY` in Cloudflare.
- **Copies:** a school can download its posts on the Account page. A full database restore has not been practised yet.

## Before real schools
- Have an adult who will be responsible for the site, such as a parent or teacher, named in `OPERATOR_NAME`.
- Send emails from your own web address (domain) with SPF, DKIM and DMARC set up, so codes do not land in spam.
- In the USA, register a DMCA agent if people there will upload files.
- Ask a lawyer to check the privacy policy and terms. Many countries have special rules on children's data, such as COPPA in the USA, GDPR in Europe and the DPDP Act in India. These pages are a careful draft, not legal advice.
- Get written permission from the first school.
- Decide how often to back up. Cloudflare can restore the database to an earlier moment for a limited time, but that is not a full backup.

## How AI was used
The idea, rules and roles came from the author. Claude wrote the first version of the code and tests. *Update this section with what you changed, tested and learned.*

Font: Bellbook Sans, stored in `public/fonts`. Nothing is loaded from Google or any other company. It is built from the open source Cooper Hewitt typeface by Chester Jenkins and renamed as its licence (SIL Open Font License, see `public/fonts/OFL.txt`) requires. Keep that licence file with the fonts.

Artwork: the bell, pencil and school in `public/art` were drawn for this website.
