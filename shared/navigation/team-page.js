/*
 * shared/navigation/team-page.js
 *
 * The team part of every page that works with one team: choosing it, its card, deleting it, and the
 * example teams. Each page passes a "teamState" object with get() and set(), because each page keeps
 * the chosen team in its own variables. It needs page-common.js, team-tree.js and org-switcher.js.
 *
 * Contents of this file (search for the title):
 *   1. Choosing the team
 *   2. Card and logo of the chosen team
 *   3. Deleting a team
 *   4. Example teams
 */

// ============================================================================
// 1. CHOOSING THE TEAM
// Loads the teams of the club and draws the team and season selectors. If nothing is chosen yet, takes
// the last team used, then the coach's pinned team, then the first one.
// Options: orgId, state, select(season, team), clubName() (leave it out on pages without "+ New
// team"), onRows(rows). Returns the list of teams, or null if it could not be loaded.
// ============================================================================
async function pivotLoadTeamPicker({ orgId, state, select, clubName, onRows }) {
  const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", orgId));
  if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return null; }
  const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", orgId);
  const rows = mergeTeamRows(data, teamRows);
  if (onRows) onRows(rows);
  const same = (r, t) => r.team === t.team && (r.team_category || "") === (t.category || "") && (r.team_gender || "") === (t.gender || "");
  const seasonsOf = (t) => [...new Set(rows.filter((r) => same(r, t)).map((r) => r.season))].sort().reverse();

  let now = state.get();
  if (!now.season && !now.team && rows.length > 0) {
    let first = null;
    try {
      const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${orgId}`) || "null");
      if (saved) first = rows.find((r) => r.season === saved.season && same(r, saved)) || null;
    } catch (e) { /* localStorage ilegible: se cae al siguiente */ }
    first = first || (await pivotPinnedTeamRow(supabaseClient, orgId, rows)) ||
      [...rows].sort((a, b) => a.team.localeCompare(b.team) || b.season.localeCompare(a.season) || (a.team_category || "").localeCompare(b.team_category || ""))[0];
    state.set({ season: first.season, team: first.team, category: first.team_category || "", gender: first.team_gender || "" });
    now = state.get();
  }

  const newTeam = async (name) => {
    const created = await promptNewTeam(supabaseClient, orgId, name);
    if (!created) return;
    state.set({ category: created.team_category || "", gender: created.team_gender || "" });
    select(created.season, created.team);
  };
  if (typeof pivotCourtTeam === "function") pivotCourtTeam({ orgId, club: clubName ? clubName() : "", team: now.team });   // logo and name on the drawn court
  if (clubName) document.getElementById("new-team-btn").onclick = () => newTeam(clubName());
  else if (rows.length === 0) return rows;

  renderTeamGenderCategoryDropdown("team-gender-category-select", rows, { team: now.team, team_category: now.category, team_gender: now.gender }, (team, category, gender) => {
    const t = { team, category: category || "", gender: gender || "" }, seasons = seasonsOf(t);
    state.set(t);
    select(seasons.includes(state.get().season) ? state.get().season : seasons[0], team);
  });
  renderSeasonPicker("season-picker", now.team ? seasonsOf(now) : [], now.season, (season) => select(season, state.get().team), clubName && now.team ? () => newTeam({ ...now, seasons: seasonsOf(now) }) : null);
  return rows;
}

// ============================================================================
// 2. CARD AND LOGO OF THE CHOSEN TEAM
// Name, season, category, gender and number of players. The ball stays until the team's logo arrives,
// and a late logo of the previous team is ignored.
// ============================================================================
const PIVOT_BALL_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
let pivotTeamLogoRequest = 0;
function pivotShowTeamLogo(iconEl, orgId, team) {
  iconEl.innerHTML = PIVOT_BALL_ICON;
  const mine = ++pivotTeamLogoRequest;
  const url = pivotTeamLogoUrl(orgId, team);
  const img = new Image();
  img.onload = () => { if (mine === pivotTeamLogoRequest) iconEl.innerHTML = `<img src="${url}" alt="" />`; };
  img.src = url;
}
function pivotShowTeamCard(orgId, t, playerCount) {
  const el = (id) => document.getElementById(id);
  el("tsc-step3-wrap").style.display = t.team ? "block" : "none";
  el("tsc-selected-card").style.display = el("tsc-chips").style.display = t.team ? "flex" : "none";
  if (!t.team) return;
  el("tsc-selected-name").textContent = t.team;
  el("tsc-selected-sub").textContent = `Season ${t.season}`;
  el("tsc-chip-category").textContent = t.category || "—";
  el("tsc-chip-gender").textContent = t.gender || "—";
  if (playerCount !== undefined && el("tsc-chip-players")) el("tsc-chip-players").textContent = playerCount;
  pivotShowTeamLogo(el("tsc-selected-icon"), orgId, t.team);
}

// ============================================================================
// 3. DELETING A TEAM
// Asks first, then deletes the players and the team of that season. When no season of that name is
// left, its logo goes back to the ball. If the chosen team was deleted, state is emptied and
// onCleared() runs. Returns true if something changed and the page must load again.
// ============================================================================
async function pivotDeleteTeam({ orgId, state, season, team, category, onCleared }) {
  const gender = state.get().gender, name = `${team}${category ? " (" + category + ")" : ""}`;
  if (!await pivotConfirm(_t(`Remove "{label}" ({season}) and all its players? This can't be undone.`, { label: name + (gender ? " " + _t(gender) : ""), season }))) return false;
  const drop = (table) => filterByGender(filterByCategory(supabaseClient.from(table).delete().eq("organization_id", orgId).eq("season", season).eq("team", team), category), gender);
  const { error } = await drop("players");
  if (error) { showMessage(error.message, "error"); return false; }
  const { error: teamError } = await drop("teams");
  if (teamError) { showMessage(teamError.message, "error"); return true; } // los jugadores ya no están, pero el equipo sigue: se dice y se recarga

  const left = await Promise.all(["players", "teams"].map((table) => supabaseClient.from(table).select("team").eq("organization_id", orgId).eq("team", team).limit(1)));
  if (left.every((r) => !r.error && r.data && r.data.length === 0)) {
    try { await resetTeamLogoToBall(supabaseClient, orgId, team); } catch (e) { /* no bloquea el borrado del equipo */ }
  }
  const now = state.get();
  if (season === now.season && team === now.team && (category || "") === (now.category || "")) {
    state.set({ season: null, team: null, category: "", gender: "" });
    if (onCleared) onCleared();
  }
  showMessage(_t(`"{label}" ({season}) removed.`, { label: name, season }), "success");
  return true;
}

// ============================================================================
// 4. EXAMPLE TEAMS
// Adds or removes a demo team of example-data.js. It deletes the old copy first, so nothing is
// duplicated. The example has no category or gender, so the ones of the previous team are emptied.
// after(rows) can save something else for the new players and return the message to show.
// ============================================================================
async function pivotLoadExampleTeam({ orgId, state, select, key, ask, after }) {
  const ex = EXAMPLE_TEAMS[key], n = ex.players.length;
  if (!orgId) { showMessage("Join or create a club first.", "error"); return; }
  if (!await pivotConfirm(ask || _t("Add {n} example players ({team}, {season}) to your club?", { n, team: ex.team, season: ex.season }))) return;
  try {
    const { error: clearError } = await supabaseClient.from("players").delete().eq("organization_id", orgId).eq("season", ex.season).eq("team", ex.team);
    if (clearError) throw clearError; // otherwise the example players would be there twice
    const { data, error } = await supabaseClient.from("players").insert(ex.players.map((p) => ({ ...p, organization_id: orgId, season: ex.season, team: ex.team }))).select("id, last_name");
    if (error) throw error;
    const msg = (after && await after(data || [], ex)) || _t("{n} example players loaded.", { n });
    state.set({ category: "", gender: "" });
    await select(ex.season, ex.team);
    showMessage(msg, "success");
  } catch (err) {
    showMessage(err.message || "Couldn't load the example data.", "error");
  }
}
async function pivotRemoveExampleTeam({ orgId, state, key, onCleared, reload }) {
  const ex = EXAMPLE_TEAMS[key];
  if (!orgId) return;
  if (!await pivotConfirm(_t("Remove the example data ({team}, {season})? This can't be undone.", { team: ex.team, season: ex.season }))) return;
  const { error } = await supabaseClient.from("players").delete().eq("organization_id", orgId).eq("season", ex.season).eq("team", ex.team);
  if (error) { showMessage(error.message, "error"); return; }
  const now = state.get();
  if (now.season === ex.season && now.team === ex.team) {
    state.set({ season: null, team: null, category: "", gender: "" });
    if (onCleared) onCleared();
  }
  showMessage("Example data removed.", "success");
  await reload();
}
