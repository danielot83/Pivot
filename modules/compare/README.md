# Compare players

Players of one team side by side.

## Files

| File | What it is |
|---|---|
| `compare.css` | design |
| `compare.html` | content |
| `compare.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `match_player_stats`, `match_stat_fields`, `matches`, `player_assessments`, `players`, `teams`, `training_exercises`, `trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Team overview and categories worked | ✅ Result checked |
| Attendance and match stats per player | ✅ Result checked |
| One specific criterion | ✅ Result checked |
| Assessment averages and development over time | 🖱️ Clicked, no errors |
| Tabs and choosing players | 🖱️ Clicked, no errors |
| Example teams | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Fixed on 2026-12-24: the side menu did not show the role of the user.

Tests: `node tests/run.js modules/compare` and `node tests/smoke/buttons.test.js en`.
