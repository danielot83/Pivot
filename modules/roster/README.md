# Roster

The players of each team, season by season. Every other module takes its teams and players from here.

## Files

| File | What it is |
|---|---|
| `roster.css` | design |
| `roster.html` | content |
| `roster.js` | code |

Each code file starts with a table of contents, and every block has a short explanation.

Database tables and functions named in the code of this folder (the shared code also uses `profiles`, `memberships`, `players` and `teams`): `attendance`, `match_player_stats`, `match_stat_fields`, `matches`, `player_assessments`, `players`.

## What it does, and whether it works

Checked on 2026-12-24 with a simulated club, in English, French and Spanish.

| Function | Status |
|---|---|
| Create a team or a season, even without players | ✅ Result checked |
| Edit a team (name, category, gender) everywhere it is stored, only in this club | ✅ Result checked |
| Delete a team, after confirming | ✅ Result checked |
| Player table: only the players of the selected team | ✅ Result checked |
| Add a player (last name required, a repeated shirt number is refused, a double click saves once) | ✅ Result checked |
| Edit any cell by clicking on it | ✅ Result checked |
| Player card (it is in `shared/player-card/`): details, attendance, matches, assessments and PDF | ✅ Result checked |
| Delete a player, after confirming (the database refuses it if the player has history, and the page then explains why) | ✅ Result checked |
| Copy players from another season, skipping those already there | ✅ Result checked |
| Create a new season with the players of this one, keeping name and logo | ✅ Result checked |
| The club's own data (up to 10 names, step107): add, write, delete, export and import, copy to another season | ✅ Checked with an invented club; rules attacked in a copy of the database |
| Save a new player and go straight to the locked personal data | ✅ Checked with an invented club |
| Choose and reorder columns | 🖱️ Clicked, no errors |
| Export to Excel and PDF (visible columns only) | ✅ Result checked |
| Import from Excel, with headings in English, French or Spanish, including our own exported files | ✅ Result checked |
| Upload a team logo | 🔌 Not checked |

- ✅ An automatic test checks the result: what is saved, deleted, calculated or exported.
- 🖱️ The button test (`tests/smoke/buttons.test.js`) uses it without errors, but nobody checks the final result.
- 🔌 Depends on something outside the app (a real server or an online library): check it by hand.

Fixed on 2026-12-24: files exported to Excel could not be imported again, because the club and team are written above the headings.

Tests: `node tests/run.js modules/roster` and `node tests/smoke/buttons.test.js en`.

Hidden or repeated code: see `docs/UNUSED.md`.
