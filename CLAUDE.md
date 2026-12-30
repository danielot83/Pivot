# PlayPivot: how to make a change

Read this before every change. It says where things go and in what format, so that nothing is written twice.
The owner speaks Spanish and does not program: answer in Spanish, in plain words.

The app is plain HTML, CSS and JavaScript, with no build step. Data is in Supabase. Pushing to `main` publishes to playpivot.app.

## 1. Before writing: look for it

1. Search `shared/` and the other modules for the same thing (by name and by what it does). `shared/README.md` lists what exists.
2. If it exists, use it. If it almost fits, add an option to it; do not copy it.
3. Read the `README.md` of the module, and the contents list at the top of the file you are going to change.

## 2. Where it goes

| The change is about… | Put it in |
|---|---|
| One page only: text and pieces | `modules/<module>/<page>.html` |
| One page only: looks | `modules/<module>/<page>.css` |
| One page only: what it does | `modules/<module>/<page>.js`, in the section it belongs to |
| **Two pages or more** | `shared/`, never copied |
| Side menu (links, order, names) | `shared/navigation/sidebar.js` |
| Colours, titles, buttons, cards, fields, tabs, the font (never a copy in a page) | `shared/styles/pivot.css` |
| Menu, top bar and page frame | `shared/styles/layout.css` |
| Phone only, on every page | `shared/styles/pivot-mobile.css` |
| Choosing, showing or deleting a team | `shared/navigation/team-page.js` |
| Long forms shown step by step (and which parts go in each step) | `pivotSteps({…})` at the top of the page's `.js`; the piece is `shared/navigation/steps.js` |
| A new part of a page that people may want to hide | one line in `PIVOT_PARTS` in `shared/customize/customize.js` |
| Name of a player on screen (with the icon that opens the card), the card and its PDF | `shared/player-card/`; write the name with `pivotPlayerName(id, name)` |
| Connection, dates, messages, the user's club | `shared/core/page-common.js` |
| Passwords: shortest allowed, random ones | `shared/core/password.js` (Supabase has the same number in its settings) |
| A code from the phone before something delicate | `pivotPhoneCode()` in `shared/core/phone-code.js`, and always the check in the database (step105) |
| Confirm and question windows | `shared/core/pivot-dialog.js` (never `alert` or `confirm`) |
| PDF | `shared/pdf/` |
| Library written by others | `shared/vendor/` (never loaded from another server) |
| Court, drawing on it, exercise categories, assessment criteria | `shared/basketball/` (`court-diagram.js` draws, `court-editor.js` is the mouse and the finger) |
| Address of a page | `shared/core/routes.js`; link from code with `pivotUrl("page.html")` |
| Translations | `shared/i18n/`, only with the tool of point 4 |
| Texts of the help | `tools/help/`, which writes `modules/help/help-*.js` |
| Database change | a new numbered file in `database/migrations/`; the owner runs it in Supabase |
| Code that needs a secret key (AI) | `database/functions/`; the key only in the secrets of Supabase, never in the repository |
| Test | `tests/modules/<module>/`, `tests/shared/` or `tests/smoke/` |

The repository root only holds `index.html`, `sw.js`, `manifest.json` and files like them. No new pages, images or notes there.
`modules/legal/privacy-v*.html` are old legal versions: never change them.

## 3. Format

- Every file starts with a comment in English: what it is for, and for long files the numbered contents. Update it if you add, move or remove a section.
- Sections of code: `// ====` line, `// 7. TITLE IN CAPITALS`, one or two lines of explanation, `// ====` line.
- Comments say why, in one or two lines. No history of who asked for what; git has that.
- Names: functions and variables in `camelCase`; shared functions that a page calls start with `pivot`; files in `lower-case-with-dashes`.
- Order in a page: shared files, `page-common.js`, `team-page.js`, and the code of the page last.
- Text written by people always goes through `escapeHtml` before it becomes HTML.
- Every Supabase query checks its `error` and tells the user with `showMessage(text, "error")`. Never say "saved" or "deleted" before knowing it.
- Opening something to edit it: read all its parts first, and if one fails do not open it. Saving a half-read match or session would erase the rest.
- Every query is limited to the active club (`organization_id`), and to the team with `filterByCategory` and `filterByGender`.
- Dates are shown with `formatDateDisplay` (24.12.2026).
- Notices are the answer to something the user did. Opening a page never shows one, except for an error, and never scrolls.
- A page with a remembered team loads it completely: name, players and lists, as if it had just been chosen.

## 4. Text on screen: three languages

Write it in English in the page or the code. Then add the French and Spanish:
one line `English ||| Français ||| Español` in a temporary text file, and `python3 tools/i18n/add_i18n.py . file.txt`.
For changing parts use `_t("Remove {name}?", { name })`, not pieces joined with `+`. Raise `VERSION` in `shared/i18n/i18n.js`.

## 5. Checks before saying it is done

1. Raise the number of `CACHE` in `sw.js`. New files that pages load also go in its `CORE` list.
   A database change also needs `bash tests/database/run.sh`, with a line in `permissions.sql` for each new permission.
2. A bug fix or a new function gets a test that fails without the change.
3. `npm run smoke` (about 1 to 2 minutes), then `npm test`. If buttons, links or shared files changed: `npm run buttons`.
4. Look at the changed page yourself on computer and phone, in Spanish. The tests do not see ugly or confusing things.
5. Update the `README.md` of the module, `shared/README.md` if a shared file is new, and `docs/UNUSED.md` if something is no longer used or still copied.

`tests/smoke/duplicates.test.js` fails if a function is copied into a second file. Move it to `shared/`; do not add it to the list of exceptions.
`tests/smoke/same-look.test.js` fails if a page copies a common style or its head, margins or cards differ from the others.
`tests/smoke/first-look.test.js` fails if a page opens with a notice, asks for a team that is already chosen, or shows English in another language.

## 6. Publishing

- Work on a branch. Ask the owner before each push to `main`, and say in plain words what will change.
- Every published version has a line in `docs/CHANGES.md`: what changed and how it was before, in Spanish. One change, one commit, so that each can be undone alone with `git revert`.
- After publishing, check that the live site has the new `CACHE` number and run `npm run live` (files, pages and server rules).
- Never touch real data in Supabase. Never delete files on the server without asking.
- Keep the branch `backup-24.12.2026`.
