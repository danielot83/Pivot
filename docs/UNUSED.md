# Code that is not used, and code that is repeated

Last clean-up: 2026-12-24. The unused code and styles found that day were deleted (about 280 lines of code and 250 style rules), and the
biggest copies were moved to `shared/`. This page lists what is left on purpose.

## Hidden on purpose (decide first: bring back or delete)

These still exist and the code still fills some of them, but nobody can see them.

- Match day: the season summary at the bottom of the page (the Statistics page shows the same), and the "Who can see it?" and "Language" fields. **Do not delete the two fields without changing the code that saves the match.**
- Training builder: the "Language" field. Same warning.
- Exercise creator: the PDF preview card. "Export PDF" replaced it.
- The "admin" badge of the side menu (`sidebar-admin-badge`): only the Dashboard ever shows it.
- Privacy page: the club selector and the club logo at the top are never filled in.

## Old development files

- `tools/i18n/notes/`, `tests/archive/`: old material; the tools and tests in them no longer run.
- On the server: 183 old files, listed in `tools/deploy/old-server-files.list`. The task "Clean old files from Infomaniak" (GitHub, Actions) deletes them; it is started by hand.

## Now written only once

| What | Where |
|---|---|
| Connection, text and date helpers, team filters, message at the bottom, finding the user's club, loading attendance | `shared/core/page-common.js` |
| Choosing a team, its card and logo, deleting a team, example teams | `shared/navigation/team-page.js` |
| Side menu | `shared/navigation/sidebar.js` |
| Style of the side menu, the top bar and the content area | `shared/styles/layout.css` |
| The 36 assessment criteria | `shared/basketball/assessment-criteria.js` |
| Logo of the club for the PDFs | `pivotClubLogo` in `shared/pdf/lazy-libs.js` |

## Still repeated

- `importFromExcel` and `buildFieldMap` (Roster and Attendance): similar, but each one saves different data.
- `loadPdfSections`, `buildMultiselect`, `loadNotebooks`, `loadExercises` (Library, Exercise creator, Training): 2 to 4 copies, small.
- `loadTree` and `loadMyOrganization` (most pages): a few lines that connect the page with the shared code.
- `eventToFraction` and `distToSegment` (Exercise creator and Play design): two small calculations of the court.
- `openEditTeamDialog` (6 pages): only the call; the dialog itself is shared.
- The connection of the Log in page: it must read the password link before connecting.
- Styles that are the same in some pages but not in all (buttons, cards, tables).
- The top bar and the closing part of each page (HTML).
- The old privacy pages have their own copy of everything: they are never changed.
