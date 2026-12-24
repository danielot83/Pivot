# Code that is not used, and code that is repeated

List made on 2026-12-24. **Nothing has been deleted.** Every item was searched for in all the pages and code files of the app.
"Safe to delete" means that no page calls it, so nothing visible would change.

## Code that nothing calls (safe to delete)

### Roster
- `loadExampleTeam`, `removeExampleTeam`: the example teams card is no longer on this page.

### Dashboard
- `loadExampleTeam`, `removeExampleTeam`: the example teams card is no longer on this page.

### Exercise creator
- `escapeHtml`, `VISIBILITY_ICONS`.

### Exercise library
- `MATERIALS`.

### Training builder
- `VISIBILITY_ICONS`, `MATERIALS`, `startedAt` (in court mode).

### Season plan
- `formatDateDisplay`, `fmtAvg`.

### Statistics
- `playerAvgField`, `attendedBy`, `anPlayerLabel`.

### Help
- `showMessage` in `help-page.js`; `hasTargets` in `help.js`.

### Shared
- `shared/navigation/team-tree.js`: `renderTeamTreeBar` and `renderTeamTreeFolders`, two older versions of the team picker (about 130 lines).
- `shared/basketball/court-diagram.js`: `DIAGRAM_COLORS`.
- `shared/pdf/pdf-sheets.js`: `CT`, `hasAC`.

## Hidden on purpose (decide first: bring back or delete)

These still exist and the code still fills some of them, but nobody can see them.

- Match day: the season summary at the bottom of the page (the Statistics page shows the same), and the "Who can see it?" and "Language" fields. **Do not delete the two fields without changing the code that saves the match.**
- Training builder: the "Language" field. Same warning.
- Exercise creator: the PDF preview card. "Export PDF" replaced it.
- The "admin" badge of the side menu (`sidebar-admin-badge`): only the Dashboard ever shows it; on the other pages it can go.
- Privacy page: the club selector and the club logo at the top are never filled in.

## Styles that no page uses (safe to delete)

- Every module: the old top bar, `.logotype`, `.logotype-img`, `.nav-right`, `.back-link`, `.sidebar-section-gap` (where present).
- Season plan: about 60 styles copied from Statistics (`trend-…`, `bar-row-…`, `match-picker-…`, `chart-legend-…`, `present-…`, `att-pct-…`, `record-…`).
- Statistics: `present-…`. Exercise creator: `cat-btn`, `ex-item`, `stars`, `new-btn`, `spacer`, `empty-state`. Exercise library: `new-btn`. Training builder: `item-row`, `new-btn`.
- Attendance, Match day, Roster and Training builder: the styles of the old folder tree (`tree-folder`, `tree-folder-season`, `tree-folder-team`, `tree-folder-leaf`, `tree-folder-leaf-row`; `active-row` too in the first three). Play design still uses most of them (not `tree-folder-season`), and `tree-folder-leaf-action` is in use on every page with a team card: keep those.
- Roster: `team-pill`. Privacy page: `icon-btn`, `icon-badge`.
- Dashboard: `side-card`, `tree-new`. Roster: `team-bar-example-row`, `example-data-card-bottom`. Player assessment: `tree-team-row`. Play design: `checkbox-field`.
- Playbook: `field-label`, `lang-pill-single`, `section-label`. Help page: `intro-note`, `help-card-icon`, `help-card-open`, `section-label`. Public module page: `nav-cta`.
- Shared: `pv-card` in `pivot.css`, `dashboard-row-1` in `pivot-mobile.css`.

## Missing, not unused

- The font Sora (`sora-regular.woff`, `sora-bold.woff`) is requested by every page but the files do not exist, so the browser uses another font.
  Either add the two files or remove the `@font-face` lines.

## Development files

- `tools/i18n/notes/`, `tests/archive/`: old material; the tools and tests in them no longer run.
- On the server (not in GitHub): 183 old files listed on 2026-12-23, to be deleted by hand in Infomaniak.

## Repeated code (it works, but should be written once)

Measured on 2026-12-24 on the 36,500 lines of code (JavaScript) and 4,900 lines of design (CSS).
64 functions or lists exist in more than one file: about 1,900 lines are copies, and 750 of them are identical word for word.
The risk of a copy is that a fix is made in one page and forgotten in the others.

### 1. Copies that no longer do the same (look at these first)

- `fetchAttendanceChunked`: if part of the attendance cannot be loaded, Attendance warns the user, but **Statistics says nothing and shows incomplete numbers**.
- `loadMyOrganization`: Compare does not read the role of the user, so the side menu of that page does not show "Club admin" or "Coach".
- `deleteTeam` / `deleteTeamSeason` (6 copies): if the second step (deleting the team itself) fails, all of them ignore the error and still say "removed". A fix has to be made 6 times.
- `showMessage` (16 copies): only the one in Settings translates its text itself.

### 2. The biggest copies in the code

| Function | Copies | Where | Lines that could go |
|---|---|---|---|
| `loadTree` (list of teams) | 9 | every page with a team picker | 374 at most: they differ in part |
| `loadMyOrganization` (find the club and the role) | 13 | almost every page | 333 |
| `loadLogoDataUrl` + `loadLogoDataUrlSimple` (logo for the PDF) | 7 + 2 | every page with a PDF | 224 |
| `loadExampleTeam` + `removeExampleTeam` | 6 + 6 | assessment, compare, match, training (and unused in dashboard, roster) | 162 |
| `deleteTeam` / `deleteTeamSeason` | 3 + 3 | attendance, match, roster / assessment, play design, training | 112 |
| `updateSelectedSummaryCard` (card of the chosen team) | 6 | pages with a team card | 115 |
| `importFromExcel` + `buildFieldMap` + `normalizeHeader` | 2 | roster, attendance | 77 |
| `removeUniformBackground` + `fileToSquareLogoBlob` (identical) | 2 | settings, `team-tree.js` | 55 |
| `openEditTeamDialog` | 6 | pages with a team card | 50 |
| `escapeHtml`, `showMessage`, `filterByCategory`, `filterByGender` | 9 to 16 | almost every page | 86 |
| `formatDateDisplay` | 4 | match, season (unused), stats, training | 21 |

Same code under another name: `editDistanceAtMost1` (match) = `bulkEdit1` (assessment); `normalizeHeader` (roster, attendance) = `normalizeMatchHeader` (match);
in Training, `addExerciseFilterCheckedValues` = `checkedValues` and `toggleAddExerciseFilterDropdown` = `toggleFilterDropdown` of the Library.

Repeated lists: the 36 assessment criteria are in `assessment.js` and in `compare.js` (same criteria, in the same order, today). If one changes and the other does not, the "one specific criterion" view of Compare will show the wrong one.

### 3. Design

- 321 style rules are identical in several files: 1,414 extra copies, about 140 KB. 45 of them are in 15 files or more (side menu, top bar, buttons). They could move to `shared/styles/pivot.css`.
- `match-picker-…`, `trend-…` and others were copied from Statistics to Season plan and are not used there (see above).

### 4. Pages

- The side menu and the top bar are written by hand in 16 pages. A new menu link has to be added 16 times.

No page loads the same file twice, and no page has two elements with the same `id`.
