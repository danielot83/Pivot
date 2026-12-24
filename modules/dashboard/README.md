# Dashboard

First screen after logging in.

## Files

| File | What it is |
|---|---|
| `dashboard.css` | design |
| `dashboard.html` | content |
| `dashboard.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `club_association_members`, `club_associations`, `events`, `exercises`, `get_platform_admin_contact`, `match_player_stats`, `matches`, `memberships`, `messages`, `notebooks`, `organizations`, `player_assessments`, `players`, `plays`, `profiles`, `record_terms_acceptance`, `teams`, `terms_acceptances`, `trainings`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Numbers of the club, calendar, up next, to do, alerts and recent activity | ✅ Result checked |
| Add and delete matches, trainings and events from the calendar | ✅ Result checked |
| Hide a notice and bring it back | ✅ Result checked |
| Approve or reject people who want to join, and associations | ✅ Result checked |
| Messages | ✅ Result checked |
| Create or join a club after signing up | ✅ Result checked |
| Organisation chart, welcome window, news and getting started | 🖱️ Clicked, no errors |
| Platform admin: delete a team's data | ✅ Result checked |
| Platform admin: list of all clubs and platform numbers | 🖱️ Clicked, no errors |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.

Tests: `node tests/run.js modules/dashboard` and `node tests/smoke/buttons.test.js en`.
