# Match day

One match: call-up, stats, opponent, live counter, imports and match sheet.

## Files

| File | What it is |
|---|---|
| `match.css` | design |
| `match.html` | content |
| `match.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `match_opponent_stats`, `match_player_stats`, `match_stat_fields`, `matches`, `players`, `replace_match_details`, `visible_matches`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Step by step (the match, who plays, result and stats, the opponent), or everything at once; the choice is remembered | ✅ Result checked |
| Create, edit and delete a match; a double click saves once; opening and saving loses nothing | ✅ Result checked |
| Call-up, starters, attendance, stats and totals | ✅ Result checked |
| Opponent's players and stats | ✅ Result checked |
| Add, hide or remove stat columns without losing unsaved numbers | ✅ Result checked |
| Periods grid | ✅ Result checked |
| Live counter, with undo and a draft that survives closing the page | ✅ Result checked |
| Add a guest player | ✅ Result checked |
| Import stats from Excel, matching players and leaving the rest untouched | ✅ Result checked |
| Fill in with AI: copy the prompt and paste the answer | 🖱️ Clicked, no errors |
| PDF of the match, blank PDF sheet and Excel template | ✅ Result checked |
| Matches shared by other clubs can be seen but not changed | ✅ Result checked |
| Example teams | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Fixed on 2026-12-24: after loading an example team while another team with a category was selected, no players were shown.

Tests: `node tests/run.js modules/match` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
