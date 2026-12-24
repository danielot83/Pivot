# Attendance

Players against dates: every match, training and event of the team is a column.

## Files

| File | What it is |
|---|---|
| `attendance.css` | design |
| `attendance.html` | content |
| `attendance.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `events`, `matches`, `players`, `trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Table with the right players and dates in order | ✅ Result checked |
| Click a cell to move to the next status; after the last one the mark is removed | ✅ Result checked |
| "Take attendance" window, including "mark the rest" without overwriting | ✅ Result checked |
| Filter by type of date, compact view and moving along the table | 🖱️ Clicked, no errors |
| Add a match, training or event | ✅ Result checked |
| Add a player | 🖱️ Clicked, no errors |
| Export to Excel and PDF | ✅ Result checked |
| Import player names from Excel | ✅ Result checked |
| Edit or delete the team | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Fixed on 2026-12-24: files exported to Excel could not be imported again, because the club and team are written above the headings.

Tests: `node tests/run.js modules/attendance` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
