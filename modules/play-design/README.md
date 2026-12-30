# Play design

Draw a play step by step, with options, and animate it.

## Files

| File | What it is |
|---|---|
| `play_design.css` | design |
| `play_design.html` | content |
| `play_design.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `players`, `plays`, `profiles`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Step by step (draw, name and save, watch and share), or everything at once; the choice is remembered | ✅ Result checked |
| Create, edit and delete a play; a double click saves once | ✅ Result checked |
| Draw, move, change with a click and connect (`shared/basketball/court-editor.js`); a new step starts where the previous one ended | ✅ Result checked |
| Start from a saved play without touching the original | ✅ Result checked |
| Options (branches) of a step | 🖱️ Clicked, no errors |
| Animation and video download | ✅ Result checked |
| GIF download (its library is downloaded from the internet and could not be reached from the tests) | 🔌 Not checked |
| PDF with every step, and opening a play from a link (?openPlay=) | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Tests: `node tests/run.js modules/play-design` and `node tests/smoke/buttons.test.js en`.
