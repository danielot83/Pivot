# Public pages

The home page (index.html, in the root folder) and one page per module (module.html?m=roster).

## Files

| File | What it is |
|---|---|
| `home.css` | design |
| `home.js` | code |
| `module.css` | design |
| `module.html` | content |
| `module.js` | code |

`home.*` belongs to `index.html`.

Each code file starts with a table of contents, and every block has a short explanation.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Home page and its links | 🖱️ Clicked, no errors |
| Page of one module | 🖱️ Clicked, no errors |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
