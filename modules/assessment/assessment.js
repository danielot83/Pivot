/*
 * modules/assessment/assessment.js
 *
 * Player assessment: score a player on 36 criteria, see the history and a radar chart, follow free
 * measurements over time (tracking), import them for the whole team, compare players, and export to
 * PDF and Excel.
 *
 * Contents of this file (search for the title):
 *   1. Connection and helpers
 *   2. Assessment criteria
 *   3. Page elements and state
 *   4. Team and season picker
 *   5. Club and player list
 *   6. Example teams
 *   7. Assessment form
 *   8. Radar and history
 *   9. Which assessment is being edited
 *  10. Tabs, new and existing assessment
 *  11. Export to Excel and PDF
 *  12. Save and delete
 *  13. Tracking: free measurements
 *  14. Tracking: add, change and delete
 *  15. Tracking for the whole team: reading a table
 *  16. Tracking for the whole team: matching names
 *  17. Tracking for the whole team: review and save
 *  18. Tracking for the whole team: Excel template and AI prompt
 *  19. Tracking for the whole team: buttons
 *  20. Compare players: state and players offered
 *  21. Compare players: opening and modes
 *  22. Compare players: tracking table
 *  23. Compare players: radar
 *  24. Compare players: evolution
 *  25. Compare players: buttons
 *  26. "Fill in with AI" for one assessment
 *  27. Buttons, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION AND HELPERS
  // Database connection and team filters for queries.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const VISIBILITY_ICONS = { private: "🔒", team: "👥", association: "🤝", community: "🌐" };
  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  function filterByCategory(query, category) {
    return category ? query.eq("team_category", category) : query.is("team_category", null);
  }
  function filterByGender(query, gender) {
    return gender ? query.eq("team_gender", gender) : query.is("team_gender", null);
  }

  // ============================================================================
  // 2. ASSESSMENT CRITERIA
  // The 36 criteria by sector. "basic" marks the ones a beginner coach sees first.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Les 36 critères. "basic": true = suffisamment simple à juger pour un
  // coach débutant -- allégé encore par rapport à la première version
  // (moins de critères de dribble/tir en base pour que ce soit vraiment
  // plus facile).
  // ---------------------------------------------------------------------
  const CRITERIA = {
    technique: { label: "Technique", groups: {
      dribble: { label: "Dribble", items: [
        { text: "Looks at the ball", basic: true },
        { text: "Dribbles with right hand", basic: true },
        { text: "Dribbles with left hand", basic: true },
        { text: "Changes of direction", basic: false },
      ]},
      tir: { label: "Shooting", items: [
        { text: "Shooting technique", basic: true },
        { text: "Balance / footwork for the shot", basic: false },
        { text: "Speed of execution", basic: false },
        { text: "Free throw", basic: true },
      ]},
      passe: { label: "Passing", items: [
        { text: "Passing technique", basic: true },
        { text: "Passing out of the dribble", basic: false },
        { text: "Catching passes", basic: true },
      ]},
      defense: { label: "Defense", items: [
        { text: "Defensive stance", basic: true },
        { text: "On-ball defense (strong side)", basic: false },
        { text: "Off-ball defense (weak side)", basic: false },
      ]},
    }},
    intelligence: { label: "Basketball IQ", groups: {
      sans_ballon: { label: "Off the ball", items: [
        { text: "Getting open, back door cuts", basic: false },
        { text: "Spacing", basic: false },
        { text: "Rebounding", basic: true },
        { text: "Setting screens (U18)", basic: false },
      ]},
      avec_ballon: { label: "With the ball", items: [
        { text: "Uses the dribble effectively", basic: true },
        { text: "Reads the defense", basic: false },
        { text: "Shot selection", basic: false },
      ]},
      defense: { label: "Defense", items: [
        { text: "Anticipation", basic: false },
        { text: "Reading the offense", basic: false },
        { text: "Help defense", basic: false },
        { text: "Defending screens", basic: false },
        { text: "Character, motivation, determination", basic: true },
      ]},
      divers: { label: "Other", items: [
        { text: "Pace of play", basic: false },
        { text: "Tactical choices", basic: false },
        { text: "Influence on the game", basic: false },
      ]},
    }},
    personnalite: { label: "Personality", groups: {
      attitude: { label: "General attitude", items: [
        { text: "Towards teammates / coaches", basic: true },
        { text: "Towards their own mistakes", basic: true },
        { text: "Towards referees", basic: true },
      ]},
    }},
    comportement: { label: "Behaviour", groups: {
      comportement: { label: "", items: [
        { text: "Motivation, willing to sacrifice time for the sport, willing to push their limits", basic: true },
        { text: "Tactical discipline: follows the coach's instructions, pays attention when others are corrected", basic: true },
        { text: "Team integration: helps and supports teammates", basic: true },
        { text: "Adaptability: can adapt quickly to a new role", basic: true },
      ]},
    }},
  };
  const SECTOR_ORDER = ["technique", "intelligence", "personnalite", "comportement"];

  function emptyRatings() {
    const r = {};
    for (const sectKey in CRITERIA) {
      r[sectKey] = {};
      for (const grpKey in CRITERIA[sectKey].groups) {
        r[sectKey][grpKey] = CRITERIA[sectKey].groups[grpKey].items.map(() => null);
      }
    }
    return r;
  }
  function sectorAverage(ratings, sectKey) {
    let sum = 0, count = 0;
    const groups = ratings[sectKey] || {};
    for (const grpKey in groups) {
      (groups[grpKey] || []).forEach((v) => { if (v !== null && v !== undefined) { sum += v; count++; } });
    }
    return count > 0 ? sum / count : null;
  }

  // ============================================================================
  // 3. PAGE ELEMENTS AND STATE
  // Shortcuts to the page elements and what is selected.
  // ============================================================================

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    currentSelection: document.getElementById("current-selection"),
    playerSelect: document.getElementById("player-select"),
    date: document.getElementById("date"),
    location: document.getElementById("location"),
    visibility: document.getElementById("assess-visibility"),
    language: document.getElementById("assess-language"),
    heightPlayer: document.getElementById("height_player"),
    heightFather: document.getElementById("height_father"),
    heightMother: document.getElementById("height_mother"),
    newBtn: document.getElementById("new-btn"),
    formArea: document.getElementById("form-area"),
    advancedToggle: document.getElementById("advanced-toggle"),
    sectorsContainer: document.getElementById("sectors-container"),
    positivePoints: document.getElementById("positive_points"),
    negativePoints: document.getElementById("negative_points"),
    toImprove: document.getElementById("to_improve"),
    saveBtn: document.getElementById("save-btn"),
    cancelBtn: document.getElementById("cancel-btn"),
    deleteBtn: document.getElementById("delete-btn"),
    historyCard: document.getElementById("history-card"),
    historyEmpty: document.getElementById("history-empty"),
    msg: document.getElementById("msg"),
  };

  let currentOrgId = null;
  let currentUserId = null;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let currentSeason = null;
  let currentTeam = null;
  let currentTeamCategory = "";
  let currentTeamGender = "";
  let logoRequestToken = 0;
  let teamPlayers = [];
  let currentRatings = emptyRatings();
  let trackingEntries = [];
  let editingId = null;
  let historyRows = [];   // evaluaciones ya guardadas del jugador elegido: { id, date }

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }
  function clearMessage() { els.msg.className = "msg"; els.msg.textContent = ""; }

  // ============================================================================
  // 4. TEAM AND SEASON PICKER
  // Selector bar, team card, and edit or delete the team.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Arbre saison / équipe (même logique que roster.html/training.html)
  // ---------------------------------------------------------------------
  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return; }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(data, teamRows);

    // Igual que en Roster/Training builder: si todavía no hay nada elegido,
    // se recupera el último equipo usado en este club (compartido entre
    // Roster/Attendance/Match day/etc. via la misma key de localStorage),
    // o si no hay nada guardado, el primero disponible.
    if (!currentSeason && !currentTeam && rows.length > 0) {
      let restored = null;
      try {
        const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${currentOrgId}`) || "null");
        if (saved && rows.some((r) => r.season === saved.season && r.team === saved.team && (r.team_category || "") === (saved.category || "") && (r.team_gender || "") === (saved.gender || ""))) restored = { season: saved.season, team: saved.team, team_category: saved.category || "", team_gender: saved.gender || "" };
      } catch (e) { /* localStorage ilegible -- no pasa nada, se cae al primero de la lista */ }
      const fallback = restored || (await pivotPinnedTeamRow(supabaseClient, currentOrgId, rows)) || [...rows].sort((a, b) => a.team.localeCompare(b.team) || b.season.localeCompare(a.season) || (a.team_category || "").localeCompare(b.team_category || ""))[0];
      currentSeason = fallback.season;
      currentTeam = fallback.team;
      currentTeamCategory = fallback.team_category || "";
      currentTeamGender = fallback.team_gender || "";
    }

    document.getElementById("new-team-btn").onclick = async () => {
      const created = await promptNewTeam(supabaseClient, currentOrgId, els.orgName.textContent);
      if (!created) return;
      currentTeamCategory = created.team_category || "";
      currentTeamGender = created.team_gender || "";
      selectSeasonTeam(created.season, created.team);
    };

    renderTeamGenderCategoryDropdown("team-gender-category-select", rows, { team: currentTeam, team_category: currentTeamCategory, team_gender: currentTeamGender }, (team, category, gender) => {
      currentTeam = team; currentTeamCategory = category || ""; currentTeamGender = gender || "";
      const seasonsForThis = [...new Set(rows.filter((r) => r.team === team && (r.team_category || "") === (category || "") && (r.team_gender || "") === (gender || "")).map((r) => r.season))].sort().reverse();
      selectSeasonTeam(seasonsForThis.includes(currentSeason) ? currentSeason : seasonsForThis[0], team);
    });

    const seasonsForCurrent = currentTeam
      ? [...new Set(rows.filter((r) => r.team === currentTeam && (r.team_category || "") === (currentTeamCategory || "") && (r.team_gender || "") === (currentTeamGender || "")).map((r) => r.season))].sort().reverse()
      : [];
    renderSeasonPicker("season-picker", seasonsForCurrent, currentSeason, (season) => selectSeasonTeam(season, currentTeam), currentTeam ? async () => {
      const created = await promptNewTeam(supabaseClient, currentOrgId, currentTeam);
      if (!created) return;
      currentTeamCategory = created.team_category || "";
      currentTeamGender = created.team_gender || "";
      selectSeasonTeam(created.season, created.team);
    } : null);

    updateSelectedSummaryCard();
  }

  function updateSelectedSummaryCard() {
    const card = document.getElementById("tsc-selected-card");
    const chips = document.getElementById("tsc-chips");
    const wrap = document.getElementById("tsc-step3-wrap");
    if (!currentTeam) { wrap.style.display = "none"; card.style.display = "none"; chips.style.display = "none"; return; }
    wrap.style.display = "block"; card.style.display = "flex"; chips.style.display = "flex";
    document.getElementById("tsc-selected-name").textContent = currentTeam;
    document.getElementById("tsc-selected-sub").textContent = `Season ${currentSeason}`;
    document.getElementById("tsc-chip-category").textContent = currentTeamCategory || "—";
    document.getElementById("tsc-chip-gender").textContent = currentTeamGender || "—";
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = teamPlayers.length;

    const BALL_ICON_HTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
    const iconEl = document.getElementById("tsc-selected-icon");
    iconEl.innerHTML = BALL_ICON_HTML;
    logoRequestToken++;
    const myLogoToken = logoRequestToken;
    const teamLogoUrl = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/teams/${encodeURIComponent(currentTeam)}.png?t=${Date.now()}`;
    const teamImg = new Image();
    teamImg.onload = () => { if (myLogoToken === logoRequestToken) iconEl.innerHTML = `<img src="${teamLogoUrl}" alt="" />`; };
    teamImg.src = teamLogoUrl;
  }

  function openEditTeamDialog() { // el diálogo y el guardado, comunes a todos los módulos: shared/navigation/edit-team.js
    pivotOpenEditTeamDialog({
      client: supabaseClient, orgId: currentOrgId, team: { season: currentSeason, team: currentTeam, category: currentTeamCategory, gender: currentTeamGender },
      onSaved: async (t) => {
        currentTeam = t.team; currentTeamCategory = t.category; currentTeamGender = t.gender;
        await loadTree(); await loadPlayersIntoSelect();
        showMessage("Team updated.", "success");
      },
    });
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeamSeason(currentSeason, currentTeam, currentTeamCategory));

  async function deleteTeamSeason(season, team, category) {
    const gender = currentTeamGender;
    if (!await pivotConfirm(_t(`Remove "{label}" ({season}) and all its players? This can't be undone.`, { label: `${team}${category ? " (" + category + ")" : ""}${gender ? " " + _t(gender) : ""}`, season }))) return;
    const { error } = await filterByGender(filterByCategory(
      supabaseClient.from("players").delete().eq("organization_id", currentOrgId).eq("season", season).eq("team", team),
      category
    ), gender);
    if (error) { showMessage(error.message, "error"); return; }
    await filterByGender(filterByCategory(
      supabaseClient.from("teams").delete().eq("organization_id", currentOrgId).eq("season", season).eq("team", team),
      category
    ), gender);

    const { data: stillExists } = await supabaseClient.from("players").select("id").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    const { data: stillExistsTeams } = await supabaseClient.from("teams").select("season").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    if ((!stillExists || stillExists.length === 0) && (!stillExistsTeams || stillExistsTeams.length === 0)) {
      try { await resetTeamLogoToBall(supabaseClient, currentOrgId, team); } catch (e) { /* no bloquea el borrado del equipo */ }
    }

    if (season === currentSeason && team === currentTeam && (category || "") === (currentTeamCategory || "")) {
      currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = "";
      els.formArea.style.display = "none";
      els.currentSelection.textContent = "Pick a season/team above.";
      els.playerSelect.innerHTML = '<option value="">Pick a season/team first</option>';
    }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
  }

  async function selectSeasonTeam(season, team) {
    currentSeason = season;
    currentTeam = team;
    els.currentSelection.textContent = `${team} — ${season}`;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada si el storage está lleno/bloqueado */ }
    els.formArea.style.display = "none";
    await loadTree();
    await loadPlayersIntoSelect();
  }

  // ============================================================================
  // 5. CLUB AND PLAYER LIST
  // Finds the club and fills the list of players.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Club + logo
  // ---------------------------------------------------------------------
  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller").eq("id", userData.user.id).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    // Dani, 2026-09-30 ("de nuevo salen los pinches carnales" / "aparecen en
    // otros clubes"): faltaba .eq("user_id", ...) aquí -- la policy de
    // SELECT de `memberships` deja ver TODAS las filas de la tabla a un
    // platform controller (para poder gestionar cuentas/clubes desde Admin
    // general), no solo las suyas. Sin este filtro, cualquier persona con
    // ese permiso (Dani) recibía aquí la fila de CUALQUIER club del
    // plataforma entero, y este selector de club las trataba todas como
    // "mis clubes" -- podía acabar viendo/seleccionando un club ajeno sin
    // ser miembro de verdad. Mismo filtro que ya tenían attendance.html,
    // match.html, play_design.html y roster.html -- aquí faltaba.
    const { data, error } = await supabaseClient
      .from("memberships").select("organization_id, role, status, organizations(name, is_active)").eq("status", "active").eq("user_id", userData.user.id);
    if ((error || !data || data.length === 0) && !isPlatformController) {
      showMessage("You're not an active member of any club yet.", "error");
      return null;
    }
    const chosen = await pivotResolveActiveOrg(data, { isPlatformController, supabaseClient });
    if (!chosen) { showMessage("You're not an active member of any club yet.", "error"); await pivotRenderOrgSwitcher("org-switcher", data, null, { isPlatformController, supabaseClient }); return null; }
    await pivotRenderOrgSwitcher("org-switcher", data, chosen.organization_id, { isPlatformController, supabaseClient });
    currentOrgId = chosen.organization_id;
    myRole = chosen.role;
    if (!isPlatformController) pivotUpdateSidebarUser(null, myRole === "admin" ? "Club admin" : "Coach");
    els.orgName.textContent = (chosen.organizations && chosen.organizations.name) || "";
    els.orgLogo.onload = () => { els.orgLogo.style.display = "inline-block"; };
    els.orgLogo.onerror = () => { els.orgLogo.style.display = "none"; };
    els.orgLogo.src = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png?t=${Date.now()}`;
    return currentOrgId;
  }

  async function loadPlayersIntoSelect() {
    await loadPlayersIntoSelectCore();
    // Si se está en la pestaña Comparar, el cambio de equipo la vuelve a cargar con los jugadores nuevos.
    if (assessTab === "cmp" && currentSeason && currentTeam && teamPlayers.length) await cmpOpen(undefined, true);
  }
  async function loadPlayersIntoSelectCore() {
    els.playerSelect.innerHTML = "";
    bulkClose();
    cmpClose();
    if (!currentSeason || !currentTeam) {
      els.playerSelect.innerHTML = '<option value="">Pick a season/team first</option>';
      teamPlayers = [];
      const playersChip = document.getElementById("tsc-chip-players");
      if (playersChip) playersChip.textContent = "0";
      return;
    }
    // Dani, test funcional ronda 30 (hallazgo BAJO): esto filtraba
    // `active = true`, así que un jugador marcado inactivo en Roster
    // desaparecía también de aquí -- sus evaluaciones seguían en la
    // base, pero no había forma de verlas desde la UI sin reactivarlo
    // primero. Se sigue contando solo a los activos en el chip de
    // "Players" (ese número describe el roster actual del equipo), pero
    // el desplegable ahora también ofrece a los inactivos, al final de
    // la lista y marcados como tales, para poder revisar su historial
    // sin tener que reactivarlos.
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("id, first_name, last_name, active")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    teamPlayers = data || [];
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = teamPlayers.filter((p) => p.active).length;
    if (error || !data || data.length === 0) {
      els.playerSelect.innerHTML = '<option value="">No players in this team yet — add some in Roster</option>';
      return;
    }
    const active = data.filter((p) => p.active);
    const inactive = data.filter((p) => !p.active);
    active.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.first_name} ${p.last_name}`;
      els.playerSelect.appendChild(opt);
    });
    if (inactive.length > 0) {
      const group = document.createElement("optgroup");
      group.label = _t("Inactive");
      inactive.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = `${p.first_name} ${p.last_name} ${_t("(inactive)")}`;
        group.appendChild(opt);
      });
      els.playerSelect.appendChild(group);
    }
    loadHistory();
    loadTracking();
  }

  // ============================================================================
  // 6. EXAMPLE TEAMS
  // Adds or removes demo teams with sample assessments.
  // ============================================================================

  // ---------------------------------------------------------------------
  // EXAMPLE_TEAMS/makeExampleRatings/DEFAULT_PATTERN vienen de
  // example-data.js (mismos Bulls/Celtics que el resto de páginas).
  // ---------------------------------------------------------------------

  async function loadExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) { showMessage("Join or create a club first.", "error"); return; }
    if (!await pivotConfirm(_t("Load {team} ({season}) with a sample assessment for each player?", { team: ex.team, season: ex.season }))) return;
    try {
      await supabaseClient.from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      const rows = ex.players.map((p) => ({ ...p, organization_id: currentOrgId, season: ex.season, team: ex.team }));
      const { data: inserted, error } = await supabaseClient.from("players").insert(rows).select("id, last_name");
      if (error) throw error;

      const assessmentRows = (inserted || []).map((p) => {
        const [center, spread] = ex.patterns[p.last_name] || DEFAULT_PATTERN;
        return {
          organization_id: currentOrgId, player_id: p.id, date: ex.date,
          ratings: makeExampleRatings(center, spread),
          positive_points: "Example assessment, for demo purposes.",
        };
      });
      const { error: aErr } = await supabaseClient.from("player_assessments").insert(assessmentRows);
      if (aErr) throw aErr;

      currentTeamCategory = ""; currentTeamGender = "";
      await selectSeasonTeam(ex.season, ex.team);
      showMessage(_t("{n} example players and assessments loaded.", { n: ex.players.length }), "success");
    } catch (err) {
      showMessage(err.message || "Couldn't load the example data.", "error");
    }
  }

  async function removeExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) return;
    if (!await pivotConfirm(_t("Remove {team} ({season}) and all its data? Can't be undone.", { team: ex.team, season: ex.season }))) return;
    const { error } = await supabaseClient.from("players").delete()
      .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
    if (error) { showMessage(error.message, "error"); return; }
    if (currentSeason === ex.season && currentTeam === ex.team) {
      currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = "";
      els.currentSelection.textContent = "Pick a season/team above.";
      els.playerSelect.innerHTML = '<option value="">Pick a season/team first</option>';
    }
    showMessage(_t("{team} removed.", { team: ex.team }), "success");
    await loadTree();
  }

  renderExampleDataCard("example-data-card", { onLoad: loadExampleTeam, onRemove: removeExampleTeam });

  // ============================================================================
  // 7. ASSESSMENT FORM
  // Draws the 1-5 scores, the average per sector and the bar chart, and hides the advanced criteria
  // on request.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Formulaire des critères
  // ---------------------------------------------------------------------
  function buildForm() {
    els.sectorsContainer.innerHTML = "";
    SECTOR_ORDER.forEach((sectKey) => {
      const sect = CRITERIA[sectKey];
      const card = document.createElement("div");
      card.className = "sector-card";
      card.innerHTML = `<h3>${sect.label}</h3><div class="avg" id="avg-${sectKey}">Average: —</div>`;
      Object.keys(sect.groups).forEach((grpKey) => {
        const grp = sect.groups[grpKey];
        if (grp.label) {
          const gt = document.createElement("div");
          gt.className = "group-title";
          gt.textContent = grp.label;
          card.appendChild(gt);
        }
        grp.items.forEach((item, i) => {
          const row = document.createElement("div");
          row.className = "criterion-row" + (item.basic ? "" : " advanced");
          row.innerHTML = `
            <span>${item.text}</span>
            <select data-sector="${sectKey}" data-group="${grpKey}" data-index="${i}">
              <option value="">—</option>
              <option value="1">1</option><option value="2">2</option>
              <option value="3">3</option><option value="4">4</option><option value="5">5</option>
            </select>
          `;
          const select = row.querySelector("select");
          select.addEventListener("change", () => {
            const v = select.value ? parseInt(select.value, 10) : null;
            currentRatings[sectKey][grpKey][i] = v;
            updateAverages();
          });
          card.appendChild(row);
        });
      });
      els.sectorsContainer.appendChild(card);
    });
  }
  function buildChart() {
    const container = document.getElementById("chart-container");
    container.innerHTML = "";
    SECTOR_ORDER.forEach((sectKey) => {
      const col = document.createElement("div");
      col.style.cssText = "flex:1; display:flex; flex-direction:column; align-items:center; gap:6px;";
      const valueLabel = document.createElement("div");
      valueLabel.id = `chart-value-${sectKey}`;
      valueLabel.style.cssText = "font-size:12px; font-weight:700; color:var(--accent-deep);";
      valueLabel.textContent = "—";
      const bar = document.createElement("div");
      bar.id = `chart-bar-${sectKey}`;
      bar.style.cssText = "width:36px; height:0px; background:var(--accent); border-radius:4px 4px 0 0; transition:height 0.15s;";
      const barTrack = document.createElement("div");
      barTrack.style.cssText = "flex:1; display:flex; align-items:flex-end;";
      barTrack.appendChild(bar);
      const label = document.createElement("div");
      label.style.cssText = "font-size:11px; color:var(--muted); text-align:center;";
      label.textContent = CRITERIA[sectKey].label;
      col.appendChild(valueLabel);
      col.appendChild(barTrack);
      col.appendChild(label);
      container.appendChild(col);
    });
  }

  function updateAverages() {
    SECTOR_ORDER.forEach((sectKey) => {
      const avg = sectorAverage(currentRatings, sectKey);
      const el = document.getElementById(`avg-${sectKey}`);
      if (el) el.textContent = avg !== null ? _t("Average: {avg} / 5", { avg: avg.toFixed(1) }) : _t("Average: —");
      const bar = document.getElementById(`chart-bar-${sectKey}`);
      const valueLabel = document.getElementById(`chart-value-${sectKey}`);
      if (bar) bar.style.height = `${((avg || 0) / 5) * 80}px`;
      if (valueLabel) valueLabel.textContent = avg !== null ? avg.toFixed(1) : "—";
    });
  }
  function fillFormFromRatings() {
    document.querySelectorAll("#sectors-container select").forEach((select) => {
      const sectKey = select.dataset.sector, grpKey = select.dataset.group, i = parseInt(select.dataset.index, 10);
      const v = currentRatings[sectKey][grpKey][i];
      select.value = v === null || v === undefined ? "" : String(v);
    });
    updateAverages();
  }
  function applyAdvancedVisibility() {
    const show = els.advancedToggle.checked;
    document.querySelectorAll(".criterion-row.advanced").forEach((row) => row.classList.toggle("show", show));
  }
  els.advancedToggle.addEventListener("change", applyAdvancedVisibility);

  // ============================================================================
  // 8. RADAR AND HISTORY
  // Radar of the latest assessment against the previous one, and the list of past assessments.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Historique / sauvegarde
  // ---------------------------------------------------------------------
  // Radar (gráfico de araña): media por sector de la última evaluación frente a la anterior.
  // Escala 1-5 (la misma que el gráfico de barras del PDF). SVG a mano, sin librería.
  function buildRadar(latest, previous) {
    const vals = (row) => row ? SECTOR_ORDER.map((s) => sectorAverage(row.ratings || {}, s)) : null;
    const a = vals(latest);
    if (!a || a.every((v) => v === null)) return null;
    const b = vals(previous);
    const N = SECTOR_ORDER.length, cx = 120, cy = 115, R = 78, MAX = 5;
    const pt = (i, v) => {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / N;
      const r = (Math.max(0, Math.min(MAX, v)) / MAX) * R;
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    };
    const poly = (arr) => arr.map((v, i) => pt(i, v || 0).map((n) => n.toFixed(1)).join(",")).join(" ");
    let svg = `<svg viewBox="-40 0 320 230" role="img" aria-label="${escapeHtml(_t("Sector averages"))}">`;
    for (let lvl = 1; lvl <= MAX; lvl++) {
      svg += `<polygon points="${poly(new Array(N).fill(lvl))}" fill="none" stroke="#e5e5e5" stroke-width="1"/>`;
    }
    for (let i = 0; i < N; i++) {
      const [x, y] = pt(i, MAX);
      svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e5e5e5" stroke-width="1"/>`;
    }
    if (b && !b.every((v) => v === null)) {
      svg += `<polygon points="${poly(b)}" fill="none" stroke="#3d3a5c" stroke-width="2" stroke-dasharray="5 3" stroke-linejoin="round"/>`;
    }
    svg += `<polygon points="${poly(a)}" fill="rgba(236,103,24,0.22)" stroke="#ec6718" stroke-width="2" stroke-linejoin="round"/>`;
    a.forEach((v, i) => {
      if (v === null) return;
      const [x, y] = pt(i, v);
      svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#ec6718" stroke="#fff" stroke-width="1.5"><title>${escapeHtml(_t(CRITERIA[SECTOR_ORDER[i]].label))}: ${v.toFixed(1)}</title></circle>`;
    });
    SECTOR_ORDER.forEach((s, i) => {
      const [x, y] = pt(i, MAX + 1.0);
      const anchor = Math.abs(x - cx) < 4 ? "middle" : (x > cx ? "start" : "end");
      const dy = i === 0 ? -2 : (i === 2 ? 10 : 4);
      svg += `<text x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" font-size="10.5" fill="#1a1a1a">${escapeHtml(_t(CRITERIA[s].label))}</text>`;
    });
    svg += `</svg>`;
    const wrap = document.createElement("div");
    wrap.className = "radar-wrap";
    let legend = `<div class="radar-legend"><div class="lg"><span class="sw"></span><span>${_t("Latest")}: ${escapeHtml(latest.date)}</span></div>`;
    if (b && previous) legend += `<div class="lg"><span class="sw prev"></span><span>${_t("Previous")}: ${escapeHtml(previous.date)}</span></div>`;
    else legend += `<div class="delta">${_t("Only one assessment so far — the comparison will show up after the next one.")}</div>`;
    if (b && previous) {
      const rows = SECTOR_ORDER.map((s, i) => {
        if (a[i] === null || b[i] === null) return "";
        const d = a[i] - b[i];
        const sign = d > 0.049 ? "▲ +" : (d < -0.049 ? "▼ " : "= ");
        return `<div class="delta">${escapeHtml(_t(CRITERIA[s].label))}: ${sign}${d.toFixed(1)}</div>`;
      }).join("");
      legend += rows;
    }
    legend += `</div>`;
    wrap.innerHTML = svg + legend;
    return wrap;
  }

  async function loadHistory() {
    const playerId = els.playerSelect.value;
    const mySeq = (loadHistory._seq = (loadHistory._seq || 0) + 1);
    if (!playerId) { historyRows = []; els.historyCard.innerHTML = ""; els.historyCard.appendChild(els.historyEmpty); return; }
    const { data, error } = await supabaseClient
      .from("player_assessments").select("id, date, location, ratings, visibility")
      .eq("player_id", playerId).order("date", { ascending: false });
    if (mySeq !== loadHistory._seq) return; // otra carga más reciente ya está en marcha
    historyRows = (error || !data) ? [] : data.map((r) => ({ id: r.id, date: r.date }));
    updateAssessMode();
    els.historyCard.innerHTML = "";
    if (error || !data || data.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No assessments yet for this player.";
      els.historyCard.appendChild(empty);
      return;
    }
    data.sort((x, y) => String(y.date).localeCompare(String(x.date)));
    const radar = buildRadar(data[0], data[1] || null);
    if (radar) els.historyCard.appendChild(radar);
    data.forEach((row) => {
      const sectorAvgs = SECTOR_ORDER.map((s) => sectorAverage(row.ratings, s)).filter((v) => v !== null);
      const tot = sectorAvgs.length ? sectorAvgs.reduce((a, b) => a + b, 0).toFixed(1) : "—";
      const div = document.createElement("div");
      div.className = "history-row";
      div.innerHTML = `<span>${VISIBILITY_ICONS[row.visibility || "team"] || ""} ${row.date}${row.location ? " — " + escapeHtml(row.location) : ""}</span><span class="tot">TOT ${tot}<span class="edit-hint">✎ ${escapeHtml(_t("Edit"))}</span></span>`;
      div.addEventListener("click", () => openExisting(row.id));
      els.historyCard.appendChild(div);
    });
  }

  // ============================================================================
  // 9. WHICH ASSESSMENT IS BEING EDITED
  // Says whether the user is writing a new one or changing an existing one; remembers language and
  // sharing level.
  // ============================================================================

  // Aviso de modo + evaluación ya existente en esa fecha (Dani, 2026-12-02).
  function updateAssessMode() {
    const mode = document.getElementById("assess-mode"), dup = document.getElementById("assess-dup");
    if (!mode || !dup) return;
    mode.textContent = editingId ? _t("Editing the assessment of {date}", { date: els.date.value }) : _t("New assessment");
    dup.style.display = "none"; dup.innerHTML = "";
    const hit = !editingId && els.date.value ? historyRows.find((r) => r.date === els.date.value) : null;
    if (!hit) return;
    const msg = document.createElement("span"); msg.textContent = _t("This player already has an assessment on this date.");
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn btn-secondary"; btn.id = "assess-open-dup"; btn.textContent = _t("Open it to edit");
    btn.addEventListener("click", () => openExisting(hit.id));
    dup.appendChild(msg); dup.appendChild(btn); dup.style.display = "flex";
  }
  els.date.addEventListener("change", updateAssessMode);

  // Dani, 2026-12-02: "que la evaluación guarde el idioma" -> el idioma de la evaluación se recuerda (por club):
  // una evaluación nueva sale con el último idioma elegido o usado al guardar (antes siempre volvía a «en»).
  const assessLangKey = () => `pivot_assess_last_lang_${currentOrgId || ""}`;
  function lastAssessLang() {
    try { const v = localStorage.getItem(assessLangKey()); if (v && Array.from(els.language.options).some((o) => o.value === v)) return v; } catch (e) {}
    return "en";
  }
  // Paquete F: «¿Quién lo ve?» se acuerda de lo último que elegiste, como el idioma. Solo se recuerda 🔒 Solo yo o 👥 Todo el club:
  // una opción más amplia (asociación) nunca se vuelve el valor por defecto sola, porque son datos de menores.
  const assessVisKey = () => `pivot_assess_last_vis_${currentOrgId || ""}`;
  function lastAssessVis() { try { const v = localStorage.getItem(assessVisKey()); if (v === "private" || v === "team") return v; } catch (e) {} return "team"; }
  els.visibility.addEventListener("change", () => { try { if (els.visibility.value === "private" || els.visibility.value === "team") localStorage.setItem(assessVisKey(), els.visibility.value); else localStorage.removeItem(assessVisKey()); } catch (e) {} });
  function rememberAssessLang() { try { localStorage.setItem(assessLangKey(), els.language.value); } catch (e) {} }
  els.language.addEventListener("change", rememberAssessLang);

  // ============================================================================
  // 10. TABS, NEW AND EXISTING ASSESSMENT
  // Switches between assessment, tracking and comparison, and opens the form.
  // ============================================================================

  // ---- Pestañas de Evaluación (informe director técnico, paquete B): Assessments · Tracking · Compare ----
  let assessTab = "eval";
  function setAssessTab(tab) {
    if (tab !== "track" && tab !== "cmp") tab = "eval";
    const prev = assessTab; assessTab = tab;
    document.querySelectorAll("[data-apanel]").forEach((p) => p.classList.toggle("stab-off", p.dataset.apanel !== tab));
    document.querySelectorAll("#assess-tabs .stab").forEach((b) => { const on = b.dataset.atab === tab; b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
    try { sessionStorage.setItem("pivot-assess-tab", tab); } catch (e) { /* sin almacenamiento no pasa nada */ }
    if (prev === "cmp" && tab !== "cmp") cmpClose();
    if (tab === "cmp" && prev !== "cmp" && currentSeason && currentTeam && teamPlayers.length) cmpOpen(undefined, true);
  }
  document.getElementById("assess-tabs").addEventListener("click", (e) => { const b = e.target.closest(".stab"); if (b) setAssessTab(b.dataset.atab); });

  function openNew() {
    if (!els.playerSelect.value) { showMessage("Pick a player first.", "error"); return; }
    editingId = null;
    currentRatings = emptyRatings();
    els.date.value = pivotToday();
    els.location.value = "";
    els.visibility.value = lastAssessVis();
    els.language.value = lastAssessLang();
    els.heightPlayer.value = ""; els.heightFather.value = ""; els.heightMother.value = "";
    els.positivePoints.value = ""; els.negativePoints.value = ""; els.toImprove.value = "";
    document.getElementById("ai-response-input").value = "";
    document.getElementById("ai-section").style.display = "none";
    document.getElementById("ai-toggle-link").textContent = "▸ Fill in with AI";
    els.deleteBtn.style.display = "none";
    els.formArea.style.display = "block";
    fillFormFromRatings();
    applyAdvancedVisibility();
    updateAssessMode();
  }

  async function openExisting(id) {
    const { data, error } = await supabaseClient.from("player_assessments").select("*").eq("id", id).single();
    if (error) { showMessage(error.message, "error"); return; }
    editingId = id;
    currentRatings = data.ratings;
    els.date.value = data.date;
    els.location.value = data.location || "";
    els.visibility.value = data.visibility || "team";
    els.language.value = data.language || "en";
    els.heightPlayer.value = data.height_player || "";
    els.heightFather.value = data.height_father || "";
    els.heightMother.value = data.height_mother || "";
    els.positivePoints.value = data.positive_points || "";
    els.negativePoints.value = data.negative_points || "";
    els.toImprove.value = data.to_improve || "";
    els.deleteBtn.style.display = canDelete() ? "inline-block" : "none";
    els.formArea.style.display = "block";
    fillFormFromRatings();
    applyAdvancedVisibility();
    updateAssessMode();
    els.formArea.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ============================================================================
  // 11. EXPORT TO EXCEL AND PDF
  // The player's history in Excel, or the assessment on screen in PDF, even before it is saved.
  // ============================================================================

  // -----------------------------------------------------------------------
  // PDF vectoriel de l'évaluation en cours à l'écran (même si elle n'est
  // pas encore sauvegardée) -- texte et graphique dessinés directement,
  // avec le même graphique en barres par secteur que sur l'app de bureau.
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // Export Excel de tout l'historique du joueur sélectionné -- une ligne
  // par évaluation, avec les moyennes par secteur et le TOT.
  // -----------------------------------------------------------------------
  async function exportHistoryToExcel() {
    const playerId = els.playerSelect.value;
    if (!playerId) { showMessage("Pick a player first.", "error"); return; }
    const playerName = els.playerSelect.options[els.playerSelect.selectedIndex].textContent;

    const { data, error } = await supabaseClient
      .from("player_assessments").select("*").eq("player_id", playerId).order("date");
    if (error) { showMessage(error.message, "error"); return; }
    if (!data || data.length === 0) { showMessage("No assessments yet for this player.", "error"); return; }

    const rows = data.map((row) => {
      const out = { [_t("date||assessment export column")]: row.date, [_t("location||assessment export column")]: row.location || "" };
      SECTOR_ORDER.forEach((s) => {
        const avg = sectorAverage(row.ratings, s);
        out[_t(CRITERIA[s].label)] = avg !== null ? Number(avg.toFixed(2)) : "";
      });
      const sectorAvgs = SECTOR_ORDER.map((s) => sectorAverage(row.ratings, s)).filter((v) => v !== null);
      out[_t("TOT||assessment export column")] = sectorAvgs.length ? Number(sectorAvgs.reduce((a, b) => a + b, 0).toFixed(2)) : "";
      out[_t("Positive points")] = row.positive_points || "";
      out[_t("Points to watch")] = row.negative_points || "";
      out[_t("To improve||assessment export column")] = row.to_improve || "";
      return out;
    });

    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Assessments||sheet name"));
    XLSX.writeFile(wb, `${playerName.replace(/\s+/g, "_")}_${_t("assessments||file name word")}.xlsx`);
  }

  async function loadLogoDataUrl(orgId) {
    try {
      const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/public/logos/${orgId}/logo.png`);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const rawDataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (!rawDataUrl) return null;
      // El archivo se llama "logo.png" pero Settings lo sube en formato
      // WEBP de verdad (más ligero) -- el <img> del navegador no tiene
      // problema porque mira el Content-Type real, no la extensión, pero
      // jsPDF no sabe leer WEBP y el logo salía como una mancha negra en
      // el PDF. Aquí se deja que el propio navegador decodifique la
      // imagen (sí entiende WEBP) y se vuelve a codificar como PNG de
      // verdad antes de dársela a jsPDF.
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            canvas.getContext("2d").drawImage(img, 0, 0);
            resolve(window.pivotTrimLogo ? window.pivotTrimLogo(canvas) : canvas.toDataURL("image/png"));
          } catch (e2) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = rawDataUrl;
      });
    } catch (e) { return null; }
  }

  async function generatePdf() {
    const playerName = els.playerSelect.options[els.playerSelect.selectedIndex]
      ? els.playerSelect.options[els.playerSelect.selectedIndex].textContent
      : _t("Player||PDF fallback name");
    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const accent = PivotPdf.COLORS.accent;
    const ink = PivotPdf.COLORS.ink;
    const muted = PivotPdf.COLORS.muted;
    const pageW = 842, pageH = 595;
    const marginX = 36;

    let subLine = `${els.date.value || ""}${els.location.value ? " — " + els.location.value : ""}`;
    if (els.heightPlayer.value || els.heightFather.value || els.heightMother.value) {
      subLine += "   ·   " + _t("Height: {player} cm (father {father}, mother {mother})", { player: els.heightPlayer.value || "—", father: els.heightFather.value || "—", mother: els.heightMother.value || "—" });
    }
    const clubName = els.orgName.textContent || "PlayPivot";
    const subtitleText = `${_t("Player assessment")} — ${playerName}`;
    // Fuente con alfabeto completo SOLO si algún texto (nombre, notas…) lleva letras que Helvetica no tiene.
    const allTexts = [clubName, subtitleText, subLine, els.positivePoints.value, els.negativePoints.value, els.toImprove.value];
    Object.keys(CRITERIA).forEach((k) => { allTexts.push(_t(CRITERIA[k].label)); Object.keys(CRITERIA[k].groups).forEach((g) => { allTexts.push(_t(CRITERIA[k].groups[g].label || "")); CRITERIA[k].groups[g].items.forEach((it) => allTexts.push(_t(it.text))); }); });
    await PivotPdf.prepare(doc, allTexts);

    let y = PivotPdf.header(doc, { club: clubName, subtitle: subtitleText, logo: logoDataUrl, pageW, marginX });
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted);
    doc.text(subLine, marginX, y - 6);
    const criteriaTop = y + 14;

    // -- critères par secteur/groupe, sur deux colonnes équilibrées --
    const colW = (pageW - marginX * 2 - 30) / 2;
    const leftSectors = ["technique", "personnalite"];
    const rightSectors = ["intelligence", "comportement"];

    function drawColumn(sectorKeys, colX) {
      let cy = criteriaTop;
      sectorKeys.forEach((sectKey) => {
        const sect = CRITERIA[sectKey];
        const avg = sectorAverage(currentRatings, sectKey);
        doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...ink);
        doc.text(_t(sect.label), colX, cy);
        doc.setTextColor(...accent);
        doc.text(avg !== null ? avg.toFixed(1) : "—", colX + colW - 20, cy);
        cy += 12;
        Object.keys(sect.groups).forEach((grpKey) => {
          const grp = sect.groups[grpKey];
          if (grp.label) {
            doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...muted);
            doc.text(_t(grp.label).toUpperCase(), colX, cy);
            cy += 9;
          }
          grp.items.forEach((item, i) => {
            const val = currentRatings[sectKey][grpKey][i];
            if (!els.advancedToggle.checked && !item.basic) return; // n'affiche pas les avancés si la case n'est pas cochée
            doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); doc.setTextColor(...ink);
            const lines = doc.splitTextToSize(_t(item.text), colW - 26);
            doc.text(lines, colX, cy);
            doc.setTextColor(...accent); doc.setFont("helvetica", "bold");
            doc.text(val !== null && val !== undefined ? String(val) : "—", colX + colW - 14, cy);
            cy += lines.length * 8.5 + 2.5;
          });
        });
        cy += 6;
      });
      return cy;
    }
    drawColumn(leftSectors, marginX);
    drawColumn(rightSectors, marginX + colW + 30);
    doc.setDrawColor(230, 230, 230); doc.setLineWidth(0.5);
    doc.line(marginX + colW + 15, criteriaTop - 8, marginX + colW + 15, pageH - 130);

    // -- graphique en barres par secteur, en bas de page --
    const chartTop = pageH - 118, chartHeight = 60, chartLeft = marginX, chartWidth = pageW - marginX * 2 - 260;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...ink);
    doc.text(_t("Sector averages"), marginX, chartTop - 10);
    const barGap = 16, barWidth = (chartWidth - barGap * (SECTOR_ORDER.length - 1)) / SECTOR_ORDER.length;
    SECTOR_ORDER.forEach((sectKey, i) => {
      const avg = sectorAverage(currentRatings, sectKey) || 0;
      const bx = chartLeft + i * (barWidth + barGap);
      const barH = (avg / 5) * chartHeight;
      doc.setFillColor(...accent);
      doc.rect(bx, chartTop + chartHeight - barH, barWidth, barH, "F");
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...ink);
      doc.text(_t(CRITERIA[sectKey].label), bx, chartTop + chartHeight + 11, { maxWidth: barWidth });
      doc.setTextColor(...accent); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
      doc.text(avg ? avg.toFixed(1) : "—", bx, chartTop + chartHeight - barH - 3);
      doc.setFont("helvetica", "normal");
    });

    // -- remarques, à côté du graphique --
    let cy2 = chartTop - 10;
    const notesX = chartLeft + chartWidth + 20;
    [[_t("Positive||PDF notes label"), els.positivePoints.value], [_t("To watch||PDF notes label"), els.negativePoints.value], [_t("Next||PDF notes label"), els.toImprove.value]]
      .forEach(([label, text]) => {
        if (!text) return;
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...muted);
        doc.text(label.toUpperCase(), notesX, cy2);
        cy2 += 9;
        doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); doc.setTextColor(...ink);
        const lines = doc.splitTextToSize(text, 190).slice(0, 3);
        doc.text(lines, notesX, cy2);
        cy2 += lines.length * 9 + 6;
      });

    PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) });

    doc.save(`${playerName.replace(/\s+/g, "_")}_${els.date.value || _t("assessment||file name word")}.pdf`);
  }

  // ============================================================================
  // 12. SAVE AND DELETE
  // The Save button is locked while saving, so a double click cannot save twice.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4): dos clics rápidos
  // en "Save" disparaban dos guardados antes de que el primero
  // terminara -- como `editingId` solo pasa a valer algo DESPUÉS del
  // `await` (y encima nunca se rellena tras un insert exitoso), ambos
  // clics veían `editingId` vacío y ambos insertaban, duplicando la
  // evaluación. Se deshabilita el botón de forma síncrona mientras se
  // guarda, igual que "Edit team" más arriba en este archivo.
  async function saveAssessment() {
    if (els.saveBtn.disabled) return;
    clearMessage();
    const playerId = els.playerSelect.value;
    if (!playerId) { showMessage("Pick a player first.", "error"); return; }
    const payload = {
      organization_id: currentOrgId, player_id: playerId,
      date: els.date.value, location: els.location.value.trim() || null,
      visibility: els.visibility.value,
      language: els.language.value,
      height_player: els.heightPlayer.value.trim() || null,
      height_father: els.heightFather.value.trim() || null,
      height_mother: els.heightMother.value.trim() || null,
      ratings: currentRatings,
      positive_points: els.positivePoints.value.trim() || null,
      negative_points: els.negativePoints.value.trim() || null,
      to_improve: els.toImprove.value.trim() || null,
    };
    rememberAssessLang();
    // Dani, 2026-12-02: si ya hay una evaluación de este jugador en esa fecha, lo normal es modificarla, no crear otra.
    if (!editingId && historyRows.some((r) => r.date === payload.date)
        && !await pivotConfirm(_t("This player already has an assessment on {date}. Save this one as an additional assessment anyway? (Cancel = go back; you can open the existing one from Past assessments to edit it.)", { date: payload.date }))) return;
    const originalLabel = els.saveBtn.textContent;
    els.saveBtn.disabled = true; els.saveBtn.textContent = "Saving…";
    try {
      let error;
      if (editingId) ({ error } = await supabaseClient.from("player_assessments").update(payload).eq("id", editingId));
      else ({ error } = await supabaseClient.from("player_assessments").insert(payload));
      if (error) throw error;
      els.formArea.style.display = "none";
      await loadHistory();
      showMessage("Assessment saved.", "success");
    } catch (err) {
      showMessage(err.message || "Couldn't save that assessment.", "error");
    } finally {
      els.saveBtn.disabled = false; els.saveBtn.textContent = originalLabel;
    }
  }

  async function deleteAssessment() {
    if (!editingId || !await pivotConfirm("Delete this assessment?")) return;
    const { error } = await supabaseClient.from("player_assessments").delete().eq("id", editingId);
    if (error) { showMessage(error.message, "error"); return; }
    els.formArea.style.display = "none";
    await loadHistory();
  }

  // ============================================================================
  // 13. TRACKING: FREE MEASUREMENTS
  // Things the coach defines, such as "Sprint 20 m". Groups them and draws a small line per
  // criterion.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Seguimiento (tracking) -- nuevo a petición de Dani: distinto de la
  // evaluación de arriba (criterios fijos, nota 1-5). Aquí el criterio lo
  // define el propio entrenador (texto libre) junto con su unidad ("no una
  // nota, un valor que hay que decidir antes: tiempo, canastas, nota, peso,
  // distancia etc."), y cada fecha nueva añade una medición (resultado
  // numérico + nota opcional) a ese mismo criterio -- así se ve la evolución.
  // Tabla nueva: player_tracking_entries (ver database/step74_player_tracking.sql).
  // -----------------------------------------------------------------------
  async function loadTracking() {
    const playerId = els.playerSelect.value;
    const groupsEl = document.getElementById("tracking-groups");
    const emptyEl = document.getElementById("tracking-empty");
    const addBtn = document.getElementById("add-tracking-btn");
    groupsEl.innerHTML = "";
    document.getElementById("tracking-form").style.display = "none";
    if (!playerId) {
      emptyEl.style.display = "block";
      emptyEl.textContent = "Pick a player above to see or add their tracking.";
      addBtn.style.display = "none";
      trackingEntries = [];
      return;
    }
    addBtn.style.display = "inline-block";
    const { data, error } = await supabaseClient
      .from("player_tracking_entries")
      .select("id, criterion, unit, date, result, evaluation")
      .eq("player_id", playerId)
      .order("date");
    if (error) {
      // La tabla puede no existir todavía si Dani no ha corrido step74 -- se
      // avisa igual que en otras rondas, sin romper el resto de la página.
      emptyEl.style.display = "block";
      emptyEl.textContent = "Couldn't load tracking — run database/step74_player_tracking.sql in Supabase first if you haven't yet.";
      trackingEntries = [];
      return;
    }
    trackingEntries = data || [];
    renderTrackingGroups();
  }

  function buildSparkline(values) {
    if (values.length < 2) return "";
    const w = 100, h = 30, pad = 3;
    const min = Math.min(...values), max = Math.max(...values);
    const range = max - min || 1;
    const pts = values.map((v, i) => {
      const x = pad + (i * (w - pad * 2)) / (values.length - 1);
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const lastXY = pts[pts.length - 1].split(",");
    return `<svg class="tracking-sparkline" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
      <polyline points="${pts.join(" ")}" fill="none" stroke="var(--accent-deep)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${lastXY[0]}" cy="${lastXY[1]}" r="2.6" fill="var(--accent)" />
    </svg>`;
  }

  function renderTrackingGroups() {
    const groupsEl = document.getElementById("tracking-groups");
    const emptyEl = document.getElementById("tracking-empty");
    groupsEl.innerHTML = "";
    if (trackingEntries.length === 0) {
      emptyEl.style.display = "block";
      emptyEl.textContent = "No measurements tracked yet for this player.";
      return;
    }
    emptyEl.style.display = "none";
    const groups = {};
    const order = [];
    trackingEntries.forEach((e) => {
      const key = `${e.criterion}__${e.unit || ""}`;
      if (!groups[key]) { groups[key] = { criterion: e.criterion, unit: e.unit, entries: [] }; order.push(key); }
      groups[key].entries.push(e);
    });
    order.forEach((key) => {
      const g = groups[key];
      g.entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      const last = g.entries[g.entries.length - 1];
      const prev = g.entries.length > 1 ? g.entries[g.entries.length - 2] : null;
      const delta = prev !== null ? last.result - prev.result : null;
      const deltaRounded = delta === null ? null : Math.round(delta * 100) / 100;
      const deltaStr = deltaRounded === null ? "" : (deltaRounded > 0 ? "+" : "") + deltaRounded;
      const card = document.createElement("div");
      card.className = "tracking-group";
      const rowsHtml = g.entries.slice().reverse().map((e) => `
            <tr>
              <td>${escapeHtml(e.date)}</td>
              <td>${e.result}${g.unit ? " " + escapeHtml(g.unit) : ""}</td>
              <td>${e.evaluation ? escapeHtml(e.evaluation) : ""}</td>
              <td style="white-space:nowrap;"><button type="button" class="tracking-edit-btn" data-id="${e.id}" title="Edit this measurement">✎</button><button type="button" class="tracking-del-btn" data-id="${e.id}" title="Delete this measurement">✕</button></td>
            </tr>`).join("");
      card.innerHTML = `
        <div class="tracking-group-head">
          <div><strong>${escapeHtml(g.criterion)}</strong>${g.unit ? `<span class="tracking-unit">${escapeHtml(g.unit)}</span>` : ""}</div>
          <div class="tracking-group-right">
            ${buildSparkline(g.entries.map((e) => e.result))}
            <span class="tracking-last">${last.result}${g.unit ? " " + escapeHtml(g.unit) : ""}</span>
            ${delta !== null ? `<span class="tracking-delta">${escapeHtml(_t("{delta} vs previous", { delta: deltaStr }))}</span>` : ""}
          </div>
        </div>
        <table class="tracking-table">
          <thead><tr><th>Date</th><th>Result</th><th>Notes</th><th></th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
      groupsEl.appendChild(card);
    });
    groupsEl.querySelectorAll(".tracking-del-btn").forEach((btn) => {
      btn.addEventListener("click", () => deleteTrackingEntry(btn.dataset.id));
    });
    groupsEl.querySelectorAll(".tracking-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => editTrackingEntry(btn.dataset.id));
    });
  }

  // ============================================================================
  // 14. TRACKING: ADD, CHANGE AND DELETE
  // Adds one measurement or edits a line in place.
  // ============================================================================

  // Dani, 2026-12-02: "si hay una se pueda simplemente modificar". La fila de una medida se convierte en
  // campos editables (fecha, resultado, nota); criterio y unidad no cambian (son lo que agrupa la medida).
  function editTrackingEntry(id) {
    const e = trackingEntries.find((x) => String(x.id) === String(id));
    if (!e) return;
    const btn = Array.from(document.querySelectorAll("#tracking-groups .tracking-edit-btn")).find((b) => b.dataset.id === String(id));
    const tr = btn && btn.closest("tr");
    if (!tr) return;
    const mk = (tag, props) => Object.assign(document.createElement(tag), props || {});
    const dateIn = mk("input", { type: "date", value: e.date });
    const resIn = mk("input", { type: "number", value: String(e.result) }); resIn.step = "any";
    const noteIn = mk("input", { type: "text", value: e.evaluation || "" }); noteIn.maxLength = 300;
    const save = mk("button", { type: "button", className: "btn btn-primary", textContent: _t("Save") });
    const cancel = mk("button", { type: "button", className: "btn btn-secondary", textContent: _t("Cancel") });
    cancel.style.marginLeft = "4px";
    const td = (child, extra) => { const c = mk("td"); if (extra) c.style.cssText = extra; c.appendChild(child); return c; };
    tr.innerHTML = "";
    const unitSpan = mk("span", { textContent: e.unit ? " " + e.unit : "" });
    const resTd = td(resIn); if (e.unit) resTd.appendChild(unitSpan);
    const actTd = mk("td"); actTd.style.whiteSpace = "nowrap"; actTd.appendChild(save); actTd.appendChild(cancel);
    tr.appendChild(td(dateIn)); tr.appendChild(resTd); tr.appendChild(td(noteIn)); tr.appendChild(actTd);
    cancel.addEventListener("click", () => renderTrackingGroups());
    save.addEventListener("click", async () => {
      if (save.disabled) return;
      const date = dateIn.value;
      const result = parseFloat(resIn.value);
      if (!date) { showMessage("Pick a date.", "error"); return; }
      if (resIn.value === "" || Number.isNaN(result)) { showMessage("Result must be a number.", "error"); return; }
      const clash = trackingEntries.some((x) => String(x.id) !== String(id) && x.criterion === e.criterion && (x.unit || "") === (e.unit || "") && x.date === date);
      if (clash) { showMessage("This criterion already has a measurement on that date — edit that one instead.", "error"); return; }
      save.disabled = true;
      try {
        const { error } = await supabaseClient.from("player_tracking_entries").update({ date, result, evaluation: noteIn.value.trim() || null }).eq("id", id);
        if (error) throw error;
        await loadTracking();
        showMessage("Measurement updated.", "success");
      } catch (err) {
        showMessage(err.message || "Couldn't update that measurement.", "error");
        save.disabled = false;
      }
    });
    resIn.focus();
  }

  function updateTrackingCriterionList() {
    const list = document.getElementById("tracking-criterion-list");
    const names = Array.from(new Set(trackingEntries.map((e) => e.criterion)));
    list.innerHTML = names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
  }

  function openTrackingForm() {
    if (!els.playerSelect.value) { showMessage("Pick a player first.", "error"); return; }
    document.getElementById("tracking-criterion").value = "";
    document.getElementById("tracking-unit").value = "";
    document.getElementById("tracking-date").value = pivotToday();
    document.getElementById("tracking-result").value = "";
    document.getElementById("tracking-evaluation").value = "";
    updateTrackingCriterionList();
    document.getElementById("tracking-form").style.display = "block";
    setAssessTab("track");
    document.getElementById("tracking-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  document.getElementById("add-tracking-btn").addEventListener("click", openTrackingForm);
  document.getElementById("cancel-tracking-btn").addEventListener("click", () => {
    document.getElementById("tracking-form").style.display = "none";
  });
  document.getElementById("tracking-criterion").addEventListener("input", () => {
    const name = document.getElementById("tracking-criterion").value.trim();
    const unitField = document.getElementById("tracking-unit");
    if (unitField.value.trim()) return;
    const match = trackingEntries.find((e) => e.criterion === name);
    if (match) unitField.value = match.unit || "";
  });
  document.getElementById("save-tracking-btn").addEventListener("click", async () => {
    const playerId = els.playerSelect.value;
    if (!playerId) { showMessage("Pick a player first.", "error"); return; }
    const criterion = document.getElementById("tracking-criterion").value.trim();
    const unit = document.getElementById("tracking-unit").value.trim();
    const date = document.getElementById("tracking-date").value;
    const resultRaw = document.getElementById("tracking-result").value;
    const evaluation = document.getElementById("tracking-evaluation").value.trim();
    if (!criterion) { showMessage("Name the criterion you're tracking.", "error"); return; }
    if (!date) { showMessage("Pick a date.", "error"); return; }
    if (resultRaw === "") { showMessage("Enter a result.", "error"); return; }
    const result = parseFloat(resultRaw);
    if (Number.isNaN(result)) { showMessage("Result must be a number.", "error"); return; }
    try {
      const { error } = await supabaseClient.from("player_tracking_entries").insert({
        organization_id: currentOrgId, player_id: playerId,
        criterion, unit: unit || null, date, result, evaluation: evaluation || null,
      });
      if (error) throw error;
      document.getElementById("tracking-form").style.display = "none";
      await loadTracking();
      showMessage("Measurement saved.", "success");
    } catch (err) {
      showMessage(err.message || "Couldn't save that measurement.", "error");
    }
  });

  async function deleteTrackingEntry(id) {
    if (!await pivotConfirm("Delete this measurement?")) return;
    const { error } = await supabaseClient.from("player_tracking_entries").delete().eq("id", id);
    if (error) { showMessage(error.message, "error"); return; }
    await loadTracking();
  }

  // ============================================================================
  // 15. TRACKING FOR THE WHOLE TEAM: READING A TABLE
  // Understands a table pasted from Excel or written by an AI: headers, units and numbers.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Rellenar el Tracking de todo el equipo pegando una tabla (Dani,
  // 2026-11-30: "que en el módulo de evaluación se pudiera auto rellenar con
  // una tabla ... al menos cuando se añaden los suivi"). Se pega desde
  // Excel/Sheets (texto con tabuladores): primera fila = nombres de columna,
  // primera columna = jugador. De cada cabecera se saca criterio + unidad
  // ("Sin balón (s)" -> «Sin balón» / «s»; "Tiros /15" -> «Tiros» / «/15»).
  // Se muestra una vista previa editable (criterio, unidad, jugador asignado)
  // y SOLO al pulsar Guardar se inserta, todo de una vez, en
  // player_tracking_entries (la misma tabla del botón "+ Add measurement").
  // Reglas: celda vacía o "—" = sin medida (no es un 0); texto que no es un
  // número = se avisa y se salta, nunca se inventa; una medida que ya existe
  // (mismo jugador + criterio + unidad + fecha) se salta, no se duplica.
  // -----------------------------------------------------------------------
  const BULK_MAX_ROWS = 300, BULK_MAX_COLS = 40, BULK_MAX_ENTRIES = 1000;
  const BULK_NOTE_HEADERS = new Set(["note", "notes", "nota", "notas", "remarque", "remarques", "commentaire", "commentaires", "comentario", "comentarios", "comment", "comments", "observaciones"]);
  const BULK_PARTICLES = new Set(["de", "da", "di", "du", "del", "van", "von", "le", "la", "el", "dos", "das"]);
  let bulk = null;            // { cols:[{label,criterion,unit,include}], rows:[{name,playerId,cells:[{value}],note}], emptyRows }
  let bulkExisting = [];      // medidas ya guardadas en la fecha elegida (para no duplicar)
  let bulkExistingOk = false; // true si la consulta de esas medidas funcionó
  let bulkExistingToken = 0;
  let bulkCritCache = null;   // criterios que ya usa el equipo (para la plantilla y el prompt de IA)

  function bulkNorm(s) { return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

  // Texto delimitado (tabuladores o ;) con comillas, como lo copian Excel y Sheets.
  function bulkParseDelimited(text, delim) {
    const rows = []; let row = [], cell = "", inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false; }
        else cell += c;
      } else if (c === '"' && cell === "") inQuotes = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    row.push(cell); rows.push(row);
    return rows.map((r) => r.map((c) => c.replace(/ /g, " ").trim()));
  }

  // "Sin balón (s)" / "Sprint [s]" -> unidad entre paréntesis; "Tiros /15" -> unidad «/15».
  function bulkParseHeader(label) {
    const l = String(label || "").trim();
    let m = l.match(/^(.*?)\s*[(\[]\s*([^)\]]{1,20}?)\s*[)\]]\s*$/);
    let criterion = l, unit = "";
    if (m && m[1].trim()) { criterion = m[1].trim(); unit = m[2].trim(); }
    else {
      m = l.match(/^(.*?)\s*(\/\s*\d+(?:[.,]\d+)?)\s*$/);
      if (m && m[1].trim()) { criterion = m[1].trim(); unit = m[2].replace(/\s+/g, ""); }
    }
    return { criterion: criterion.slice(0, 80), unit: unit.slice(0, 20) };
  }

  // null = sin dato (vacío, "—", "-", "n/a"); número; o "bad" = hay algo escrito que no es un número.
  function bulkParseNumber(raw) {
    const t = String(raw ?? "").replace(/[\s ]/g, "");
    if (t === "" || /^[-–—−.]+$/.test(t) || /^(n\/?a|nd|n\.d\.)$/i.test(t)) return null;
    if (/^[-+]?\d+(?:[.,]\d+)?$/.test(t)) {
      const v = parseFloat(t.replace(",", "."));
      return Number.isFinite(v) && Math.abs(v) < 1e9 ? v : "bad";
    }
    return "bad";
  }

  // ============================================================================
  // 16. TRACKING FOR THE WHOLE TEAM: MATCHING NAMES
  // A similar name is accepted only when a single player clearly fits.
  // ============================================================================

  // ---- emparejar el nombre de la tabla con un jugador del equipo -------
  function bulkTokens(n) { return bulkNorm(n).split(" ").filter((t) => t.length >= 2 && !BULK_PARTICLES.has(t)); }
  function bulkEdit1(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, diff = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    }
    return diff + (a.length - i) + (b.length - j) <= 1;
  }
  function bulkTokSim(a, b) {
    if (a === b) return true;
    if (a.length >= 4 && b.length >= 4 && bulkEdit1(a, b)) return true;
    const [sh, lg] = a.length <= b.length ? [a, b] : [b, a];
    return sh.length >= 3 && lg.startsWith(sh);
  }
  function bulkScore(name, p) {
    const f = bulkTokens(name), r = bulkTokens(`${p.first_name} ${p.last_name}`), used = new Set();
    let score = 0;
    f.forEach((ft) => { const k = r.findIndex((rt, i) => !used.has(i) && bulkTokSim(ft, rt)); if (k >= 0) { used.add(k); score++; } });
    return score;
  }
  // 1) nombre completo igual (en cualquier orden, sin tildes ni espacios); 2) nombre parecido
  // solo si hay UN jugador claramente mejor ("Arthur" -> Arthur Amândio) y ninguna otra
  // fila lo reclama igual de bien. Si hay duda (dos Lucas) NO adivina: se elige a mano.
  function bulkMatchPlayers(rows) {
    const compact = (s) => bulkNorm(s).replace(/ /g, "");
    const taken = new Set();
    rows.forEach((row) => {
      const n = compact(row.name);
      const hit = teamPlayers.filter((p) => !taken.has(p.id) && (compact(`${p.first_name} ${p.last_name}`) === n || compact(`${p.last_name} ${p.first_name}`) === n));
      if (hit.length === 1) { row.playerId = hit[0].id; taken.add(hit[0].id); }
    });
    const pending = rows.filter((r) => !r.playerId);
    const free = teamPlayers.filter((p) => !taken.has(p.id));
    const info = pending.map((row) => {
      const scored = free.map((p) => ({ p, sc: bulkScore(row.name, p) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
      return { row, top: scored.filter((x) => x.sc === (scored[0] || {}).sc) };
    });
    const claims = {};
    info.forEach((x) => { if (x.top.length === 1) (claims[x.top[0].p.id] = claims[x.top[0].p.id] || []).push(x); });
    info.forEach((x) => {
      if (x.top.length !== 1) return;
      const pid = x.top[0].p.id, best = Math.max(...claims[pid].map((c) => c.top[0].sc));
      if (x.top[0].sc === best && claims[pid].filter((c) => c.top[0].sc === best).length === 1) x.row.playerId = pid;
    });
  }

  // ============================================================================
  // 17. TRACKING FOR THE WHOLE TEAM: REVIEW AND SAVE
  // Shows what will be saved, warns about doubts and existing values, and saves everything together.
  // ============================================================================

  function bulkReset() {
    bulk = null; bulkExisting = []; bulkExistingOk = false; bulkExistingToken++; bulkCritCache = null;
    const pv = document.getElementById("bulk-preview"); if (pv) pv.innerHTML = "";
  }
  function bulkClose() { bulkReset(); const c = document.getElementById("bulk-card"); if (c) c.style.display = "none"; }
  function bulkOpen() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    if (!teamPlayers.length) { showMessage("No players in this team yet — add some in Roster.", "error"); return; }
    setAssessTab("track");
    bulkReset();
    document.getElementById("bulk-paste").value = "";
    document.getElementById("bulk-note").value = "";
    document.getElementById("bulk-date").value = pivotToday();
    const card = document.getElementById("bulk-card");
    card.style.display = "block";
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("bulk-paste").focus();
  }

  function bulkReadTable() {
    clearMessage();
    const text = bulkNormalizeText(document.getElementById("bulk-paste").value.replace(/^\uFEFF/, ""));
    if (!text.trim()) { showMessage("Paste the table first.", "error"); return; }
    if (!teamPlayers.length) { showMessage("No players in this team yet — add some in Roster.", "error"); return; }
    const delim = text.includes("\t") ? "\t" : (text.includes(";") ? ";" : null);
    if (!delim) { showMessage("I couldn't tell the columns apart — copy the table straight from Excel or Google Sheets and paste it here.", "error"); return; }
    const grid = bulkParseDelimited(text, delim).filter((r) => r.some((c) => c !== ""));
    // cabecera = primera fila con al menos 2 celdas con texto (salta un título suelto encima)
    const hi = grid.findIndex((r) => r.filter((c) => c !== "").length >= 2);
    if (hi < 0) { showMessage("I couldn't find the column names — the first row must have them.", "error"); return; }
    const head = grid[hi];
    const cols = []; let noteCol = -1;
    for (let j = 1; j < head.length; j++) {
      if (!head[j]) continue;
      if (BULK_NOTE_HEADERS.has(bulkNorm(head[j]))) { if (noteCol < 0) noteCol = j; continue; }
      cols.push({ j, label: head[j], ...bulkParseHeader(head[j]), include: true });
    }
    if (!cols.length || cols.every((c) => typeof bulkParseNumber(c.label) === "number")) { showMessage("I couldn't find the column names — the first row must have them.", "error"); return; }
    if (cols.length > BULK_MAX_COLS) { showMessage(_t("Too many columns (max {n}).", { n: BULK_MAX_COLS }), "error"); return; }
    const data = grid.slice(hi + 1);
    if (data.length > BULK_MAX_ROWS) { showMessage(_t("Too many rows (max {n}).", { n: BULK_MAX_ROWS }), "error"); return; }
    const rows = []; let emptyRows = 0;
    data.forEach((r) => {
      const name = (r[0] || "").trim();
      if (!name) return;
      const cells = cols.map((c) => ({ value: bulkParseNumber(r[c.j]) }));
      if (cells.every((c) => c.value === null)) { emptyRows++; return; }
      rows.push({ name: name.slice(0, 120), playerId: "", cells, note: noteCol >= 0 ? String(r[noteCol] || "").slice(0, 300) : "" });
    });
    if (!rows.length) { showMessage("There are no values to save in that table.", "error"); return; }
    bulkMatchPlayers(rows);
    bulk = { cols, rows, emptyRows };
    bulkRender();
    bulkRefreshExisting();
  }

  function bulkEl(tag, props, ...kids) {
    const e = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (k === "text") e.textContent = v; else if (k === "class") e.className = v; else e.setAttribute(k, v); });
    kids.forEach((k) => { if (k) e.appendChild(typeof k === "string" ? document.createTextNode(k) : k); });
    return e;
  }

  function bulkRender() {
    const box = document.getElementById("bulk-preview");
    box.innerHTML = "";
    if (!bulk) return;
    // 1) columnas -> criterio + unidad editables
    box.appendChild(bulkEl("p", { class: "hint", style: "margin:14px 0 4px; font-size:13px;" }, bulkEl("strong", { text: _t("Columns to save") })));
    const colsTable = bulkEl("table", { class: "tracking-table bulk-table" });
    colsTable.appendChild(bulkEl("thead", {}, bulkEl("tr", {}, bulkEl("th", { text: "" }), bulkEl("th", { text: _t("Criterion") }), bulkEl("th", { text: _t("Unit") }), bulkEl("th", { text: _t("Values") }))));
    const cb = bulkEl("tbody");
    bulk.cols.forEach((col, ci) => {
      const inc = bulkEl("input", { type: "checkbox", "aria-label": _t("Save this column") }); inc.checked = col.include;
      inc.addEventListener("change", () => { col.include = inc.checked; bulkUpdateSummary(); });
      const crit = bulkEl("input", { type: "text", maxlength: "80", "aria-label": _t("Criterion") }); crit.value = col.criterion;
      crit.addEventListener("input", () => { col.criterion = crit.value; bulkUpdateSummary(); });
      const unit = bulkEl("input", { type: "text", maxlength: "20", "aria-label": _t("Unit") }); unit.value = col.unit;
      unit.addEventListener("input", () => { col.unit = unit.value; bulkUpdateSummary(); });
      const n = bulk.rows.filter((r) => typeof r.cells[ci].value === "number").length;
      cb.appendChild(bulkEl("tr", {}, bulkEl("td", {}, inc), bulkEl("td", {}, crit), bulkEl("td", { style: "width:120px;" }, unit), bulkEl("td", { class: "bulk-num", text: String(n) })));
    });
    colsTable.appendChild(cb);
    box.appendChild(bulkEl("div", { class: "bulk-wrap" }, colsTable));
    // 2) jugadores -> a quién corresponde cada fila + sus valores
    box.appendChild(bulkEl("p", { class: "hint", style: "margin:6px 0 4px; font-size:13px;" }, bulkEl("strong", { text: _t("Players") })));
    const pt = bulkEl("table", { class: "tracking-table bulk-table" });
    const hr = bulkEl("tr", {}, bulkEl("th", { text: _t("In your table") }), bulkEl("th", { text: _t("Player") }));
    bulk.cols.forEach((c) => hr.appendChild(bulkEl("th", { text: c.label })));
    pt.appendChild(bulkEl("thead", {}, hr));
    const pb = bulkEl("tbody");
    const active = teamPlayers.filter((p) => p.active), inactive = teamPlayers.filter((p) => !p.active);
    bulk.rows.forEach((row) => {
      const sel = bulkEl("select", { "aria-label": _t("Player") });
      sel.appendChild(bulkEl("option", { value: "", text: _t("— skip this row —") }));
      [...active, ...inactive].forEach((p) => sel.appendChild(bulkEl("option", { value: p.id, text: `${p.first_name} ${p.last_name}${p.active ? "" : " " + _t("(inactive)")}` })));
      sel.value = row.playerId || "";
      sel.addEventListener("change", () => { row.playerId = sel.value; bulkUpdateSummary(); });
      const tr = bulkEl("tr", {}, bulkEl("td", { text: row.name }), bulkEl("td", {}, sel));
      row.cells.forEach((c) => {
        tr.appendChild(c.value === "bad" ? bulkEl("td", { class: "bulk-num bulk-bad", title: _t("Not a number — skipped"), text: "?" })
          : c.value === null ? bulkEl("td", { class: "bulk-num bulk-skip", text: "—" })
          : bulkEl("td", { class: "bulk-num", text: String(c.value) }));
      });
      pb.appendChild(tr);
    });
    pt.appendChild(pb);
    box.appendChild(bulkEl("div", { class: "bulk-wrap" }, pt));
    box.appendChild(bulkEl("div", { id: "bulk-summary", class: "bulk-summary" }));
    const bar = bulkEl("div", { class: "toolbar", style: "margin-bottom:0;" },
      bulkEl("button", { class: "btn btn-primary", id: "bulk-save-btn", type: "button", text: _t("Save measurements") }));
    box.appendChild(bar);
    document.getElementById("bulk-save-btn").addEventListener("click", bulkSave);
    bulkUpdateSummary();
  }

  function bulkPlan() {
    const date = document.getElementById("bulk-date").value;
    const commonNote = document.getElementById("bulk-note").value.trim();
    const entries = [], updates = [], st = { already: 0, same: 0, repeated: 0, bad: 0, noPlayer: 0, noName: 0, players: new Set() };
    const doUpdate = document.getElementById("bulk-update").checked;
    const existing = new Map(bulkExisting.map((e) => [`${e.player_id}|${bulkNorm(e.criterion)}|${bulkNorm(e.unit)}`, e]));
    const seen = new Set();
    bulk.rows.forEach((row) => {
      if (!row.playerId) { if (row.cells.some((c) => typeof c.value === "number")) st.noPlayer++; return; }
      bulk.cols.forEach((col, ci) => {
        if (!col.include) return;
        const v = row.cells[ci].value;
        if (v === null) return;
        if (v === "bad") { st.bad++; return; }
        const criterion = col.criterion.trim();
        if (!criterion) { st.noName++; return; }
        const unit = col.unit.trim();
        const key = `${row.playerId}|${bulkNorm(criterion)}|${bulkNorm(unit)}`;
        if (seen.has(key)) { st.repeated++; return; }
        seen.add(key);
        const note = [row.note, commonNote].filter(Boolean).join(" · ").slice(0, 300);
        const old = existing.get(key);
        if (old) {
          // Ya hay una medida de ese jugador, criterio y fecha: se MODIFICA (si el valor cambia) o se salta.
          if (!doUpdate) { st.already++; return; }
          if (Number(old.result) === v && !note) { st.same++; return; }
          updates.push({ id: old.id, result: v, evaluation: note || undefined });
          return;
        }
        st.players.add(row.playerId);
        entries.push({ organization_id: currentOrgId, player_id: row.playerId, criterion, unit: unit || null, date, result: v, evaluation: note || null });
      });
    });
    return { entries, updates, st, date };
  }

  function bulkUpdateSummary() {
    const el = document.getElementById("bulk-summary"), btn = document.getElementById("bulk-save-btn");
    if (!bulk || !el) return;
    const { entries, updates, st } = bulkPlan();
    const parts = [];
    parts.push(`<strong>${escapeHtml(_t("Measurements to save: {n} · Players: {p}", { n: entries.length, p: st.players.size }))}</strong>`);
    if (updates.length) parts.push(escapeHtml(_t("Existing measurements to update: {n}", { n: updates.length })));
    if (st.same) parts.push(escapeHtml(_t("Already recorded with the same value (unchanged): {n}", { n: st.same })));
    if (st.already) parts.push(escapeHtml(_t("Already recorded on that date (skipped): {n}", { n: st.already })));
    if (st.repeated) parts.push(escapeHtml(_t("Repeated in the table (skipped): {n}", { n: st.repeated })));
    if (st.noPlayer) parts.push(escapeHtml(_t("Rows without a player (skipped): {n} — pick one above.", { n: st.noPlayer })));
    if (st.bad) parts.push(`<span class="bulk-bad">${escapeHtml(_t("Cells that are not numbers (skipped): {n}", { n: st.bad }))}</span>`);
    if (bulk.emptyRows) parts.push(escapeHtml(_t("Rows without any value (skipped): {n}", { n: bulk.emptyRows })));
    if (st.noName) parts.push(`<span class="bulk-bad">${escapeHtml(_t("Every column to save needs a criterion name."))}</span>`);
    if (!bulkExistingOk) parts.push(escapeHtml(_t("Couldn't check for measurements already recorded on that date.")));
    el.innerHTML = parts.join("<br>");
    if (btn) btn.disabled = (entries.length === 0 && updates.length === 0) || st.noName > 0 || entries.length > BULK_MAX_ENTRIES;
  }

  async function bulkRefreshExisting() {
    if (!bulk) return;
    const date = document.getElementById("bulk-date").value;
    const token = ++bulkExistingToken;
    bulkExisting = []; bulkExistingOk = false;
    if (date) {
      try {
        const { data, error } = await supabaseClient.from("player_tracking_entries")
          .select("id, player_id, criterion, unit, date, result").in("player_id", teamPlayers.map((p) => p.id)).eq("date", date);
        if (token !== bulkExistingToken) return;
        if (!error) { bulkExisting = data || []; bulkExistingOk = true; }
      } catch (e) { /* se avisa en el resumen */ }
    }
    if (token === bulkExistingToken) bulkUpdateSummary();
  }

  async function bulkSave() {
    if (!bulk) return;
    const date = document.getElementById("bulk-date").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) { showMessage("Pick a date.", "error"); return; }
    const btn = document.getElementById("bulk-save-btn");
    if (btn) btn.disabled = true;
    try {
      await bulkRefreshExisting();   // comprobación fresca justo antes de guardar
      if (!bulk) return;
      if (!bulkExistingOk) { showMessage("Couldn't check for measurements already recorded on that date — nothing was saved. Try again.", "error"); return; }
      const { entries, updates, st } = bulkPlan();
      if (st.noName) { showMessage("Every column to save needs a criterion name.", "error"); return; }
      if (!entries.length && !updates.length) { showMessage("Nothing to save.", "error"); return; }
      if (entries.length > BULK_MAX_ENTRIES) { showMessage(_t("Too many measurements at once (max {n}).", { n: BULK_MAX_ENTRIES }), "error"); return; }
      if (entries.length) {   // las nuevas, todas de una vez (todo o nada)
        const { error } = await supabaseClient.from("player_tracking_entries").insert(entries);
        if (error) throw error;
      }
      let done = 0;           // las que ya existían se modifican una a una
      for (const u of updates) {
        const payload = u.evaluation === undefined ? { result: u.result } : { result: u.result, evaluation: u.evaluation };
        const { error } = await supabaseClient.from("player_tracking_entries").update(payload).eq("id", u.id);
        if (error) { await loadTracking(); throw new Error(_t("{n} new measurements were saved and {u} existing ones updated before an error: ", { n: entries.length, u: done }) + (error.message || "")); }
        done++;
      }
      const skipped = st.already + st.repeated + st.same;
      const msgParts = [];
      if (entries.length) msgParts.push(_t("Measurements saved: {n} (players: {p}).", { n: entries.length, p: st.players.size }));
      if (updates.length) msgParts.push(_t("Existing measurements updated: {n}.", { n: updates.length }));
      if (skipped) msgParts.push(_t("Skipped because they were already recorded: {n}.", { n: skipped }));
      let msg = msgParts.join(" ");
      bulkClose();
      await loadTracking();
      showMessage(msg, "success");
    } catch (err) {
      showMessage(err.message || "Couldn't save those measurements.", "error");
    } finally {
      const b = document.getElementById("bulk-save-btn"); if (b) b.disabled = false;
      if (bulk) bulkUpdateSummary();
    }
  }

  // ============================================================================
  // 18. TRACKING FOR THE WHOLE TEAM: EXCEL TEMPLATE AND AI PROMPT
  // Prepares a file or a text with the team's players and criteria.
  // ============================================================================

  // ---- Ayuda para rellenar (Dani, 2026-12-02): "que nos ayude la IA ... con el nombre de los jugadores en un modelo de
  // tabla y que se pueda hacer load excel (igual que en los partidos)". Plantilla .xlsx con los jugadores, cargar un
  // .xlsx (se convierte en el mismo texto que se pegaría y pasa por el mismo lector) y prompt para una IA.
  async function bulkTeamCriteria() {
    if (bulkCritCache) return bulkCritCache;
    let list = [];
    try {
      const { data, error } = await supabaseClient.from("player_tracking_entries").select("criterion, unit").in("player_id", teamPlayers.map((p) => p.id));
      if (!error && data) {
        const m = {};
        data.forEach((e) => { const k = `${bulkNorm(e.criterion)}|${bulkNorm(e.unit)}`; (m[k] = m[k] || { criterion: e.criterion, unit: e.unit || "", n: 0 }).n++; });
        list = Object.values(m).sort((a, b) => b.n - a.n || a.criterion.localeCompare(b.criterion)).slice(0, 12);
      }
    } catch (e) {}
    bulkCritCache = list;
    return list;
  }
  const bulkHeaderOf = (c) => (!c.unit ? c.criterion : (c.unit.startsWith("/") ? `${c.criterion} ${c.unit}` : `${c.criterion} (${c.unit})`));
  const bulkPlayerNames = () => teamPlayers.filter((p) => p.active).map((p) => `${p.first_name} ${p.last_name}`.trim());

  async function bulkDownloadTemplate() {
    if (!teamPlayers.length) { showMessage("No players in this team yet — add some in Roster.", "error"); return; }
    const crits = await bulkTeamCriteria();
    const heads = crits.length ? crits.map(bulkHeaderOf) : [_t("Sprint (s)||example column"), _t("Free throws /15||example column"), _t("Lay-up /10||example column")];
    const rows = [[_t("Player||template column header"), ...heads, _t("Notes")]];
    bulkPlayerNames().forEach((n) => rows.push([n]));
    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 28 }, ...heads.map((h) => ({ wch: Math.max(14, h.length + 2) })), { wch: 30 }];
    const info = [
      [_t("How to use this template")], [],
      [_t("One row per player (already filled in). One column per test. Put the unit in the column name: \"Sprint (s)\" for seconds, \"Free throws /15\" for a score out of 15. You can rename, add or delete test columns.")],
      [_t("Leave a cell empty if that player was not measured. Write only the number (decimal point or comma), without the unit.")],
      [_t("The \"Notes\" column is optional: its text is saved as the note of that player's measurements.")],
      [_t("The date (and a note for all measurements) is chosen in PlayPivot, not in this file.")],
      [_t("Then, in PlayPivot: Evaluation → Fill tracking from a table → Load Excel file. You will see a preview and can fix anything before saving.")],
    ];
    const ws2 = XLSX.utils.aoa_to_sheet(info); ws2["!cols"] = [{ wch: 110 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Tracking||sheet name"));
    XLSX.utils.book_append_sheet(wb, ws2, _t("Instructions||sheet name"));
    XLSX.writeFile(wb, `${String(currentTeam).replace(/\s+/g, "_")}_${_t("tracking template||file name word")}.xlsx`);
  }

  const BULK_INFO_SHEETS = new Set(["instructions", "instrucciones"]);
  async function bulkLoadFile(file) {
    clearMessage();
    if (!file) return;
    let text = "";
    try {
      if (!(await pivotLoadLib("xlsx"))) return;
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      for (const name of wb.SheetNames) {
        if (BULK_INFO_SHEETS.has(bulkNorm(name))) continue;
        const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "", raw: true }).filter((r) => r.some((c) => String(c).trim() !== ""));
        if (!grid.some((r) => r.filter((c) => String(c).trim() !== "").length >= 2)) continue;
        text = grid.map((r) => r.map((c) => (typeof c === "number" ? String(c) : String(c ?? "").replace(/[\t\r\n]+/g, " ").trim())).join("\t")).join("\n");
        break;
      }
    } catch (e) { showMessage("Couldn't read that Excel file.", "error"); return; }
    if (!text) { showMessage("I couldn't find a table in that Excel file — the first row must have the column names.", "error"); return; }
    document.getElementById("bulk-paste").value = text;
    bulkReadTable();
  }

  async function bulkBuildAiPrompt() {
    const crits = await bulkTeamCriteria();
    const L = [
      "You're helping a basketball coach fill in a TRACKING table: results of tests (physical or technical) for the players of ONE team, which will then be imported into the PlayPivot app. I will give you the raw data in whatever form I have it: a photo or PDF, handwritten notes, another spreadsheet, or just a message.",
      "",
      "The players of this team (use EXACTLY these names, spelled like this):",
      ...bulkPlayerNames().map((n) => `- ${n}`),
      "",
    ];
    if (crits.length) L.push("This team already tracks these tests. If my data is the same test, reuse these exact column names (so results line up with the previous ones):", ...crits.map((c) => `- ${bulkHeaderOf(c)}`), "");
    L.push(
      "How to work:",
      "1. Go step by step. First tell me what you understood: which tests (columns) there are, which unit each one has and which players you found data for. Ask me about anything unclear (an unreadable value, a missing unit, a name that could be two players) and WAIT for my answer or an OK before continuing. When a question is about a player, give me the players as lettered options so I can answer with just a letter (or several in one line, e.g. \"1 A, 2 C\").",
      "2. Never guess or invent a value. If a player has no value for a test, leave that cell empty. Never hand me an empty table.",
      "3. If a name in my data is not in the list above, ask me who it is. Do not add new names.",
      "4. Only after I confirm everything, give me the final table.",
      "",
      "Format of the final table:",
      "- First row = column names. First column \"Player\", then one column per test. Put the unit in the column name: in parentheses for a measured unit, e.g. \"Sprint 20 m (s)\" or \"Vertical jump (cm)\"; a slash and the maximum for a score, e.g. \"Free throws /15\". An optional last column \"Notes\".",
      "- One row per player that has at least one value, with the name exactly as in the list above.",
      "- Only numbers in the cells (decimal point or comma), no units inside the cells. Empty cell = not measured. Do not include dates (I choose the date in the app).",
      "- Reply with ONLY the table, as plain text with the columns separated by TAB characters (as if copied from Excel), inside a single code block, with nothing before or after it. If you can create files (for example ChatGPT or Claude on a paid plan) you may instead reply with the finished .xlsx file with the same layout. If I attach an Excel template, fill that file in.",
    );
    return L.join("\n");
  }

  // ============================================================================
  // 19. TRACKING FOR THE WHOLE TEAM: BUTTONS
  // Connects the import, paste and AI buttons.
  // ============================================================================

  // Lo que devuelve una IA a veces es una tabla markdown con "|" o va dentro de un bloque ```: se pasa a texto con tabuladores.
  function bulkNormalizeText(text) {
    const lines = text.split(/\r?\n/).filter((l) => !/^\s*```/.test(l));
    if (!lines.some((l) => l.includes("\t")) && lines.filter((l) => l.includes("|")).length >= 2) {
      return lines.filter((l) => l.includes("|") && !/^\s*\|?[\s:|-]+\|?\s*$/.test(l))
        .map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()).join("\t")).join("\n");
    }
    return lines.join("\n");
  }

  const bulkCardVisible = () => document.getElementById("bulk-card").style.display === "block";
  document.getElementById("download-tracking-template-btn").addEventListener("click", bulkDownloadTemplate);
  document.getElementById("import-tracking-btn").addEventListener("click", () => {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    document.getElementById("import-tracking-file-input").click();
  });
  document.getElementById("import-tracking-file-input").addEventListener("change", (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    if (!bulkCardVisible()) bulkOpen();
    if (bulkCardVisible()) bulkLoadFile(f);
  });
  document.getElementById("paste-tracking-btn").addEventListener("click", bulkOpen);

  // Tarjeta «Rellenar con IA» (mismo esquema que Día de partido): prompt visible, copiar, pegar la respuesta, rellenar.
  function openAiTrackingGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;";
    const add = (tag, text, style, cls) => { const el = document.createElement(tag); el.textContent = text; if (style) el.style.cssText = style; if (cls) el.className = cls; box.appendChild(el); return el; };
    add("h3", _t("Fill in with AI — what it actually does"), "margin:0 0 6px; font-size:17px;");
    add("p", _t("PlayPivot doesn't send your data anywhere and doesn't call any AI itself — no account, no setup, no cost on our side. You do the reading with an AI chat you already have, and PlayPivot only prepares the prompt and reads the table it gives you back."), "margin:0 0 14px;", "hint");
    add("p", _t("Steps: click \"Copy this prompt\", open any AI chat, paste the prompt, give it your data (a photo or PDF of the results, your notes, another spreadsheet…) and answer its questions — it goes step by step and asks about anything unclear. When it gives you the final table, copy it, paste it here in \"Paste the AI's reply here…\" and click \"Fill from AI reply\". You will see a preview where you can fix anything before saving."), "font-size:14.5px; line-height:1.7; margin:0 0 10px;");
    add("p", _t("Privacy: the data usually has players' names (often minors). Only send what you are allowed to send and check the AI's result before importing."), "font-size:14.5px; line-height:1.7; margin:0 0 10px;");
    add("p", _t("Prefer getting a finished Excel file back? If your AI chat can create and edit files (ChatGPT or Claude, on a paid plan), also attach the file from \"Export ▾ → Excel template\". The prompt asks it to fill that file in, and you load the finished .xlsx with \"Import ▾ → From Excel\"."), "font-size:14.5px; line-height:1.7; margin:0 0 10px;");
    add("p", _t("You can reopen this anytime with \"What this does\", next to \"Fill in with AI\"."), "margin:0 0 16px;", "hint");
    const ok = add("button", _t("Got it"), "width:100%;", "btn btn-primary"); ok.type = "button";
    overlay.appendChild(box); document.body.appendChild(overlay);
    const close = () => overlay.remove();
    ok.addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_ai_tracking_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* sin almacenamiento no pasa nada */ }
  }
  document.getElementById("ai-tracking-toggle-btn").addEventListener("click", async () => {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    if (!teamPlayers.length) { showMessage("No players in this team yet — add some in Roster.", "error"); return; }
    const card = document.getElementById("ai-tracking-card");
    const opening = card.style.display === "none";
    card.style.display = opening ? "block" : "none";
    if (!opening) return;
    document.getElementById("ai-tracking-prompt-template").value = await bulkBuildAiPrompt();
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    try { if (!localStorage.getItem(`pivot_ai_tracking_guide_seen_${currentOrgId || "x"}`)) openAiTrackingGuideModal(); } catch (e) {}
  });
  document.getElementById("ai-tracking-guide-link").addEventListener("click", (e) => { e.preventDefault(); openAiTrackingGuideModal(); });
  document.getElementById("copy-ai-tracking-prompt-btn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(document.getElementById("ai-tracking-prompt-template").value); showMessage("Prompt copied — paste it into any AI chat.", "success"); }
    catch (e) { showMessage("Couldn't copy automatically — select the text above and copy it by hand.", "error"); }
  });
  document.getElementById("fill-tracking-from-ai-btn").addEventListener("click", () => {
    const text = document.getElementById("ai-tracking-reply-input").value;
    if (!text.trim()) { showMessage("Paste the AI's reply first.", "error"); return; }
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    if (!bulkCardVisible()) bulkOpen();
    if (!bulkCardVisible()) return;
    document.getElementById("bulk-paste").value = text;
    bulkReadTable();
    if (bulk) document.getElementById("bulk-card").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.getElementById("bulk-read-btn").addEventListener("click", bulkReadTable);
  document.getElementById("bulk-cancel-btn").addEventListener("click", bulkClose);
  document.getElementById("bulk-date").addEventListener("change", () => { bulkRefreshExisting(); });
  document.getElementById("bulk-note").addEventListener("input", () => { bulkUpdateSummary(); });
  document.getElementById("bulk-update").addEventListener("change", () => { bulkUpdateSummary(); });

  // ============================================================================
  // 20. COMPARE PLAYERS: STATE AND PLAYERS OFFERED
  // Up to three players, of this team or of another group of the club.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Comparar jugadores dentro de Evaluación (Dani, 2026-12-02: "que se puedan
  // comparar entre jugadores" -- las medidas del Suivi y las evaluaciones 1-5;
  // y "comparar diferentes temporadas" -> las dos cosas: jugadores de otras
  // temporadas/equipos y la evolución de un mismo jugador entre temporadas).
  //  - Medidas: tabla, un jugador por fila y un criterio por columna, con la
  //    última medida de cada jugador (o la de una fecha). Clic en una cabecera
  //    para ordenar. No dice qué es "mejor": el entrenador decide el orden.
  //    «Jugadores de»: este equipo, este equipo en todas las temporadas, u otra
  //    temporada/equipo.
  //  - Radar: superpone la evaluación de 2-3 jugadores (cualquier temporada).
  //  - Evolución: un jugador a lo largo de las temporadas. Cada temporada es una
  //    fila distinta en `players`; se unen por nombre (como «Copiar jugadores de
  //    otra temporada» en Plantilla), así que un cambio de nombre rompe el enlace.
  // Solo lee (players / player_tracking_entries / player_assessments); sin SQL nuevo.
  // -----------------------------------------------------------------------
  const CMP_COLORS = ["#ec6718", "#2563eb", "#16a34a"];
  const CMP_DASH = ["", "6 3", "2 3"];
  let cmpMode = "track";
  let cmpOrg = null;             // todos los jugadores del club: {id, first_name, last_name, active, season, team, team_category, team_gender}
  let cmpScope = "this";         // this | team-all | g:<season|team|category|gender>
  let cmpTrack = null;           // { entries:[{player_id,criterion,unit,date,result}], crits:[{key,label,unit}] }
  let cmpSort = { key: "name", dir: 1 };
  let cmpAssess = {};            // player_id -> [{id,date,ratings}] (más reciente primero)
  let cmpToken = 0;

  const cmpTeamOf = (p) => [p.team, p.team_category, p.team_gender].filter(Boolean).join(" ");
  const cmpSameTeam = (p) => p.team === currentTeam && (p.team_category || "") === (currentTeamCategory || "") && (p.team_gender || "") === (currentTeamGender || "");
  const cmpHere = (p) => p.season === currentSeason && cmpSameTeam(p);
  const cmpGroupKey = (p) => [p.season, p.team, p.team_category || "", p.team_gender || ""].join("|");
  const cmpPersonKey = (p) => `${bulkNorm(p.first_name)}|${bulkNorm(p.last_name)}`;
  function cmpPlayerName(p) {
    const where = cmpHere(p) ? "" : ` · ${p.season}${cmpSameTeam(p) ? "" : " " + cmpTeamOf(p)}`;
    return `${p.first_name} ${p.last_name}${where}${cmpHere(p) && !p.active ? " " + _t("(inactive)") : ""}`;
  }
  const cmpActive = (p) => !cmpHere(p) || p.active;
  function cmpOrdered(list) {
    return list.slice().sort((a, b) => (cmpActive(b) ? 1 : 0) - (cmpActive(a) ? 1 : 0) || String(a.last_name).localeCompare(String(b.last_name)) || String(a.first_name).localeCompare(String(b.first_name)) || String(b.season).localeCompare(String(a.season)));
  }
  function cmpScopePlayers() {
    const all = cmpOrg || [];
    if (cmpScope === "team-all") return cmpOrdered(all.filter(cmpSameTeam));
    if (cmpScope.startsWith("g:")) return cmpOrdered(all.filter((p) => cmpGroupKey(p) === cmpScope.slice(2)));
    return cmpOrdered(all.filter(cmpHere));
  }
  const cmpHint = (text, style) => Object.assign(document.createElement("p"), { className: "hint", textContent: text, style: style || "" });

  async function cmpLoadOrg() {
    if (cmpOrg) return;
    let rows = null;
    try {
      const { data, error } = await supabaseClient.from("players").select("id, first_name, last_name, active, season, team, team_category, team_gender").eq("organization_id", currentOrgId).limit(5000);
      if (!error && data && data.length) rows = data;
    } catch (e) {}
    if (!rows) rows = teamPlayers.map((p) => ({ ...p, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null }));
    cmpOrg = rows;
    cmpBuildScope();
  }
  function cmpOtherGroups() {
    const groups = {};
    (cmpOrg || []).filter((p) => !cmpHere(p)).forEach((p) => { const k = cmpGroupKey(p); (groups[k] = groups[k] || { k, p, n: 0 }).n++; });
    return Object.values(groups).sort((a, b) => String(b.p.season).localeCompare(String(a.p.season)) || cmpTeamOf(a.p).localeCompare(cmpTeamOf(b.p)));
  }
  function cmpBuildScope() {
    const sel = document.getElementById("cmp-scope");
    sel.innerHTML = "";
    const add = (v, t) => sel.appendChild(Object.assign(document.createElement("option"), { value: v, textContent: t }));
    add("this", _t("This team, this season"));
    if ((cmpOrg || []).some((p) => cmpSameTeam(p) && !cmpHere(p))) add("team-all", _t("This team, all seasons"));
    cmpOtherGroups().forEach((g) => add("g:" + g.k, `${g.p.season} · ${cmpTeamOf(g.p)} (${g.n})`));
    if (!Array.from(sel.options).some((o) => o.value === cmpScope)) cmpScope = "this";
    sel.value = cmpScope;
  }

  // ============================================================================
  // 21. COMPARE PLAYERS: OPENING AND MODES
  // Three views: tracking table, radar and evolution.
  // ============================================================================

  function cmpClose() {
    cmpToken++; document.getElementById("compare-card").style.display = "none";
    cmpTrack = null; cmpAssess = {}; cmpOrg = null; cmpScope = "this";
    document.getElementById("cmp-radar-controls").dataset.built = "";
    document.getElementById("cmp-evo-player").dataset.built = "";
  }
  async function cmpOpen(mode, quiet) {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    if (!teamPlayers.length) { showMessage("No players in this team yet — add some in Roster.", "error"); return; }
    const card = document.getElementById("compare-card");
    card.style.display = "block";
    if (!quiet) card.scrollIntoView({ behavior: "smooth", block: "start" });
    await cmpLoadOrg();
    await cmpSetMode(mode || cmpMode);
  }
  async function cmpSetMode(mode) {
    cmpMode = mode === "radar" || mode === "evo" ? mode : "track";
    const expMenu = document.getElementById("cmp-export-menu"); if (expMenu) expMenu.style.display = cmpMode === "track" ? "" : "none";
    ["track", "radar", "evo"].forEach((m) => {
      document.getElementById("cmp-tab-" + m).className = "btn " + (cmpMode === m ? "btn-primary" : "btn-secondary");
      document.getElementById("cmp-" + m).style.display = cmpMode === m ? "block" : "none";
    });
    if (cmpMode === "track") await cmpLoadTrack();
    else if (cmpMode === "radar") cmpBuildRadarControls();
    else await cmpBuildEvo();
  }

  // ============================================================================
  // 22. COMPARE PLAYERS: TRACKING TABLE
  // Latest results of everyone, sortable, with Excel export.
  // ============================================================================

  // Tabla genérica: primera columna a la izquierda, el resto centrado.
  function cmpTable(headers, rows) {
    const table = document.createElement("table"); table.className = "tracking-table bulk-table cmp-center";
    const thead = document.createElement("thead"), hr = document.createElement("tr");
    headers.forEach((h) => hr.appendChild(Object.assign(document.createElement("th"), { textContent: h })));
    thead.appendChild(hr); table.appendChild(thead);
    const tb = document.createElement("tbody");
    rows.forEach((r) => { const tr = document.createElement("tr"); r.forEach((v, k) => tr.appendChild(Object.assign(document.createElement("td"), { className: k ? "bulk-num" : "", textContent: v }))); tb.appendChild(tr); });
    table.appendChild(tb);
    const w = document.createElement("div"); w.className = "bulk-wrap"; w.appendChild(table);
    return w;
  }

  // ---- medidas del Suivi ------------------------------------------------
  async function cmpLoadTrack() {
    const out = document.getElementById("cmp-track-out");
    const token = ++cmpToken;
    const ids = cmpScopePlayers().map((p) => p.id);
    out.innerHTML = ""; out.appendChild(cmpHint(_t("Loading…")));
    if (!ids.length) { cmpTrack = null; out.innerHTML = ""; out.appendChild(cmpHint(_t("No players here."))); return; }
    let data = [];
    try {
      const res = await supabaseClient.from("player_tracking_entries").select("player_id, criterion, unit, date, result").in("player_id", ids);
      if (res.error) throw res.error;
      data = res.data || [];
    } catch (e) {
      if (token !== cmpToken) return;
      out.innerHTML = ""; out.appendChild(cmpHint(_t("Couldn't load tracking — run database/step74_player_tracking.sql in Supabase first if you haven't yet.")));
      return;
    }
    if (token !== cmpToken) return;
    const crits = {};
    data.forEach((e) => {
      const key = `${bulkNorm(e.criterion)}|${bulkNorm(e.unit)}`;
      (crits[key] = crits[key] || { key, label: e.criterion, unit: e.unit || "", n: 0 }).n++;
    });
    cmpTrack = { entries: data, crits: Object.values(crits).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)) };
    const dates = Array.from(new Set(data.map((e) => e.date))).sort().reverse();
    const sel = document.getElementById("cmp-date");
    const keep = sel.value;
    sel.innerHTML = "";
    sel.appendChild(Object.assign(document.createElement("option"), { value: "", textContent: _t("Latest measurement of each player") }));
    dates.forEach((d) => sel.appendChild(Object.assign(document.createElement("option"), { value: d, textContent: d })));
    sel.value = dates.includes(keep) ? keep : "";
    cmpRenderTrack();
  }

  // Tabla [{player, cells:{critKey:{result,date,prev}}}] según el filtro de fecha.
  function cmpTrackTable() {
    const date = document.getElementById("cmp-date").value;
    const by = {};   // player_id -> critKey -> [entries]
    cmpTrack.entries.forEach((e) => {
      const key = `${bulkNorm(e.criterion)}|${bulkNorm(e.unit)}`;
      ((by[e.player_id] = by[e.player_id] || {})[key] = by[e.player_id][key] || []).push(e);
    });
    const rows = [];
    cmpScopePlayers().forEach((p) => {
      const cells = {};
      Object.keys(by[p.id] || {}).forEach((key) => {
        const list = by[p.id][key].slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
        if (date) {
          const hit = list.find((e) => e.date === date);
          if (hit) cells[key] = { result: Number(hit.result), date: hit.date, prev: null };
        } else {
          const last = list[list.length - 1], prev = list.length > 1 ? list[list.length - 2] : null;
          cells[key] = { result: Number(last.result), date: last.date, prev: prev ? Number(prev.result) : null };
        }
      });
      if (Object.keys(cells).length) rows.push({ player: p, name: cmpPlayerName(p), cells });
    });
    return { rows, date };
  }

  const cmpFmt = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));

  function cmpRenderTrack() {
    const out = document.getElementById("cmp-track-out");
    out.innerHTML = "";
    if (!cmpTrack || !cmpTrack.entries.length) { out.appendChild(cmpHint(_t("No measurements tracked in this team yet."))); return; }
    const { rows, date } = cmpTrackTable();
    const crits = cmpTrack.crits.filter((c) => rows.some((r) => r.cells[c.key]));
    if (!rows.length) { out.appendChild(cmpHint(_t("Nobody has a measurement on that date."))); return; }
    const sortKey = cmpSort.key;
    rows.sort((a, b) => {
      if (sortKey === "name") return cmpSort.dir * a.name.localeCompare(b.name);
      const av = a.cells[sortKey] ? a.cells[sortKey].result : null, bv = b.cells[sortKey] ? b.cells[sortKey].result : null;
      if (av === null && bv === null) return a.name.localeCompare(b.name);
      if (av === null) return 1; if (bv === null) return -1;     // sin dato siempre al final
      return cmpSort.dir * (av - bv) || a.name.localeCompare(b.name);
    });
    const max = {};
    crits.forEach((c) => { max[c.key] = Math.max(0, ...rows.map((r) => (r.cells[c.key] ? r.cells[c.key].result : 0))); });
    const table = document.createElement("table"); table.className = "tracking-table bulk-table cmp-table cmp-center";
    const hr = document.createElement("tr");
    const th = (text, key, extra) => {
      const h = document.createElement("th"); h.textContent = text; h.style.cursor = "pointer"; h.dataset.sort = key;
      if (extra) h.title = extra;
      if (cmpSort.key === key) h.textContent += cmpSort.dir === 1 ? " ▲" : " ▼";
      h.addEventListener("click", () => { cmpSort = { key, dir: cmpSort.key === key ? -cmpSort.dir : (key === "name" ? 1 : -1) }; cmpRenderTrack(); });
      return h;
    };
    hr.appendChild(th(_t("Player"), "name"));
    crits.forEach((c) => hr.appendChild(th(c.unit ? `${c.label} (${c.unit})` : c.label, c.key, _t("Click to sort"))));
    const thead = document.createElement("thead"); thead.appendChild(hr); table.appendChild(thead);
    const tb = document.createElement("tbody");
    rows.forEach((r) => {
      const tr = document.createElement("tr");
      tr.appendChild(Object.assign(document.createElement("td"), { textContent: r.name }));
      crits.forEach((c) => {
        const cell = r.cells[c.key], td = document.createElement("td"); td.className = "bulk-num";
        if (!cell) { td.className += " bulk-skip"; td.textContent = "—"; }
        else {
          td.textContent = cmpFmt(cell.result);
          const pct = max[c.key] > 0 ? Math.round((cell.result / max[c.key]) * 100) : 0;
          td.style.background = `linear-gradient(90deg, rgba(236,103,24,0.16) ${pct}%, transparent ${pct}%)`;
          const tip = [cell.date]; if (cell.prev !== null) { const d = Math.round((cell.result - cell.prev) * 100) / 100; tip.push(_t("{delta} vs previous", { delta: (d > 0 ? "+" : "") + d })); }
          td.title = tip.join(" · ");
          if (!date) { const sm = document.createElement("small"); sm.className = "bulk-skip"; sm.textContent = " " + cell.date.slice(5); td.appendChild(sm); }
        }
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    const wrap = document.createElement("div"); wrap.className = "bulk-wrap"; wrap.appendChild(table);
    out.appendChild(wrap);
    out.appendChild(cmpHint(_t("The bar behind each number is relative to the highest value in that column. The app doesn't judge whether higher or lower is better — click a column to sort either way."), "font-size:12px; margin:4px 0 0;"));
  }

  async function cmpExportExcel() {
    if (!cmpTrack) return;
    const { rows } = cmpTrackTable();
    const crits = cmpTrack.crits.filter((c) => rows.some((r) => r.cells[c.key]));
    if (!rows.length) { showMessage("Nothing to save.", "error"); return; }
    const data = rows.map((r) => { const o = { [_t("Player")]: r.name }; crits.forEach((c) => { o[c.unit ? `${c.label} (${c.unit})` : c.label] = r.cells[c.key] ? r.cells[c.key].result : ""; }); return o; });
    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.json_to_sheet(data), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Tracking||sheet name"));
    XLSX.writeFile(wb, `${String(currentTeam).replace(/\s+/g, "_")}_${_t("tracking||file name word")}.xlsx`);
  }

  // ============================================================================
  // 23. COMPARE PLAYERS: RADAR
  // Sector averages of two or three players on one chart.
  // ============================================================================

  // ---- radar 1-5 (dibujo común a «Radar» y «Evolución») -------------------
  // entries: [{ i (0..2 = color/trazo), name, legend, vals:[media por sector o null] }]
  function cmpDrawRadar(out, entries, firstHeader) {
    const N = SECTOR_ORDER.length, cx = 120, cy = 115, R = 78, MAX = 5;
    const pt = (k, v) => { const ang = -Math.PI / 2 + (2 * Math.PI * k) / N, r = (Math.max(0, Math.min(MAX, v)) / MAX) * R; return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]; };
    const poly = (arr) => arr.map((v, k) => pt(k, v || 0).map((n) => n.toFixed(1)).join(",")).join(" ");
    let svg = `<svg viewBox="-45 0 345 230" style="width:340px" role="img" aria-label="${escapeHtml(_t("Sector averages"))}">`;
    for (let lvl = 1; lvl <= MAX; lvl++) svg += `<polygon points="${poly(new Array(N).fill(lvl))}" fill="none" stroke="#e5e5e5" stroke-width="1"/>`;
    for (let k = 0; k < N; k++) { const [x, y] = pt(k, MAX); svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e5e5e5" stroke-width="1"/>`; }
    entries.forEach((it) => {
      const c = CMP_COLORS[it.i], d = CMP_DASH[it.i];
      svg += `<polygon points="${poly(it.vals)}" fill="${c}" fill-opacity="0.12" stroke="${c}" stroke-width="2" ${d ? `stroke-dasharray="${d}"` : ""} stroke-linejoin="round"/>`;
      it.vals.forEach((v, k) => { if (v === null) return; const [x, y] = pt(k, v); svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${c}" stroke="#fff" stroke-width="1.2"><title>${escapeHtml(it.name)} — ${escapeHtml(_t(CRITERIA[SECTOR_ORDER[k]].label))}: ${v.toFixed(1)}</title></circle>`; });
    });
    SECTOR_ORDER.forEach((s, k) => {
      const [x, y] = pt(k, MAX + 1.0), anchor = Math.abs(x - cx) < 4 ? "middle" : (x > cx ? "start" : "end"), dy = k === 0 ? -2 : (k === 2 ? 10 : 4);
      svg += `<text x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" font-size="10.5" fill="#1a1a1a">${escapeHtml(_t(CRITERIA[s].label))}</text>`;
    });
    svg += `</svg>`;
    let legend = `<div class="radar-legend">`;
    entries.forEach((it) => { legend += `<div class="lg"><span class="sw" style="border-top:3px ${it.i === 0 ? "solid" : (it.i === 1 ? "dashed" : "dotted")} ${CMP_COLORS[it.i]};"></span><span>${escapeHtml(it.legend)}</span></div>`; });
    legend += `</div>`;
    const wrap = document.createElement("div"); wrap.className = "radar-wrap"; wrap.style.borderBottom = "none"; wrap.innerHTML = svg + legend;
    out.appendChild(wrap);
    out.appendChild(cmpTable([firstHeader, ...SECTOR_ORDER.map((s) => _t(CRITERIA[s].label)), "TOT"], entries.map((it) => {
      const tot = it.vals.filter((v) => v !== null);
      return [it.name, ...it.vals.map((v) => (v === null ? "—" : v.toFixed(1))), tot.length ? tot.reduce((a, b) => a + b, 0).toFixed(1) : "—"];
    })));
  }
  const cmpSectorVals = (ratings) => SECTOR_ORDER.map((s) => sectorAverage(ratings || {}, s));
  const cmpHasScores = (ratings) => cmpSectorVals(ratings).some((v) => v !== null);

  // ---- radar 1-5 de 2-3 jugadores ---------------------------------------
  function cmpFillPlayerSelect(sel, firstLabel) {
    sel.innerHTML = "";
    sel.appendChild(Object.assign(document.createElement("option"), { value: "", textContent: firstLabel }));
    const addGroup = (label, list) => {
      if (!list.length) return;
      const og = document.createElement("optgroup"); og.label = label;
      list.forEach((p) => og.appendChild(Object.assign(document.createElement("option"), { value: p.id, textContent: cmpPlayerName(p) })));
      sel.appendChild(og);
    };
    addGroup(_t("This team, this season"), cmpOrdered((cmpOrg || []).filter(cmpHere)));
    cmpOtherGroups().forEach((g) => addGroup(`${g.p.season} · ${cmpTeamOf(g.p)}`, cmpOrdered((cmpOrg || []).filter((p) => cmpGroupKey(p) === g.k))));
  }
  function cmpBuildRadarControls() {
    const box = document.getElementById("cmp-radar-controls");
    if (box.dataset.built === "1") { cmpRenderRadar(); return; }
    box.innerHTML = ""; box.dataset.built = "1";
    for (let i = 0; i < 3; i++) {
      const field = document.createElement("div"); field.className = "field";
      const label = document.createElement("label"); label.textContent = _t("Player {n}", { n: i + 1 });
      const sel = document.createElement("select"); sel.id = "cmp-p" + i;
      cmpFillPlayerSelect(sel, i < 2 ? _t("— pick a player —") : _t("— none —"));
      const dsel = document.createElement("select"); dsel.id = "cmp-d" + i; dsel.style.marginTop = "4px"; dsel.disabled = true;
      sel.addEventListener("change", async () => { await cmpFillDates(i); cmpRenderRadar(); });
      dsel.addEventListener("change", cmpRenderRadar);
      field.appendChild(label); field.appendChild(sel); field.appendChild(dsel);
      box.appendChild(field);
    }
    cmpRenderRadar();
  }
  async function cmpFetchAssess(pid) {
    if (!cmpAssess[pid]) {
      try {
        const { data, error } = await supabaseClient.from("player_assessments").select("id, date, ratings").eq("player_id", pid);
        if (error) throw error;
        cmpAssess[pid] = (data || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      } catch (e) { cmpAssess[pid] = []; }
    }
    return cmpAssess[pid];
  }
  async function cmpFillDates(i) {
    const pid = document.getElementById("cmp-p" + i).value, dsel = document.getElementById("cmp-d" + i);
    dsel.innerHTML = ""; dsel.disabled = true;
    if (!pid) return;
    const list = await cmpFetchAssess(pid);
    if (!list.length) { dsel.appendChild(Object.assign(document.createElement("option"), { value: "", textContent: _t("No assessments yet") })); return; }
    list.forEach((r, k) => dsel.appendChild(Object.assign(document.createElement("option"), { value: r.id, textContent: k === 0 ? `${r.date} (${_t("latest")})` : r.date })));
    dsel.disabled = false;
  }
  function cmpRadarItems() {
    const items = [];
    for (let i = 0; i < 3; i++) {
      const pid = document.getElementById("cmp-p" + i).value; if (!pid) continue;
      const dsel = document.getElementById("cmp-d" + i), row = (cmpAssess[pid] || []).find((r) => String(r.id) === dsel.value);
      const p = (cmpOrg || []).find((x) => x.id === pid);
      if (!row || !p) { items.push({ i, name: p ? cmpPlayerName(p) : "", row: null }); continue; }
      if (items.some((x) => x.row && x.row.id === row.id)) continue;   // el mismo jugador/fecha dos veces
      items.push({ i, name: cmpPlayerName(p), row });
    }
    return items;
  }
  function cmpRenderRadar() {
    const out = document.getElementById("cmp-radar-out");
    out.innerHTML = "";
    const items = cmpRadarItems();
    const withData = items.filter((x) => x.row && cmpHasScores(x.row.ratings));
    if (!items.length) { out.appendChild(cmpHint(_t("Pick at least two players to overlay their latest assessments."))); return; }
    const missing = items.filter((x) => !withData.includes(x));
    if (!withData.length) { out.appendChild(cmpHint(_t("None of the chosen players has an assessment with scores yet."))); return; }
    cmpDrawRadar(out, withData.map((it) => ({ i: it.i, name: it.name, legend: `${it.name} · ${it.row.date}`, vals: cmpSectorVals(it.row.ratings) })), _t("Player"));
    if (missing.length) out.appendChild(cmpHint(_t("Without scores yet: {names}", { names: missing.map((m) => m.name).join(", ") }), "font-size:12.5px;"));
  }

  // ============================================================================
  // 24. COMPARE PLAYERS: EVOLUTION
  // One player across seasons.
  // ============================================================================

  // ---- evolución de un jugador entre temporadas --------------------------
  async function cmpBuildEvo() {
    const sel = document.getElementById("cmp-evo-player");
    if (sel.dataset.built !== "1") {
      sel.dataset.built = "1"; sel.innerHTML = "";
      const people = {};
      (cmpOrg || []).forEach((p) => { (people[cmpPersonKey(p)] = people[cmpPersonKey(p)] || []).push(p); });
      const list = Object.keys(people).map((key) => {
        const rows = people[key], best = rows.find(cmpHere) || rows.slice().sort((a, b) => String(b.season).localeCompare(String(a.season)))[0];
        return { key, name: `${best.first_name} ${best.last_name}`, sort: `${best.last_name} ${best.first_name}`, n: new Set(rows.map((r) => r.season)).size };
      }).sort((a, b) => a.sort.localeCompare(b.sort));
      sel.appendChild(Object.assign(document.createElement("option"), { value: "", textContent: _t("— pick a player —") }));
      list.forEach((x) => sel.appendChild(Object.assign(document.createElement("option"), { value: x.key, textContent: x.n > 1 ? `${x.name} · ${_t("{n} seasons", { n: x.n })}` : x.name })));
      const cur = (cmpOrg || []).find((p) => p.id === els.playerSelect.value);
      if (cur && list.some((x) => x.key === cmpPersonKey(cur))) sel.value = cmpPersonKey(cur);
    }
    await cmpRenderEvo();
  }
  async function cmpRenderEvo() {
    const out = document.getElementById("cmp-evo-out"), key = document.getElementById("cmp-evo-player").value;
    const token = ++cmpToken;
    out.innerHTML = "";
    if (!key) { out.appendChild(cmpHint(_t("Pick a player to see how they evolve across seasons."))); return; }
    const rows = (cmpOrg || []).filter((p) => cmpPersonKey(p) === key), byId = {};
    rows.forEach((p) => { byId[p.id] = p; });
    const perSeason = {}; rows.forEach((p) => { perSeason[p.season] = (perSeason[p.season] || 0) + 1; });
    const label = (p) => (perSeason[p.season] > 1 ? `${p.season} · ${cmpTeamOf(p)}` : p.season);
    out.appendChild(cmpHint(_t("Loading…")));
    const ids = rows.map((p) => p.id);
    let assess = [], track = [];
    try {
      const [a, t] = await Promise.all([
        supabaseClient.from("player_assessments").select("id, player_id, date, ratings").in("player_id", ids),
        supabaseClient.from("player_tracking_entries").select("player_id, criterion, unit, date, result").in("player_id", ids),
      ]);
      assess = (a && !a.error && a.data) || []; track = (t && !t.error && t.data) || [];
    } catch (e) {}
    if (token !== cmpToken) return;
    out.innerHTML = "";
    if (!assess.length && !track.length) { out.appendChild(cmpHint(_t("No assessments or measurements for this player yet."))); return; }
    const heading = (text) => out.appendChild(Object.assign(document.createElement("p"), { textContent: text, style: "font-weight:600; margin:14px 0 4px;" }));
    // Evaluaciones: radar con la última de cada temporada (hasta 3, las más recientes) + tabla con todas.
    const withScores = assess.filter((r) => cmpHasScores(r.ratings));
    if (withScores.length) {
      const bySeason = {};
      withScores.forEach((r) => { const l = label(byId[r.player_id]); if (!bySeason[l] || String(r.date) > String(bySeason[l].date)) bySeason[l] = r; });
      const seasons = Object.keys(bySeason).sort().reverse().slice(0, 3);
      heading(_t("Assessments: the latest of each season"));
      cmpDrawRadar(out, seasons.map((l, i) => ({ i, name: l, legend: `${l} · ${bySeason[l].date}`, vals: cmpSectorVals(bySeason[l].ratings) })), _t("Season"));
      if (Object.keys(bySeason).length > 3) out.appendChild(cmpHint(_t("The radar shows the 3 most recent seasons; the table below has all of them."), "font-size:12.5px;"));
      heading(_t("All assessments"));
      out.appendChild(cmpTable([_t("Season"), _t("Date"), ...SECTOR_ORDER.map((s) => _t(CRITERIA[s].label)), "TOT"],
        withScores.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map((r) => {
          const v = cmpSectorVals(r.ratings), tot = v.filter((x) => x !== null);
          return [label(byId[r.player_id]), r.date, ...v.map((x) => (x === null ? "—" : x.toFixed(1))), tot.length ? tot.reduce((a, b) => a + b, 0).toFixed(1) : "—"];
        })));
    }
    // Medidas: criterio × temporada (última medida de cada temporada) + cambio entre las dos últimas.
    if (track.length) {
      const seasons = Array.from(new Set(track.map((e) => label(byId[e.player_id])))).sort();
      const crits = {};
      track.forEach((e) => {
        const ck = `${bulkNorm(e.criterion)}|${bulkNorm(e.unit)}`, c = (crits[ck] = crits[ck] || { label: e.criterion, unit: e.unit || "", by: {} }), l = label(byId[e.player_id]);
        if (!c.by[l] || String(e.date) > String(c.by[l].date)) c.by[l] = e;
      });
      heading(_t("Tracking measurements by season (latest of each season)"));
      out.appendChild(cmpTable([_t("Criterion"), ...seasons, _t("Change")], Object.values(crits).sort((a, b) => Object.keys(b.by).length - Object.keys(a.by).length || a.label.localeCompare(b.label)).map((c) => {
        const vals = seasons.map((s) => (c.by[s] ? Number(c.by[s].result) : null)), have = vals.filter((v) => v !== null);
        let change = "—"; if (have.length > 1) { const d = Math.round((have[have.length - 1] - have[have.length - 2]) * 100) / 100; change = (d > 0 ? "+" : "") + d; }
        return [c.unit ? `${c.label} (${c.unit})` : c.label, ...vals.map((v) => (v === null ? "—" : cmpFmt(v))), change];
      })));
      out.appendChild(cmpHint(_t("“Change” compares the last two seasons that have a value. The app doesn't judge whether higher or lower is better."), "font-size:12px; margin:4px 0 0;"));
    }
    out.appendChild(cmpHint(_t("Seasons are linked by the player's name (as when copying players from another season); if a name changed, the link is lost."), "font-size:12px; margin:8px 0 0;"));
  }

  // ============================================================================
  // 25. COMPARE PLAYERS: BUTTONS
  // Connects tabs, filters and export.
  // ============================================================================

  document.getElementById("cmp-tab-track").addEventListener("click", () => cmpSetMode("track"));
  document.getElementById("cmp-tab-radar").addEventListener("click", () => cmpSetMode("radar"));
  document.getElementById("cmp-tab-evo").addEventListener("click", () => cmpSetMode("evo"));
  document.getElementById("cmp-date").addEventListener("change", cmpRenderTrack);
  document.getElementById("cmp-scope").addEventListener("change", () => { cmpScope = document.getElementById("cmp-scope").value; cmpLoadTrack(); });
  document.getElementById("cmp-evo-player").addEventListener("change", cmpRenderEvo);
  document.getElementById("cmp-export-btn").addEventListener("click", cmpExportExcel);

  // ============================================================================
  // 26. "FILL IN WITH AI" FOR ONE ASSESSMENT
  // Copy a prompt, ask any AI, paste the answer. The app does not call an AI.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Aide IA : on ne peut pas appeler une IA directement depuis cette page,
  // donc le principe est copier/coller -- même logique que le bloc IA de
  // suivi.py côté application de bureau (prompt prêt, puis un bloc de
  // réponse qu'on relit pour remplir le formulaire).
  // -----------------------------------------------------------------------
  function buildAiPrompt() {
    const lines = [
      "You're helping a basketball coach evaluate a player. I'll describe the player and what I've seen from them.",
      "",
      "IMPORTANT — do not score anything yet. First, ask me clarifying questions (age, position, what stood out, weaknesses, how many times you've seen them play...) until you're genuinely confident enough to rate EVERY criterion below. If after asking you still don't have enough to judge a specific criterion, say so and ask one more targeted question about it rather than guessing — only leave a criterion out as a last resort, and tell me which ones and why.",
      "",
      "You can ask your questions in whatever language I'm writing to you in — reply in that same language for the conversation. But once (and only once) I confirm you have enough, your FINAL reply must contain ONLY lines in this exact format, nothing else, no matter what language we spoke in:",
      "key: score",
      "",
      "Score each from 1 (needs a lot of work) to 5 (excellent).",
      "",
    ];
    // Dani, test funcional ronda 30 (hallazgo MEDIO nº10): esto pedía
    // (y parseAiResponse más abajo aplicaba) los 36 criterios SIEMPRE,
    // sin mirar "Show advanced criteria" -- si la casilla estaba
    // apagada, hasta la mitad de las notas que la IA devolvía quedaban
    // invisibles en el formulario (esa sección ni se dibuja), pero
    // igual contaban en sectorAverage()/overallAverage() y, por tanto,
    // en el PDF -- el propio texto del botón invita a "revisar antes de
    // guardar", pero no había forma de revisar lo que no se veía. Ahora
    // el prompt (y lo que se acepta de la respuesta) respeta la misma
    // casilla que ya decide qué se DIBUJA -- mismo criterio, línea
    // 1333 de este archivo.
    SECTOR_ORDER.forEach((sectKey) => {
      const sect = CRITERIA[sectKey];
      Object.keys(sect.groups).forEach((grpKey) => {
        sect.groups[grpKey].items.forEach((item, i) => {
          if (!els.advancedToggle.checked && !item.basic) return;
          lines.push(`${sectKey}.${grpKey}.${i}: ${item.text}`);
        });
      });
    });
    return lines.join("\n");
  }

  function parseAiResponse(text) {
    const found = {};
    text.split("\n").forEach((line) => {
      const m = line.match(/^([a-z_]+)\.([a-z_]+)\.(\d+)\s*:\s*(\d)/i);
      if (!m) return;
      const [, sectKey, grpKey, idx, score] = m;
      if (!currentRatings[sectKey] || !currentRatings[sectKey][grpKey]) return;
      const i = parseInt(idx, 10), v = Math.max(1, Math.min(5, parseInt(score, 10)));
      const item = CRITERIA[sectKey] && CRITERIA[sectKey].groups[grpKey] && CRITERIA[sectKey].groups[grpKey].items[i];
      if (!item) return;
      if (!els.advancedToggle.checked && !item.basic) return; // no aplicar (ni contar) lo que no se puede ver ni revisar
      currentRatings[sectKey][grpKey][i] = v;
      found[`${sectKey}.${grpKey}.${idx}`] = v;
    });
    return Object.keys(found).length;
  }

  document.getElementById("ai-toggle-link").addEventListener("click", (e) => {
    e.preventDefault();
    const section = document.getElementById("ai-section");
    const open = section.style.display === "block";
    section.style.display = open ? "none" : "block";
    e.target.textContent = open ? "▸ Fill in with AI" : "▾ Fill in with AI";
  });

  document.getElementById("copy-ai-prompt-btn").addEventListener("click", async () => {
    const text = buildAiPrompt();
    try {
      await navigator.clipboard.writeText(text);
      showMessage("Prompt copied — paste it into any AI chat.", "success");
    } catch (e) {
      showMessage("Couldn't copy automatically — select and copy the prompt manually.", "error");
    }
  });

  document.getElementById("fill-from-ai-btn").addEventListener("click", () => {
    const text = document.getElementById("ai-response-input").value;
    if (!text.trim()) { showMessage("Paste the AI's reply first.", "error"); return; }
    const count = parseAiResponse(text);
    if (count === 0) { showMessage("Couldn't find any recognizable scores in that text.", "error"); return; }
    fillFormFromRatings();
    applyAdvancedVisibility();
    showMessage(_t("Filled in {n} criteria from the AI reply — review before saving.", { n: count }), "success");
  });

  // ============================================================================
  // 27. BUTTONS, LOG OUT AND PAGE START
  // Connects the main buttons and starts the page.
  // ============================================================================

  els.newBtn.addEventListener("click", openNew);
  els.cancelBtn.addEventListener("click", () => { els.formArea.style.display = "none"; });
  els.saveBtn.addEventListener("click", saveAssessment);
  document.getElementById("pdf-btn").addEventListener("click", generatePdf);
  document.getElementById("excel-btn").addEventListener("click", exportHistoryToExcel);
  els.deleteBtn.addEventListener("click", deleteAssessment);
  els.playerSelect.addEventListener("change", () => { els.formArea.style.display = "none"; loadHistory(); loadTracking(); });


els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    buildForm();
    buildChart();
    try { setAssessTab(sessionStorage.getItem("pivot-assess-tab") || "eval"); } catch (e) { setAssessTab("eval"); }
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) await loadTree();
  }
  init();
