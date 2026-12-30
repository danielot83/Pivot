# Exercise creator

Write an exercise and draw it on the court.

## Files

| File | What it is |
|---|---|
| `exercises.css` | design |
| `exercises.html` | content |
| `exercises.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `exercise_favorites`, `exercises`, `organizations`, `profiles`, `visible_exercises`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Create, edit and delete an exercise; a double click saves once | ✅ Result checked |
| Next number and version calculated automatically | ✅ Result checked |
| Draw, move, change with a click, undo (`shared/basketball/court-editor.js`), and copy a diagram to the next one | ✅ Result checked |
| Automatic draft | ✅ Result checked |
| Exercises of other clubs can be seen but not changed | ✅ Result checked |
| Create with AI directly (platform account only; function `exercise-ai` of Supabase, copy in `database/functions/`) | ✅ Result checked with a pretend OpenAI |
| Dictate the idea with the microphone (the browser turns it into text; it goes on after a pause) | ✅ Result checked with a pretend microphone; try a real one by hand |
| Step by step: by hand, with AI or from an existing exercise; only the chosen step is seen | ✅ Result checked |
| With your own ChatGPT: opens it with the request ready, and reads the pasted reply | ✅ Result checked without the real ChatGPT; opening it already filled in is not guaranteed by OpenAI, so the request is also copied |
| PDF, and opening an exercise from a link (?id=) | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Tests: `node tests/run.js modules/exercises` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
