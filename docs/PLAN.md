# Plan

## The problem
Homework, notes and events reach students through many chats and notebooks. Anyone who is absent misses something.

## The idea
One diary per school. Open a date and see everything given, due and happening on that day.

## Who can do what
| | Student | Teacher | School |
|---|---|---|---|
| How they get in | School code + shared password | Staff code + shared password, then picks a name | Own email + password, email confirmed |
| Read the diary of any class | Yes | Yes | Yes |
| Post | No | Only in their own classes and subjects | Everywhere, plus notices to the whole school |
| Edit or remove | No | Only posts under the name they picked | Any post |
| Change codes, teachers, classes | No | No | Yes |

## Parts
- `public/` what the browser loads. No secrets are here.
- `server/routes.js` every action, with its permission check on the first line.
- `server/security.js` passwords, limits, cookies, headers, file checks.
- `server/db.js` the tables. Every table carries the school's id, and every query asks for it.
- `preview/demo.js` sample data for the preview only.

## Stages
1. **Built:** three entrances, day view, nine sections, posting, files, school controls, legal pages, tests.
2. **Before the demo:** 5 students and 1 teacher try it. Write down where they get stuck, then fix that.
3. **Before real schools use it:** see "Before real schools" in the README.
4. **Later:** menus in more languages, a printable week, reminders.

## Known limits
- Teachers share one password, as designed. So a name on a post shows who was picked, not proof of who posted. The school can lock each name with a PIN to fix this.
- A confirmed email proves someone owns that email, not that they run the school.
- Anyone who gets the student password can read the school's diary. Change it each term.
