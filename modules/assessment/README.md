# Player assessment

Score a player on 36 criteria and follow free measurements over time.

## Files

| File | What it is |
|---|---|
| `assessment.css` | design |
| `assessment.html` | content |
| `assessment.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `player_assessments`, `player_tracking_entries`, `players`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Step by step (date, one step per sector, comments), or everything at once; the choice is remembered | ✅ Result checked |
| Create, edit and delete an assessment; warns if there is already one on that date | ✅ Result checked |
| Averages per sector and radar | ✅ Result checked |
| Basic or all criteria, history | 🖱️ Clicked, no errors |
| Tracking: add, edit and delete measurements | ✅ Result checked |
| Tracking of the whole team from a pasted table, Excel or AI answer, with review before saving | ✅ Result checked |
| Compare players: tracking table, radar and evolution between seasons | ✅ Result checked |
| Excel template and Excel export | ✅ Result checked |
| PDF of the assessment and "Fill in with AI" | 🖱️ Clicked, no errors |
| Example teams | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/assessment` and `node tests/smoke/buttons.test.js en`.
