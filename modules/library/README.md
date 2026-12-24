# Exercise library

Every exercise the user may see, and notebooks to group them.

## Files

| File | What it is |
|---|---|
| `library.css` | design |
| `library.html` | content |
| `library.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `exercise_favorites`, `exercises`, `notebook_exercises`, `notebooks`, `organizations`, `profiles`, `training_exercises`, `visible_exercises`, `visible_notebooks`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Search, filters, sorting and language buttons | ✅ Result checked |
| Exercise detail; exercises of other clubs only allow favourite, PDF and copy | ✅ Result checked |
| Favourite, copy to my library, duplicate as a translation, delete | ✅ Result checked |
| Pick at random, and select several to delete | 🖱️ Clicked, no errors |
| Notebooks: create, edit and delete | ✅ Result checked |
| PDF of one exercise or of a whole notebook | ✅ Result checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/library` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
