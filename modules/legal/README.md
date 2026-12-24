# Legal

Terms of Use, Privacy Policy, their old versions, and the internal legal reference.

## Files

| File | What it is |
|---|---|
| `legal-architecture.css` | design |
| `legal-architecture.html` | content |
| `legal-architecture.js` | code |
| `privacy-archive.html` | old version, do not change |
| `privacy-v2026-08-15.html` | old version, do not change |
| `privacy-v2026-09-17-final.html` | old version, do not change |
| `privacy-v2026-09-17.html` | old version, do not change |
| `privacy.css` | design |
| `privacy.html` | content |
| `privacy.js` | code |

`privacy-archive.html` and `privacy-v….html` are old versions kept as they were: do not change them.

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `profiles`, `terms_acceptances`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Pages and links between them, in three languages | ✅ Result checked |
| Accepted version of the logged-in user | 🖱️ Clicked, no errors |
| Table of who accepted the terms (platform admin) | 🖱️ Clicked, no errors |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Hidden or repeated code: see `docs/UNUSED.md`.
