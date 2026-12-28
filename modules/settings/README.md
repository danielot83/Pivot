# Settings

Club, members, sharing, exports and account.

## Files

| File | What it is |
|---|---|
| `settings.css` | design |
| `settings.html` | content |
| `settings.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `club_association_members`, `club_associations`, `get_platform_admin_contact`, `logos`, `memberships`, `messages`, `organizations`, `players`, `profiles`, `teams`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| "Change my password", which opens the Log in page | ✅ Result checked |
| Members: role, team limit, block and remove | ✅ Result checked |
| Change the sharing level of everything at once | ✅ Result checked |
| Export language and sections of the exercise PDF | ✅ Result checked |
| Delete the club, with two confirmations | ✅ Result checked |
| A coach sees the club settings but cannot change them | ✅ Result checked |
| Organisation chart and club association | 🖱️ Clicked, no errors |
| Upload the club logo | 🔌 Not checked |
| Request to delete the login | 🖱️ Clicked, no errors |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Tests: `node tests/run.js modules/settings` and `node tests/smoke/buttons.test.js en`.
