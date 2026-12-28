# Log in

Log in, sign up, forgotten password and new password.

## Files

| File | What it is |
|---|---|
| `login.css` | design |
| `login.html` | content |
| `login.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `organizations`, `teams`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| The code from the phone to go in, once on each device; without it, back to Log in | ✅ Result checked |
| Passwords of 12 characters, a random one on request, short old ones asked to change; 30 days without use asks again | ✅ Result checked |
| Log in, with a clear message when something is wrong | ✅ Result checked |
| Sign up: new club, joining a team, asking for a new team, or without a club | ✅ Result checked |
| The terms must be accepted | ✅ Result checked |
| Forgotten password: a code by e-mail, a link already used says so, new password, saving it on the device | ✅ Result checked |
| The question of the browser "Save password?" | 🔌 Not checked |
| Delivery of the e-mails (sent by Supabase) | 🔌 Not checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Tests: `node tests/run.js modules/login` and `node tests/smoke/buttons.test.js en`.
