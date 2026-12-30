# Bellbook

Bellbook is a shared school diary. It gives a school one shared place for homework, classwork, study material, worksheets, workbooks, projects, syllabus, events and notices, sorted by class and date.

## Try it on a computer
Install Node.js 20 or newer, then:

    npm install
    npm start

Open http://localhost:3000. Verification codes are printed in the terminal instead of being emailed.

    npm test        # 21 security and permission tests
    npm run check   # looks for leaked keys and unsafe settings

## Put it online
You need three accounts: a host that runs Node.js, a libSQL database (Turso offers one), and Brevo for emails.
1. Create a new GitHub repository and upload this folder. Do not upload a `.env` file.
2. Create the database. Copy its address and token.
3. In Brevo, confirm the sender email and create an API key.
4. In your host, connect the repository. Build command `npm ci`, start command `npm start`.
5. Add every name from `.env.example` with its value in the host's environment settings.
6. Open the site, then run `npm run check` in the host's shell.

If password limits block a whole school at once, your host may use more than one proxy: set `PROXY_HOPS=2`.

## Before real schools
- Have an adult who will be responsible for the site, such as a parent or teacher, named in `OPERATOR_NAME`.
- Ask a lawyer to check the privacy policy and terms. Many countries have special rules on children's data, such as COPPA in the USA, GDPR in Europe and the DPDP Act in India. These pages are a careful draft, not legal advice.
- Get written permission from the first school.
- Turn on database backups.

## How AI was used
The idea, rules and roles came from the author. Claude wrote the first version of the code and tests. *Update this section with what you changed, tested and learned.*

Font: Bellbook Sans, stored in `public/fonts`. Nothing is loaded from Google or any other company. It is built from the open source Cooper Hewitt typeface by Chester Jenkins and renamed as its licence (SIL Open Font License, see `public/fonts/OFL.txt`) requires. Keep that licence file with the fonts.

Artwork: the bell, pencil and school in `public/art` were drawn for this website.
