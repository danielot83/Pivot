# Statistics

Season numbers calculated from Match day and Attendance. Nothing is edited here.

## Files

| File | What it is |
|---|---|
| `stats.css` | design |
| `stats.html` | content |
| `stats.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `events`, `match_opponent_stats`, `match_player_stats`, `match_stat_fields`, `matches`, `players`, `trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Team summary, player averages and attendance; stats nobody wrote down show a dash, not a zero | ✅ Result checked |
| Choose matches, columns and view (averages, totals, difference) | 🖱️ Clicked, no errors |
| One player match by match, results against each opponent | ✅ Result checked |
| Analysis: origin of the points, production per minute | ✅ Result checked |
| Trends, leaders, playing time balance, compare players, close games, with and without each player | 🖱️ Clicked, no errors |
| Export to Excel and PDF | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Fixed on 2026-12-24: when part of the data could not be loaded, the page showed incomplete numbers without saying so.

Tests: `node tests/run.js modules/stats` and `node tests/smoke/buttons.test.js en`.
