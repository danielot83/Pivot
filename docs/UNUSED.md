# Things that are not used any more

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
- Dashboard: `side-card`, `tree-new`. Roster: `team-bar-example-row`, `example-data-card-bottom`. Player assessment: `tree-team-row`. Play design: `checkbox-field`.
- Playbook: `field-label`, `lang-pill-single`, `section-label`. Help page: `intro-note`, `help-card-icon`, `help-card-open`, `section-label`. Public module page: `nav-cta`.
- Shared: `pv-card` in `pivot.css`, `dashboard-row-1` in `pivot-mobile.css`.

## Missing, not unused

- The font Sora (`sora-regular.woff`, `sora-bold.woff`) is requested by every page but the files do not exist, so the browser uses another font.
  Either add the two files or remove the `@font-face` lines.

## Development files

- `tools/i18n/notes/`, `tests/archive/`: old material; the tools and tests in them no longer run.
- On the server (not in GitHub): 183 old files listed on 2026-12-23, to be deleted by hand in Infomaniak.

## Repeated code (works, but could be written once)

- `SUPABASE_URL`, `loadMyOrganization`, `escapeHtml`, `showMessage`, `deleteTeam` and the example-team functions are copied in almost every module. A change has to be made in each copy.
- `help-page.css`, `roster.css` and the rest repeat the design of the side menu and the top bar.
