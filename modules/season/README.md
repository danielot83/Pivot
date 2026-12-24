# Season plan

Objectives of the season compared with what was really trained.

## Files

| File | What it is |
|---|---|
| `season.css` | design |
| `season.html` | content |
| `season.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `matches`, `players`, `season_objectives`, `training_feedback`, `trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Create, edit and remove objectives; more than 100% is refused | ✅ Result checked |
| Monthly plan: a month can have its own objective | ✅ Result checked |
| Real numbers against the target | ✅ Result checked |
| Time calculator | 🖱️ Clicked, no errors |
| Main theme of each session and minutes per theme | ✅ Result checked |
| Summary of the session feedback | ✅ Result checked |
| Tips and period buttons | 🖱️ Clicked, no errors |
| Season report in Excel and PDF | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/season` and `node tests/smoke/buttons.test.js en`.
