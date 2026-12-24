# Playbook

The saved plays, to search and read. They are drawn in Play design.

## Files

| File | What it is |
|---|---|
| `play_library.css` | design |
| `play_library.html` | content |
| `play_library.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `plays`, `profiles`, `visible_plays`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| List, search and filters | ✅ Result checked |
| Detail with drawing; opens in Play design | ✅ Result checked |
| Delete, after confirming; not possible for plays of other clubs or for viewers | ✅ Result checked |
| Pick at random | 🖱️ Clicked, no errors |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/play-library` and `node tests/smoke/buttons.test.js en`.
