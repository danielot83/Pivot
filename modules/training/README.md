# Training builder

Plan a session with exercises, run it in the gym and write down how it went.

## Files

| File | What it is |
|---|---|
| `training.css` | design |
| `training.html` | content |
| `training.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `exercises`, `notebook_exercises`, `organizations`, `players`, `profiles`, `replace_training_exercises`, `replace_training_feedback`, `training_exercise_feedback`, `training_exercises`, `training_feedback`, `trainings`, `visible_exercises`, `visible_notebooks`, `visible_trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Step by step (the session, exercises, summary, attendance and feedback), or everything at once; the choice is remembered | ✅ Result checked |
| Create, edit and delete a session; a double click saves once; opening and saving loses nothing | ✅ Result checked |
| Plan in order: exercises, pauses, matches and free text, with minutes | ✅ Result checked |
| Add from the library, with filters and preview | 🖱️ Clicked, no errors |
| Prepare the session with AI, with the exercises of the library (platform account only; function `exercise-ai`) | ✅ Result checked with a pretend OpenAI |
| After the session, the AI proposes what to do next time from what was marked with buttons, never the comments (same account and function) | ✅ Result checked with a pretend OpenAI |
| Session summary (categories, material, objectives) taken from the exercises | ✅ Result checked |
| Attendance of the session | ✅ Result checked |
| Session ideas and post-session feedback | ✅ Result checked |
| Court mode: large screen with timer | 🖱️ Clicked, no errors |
| Duplicate a session | 🖱️ Clicked, no errors |
| PDF of one session, with or without exercise sheets, and of the whole book | ✅ Result checked |
| Example teams | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/training` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
