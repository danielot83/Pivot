/*
 * modules/roster/roster.js
 *
 * Roster: the players of each team. Create and edit teams, add players one by one, edit any cell in
 * place, open a player's full profile, import and export Excel, print a PDF, and copy players from
 * another season.
 *
 * Contents of this file (search for the title):
 *   1. Connection and small helpers
 *   2. Table columns
 *   3. Page elements and current state
 *   4. Checks and messages
 *   5. "Columns" menu
 *   6. Team and season picker
 *   7. Edit or delete a team
 *   8. Changing team
 *   9. Club and permissions
 *  10. Player table
 *  11. Player profile window
 *  12. Rows and in-place editing
 *  13. "Add a player" panel
 *  14. Delete a player
 *  15. Export to PDF and Excel
 *  16. Import from Excel
 *  17. Import and export buttons
 *  18. Example teams
 *  19. Copy players from another season
 *  20. Buttons, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION AND SMALL HELPERS
  // Connects to the database (Supabase). filterByCategory / filterByGender add the team's category
  // and gender to a query; an empty value means "no category", not "any".
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";

  // La categoría ahora separa de verdad a los jugadores (step59) -- un
  // pequeño helper para no repetir el if/else de "null vs texto" en
  // cada consulta que filtra por temporada+equipo+categoría. El género
  // (step62) se filtra con el mismo criterio.
  function filterByCategory(query, category) {
    return category ? query.eq("team_category", category) : query.is("team_category", null);
  }
  function filterByGender(query, gender) {
    return gender ? query.eq("team_gender", gender) : query.is("team_gender", null);
  }
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // ============================================================================
  // 2. TABLE COLUMNS
  // Which columns the player table can show, which ones this browser shows, and in what order. The
  // choice is remembered on this device only.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Colonnes possibles -- l'utilisateur choisit lesquelles voir (menu
  // "Columns"), gardé en mémoire d'une visite à l'autre via localStorage.
  // ---------------------------------------------------------------------
  const POSITIONS = ["", "PG (Base)", "SG (Escolta)", "SF (Alero)", "PF (Ala-Pívot)", "C (Pívot)"];

  const COLUMN_DEFS = [
    { key: "jersey_number", label: "Number", default: true, type: "text" },
    { key: "first_name", label: "First name", default: true, type: "text" },
    { key: "last_name", label: "Last name", default: true, type: "text" },
    { key: "birth_year", label: "Birth year", default: false, type: "number" },
    { key: "category", label: "Position", default: true, type: "select", options: POSITIONS },
    { key: "gender", label: "Gender", default: false, type: "select", options: ["", "Girl", "Boy"] },
    { key: "license_number", label: "License #", default: false, type: "text" },
    { key: "has_license", label: "Ready", default: true, type: "checkbox" },
    { key: "active", label: "Active", default: true, type: "checkbox" },
    { key: "dues_paid", label: "Cotisation", default: true, type: "checkbox" },
    { key: "visibility", label: "Who sees them", default: true, type: "select", options: ["team", "private"] },
  ];
  const FORM_FIELDS = ["first_name","last_name","birth_year","category","jersey_number","gender","license_number"];

  function loadVisibleColumns() {
    const saved = localStorage.getItem("pivot_roster_columns");
    if (saved) { try { return JSON.parse(saved); } catch (e) {} }
    return COLUMN_DEFS.filter((c) => c.default).map((c) => c.key);
  }
  function saveVisibleColumns(keys) {
    localStorage.setItem("pivot_roster_columns", JSON.stringify(keys));
  }
  let visibleColumns = loadVisibleColumns();

  function loadColumnOrder() {
    const saved = localStorage.getItem("pivot_roster_column_order");
    let order = [];
    if (saved) { try { order = JSON.parse(saved); } catch (e) {} }
    // On complète avec les colonnes qui manqueraient (nouvelles colonnes
    // ajoutées après que quelqu'un ait déjà personnalisé son ordre).
    COLUMN_DEFS.forEach((c) => { if (!order.includes(c.key)) order.push(c.key); });
    return order.filter((k) => COLUMN_DEFS.some((c) => c.key === k));
  }
  function saveColumnOrder(order) {
    localStorage.setItem("pivot_roster_column_order", JSON.stringify(order));
  }
  let columnOrder = loadColumnOrder();

  // Une seule fonction dont tout le monde se sert (tableau, Excel, PDF)
  // pour "quelles colonnes, dans quel ordre" -- comme ça, exporter
  // correspond toujours exactement à ce que le tableau montre.
  function orderedVisibleColumns() {
    return columnOrder.map((k) => COLUMN_DEFS.find((c) => c.key === k)).filter((c) => c && visibleColumns.includes(c.key));
  }

  // ============================================================================
  // 3. PAGE ELEMENTS AND CURRENT STATE
  // Shortcuts to the parts of the page, plus what is selected right now: club, season, team,
  // category, gender and the user's role.
  // ============================================================================

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    tree: document.getElementById("tree"),
    currentSelection: document.getElementById("current-selection"),
    addBtn: document.getElementById("add-btn"),
    columnsBtn: document.getElementById("columns-btn"),
    columnsPanel: document.getElementById("columns-panel"),
    panel: document.getElementById("panel"),
    saveBtn: document.getElementById("save-btn"),
    cancelBtn: document.getElementById("cancel-btn"),
    tableHead: document.getElementById("table-head"),
    body: document.getElementById("players-body"),
    emptyState: document.getElementById("empty-state"),
    msg: document.getElementById("msg"),
  };

  let currentOrgId = null;
  let currentUserId = null;
  let canValidateAssociations = false;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let currentSeason = null;
  let currentTeam = null;
  let currentTeamCategory = ""; // categoría del equipo actualmente seleccionado (U8, U10... o "" si no aplica)
  let currentTeamGender = ""; // Boys/Girls/Mixed
  let logoRequestToken = 0; // se incrementa cada vez que se pide un logo -- para descartar respuestas viejas que llegan tarde
  let lastTreeRows = [];
  let currentRosterPlayers = []; // último roster cargado (equipo/temporada/categoría/género actuales) -- para validar dorsales duplicados sin volver a preguntar a la base

  // ============================================================================
  // 4. CHECKS AND MESSAGES
  // Validates the shirt number, builds the team name used in file names, and shows the success or
  // error bar.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgo BAJO): no había ninguna
  // validación de dorsal -- aceptaba texto no numérico, vacío, o
  // repetido entre jugadores del MISMO equipo (dos jugadores con el
  // mismo número, sin ningún aviso). Vacío sigue permitido (dorsal
  // todavía no asignado); si se escribe algo, tiene que ser un número, y
  // no puede coincidir con el de otro jugador activo del mismo roster
  // que se está viendo ahora mismo.
  function jerseyNumberError(value, excludePlayerId) {
    if (value === null || value === undefined || value === "") return null;
    if (!/^\d+$/.test(String(value).trim())) return "Jersey number must be a whole number.";
    const dupe = currentRosterPlayers.find((p) => p.id !== excludePlayerId && p.active !== false && String(p.jersey_number || "").trim() === String(value).trim());
    if (dupe) return `#${value} is already ${dupe.first_name} ${dupe.last_name}'s number on this team.`;
    return null;
  }

  // A petición de Dani: dos equipos del mismo club pueden llamarse igual
  // (p.ej. "DEL basket Saint Sulpice" en U8 y en U10) -- los nombres de los
  // ficheros exportados (PDF/Excel) usaban solo el nombre del equipo y
  // pisaban un fichero con el otro (el navegador los distinguía solo con
  // "(1)"). Esta función arma un nombre que incluye también categoría y
  // género cuando existen, para que cada export salga con un nombre único.
  function teamFileLabel() {
    return [currentTeam, currentTeamCategory, currentTeamGender].filter(Boolean).join(" ");
  }

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }
  function clearMessage() { els.msg.className = "msg"; els.msg.textContent = ""; }

  // ============================================================================
  // 5. "COLUMNS" MENU
  // Tick or untick columns and drag them into another order; the table header follows.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Menu des colonnes
  // ---------------------------------------------------------------------
  function renderColumnsMenu() {
    els.columnsPanel.innerHTML = "";
    columnOrder.forEach((key, idx) => {
      const col = COLUMN_DEFS.find((c) => c.key === key);
      if (!col) return;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; align-items:center; gap:4px;";

      const label = document.createElement("label");
      label.style.cssText = "flex:1; display:flex; align-items:center; gap:8px; font-size:13px; padding:4px 0; cursor:pointer;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = visibleColumns.includes(col.key);
      cb.addEventListener("change", () => {
        visibleColumns = cb.checked
          ? [...visibleColumns, col.key]
          : visibleColumns.filter((k) => k !== col.key);
        saveVisibleColumns(visibleColumns);
        renderTableHead();
        loadPlayers();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(col.label));
      row.appendChild(label);

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.textContent = "↑";
      upBtn.title = "Move up";
      upBtn.disabled = idx === 0;
      upBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === 0 ? " opacity:0.3; cursor:default;" : "");
      upBtn.addEventListener("click", () => {
        [columnOrder[idx - 1], columnOrder[idx]] = [columnOrder[idx], columnOrder[idx - 1]];
        saveColumnOrder(columnOrder);
        renderColumnsMenu();
        renderTableHead();
        loadPlayers();
      });
      row.appendChild(upBtn);

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.textContent = "↓";
      downBtn.title = "Move down";
      downBtn.disabled = idx === columnOrder.length - 1;
      downBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === columnOrder.length - 1 ? " opacity:0.3; cursor:default;" : "");
      downBtn.addEventListener("click", () => {
        [columnOrder[idx + 1], columnOrder[idx]] = [columnOrder[idx], columnOrder[idx + 1]];
        saveColumnOrder(columnOrder);
        renderColumnsMenu();
        renderTableHead();
        loadPlayers();
      });
      row.appendChild(downBtn);

      els.columnsPanel.appendChild(row);
    });
  }
  els.columnsBtn.addEventListener("click", () => els.columnsPanel.classList.toggle("open"));

  function renderTableHead() {
    els.tableHead.innerHTML = "";
    orderedVisibleColumns().forEach((c) => {
      const th = document.createElement("th");
      th.textContent = c.label;
      els.tableHead.appendChild(th);
    });
    els.tableHead.appendChild(document.createElement("th"));
  }

  // ============================================================================
  // 6. TEAM AND SEASON PICKER
  // Reads every season and team of the club, draws the selector bar and fills the card of the
  // selected team (name, logo, number of players).
  // ============================================================================

  // ---------------------------------------------------------------------
  // Arbre saison / équipe
  // ---------------------------------------------------------------------
  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return; }
    const { data: teamRows } = await supabaseClient
      .from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);

    const rows = mergeTeamRows(data, teamRows);
    lastTreeRows = rows;

    // El coach activo debería ver "su" equipo directo, no una pantalla
    // vacía pidiéndole que elija -- así que si todavía no hay nada
    // seleccionado, recuperamos el último equipo que usó en este club
    // (guardado la última vez que eligió uno), o si es la primera vez,
    // el primero disponible.
    if (!currentSeason && !currentTeam && rows.length > 0) {
      let restored = null;
      try {
        const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${currentOrgId}`) || "null");
        if (saved && rows.some((r) => r.season === saved.season && r.team === saved.team && (r.team_category || "") === (saved.category || "") && (r.team_gender || "") === (saved.gender || ""))) restored = { season: saved.season, team: saved.team, team_category: saved.category || "", team_gender: saved.gender || "" };
      } catch (e) { /* stockage illisible -- pas grave, on retombe sur le premier de la liste */ }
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
    // El período es solo informativo (Jul del primer año a Jun del
    // segundo) -- no cambia cómo se calculan las temporadas en ningún
    // otro lado, es únicamente el texto que se muestra acá.

    // Primero se intenta el logo propio de ESTE equipo (si alguien lo
    // subió al crearlo) -- si no existe, se cae al logo del club (el
    // mismo de Settings). Si tampoco hay logo de club, se muestra el
    // balón de reemplazo -- y siempre se resetea a eso ANTES de
    // intentar, para no dejar puesto por error el logo del equipo
    // anterior mientras carga el nuevo.
    const BALL_ICON_HTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
    const iconEl = document.getElementById("tsc-selected-icon");
    iconEl.innerHTML = BALL_ICON_HTML;
    // Ficha de "esta llamada es la más reciente" -- si cambiás de
    // equipo rápido, una respuesta vieja que llega tarde ya no puede
    // pisar lo que se ve ahora (antes se podía quedar el logo de otro
    // equipo si esa carga vieja terminaba después que la nueva).
    logoRequestToken++;
    const myLogoToken = logoRequestToken;
    const teamLogoUrl = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/teams/${encodeURIComponent(currentTeam)}.png?t=${Date.now()}`;
    const teamImg = new Image();
    teamImg.onload = () => { if (myLogoToken === logoRequestToken) iconEl.innerHTML = `<img src="${teamLogoUrl}" alt="" />`; };
    teamImg.src = teamLogoUrl;
  }

  // ============================================================================
  // 7. EDIT OR DELETE A TEAM
  // "Edit" opens the shared dialog (shared/navigation/edit-team.js). "Delete" removes the team's
  // players after the user confirms.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Un solo botón "✎ Edit" -- nombre, categoría, género y logo, todo en
  // el mismo cuadro, en vez de tres botones aparte que se apretaban en
  // la fila y no se veían bien.
  // -----------------------------------------------------------------------
  function openEditTeamDialog() { // el diálogo y el guardado, comunes a todos los módulos: shared/navigation/edit-team.js
    pivotOpenEditTeamDialog({
      client: supabaseClient, orgId: currentOrgId, team: { season: currentSeason, team: currentTeam, category: currentTeamCategory, gender: currentTeamGender },
      onSaved: async (t) => {
        currentTeam = t.team; currentTeamCategory = t.category; currentTeamGender = t.gender;
        renderCurrentSelection(); await loadTree(); await loadPlayers();
        showMessage("Team updated.", "success");
      },
    });
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeam(currentSeason, currentTeam, currentTeamCategory));

  async function deleteTeam(season, team, category) {
    const gender = currentTeamGender;
    const teamLabel = `${team}${category ? " (" + category + ")" : ""}${gender ? " " + _t(gender) : ""}`;
    if (!await pivotConfirm(_t(`Remove "{label}" ({season}) and all its players? This can't be undone.`, { label: teamLabel, season }))) return;
    const { error } = await filterByGender(filterByCategory(
      supabaseClient.from("players").delete().eq("organization_id", currentOrgId).eq("season", season).eq("team", team),
      category
    ), gender);
    if (error) { showMessage(error.message, "error"); return; }
    await filterByGender(filterByCategory(
      supabaseClient.from("teams").delete().eq("organization_id", currentOrgId).eq("season", season).eq("team", team),
      category
    ), gender);

    // Si ya no queda NINGUNA fila con este nombre de equipo (ninguna
    // temporada/categoría/género), reseteamos su logo al balón --
    // así, si más adelante se reutiliza el mismo nombre, no aparece un
    // logo viejo que ya no corresponde a nada.
    const { data: stillExists } = await supabaseClient.from("players").select("id").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    const { data: stillExistsTeams } = await supabaseClient.from("teams").select("season").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    if ((!stillExists || stillExists.length === 0) && (!stillExistsTeams || stillExistsTeams.length === 0)) {
      try { await resetTeamLogoToBall(supabaseClient, currentOrgId, team); } catch (e) { /* si falla, no es motivo para trabar el borrado del equipo */ }
    }

    if (season === currentSeason && team === currentTeam && (category || "") === (currentTeamCategory || "")) { currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = ""; }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
    if (!currentTeam) { els.body.innerHTML = ""; renderCurrentSelection(); }
  }

  // ============================================================================
  // 8. CHANGING TEAM
  // Remembers the chosen team and reloads the table for it.
  // ============================================================================

  function selectSeasonTeam(season, team) {
    currentSeason = season;
    currentTeam = team;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* pas grave si le stockage est plein/bloqué */ }
    renderCurrentSelection();
    loadTree();
    loadPlayers();
  }

  function renderCurrentSelection() {
    els.currentSelection.textContent = currentTeam ? `${currentTeam} — ${currentSeason}` : "Pick a season/team above, or create a new one.";
  }

  // ============================================================================
  // 9. CLUB AND PERMISSIONS
  // Finds the active club and the user's role, which decides what they may edit or delete.
  // ============================================================================



  // ---------------------------------------------------------------------
  // Club
  // ---------------------------------------------------------------------
  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator").eq("id", currentUserId).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    canValidateAssociations = isPlatformController || !!(profRow && profRow.is_association_validator);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    const { data, error } = await supabaseClient
      .from("memberships").select("organization_id, role, status, organizations(name, is_active)").eq("status", "active").eq("user_id", currentUserId);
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

  // ============================================================================
  // 10. PLAYER TABLE
  // Reads the players of the selected team and draws one row per player.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Joueurs : chargement + rendu, avec édition directe dans les cellules
  // ---------------------------------------------------------------------
  async function loadPlayers() {
    if (!currentOrgId || !currentSeason || !currentTeam) return;
    // Dani (2026-10-12, step93): "guest" = alguien agregado desde Match day
    // para un solo partido suelto, nunca realmente del equipo -- se excluye
    // de esta lista a propósito (distinto de "active=false", que SÍ sigue
    // apareciendo acá en gris -- ver el comentario de step93_guest_players.sql).
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("*")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam).eq("guest", false),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { showMessage(error.message, "error"); return; }
    renderPlayers(data || []);
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = (data || []).length;
  }

  function renderPlayers(players) {
    currentRosterPlayers = players;
    els.body.innerHTML = "";
    els.emptyState.style.display = players.length === 0 ? "block" : "none";
    players.forEach((p) => els.body.appendChild(renderRow(p)));
  }


  // -----------------------------------------------------------------------
  // Ficha del jugador (2026-11-07): todo lo que la app sabe de un jugador en
  // un solo sitio (datos, asistencia, partidos con estadísticas, evaluaciones).
  // Solo lee; para editar siguen las celdas de la tabla.
  // -----------------------------------------------------------------------
  function ppEsc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // ============================================================================
  // 11. PLAYER PROFILE WINDOW
  // Opens when a name is clicked: personal data, attendance, matches, stats and assessments of that
  // player in one place. Read-only.
  // ============================================================================

  async function openPlayerProfile(p) {
    if (document.getElementById("pp-overlay")) return;
    const ov = document.createElement("div");
    ov.className = "pp-overlay"; ov.id = "pp-overlay";
    const fullName = `${p.first_name || ""} ${p.last_name || ""}`.trim();
    const infoCols = COLUMN_DEFS.filter((c) => !["first_name", "last_name", "visibility"].includes(c.key));
    const info = infoCols.map((c) => {
      const v = p[c.key];
      if (v === null || v === undefined || v === "") return "";
      const shown = c.type === "checkbox" ? (v ? _t("Yes") : _t("No")) : formatCellValue(v, c);
      return `<div><small>${ppEsc(_t(c.label))}</small>${ppEsc(shown)}</div>`;
    }).join("");
    ov.innerHTML = `<div class="pp-modal" role="dialog" aria-modal="true">
      <div class="pp-head"><div><h2 data-i18n-skip>${p.jersey_number ? "#" + ppEsc(p.jersey_number) + " " : ""}${ppEsc(fullName)}</h2><div class="pp-sub" data-i18n-skip>${ppEsc(currentTeam || "")} · ${ppEsc(currentSeason || "")}</div></div>
        <button type="button" class="btn btn-secondary" id="pp-close">Close</button></div>
      <div class="pp-body">
        <div class="pp-kv">${info}</div>
        <div id="pp-att"><h3>Attendance</h3><div class="pp-muted">Loading…</div></div>
        <div id="pp-stats"><h3>Matches</h3><div class="pp-muted">Loading…</div></div>
        <div id="pp-assess"><h3>Assessments</h3><div class="pp-muted">Loading…</div></div>
      </div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector("#pp-close").addEventListener("click", close);
    const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

    // ---- asistencia ----
    try {
      const { data: att } = await supabaseClient.from("attendance").select("status, match_id, training_id, event_id").eq("player_id", p.id);
      const rows = att || [];
      const by = { present: 0, late: 0, absent: 0, excused: 0, coach: 0, ot: 0 };
      rows.forEach((r) => { if (by[r.status] !== undefined) by[r.status]++; });
      const counted = by.present + by.late + by.absent + by.excused;
      const pct = counted ? Math.round(((by.present + by.late) / counted) * 100) : null;
      const tile = (n, label) => `<div class="pp-tile"><b>${n}</b><span>${ppEsc(label)}</span></div>`;
      // desglose por tipo: entrenos / partidos / eventos (solo los que tienen filas)
      const typeOf = (r) => (r.training_id ? "t" : r.match_id ? "m" : r.event_id ? "e" : null);
      const tb = { t: [0, 0], m: [0, 0], e: [0, 0] };
      rows.forEach((r) => { const k = typeOf(r); if (!k) return; if (r.status === "present" || r.status === "late") { tb[k][0]++; tb[k][1]++; } else if (r.status === "absent" || r.status === "excused") tb[k][1]++; });
      const tLabel = { t: _t("Trainings"), m: _t("Matches"), e: _t("Events") };
      const byType = ["t", "m", "e"].filter((k) => tb[k][1] > 0).map((k) => tile(Math.round((tb[k][0] / tb[k][1]) * 100) + "%", `${tLabel[k]} · ${tb[k][0]}/${tb[k][1]}`)).join("");
      ov.querySelector("#pp-att").innerHTML = `<h3>${ppEsc(_t("Attendance"))}</h3>` + (rows.length === 0 ? `<div class="pp-muted">${ppEsc(_t("No attendance recorded for this player yet."))}</div>`
        : `<div class="pp-tiles">${tile(pct === null ? "—" : pct + "%", _t("Attended (present or late)"))}${tile(by.present, _t("Present"))}${tile(by.late, _t("Late"))}${tile(by.absent, _t("Absent"))}${tile(by.excused, _t("Excused"))}${by.coach + by.ot ? tile(by.coach + by.ot, _t("Coach") + " / " + _t("OT||status letter: table official")) : ""}</div>${byType ? `<div class="pp-tiles" style="margin-top:8px;">${byType}</div>` : ""}`);
    } catch (e) { ov.querySelector("#pp-att").innerHTML = `<h3>${ppEsc(_t("Attendance"))}</h3><div class="pp-muted">—</div>`; }

    // ---- partidos ----
    // Solo se enseñan las estadísticas que de verdad se midieron: la BD guarda 0
    // por defecto en puntos/rebotes/asistencias/faltas/tiros, así que un partido
    // donde solo se anotaron puntos tiene "0 rebotes" para todos. Una estadística
    // cuenta como medida en un partido si algún jugador de ese partido tiene un
    // valor distinto de 0 (stat-measured.js). Las columnas que nunca se midieron
    // para este jugador no aparecen, y las medias solo usan partidos con dato.
    try {
      const { data: st } = await supabaseClient.from("match_player_stats").select("match_id, minutes, points, rebounds, assists, fouls, made_1, made_2, made_3, periods_played, periods_sub, started, custom_stats").eq("player_id", p.id);
      const stats = (st || []);
      let matchesById = {};
      let allRows = [];
      // Paquete F (alinear con Estadísticas): un partido en que el jugador estuvo Presente/Tarde cuenta como jugado
      // aunque no tenga fila de estadísticas (o la fila sea todo ceros): es un 0 real en las medias.
      let attIds = [];
      try {
        const { data: am } = await supabaseClient.from("attendance").select("match_id, status").eq("player_id", p.id).in("status", ["present", "late"]);
        attIds = (am || []).map((a) => a.match_id).filter(Boolean);
      } catch (e) { attIds = []; }
      if (stats.length || attIds.length) {
        const ids = [...new Set(stats.map((r) => r.match_id).concat(attIds))];
        const { data: ms } = await supabaseClient.from("matches").select("id, date, opponent").in("id", ids);
        (ms || []).forEach((m) => { matchesById[m.id] = m; });
        // filas de TODOS los jugadores de esos partidos (para saber qué se midió)
        for (let i = 0; i < ids.length; i += 25) {
          const { data: chunk } = await supabaseClient.from("match_player_stats").select("match_id, player_id, started, minutes, periods_played, points, rebounds, assists, fouls, made_1, made_2, made_3, custom_stats").in("match_id", ids.slice(i, i + 25));
          allRows = allRows.concat(chunk || []);
        }
      }
      // partidos del equipo en esa temporada ya jugados (para "jugó X de Y")
      let teamMatchCount = null;
      try {
        let mq = supabaseClient.from("matches").select("id, date").eq("organization_id", currentOrgId).eq("season", p.season || currentSeason).eq("team", p.team || currentTeam);
        const tcat = p.team_category !== undefined ? p.team_category : (currentTeamCategory || null), tg = p.team_gender !== undefined ? p.team_gender : (currentTeamGender || null);
        mq = tcat ? mq.eq("team_category", tcat) : mq.is("team_category", null);
        mq = tg ? mq.eq("team_gender", tg) : mq.is("team_gender", null);
        const { data: tm } = await mq;
        const todayStr = pivotToday();
        teamMatchCount = (tm || []).filter((m) => String(m.date) <= todayStr).length;
      } catch (e) { teamMatchCount = null; }
      let customDefs = [];
      try {
        const { data: mf } = await supabaseClient.from("match_stat_fields").select("key, label, position, enabled").eq("organization_id", currentOrgId).eq("enabled", true).order("position");
        customDefs = mf || [];
      } catch (e) { /* sin campos personalizados */ }
      const measured = PPMeasured.measuredByMatch(allRows);
      // "jugó de verdad" (no solo convocado): mismo criterio que Estadísticas
      const played = (r) => r.started || r.minutes != null || r.periods_played != null || r.periods_sub != null
        || ["points", "rebounds", "assists", "fouls", "made_1", "made_2", "made_3"].some((f) => Number(r[f] || 0) !== 0)
        || (r.custom_stats && Object.keys(r.custom_stats).some((k) => Number(r.custom_stats[k] || 0) !== 0));
      const inList = stats.filter((r) => matchesById[r.match_id]);
      const list = inList.filter(played).sort((a, b) => String(matchesById[a.match_id].date).localeCompare(String(matchesById[b.match_id].date)));
      const attSet = new Set(attIds.filter((id) => matchesById[id]));
      const playedIds = new Set(list.map((r) => r.match_id));
      attSet.forEach((id) => playedIds.add(id));
      const rowByMatch = {};
      stats.forEach((r) => { rowByMatch[r.match_id] = r; });
      const calledOnly = inList.filter((r) => !played(r) && !attSet.has(r.match_id)).length;
      const cols = [
        { f: "minutes", h: _t("MIN||player profile column") }, { f: "points", h: _t("PTS||player profile column") },
        { f: "rebounds", h: _t("REB||player profile column") }, { f: "assists", h: _t("AST||player profile column") },
        { f: "fouls", h: _t("PF||player profile column") }, { f: "made_1", h: _t("1PM") }, { f: "made_2", h: _t("2PM") }, { f: "made_3", h: _t("3PM") },
      ].concat(customDefs.map((d) => ({ f: "custom:" + d.key, h: d.label, user: true })));
      const val = (r, f) => (f === "minutes" ? (r.minutes == null ? null : Number(r.minutes)) : PPMeasured.value(measured, r, f));
      const shown = cols.filter((c) => list.some((r) => val(r, c.f) !== null));
      const hasPer = list.some((r) => r.periods_played != null);
      const cell = (v) => (v === null ? "—" : (Number.isInteger(v) ? String(v) : v.toFixed(1)));
      // Media por partido = como en Estadísticas: partidos JUGADOS (con datos o Presente) en los que esa estadística se midió
      // (algún jugador del partido tiene valor); sin fila o con ceros = 0 real. Minutos y periodos: solo filas con dato.
      const avgOf = (f) => {
        if (f === "minutes" || f === "periods_played") { const vs = list.map((r) => val(r, f)).filter((v) => v !== null); return vs.length ? (vs.reduce((a, v) => a + v, 0) / vs.length).toFixed(1) : "—"; }
        let sum = 0, n = 0;
        playedIds.forEach((mid) => {
          if (!(measured[mid] && measured[mid][f])) return;
          const r = rowByMatch[mid]; const v = r ? PPMeasured.value(measured, r, f) : null;
          sum += v === null ? 0 : v; n++;
        });
        return n ? (sum / n).toFixed(1) : "—";
      };
      // Tiempo de juego frente al resto del equipo (solo con datos reales)
      const realRow = (r) => r.started || r.minutes != null || r.periods_played != null;
      const avgN = (arr) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null);
      const mine = (key) => avgN(list.map((r) => (r[key] == null ? null : Number(r[key]))).filter((v) => v !== null));
      const team = (key) => avgN(allRows.filter(realRow).map((r) => (r[key] == null ? null : Number(r[key]))).filter((v) => v !== null));
      const f1 = (v) => (v === null ? "—" : (Number.isInteger(v) ? String(v) : v.toFixed(1)));
      const ptile = (n, label) => `<div class="pp-tile"><b>${n}</b><span>${ppEsc(label)}</span></div>`;
      let timeTiles = "";
      if (list.length) {
        timeTiles += ptile(teamMatchCount ? `${playedIds.size}/${teamMatchCount}` : String(playedIds.size), _t("Matches played"));
        const myPer = mine("periods_played"), tmPer = team("periods_played"), myMin = mine("minutes"), tmMin = team("minutes");
        if (myPer !== null) timeTiles += ptile(f1(myPer) + (tmPer !== null ? ` / ${f1(tmPer)}` : ""), _t("Periods per match (player / team avg)"));
        if (myMin !== null) timeTiles += ptile(f1(myMin) + (tmMin !== null ? ` / ${f1(tmMin)}` : ""), _t("Minutes per match (player / team avg)"));
        const starts = list.filter((r) => r.started).length;
        if (starts) timeTiles += ptile(String(starts), _t("Started"));
      }
      const noteBits = [];
      const anyDash = list.some((r) => shown.some((c) => val(r, c.f) === null));
      if (list.length && anyDash) noteBits.push(_t("A “—” means it wasn't recorded in that match and it doesn't count in the average."));
      if (calledOnly > 0) noteBits.push(_t(calledOnly === 1 ? "{n} match where the player was called up but has no recorded play isn't listed." : "{n} matches where the player was called up but has no recorded play aren't listed.", { n: calledOnly }));
      ov.querySelector("#pp-stats").innerHTML = `<h3>${ppEsc(_t("Matches"))}</h3>` + (timeTiles ? `<div class="pp-tiles" style="margin-bottom:10px;">${timeTiles}</div>` : "") + (list.length === 0 ? `<div class="pp-muted">${ppEsc(_t("No match stats saved for this player yet."))}</div>` + (calledOnly > 0 ? `<div class="pp-note">${ppEsc(noteBits[noteBits.length - 1])}</div>` : "")
        : (shown.length === 0 && !hasPer ? `<div class="pp-muted">${ppEsc(_t("{n} match(es) played, no individual stats recorded yet.", { n: list.length }))}</div>`
        : `<div class="pp-table-wrap"><table class="pp-table"><thead><tr><th>${ppEsc(_t("Match"))}</th>${shown.map((c) => `<th${c.user ? " data-i18n-skip" : ""}>${ppEsc(c.h)}</th>`).join("")}${hasPer ? `<th>${ppEsc(_t("Per.||player profile column"))}</th>` : ""}</tr></thead><tbody>`
          + list.map((r) => { const m = matchesById[r.match_id]; return `<tr><td data-i18n-skip>${ppEsc(fmt(m.date))} · ${ppEsc(m.opponent || "")}</td>${shown.map((c) => `<td>${cell(val(r, c.f))}</td>`).join("")}${hasPer ? `<td>${r.periods_played ?? "—"}${r.periods_sub ? " (" + r.periods_sub + ")" : ""}</td>` : ""}</tr>`; }).join("")
          + `</tbody><tfoot><tr><td>${ppEsc(_t("Average per match"))}</td>${shown.map((c) => `<td>${avgOf(c.f)}</td>`).join("")}${hasPer ? `<td>${avgOf("periods_played")}</td>` : ""}</tr></tfoot></table></div>`
          + noteBits.map((n) => `<div class="pp-note pp-muted">${ppEsc(n)}</div>`).join("")));
    } catch (e) { ov.querySelector("#pp-stats").innerHTML = `<h3>${ppEsc(_t("Matches"))}</h3><div class="pp-muted">—</div>`; }

    // ---- evaluaciones ----
    try {
      const { data: as } = await supabaseClient.from("player_assessments").select("id, date, location, positive_points, negative_points, to_improve, ratings").eq("player_id", p.id).order("date", { ascending: false });
      const list = (as || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const last = list[0];
      ov.querySelector("#pp-assess").innerHTML = `<h3>${ppEsc(_t("Assessments"))}</h3>` + (!last ? `<div class="pp-muted">${ppEsc(_t("No assessments yet for this player."))}</div>`
        : `<div class="pp-note">${ppEsc(_t("{n} assessment(s) · latest: {date}", { n: list.length, date: fmt(last.date) }))}</div>`
          + (last.positive_points ? `<div class="pp-note"><b>${ppEsc(_t("Positive points"))}:</b> <span data-i18n-skip>${ppEsc(last.positive_points)}</span></div>` : "")
          + (last.negative_points ? `<div class="pp-note"><b>${ppEsc(_t("Points to watch"))}:</b> <span data-i18n-skip>${ppEsc(last.negative_points)}</span></div>` : "")
          + (last.to_improve ? `<div class="pp-note"><b>${ppEsc(_t("To improve||assessment export column"))}:</b> <span data-i18n-skip>${ppEsc(last.to_improve)}</span></div>` : "")
          + (function () {
            // evolución por sector: última frente a la anterior (media 0-5 de lo valorado)
            const SECT = [["technique", "Technique"], ["intelligence", "Basketball IQ"], ["personnalite", "Personality"], ["comportement", "Behaviour"]];
            const avg = (row, k) => { let sum = 0, n = 0; const g = (row && row.ratings && row.ratings[k]) || {}; Object.keys(g).forEach((gk) => (g[gk] || []).forEach((v) => { if (v !== null && v !== undefined && !isNaN(Number(v))) { sum += Number(v); n++; } })); return n ? sum / n : null; };
            const prev = list[1];
            const trs = SECT.map(([k, label]) => { const a = avg(last, k); if (a === null) return ""; const b = prev ? avg(prev, k) : null; const d = b === null ? null : a - b;
              const dTxt = d === null ? "" : (Math.abs(d) < 0.05 ? "＝" : (d > 0 ? "▲ +" : "▼ ") + d.toFixed(1));
              return `<tr><td>${ppEsc(_t(label))}</td><td>${a.toFixed(1)}</td><td>${b === null ? "—" : b.toFixed(1)}</td><td>${dTxt}</td></tr>`; }).join("");
            return trs ? `<div class="pp-table-wrap" style="margin-top:8px;"><table class="pp-table"><thead><tr><th>${ppEsc(_t("Development (0–5)"))}</th><th>${ppEsc(_t("Latest"))}</th><th>${ppEsc(_t("Previous"))}</th><th>${ppEsc(_t("Change"))}</th></tr></thead><tbody>${trs}</tbody></table></div>` : "";
          })()
          + `<div class="pp-note"><a href="../assessment/assessment.html">${ppEsc(_t("Open in Player assessment"))} →</a></div>`);
    } catch (e) { ov.querySelector("#pp-assess").innerHTML = `<h3>${ppEsc(_t("Assessments"))}</h3><div class="pp-muted">—</div>`; }
  }

  // ============================================================================
  // 12. ROWS AND IN-PLACE EDITING
  // Draws one player row. Clicking a cell turns it into a field and saves only that value.
  // ============================================================================

  function renderRow(p) {
    const tr = document.createElement("tr");
    if (!p.active) tr.className = "inactive-row";

    // -- colonnes visibles, éditables directement --
    orderedVisibleColumns().forEach((col) => {
      const td = document.createElement("td");
      td.className = "editable";
      td.textContent = formatCellValue(p[col.key], col);
      td.addEventListener("click", () => makeCellEditable(td, p, col));
      tr.appendChild(td);
    });

    // -- actions --
    const actionsTd = document.createElement("td");
    actionsTd.className = "actions";
    const profBtn = document.createElement("button");
    profBtn.className = "profile-btn";
    profBtn.textContent = "👤 Profile";
    profBtn.addEventListener("click", () => openPlayerProfile(p));
    actionsTd.appendChild(profBtn);
    if (canDelete()) {
      const delBtn = document.createElement("button");
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => deletePlayer(p));
      actionsTd.appendChild(delBtn);
    }
    tr.appendChild(actionsTd);

    return tr;
  }

  function formatCellValue(value, col) {
    if (col.type === "checkbox") return value ? "✓" : "";
    return value ?? "";
  }

  function makeCellEditable(td, player, col) {
    if (td.querySelector("input, select")) return; // déjà en édition
    const original = player[col.key];
    let input;
    if (col.type === "checkbox") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!original;
    } else if (col.type === "select") {
      input = document.createElement("select");
      col.options.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt; o.textContent = opt || "—";
        if (opt === original) o.selected = true;
        input.appendChild(o);
      });
    } else {
      input = document.createElement("input");
      input.type = col.type === "number" ? "number" : "text";
      input.value = original ?? "";
    }
    td.textContent = "";
    td.appendChild(input);
    input.focus();

    // Dani, test funcional ronda 30 (hallazgo BAJO): comparar `newValue`
    // (siempre un string, viene de un <input>) contra `original` (tal
    // cual llega de la base -- un number de verdad para una columna
    // numérica) con `!==` los trataba como distintos aunque el valor
    // mostrado fuera exactamente el mismo ("23" !== 23), así que abrir
    // una celda numérica y salir sin tocar nada igual disparaba un
    // UPDATE de sobra. Se normalizan los dos lados según el tipo de
    // columna antes de comparar.
    const normalizeForCompare = (v) => {
      if (col.type === "checkbox") return !!v;
      if (col.type === "number") return v === null || v === "" ? null : Number(v);
      return v === "" ? null : v;
    };
    const commit = async () => {
      const newValue = col.type === "checkbox" ? input.checked : (input.value || null);
      if (col.key === "jersey_number") {
        const err = jerseyNumberError(newValue, player.id);
        if (err) { showMessage(err, "error"); td.textContent = formatCellValue(original, col); return; }
      }
      td.textContent = formatCellValue(newValue, col);
      if (normalizeForCompare(newValue) !== normalizeForCompare(original)) {
        const { error } = await supabaseClient.from("players").update({ [col.key]: newValue }).eq("id", player.id);
        if (error) { showMessage(error.message, "error"); }
        else { player[col.key] = newValue; }
      }
    };
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
  }

  // ============================================================================
  // 13. "ADD A PLAYER" PANEL
  // Opens the form and saves a new player. The Save button is locked while saving, so a double click
  // cannot create two players.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Fotos y documentos de licencia -- QUITADOS a propósito. Guardar una
  // foto de un menor, y sobre todo el escaneado de un documento de
  // licencia (que suele llevar datos médicos/identificativos), es de
  // los datos más sensibles que puede tener esta app. Se sustituye por
  // una simple casilla "Ready" -- sin ningún documento detrás.
  // ---------------------------------------------------------------------  // ---------------------------------------------------------------------
  // Ajouter / supprimer un joueur
  // ---------------------------------------------------------------------
  function openAdd() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team on the left first.", "error"); return; }
    FORM_FIELDS.forEach((f) => (document.getElementById("f-" + f).value = ""));
    document.getElementById("f-category").value = "";
    els.panel.classList.add("open");
  }
  function closePanel() { els.panel.classList.remove("open"); }

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4, verificado
  // directamente): dos clics rápidos en "Save" (o un reintento por red
  // lenta) disparaban dos `insert()` antes de que el primero terminara
  // -- nada bloqueaba el botón mientras se guardaba, así que se creaba
  // un jugador duplicado. Mismo arreglo que ya usa "Edit team" un poco
  // más arriba en este archivo (línea ~810): deshabilitar el botón de
  // forma SÍNCRONA, antes de cualquier `await`, y reactivarlo en un
  // `finally` -- así el segundo clic no encuentra nada que disparar.
  async function savePlayer() {
    if (els.saveBtn.disabled) return;
    clearMessage();
    const first_name = document.getElementById("f-first_name").value.trim();
    const last_name = document.getElementById("f-last_name").value.trim();
    if (!first_name || !last_name) { showMessage("First and last name are required.", "error"); return; }
    const jerseyValue = document.getElementById("f-jersey_number").value.trim() || null;
    const jerseyErr = jerseyNumberError(jerseyValue, null);
    if (jerseyErr) { showMessage(jerseyErr, "error"); return; }
    const payload = {
      organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null,
      first_name, last_name,
      birth_year: document.getElementById("f-birth_year").value ? parseInt(document.getElementById("f-birth_year").value, 10) : null,
      category: document.getElementById("f-category").value.trim() || null,
      jersey_number: jerseyValue,
      gender: document.getElementById("f-gender").value || null,
      license_number: document.getElementById("f-license_number").value.trim() || null,
      has_license: false, active: true, dues_paid: false,
    };
    const originalLabel = els.saveBtn.textContent;
    els.saveBtn.disabled = true; els.saveBtn.textContent = "Saving…";
    try {
      // el botón ya está bloqueado (síncrono) antes de esperar al aviso: un doble clic no duplica
      if (!(await pivotEnsureDataNotice(supabaseClient))) return;
      const { error } = await supabaseClient.from("players").insert(payload);
      if (error) throw error;
      closePanel();
      await loadPlayers();
      await loadTree();
    } catch (err) {
      showMessage(err.message || "Couldn't save that player.", "error");
    } finally {
      els.saveBtn.disabled = false; els.saveBtn.textContent = originalLabel;
    }
  }

  // ============================================================================
  // 14. DELETE A PLAYER
  // Asks first. A player with matches, trainings or assessments cannot be deleted (that would break
  // those records); the message says to untick "Active" instead.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Dani (2026-10-12): borrar un jugador que ya jugó partidos le hacía
  // desaparecer de esos partidos -- la causa real es que, en la base de
  // datos, sus estadísticas/asistencia/evaluaciones dependían de que su
  // fila en "players" existiera ("on delete cascade"): borrar al jugador
  // borraba TODO su historial con él, sin aviso. database/step92 cambia
  // esa relación a RESTRICT, así que ahora Postgres rechaza el delete
  // (error de clave foránea, código 23503) si el jugador tiene cualquier
  // partido/entreno/asistencia/evaluación detrás -- en vez de dejar que
  // ese historial desaparezca en silencio.
  // -----------------------------------------------------------------------
  async function deletePlayer(p) {
    if (!await pivotConfirm(`Delete ${p.first_name} ${p.last_name}?`)) return;
    const { error } = await supabaseClient.from("players").delete().eq("id", p.id);
    if (error) {
      if (error.code === "23503") {
        showMessage(`${p.first_name} ${p.last_name} has match, training, attendance or assessment history — deleting them would break those records. Uncheck "Active" instead to take them off the current roster while keeping their history.`, "error");
      } else {
        showMessage(error.message, "error");
      }
      return;
    }
    await loadPlayers();
  }

  // ============================================================================
  // 15. EXPORT TO PDF AND EXCEL
  // Prepares the club logo and builds the two files. Both contain the columns that are ticked in
  // "Columns": tick them all first to use the Excel file as a backup.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Excel : toutes les colonnes (pas juste celles affichées à l'écran),
  // pour que l'export serve aussi d'archive/sauvegarde complète.
  // ---------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // Export PDF vectoriel (texte et lignes dessinés directement, pas une
  // image de la page) -- même esprit que les fiches de l'application de
  // bureau, ici via jsPDF. Se télécharge directement sur l'ordinateur.
  // -----------------------------------------------------------------------
  // Récupère le logo du club en base64, pour l'insérer dans le PDF --
  // renvoie null proprement si le club n'a pas encore de logo.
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

  async function exportToPdf() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("*")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { showMessage(error.message, "error"); return; }
    const players = data || [];

    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    // Paysage, toujours une seule page -- la taille des lignes s'adapte au
    // nombre de joueurs plutôt que de passer à une deuxième page.
    // Estilo común de los PDFs (pdf-common.js): cabecera de marca, pie con "Página n de N", fuente completa si hace falta.
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const { ink, muted, line: lineGray, zebra } = PivotPdf.COLORS;
    const pageW = 842, pageH = 595;
    const marginX = 36;
    const contentW = pageW - marginX * 2;

    // Mêmes colonnes, dans le même ordre, que celles cochées dans "Columns ▾" -- comme pour l'Excel.
    // Una columna de texto/lista sin ningún valor (p. ej. «Género» sin rellenar) no se imprime: ocupa sitio y no dice nada.
    // (En pantalla y en el Excel sigue saliendo tal como se eligió en «Columns ▾».)
    const cols = orderedVisibleColumns().filter((c) => c.type === "checkbox" || c.key === "first_name" || c.key === "last_name" || players.some((p) => String(p[c.key] ?? "").trim() !== ""));
    const clubName = els.orgName.textContent || "PlayPivot";
    const subtitle = _t("Roster — {team} — {season}", { team: currentTeam + (currentTeamCategory ? " (" + currentTeamCategory + ")" : ""), season: currentSeason });
    const headers = cols.map((c) => _t(c.label).toUpperCase());
    // Texto de cada celda (la marca ✓ se dibuja aparte, ver más abajo)
    const cellText = (p, c) => {
      let v = p[c.key];
      if (c.type === "checkbox") return v ? "✓" : "—";
      if (c.type === "select" && v) v = _t(String(v));      // posición, género, visibilidad en el idioma elegido
      if (c.key === "jersey_number" && String(v ?? "").trim() === "") return "—"; // dorsal sin rellenar: se ve que falta, no queda en blanco
      return String(v ?? "");
    };
    const rows = players.map((p) => cols.map((c) => cellText(p, c)));
    await PivotPdf.prepare(doc, [clubName, subtitle, ...headers, ...rows.flat()]);

    let y = PivotPdf.header(doc, { club: clubName, subtitle, logo: logoDataUrl, pageW, marginX });
    const headerH = y;
    const footerH = 30;
    const availableH = pageH - headerH - footerH;
    const rowH = Math.max(9, Math.min(20, players.length ? availableH / (players.length + 1) : 20));
    const fontSize = Math.max(6.5, Math.min(9.5, rowH * 0.55));

    // Ancho de cada columna según su contenido; nada se sale del margen derecho (el texto largo se recorta con "…").
    doc.setFont("helvetica", "bold"); doc.setFontSize(Math.max(7, fontSize - 0.5));
    const colW = PivotPdf.columnWidths(doc, headers, rows, contentW, 14);
    const colX = []; { let acc = marginX; colW.forEach((w) => { colX.push(acc); acc += w; }); }

    doc.setTextColor(...muted);
    cols.forEach((c, i) => doc.text(PivotPdf.fit(doc, headers[i], colW[i] - 6), colX[i], y));
    y += rowH * 0.5;
    doc.setDrawColor(...lineGray); doc.setLineWidth(0.5);
    doc.line(marginX, y, pageW - marginX, y);
    y += rowH * 0.75;

    doc.setFont("helvetica", "normal"); doc.setFontSize(fontSize);
    players.forEach((p, i) => {
      if (i % 2 === 1) {
        doc.setFillColor(...zebra);
        doc.rect(marginX, y - rowH * 0.7, contentW, rowH, "F");
      }
      doc.setTextColor(...ink); doc.setDrawColor(...ink);
      cols.forEach((c, j) => {
        const t = rows[i][j];
        if (t === "✓") PivotPdf.check(doc, colX[j], y, fontSize);
        else doc.text(PivotPdf.fit(doc, t, colW[j] - 6), colX[j], y);
      });
      y += rowH;
    });

    // Resumen (jugadores, activos, inactivos, dorsales por rellenar) en el pie: solo cuenta lo que hay, no inventa nada.
    const nActive = players.filter((p) => p.active !== false).length, nInactive = players.length - nActive;
    const nNoNum = players.filter((p) => String(p.jersey_number ?? "").trim() === "").length;
    const summary = [_t(players.length === 1 ? "{n} player" : "{n} players", { n: players.length }), _t(nActive === 1 ? "{n} active" : "{n} active||plural", { n: nActive })]
      .concat(nInactive ? [_t(nInactive === 1 ? "{n} inactive" : "{n} inactive||plural", { n: nInactive })] : [])
      .concat(nNoNum ? [_t(nNoNum === 1 ? "{n} without a number" : "{n} without a number||plural", { n: nNoNum })] : []).join(" · ");
    PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) + " — " + summary });

    doc.save(`${teamFileLabel()}_${currentSeason}_${_t("roster||file name word")}.pdf`);
  }

  async function exportToExcel() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("*")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { showMessage(error.message, "error"); return; }
    const players = data || [];

    // Mêmes colonnes, dans le même ordre, que celles cochées dans
    // "Columns ▾" -- ce qu'on voit dans le tableau est ce qu'on obtient
    // dans le fichier, ni plus ni moins.
    const cols = orderedVisibleColumns();

    // Quelques lignes d'info en haut (club, équipe, catégorie, date,
    // nombre de joueurs) -- même esprit que l'en-tête du PDF, pour que
    // le fichier ait du sens tout seul si quelqu'un le reçoit par email
    // sans le message qui l'accompagne.
    const infoRows = [
      [els.orgName.textContent || "PlayPivot"],
      [_t("Team: {team} — Season: {season}", { team: currentTeam + (currentTeamCategory ? " (" + currentTeamCategory + ")" : ""), season: currentSeason })],
      [_t(players.length === 1 ? "Generated {date} — {n} player" : "Generated {date} — {n} players", { date: pivotToday(), n: players.length })],
      [],
    ];

    const headerRow = cols.map((c) => _t(c.label));
    const dataRows = players.map((p) => cols.map((c) => {
      let v = p[c.key];
      if (c.type === "checkbox") return v ? _t("Yes") : _t("No");
      if (c.type === "select" && v) return _t(String(v));      // posición, género, visibilidad en el idioma elegido
      return v ?? "";
    }));

    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.aoa_to_sheet([...infoRows, headerRow, ...dataRows]);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(_t(c.label).length + 2, 12) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Roster"));
    XLSX.writeFile(wb, `${teamFileLabel()}_${currentSeason}.xlsx`);
  }

  // ============================================================================
  // 16. IMPORT FROM EXCEL
  // Recognises column names in English, French and Spanish, cleans the values (gender, year of
  // birth, yes/no) and adds the players to the team the user chooses.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Import flexible : reconnaît plusieurs jeux d'en-têtes (le nôtre, en
  // anglais, mais aussi les exports français typiques d'un club/fédération
  // -- accents ignorés, casse ignorée). Gère aussi une colonne "Contacts"
  // combinée "Nom, Prénom" quand il n'y a pas de colonnes séparées.
  // -----------------------------------------------------------------------
  // 2026-09-30 (Dani): chaque champ liste aussi le libellé humain exact
  // utilisé par notre PROPRE "Export to Excel" (COLUMN_DEFS.label plus bas,
  // ex. "First name", "License #", "Ready") -- sinon réimporter le fichier
  // qu'on vient d'exporter soi-même ne reconnaissait aucune colonne.
  const HEADER_ALIASES = {
    // Inglés + francés + español. Incluye también los encabezados de NUESTRO
    // propio "Export to Excel" en cada idioma (para poder reimportar lo exportado).
    first_name: ["first_name", "prenom", "prénom", "firstname", "first name", "given name", "nombre", "nombres", "primer nombre"],
    last_name: ["last_name", "nom", "lastname", "surname", "last name", "family name", "nom de famille", "apellido", "apellidos"],
    combined_name: ["contacts", "nom complet", "name", "joueur", "joueuse", "player", "full name", "jugador", "jugadora", "nombre completo", "nombre y apellido", "nombre y apellidos", "apellidos y nombre"],
    birth_year: ["birth_year", "annee de naissance", "année de naissance", "birth year", "año de nacimiento", "ano de nacimiento", "año nacimiento"],
    birth_date: ["birth_date", "date de naissance", "naissance", "date of birth", "fecha de nacimiento", "nacimiento"],
    category: ["category", "categorie", "catégorie", "position", "poste", "categoria", "categoría", "posicion", "posición", "puesto"],
    jersey_number: ["jersey_number", "jersey", "jersey number", "maillot", "n maillot", "numero maillot", "n° maillot", "dossard", "number", "numero", "numéro", "dorsal", "número", "n dorsal", "nº dorsal", "n°", "nº", "n.º", "#"],
    gender: ["gender", "sexe", "genre", "genero", "género", "sexo"],
    license_number: ["license_number", "license", "licence", "n licence", "n° licence", "license #", "licencia", "n licencia", "nº licencia", "n.º licencia", "n° de licence"],
    has_license: ["has_license", "licencie", "licencié", "ready", "pret", "prêt", "prete", "listo", "lista", "licenciado"],
    active: ["active", "actif", "activo", "activa"],
    dues_paid: ["dues_paid", "cotisation", "cotisation payee", "cotisation payée", "coti", "cotisations", "cuota", "cuota pagada", "cuotas"],
  };

  function normalizeHeader(h) {
    return String(h || "").toLowerCase().trim()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // enlève les accents
  }

  function buildFieldMap(headers) {
    const map = {}; // en-tête original -> champ canonique
    headers.forEach((h) => {
      const norm = normalizeHeader(h);
      const own = COLUMN_DEFS.find((c) => normalizeHeader(_t(c.label)) === norm); // la cabecera que pone nuestro propio «Exportar a Excel», en este idioma
      if (own) { map[h] = own.key; return; }
      for (const field in HEADER_ALIASES) {
        if (HEADER_ALIASES[field].some((alias) => normalizeHeader(alias) === norm)) {
          map[h] = field;
          break;
        }
      }
    });
    return map;
  }

  function parseGender(value) {
    const v = normalizeHeader(value);
    if (["masculin", "boy", "m", "garcon", "garçon", "masculino", "chico", "nino", "niño", "hombre", "varon", "varón", "h"].includes(v)) return "Boy";
    if (["feminin", "féminin", "girl", "f", "fille", "femenino", "chica", "nina", "niña", "mujer"].includes(v)) return "Girl";
    return value || null;
  }

  function yearFromBirthDate(value) {
    if (!value) return null;
    // accepte "15/08/2017", "2017-08-15", ou juste "2017"
    const str = String(value).trim();
    const match = str.match(/(\d{4})(?!.*\d{4})/); // dernier groupe de 4 chiffres = l'année
    return match ? parseInt(match[1], 10) : null;
  }

  // 2026-09-30 (Dani, colonne "Cotisation" -- "coti oui/non") : contrairement
  // à has_license/active plus haut (qui ne reconnaissent que TRUE/FALSE/1/0),
  // celle-ci accepte aussi oui/non, si/no, vrai/faux -- pour coller
  // directement au fichier Excel du club, en français.
  function parseYesNo(value, defaultIfEmpty) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    const v = normalizeHeader(value);
    if (v === "") return defaultIfEmpty;
    if (["true", "1", "oui", "si", "sí", "yes", "vrai", "x"].includes(v)) return true;
    if (["false", "0", "non", "no", "faux"].includes(v)) return false;
    return defaultIfEmpty;
  }

  async function importFromExcel(file) {
    let payloadBase;
    try {
      if (!(await pivotLoadLib("xlsx"))) return;
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = pivotPlayerRows(ws, buildFieldMap);
      if (rawRows.length === 0) { showMessage("That file doesn't have any rows.", "error"); return; }

      const fieldMap = buildFieldMap(Object.keys(rawRows[0]));

      payloadBase = [];
      rawRows.forEach((raw) => {
        const r = {};
        for (const header in raw) {
          const field = fieldMap[header];
          if (field) r[field] = raw[header];
        }

        let first_name = r.first_name ? String(r.first_name).trim() : "";
        let last_name = r.last_name ? String(r.last_name).trim() : "";
        if ((!first_name || !last_name) && r.combined_name) {
          // format "Nom, Prénom" (ou juste "Prénom Nom" si pas de virgule)
          const combined = String(r.combined_name).trim();
          if (combined.includes(",")) {
            const [ln, fn] = combined.split(",");
            last_name = last_name || (ln || "").trim();
            first_name = first_name || (fn || "").trim();
          } else {
            // 2026-09-30 (Dani): c'était inversé -- .pop() prenait le DERNIER
            // mot comme prénom, alors que le commentaire ci-dessus dit bien
            // "Prénom Nom" (prénom en premier) quand il n'y a pas de virgule.
            // .shift() prend maintenant le premier mot comme prénom, le
            // reste comme nom -- cohérent avec le commentaire.
            const parts = combined.split(" ").filter(Boolean);
            first_name = first_name || parts.shift() || "";
            last_name = last_name || parts.join(" ");
          }
        }
        // 2026-09-30 (Dani, "que sea flexible... si solo hay nombres, pues
        // nombres"): avant, une ligne sans nom de famille était ignorée en
        // silence (fichier "Contacts" avec juste des prénoms, un par ligne
        // -- .pop()/.shift() sur un seul mot laisse last_name à "").
        // Maintenant seul le prénom est obligatoire ; le nom de famille part
        // vide si le fichier ne l'a pas (modifiable ensuite dans le tableau).
        if (!first_name) return; // ligne sans aucun nom exploitable, ignorée

        payloadBase.push({
          first_name, last_name,
          birth_year: r.birth_year ? parseInt(r.birth_year, 10) : yearFromBirthDate(r.birth_date),
          category: r.category || null,
          jersey_number: r.jersey_number ? String(r.jersey_number) : null,
          gender: parseGender(r.gender),
          license_number: r.license_number ? String(r.license_number) : null,
          // Acepta TRUE/FALSE/1/0 y también Yes/No, Oui/Non, Sí/No (lo que sale de "Export to Excel" en cada idioma)
          has_license: parseYesNo(r.has_license, false),
          active: parseYesNo(r.active, true),
          dues_paid: parseYesNo(r.dues_paid, false),
        });
      });

      if (payloadBase.length === 0) {
        showMessage("Couldn't find any usable name column — check the file has a name, or First/Last name columns.", "error");
        return;
      }
    } catch (err) {
      showMessage(err.message || "Couldn't read that Excel file.", "error");
      return;
    }

    const target = await promptImportTarget(lastTreeRows, { season: currentSeason, team: currentTeam, team_category: currentTeamCategory, team_gender: currentTeamGender }, payloadBase.length);
    if (!target) return;

    const payload = payloadBase.map((p) => ({
      organization_id: currentOrgId, season: target.season, team: target.team, team_category: target.team_category || null, team_gender: target.team_gender || null, ...p,
    }));

    if (!(await pivotEnsureDataNotice(supabaseClient))) return;
    try {
      const { error } = await supabaseClient.from("players").insert(payload);
      if (error) throw error;
      showMessage(`${payload.length} players imported.`, "success");
      currentSeason = target.season; currentTeam = target.team; currentTeamCategory = target.team_category || ""; currentTeamGender = target.team_gender || "";
      renderCurrentSelection();
      await loadPlayers();
      await loadTree();
    } catch (err) {
      showMessage(err.message || "Couldn't save those players.", "error");
    }
  }

  // ============================================================================
  // 17. IMPORT AND EXPORT BUTTONS
  // Connects the buttons to the functions above.
  // ============================================================================

  document.getElementById("export-btn").addEventListener("click", exportToExcel);
  document.getElementById("export-pdf-btn").addEventListener("click", exportToPdf);
  document.getElementById("import-btn").addEventListener("click", () => document.getElementById("import-file-input").click());
  document.getElementById("import-file-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) importFromExcel(file);
  });

  // ============================================================================
  // 18. EXAMPLE TEAMS
  // Not used any more: no button on this page calls these functions (see docs/UNUSED.md). The same
  // example teams can be loaded from Match day, Training, Assessment and Compare.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Trois saisons réelles des Bulls, choisies dans le menu déroulant --
  // toujours "delete puis insert" pour ne jamais dupliquer.
  // ---------------------------------------------------------------------
  // EXAMPLE_TEAMS vient maintenant de example-data.js (fichier partagé,
  // même exemple que Dashboard/Training builder).

  async function loadExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) { showMessage("Join or create a club first.", "error"); return; }
    if (!await pivotConfirm(`Add ${ex.players.length} example players (${ex.team}, ${ex.season}) to your club?`)) return;
    try {
      await supabaseClient.from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      const rows = ex.players.map((p) => ({ ...p, organization_id: currentOrgId, season: ex.season, team: ex.team }));
      const { error } = await supabaseClient.from("players").insert(rows);
      if (error) throw error;
      currentTeamCategory = "";
      selectSeasonTeam(ex.season, ex.team);
      showMessage(`${ex.players.length} example players loaded.`, "success");
    } catch (err) {
      showMessage(err.message || "Couldn't load the example data.", "error");
    }
  }

  async function removeExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) return;
    if (!await pivotConfirm(`Remove the example data (${ex.team}, ${ex.season})? This can't be undone.`)) return;
    const { error } = await supabaseClient.from("players").delete()
      .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
    if (error) { showMessage(error.message, "error"); return; }
    if (currentSeason === ex.season && currentTeam === ex.team) {
      currentSeason = null; currentTeam = null;
      els.body.innerHTML = "";
      els.currentSelection.textContent = "Pick a season/team on the left, or create a new one.";
    }
    showMessage("Example data removed.", "success");
    await loadTree();
  }

  // ============================================================================
  // 19. COPY PLAYERS FROM ANOTHER SEASON
  // Picks players from a previous season and copies them into the current team, skipping the ones
  // that are already there.
  // ============================================================================

  // El botón de "cargar datos de ejemplo" (Bulls) queda apagado por
  // ahora -- vuelve fácil, es solo esta línea de más abajo la que
  // faltaría descomentar (renderExampleDataCard).


  // ---------------------------------------------------------------------
  // Pase de plantilla: copiar jugadores de otra temporada del MISMO equipo
  // (mismo nombre/categoría/género) a la temporada actual, sin retecleo.
  // Copia datos de identidad (nombre, año, posición, dorsal, género, nº de
  // licencia); "Ready" (licencia en regla) y cotización se reinician porque
  // cada temporada se renueva; los que ya están (mismo nombre) se saltan.
  // ---------------------------------------------------------------------
  const normName = (v) => String(v || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  const nameKey = (p) => `${normName(p.first_name)}|${normName(p.last_name)}`;
  async function openCopyFromSeason() {
    if (!currentOrgId || !currentTeam || !currentSeason) { showMessage("Pick a team and season first.", "error"); return; }
    if (document.getElementById("pp-overlay")) return;
    clearMessage();
    let q = supabaseClient.from("players").select("id, season, first_name, last_name, birth_year, category, jersey_number, gender, license_number, active")
      .eq("organization_id", currentOrgId).eq("team", currentTeam).neq("season", currentSeason);
    q = currentTeamCategory ? q.eq("team_category", currentTeamCategory) : q.is("team_category", null);
    q = currentTeamGender ? q.eq("team_gender", currentTeamGender) : q.is("team_gender", null);
    const { data, error } = await q;
    if (error) { showMessage(error.message || "Couldn't read the other seasons.", "error"); return; }
    const bySeason = {};
    (data || []).filter((p) => p.season !== currentSeason).forEach((p) => { (bySeason[p.season] = bySeason[p.season] || []).push(p); });
    const seasons = Object.keys(bySeason).sort().reverse();
    if (!seasons.length) { showMessage("This team has no players in any other season to copy.", "error"); return; }
    const ov = document.createElement("div");
    ov.className = "pp-overlay"; ov.id = "pp-overlay";
    ov.innerHTML = `<div class="pp-modal" role="dialog" aria-modal="true" style="max-width:560px;">
      <div class="pp-head"><div><h2>${ppEsc(_t("Copy players from another season"))}</h2><div class="pp-sub" data-i18n-skip>${ppEsc(currentTeam)} · ${ppEsc(currentSeason)}</div></div>
        <button type="button" class="btn btn-secondary" id="cs-close">Close</button></div>
      <div class="pp-body">
        <label class="pp-muted" for="cs-season" style="display:block;margin:10px 0 4px;">${ppEsc(_t("Copy from season"))}</label>
        <select id="cs-season" data-i18n-skip style="width:100%;padding:8px;">${seasons.map((x) => `<option value="${ppEsc(x)}">${ppEsc(x)} (${bySeason[x].length})</option>`).join("")}</select>
        <div id="cs-list" style="margin:12px 0;max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px;"></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;"><input type="checkbox" id="cs-jersey" checked> ${ppEsc(_t("Keep jersey numbers (when free)"))}</label>
        <p class="pp-muted" style="font-size:12.5px;margin:8px 0 0;">${ppEsc(_t("Players already on this team (same name) are skipped. “Ready” (license) and cotisation start unchecked for the new season."))}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;"><button type="button" class="btn btn-secondary" id="cs-cancel">Cancel</button><button type="button" class="btn btn-primary" id="cs-go">Copy selected</button></div>
      </div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector("#cs-close").addEventListener("click", close);
    ov.querySelector("#cs-cancel").addEventListener("click", close);
    const have = new Set(currentRosterPlayers.map(nameKey));
    const renderList = () => {
      const sea = ov.querySelector("#cs-season").value;
      const list = (bySeason[sea] || []).slice().sort((a, b) => String(a.last_name).localeCompare(String(b.last_name)));
      ov.querySelector("#cs-list").innerHTML = list.map((p) => {
        const dupe = have.has(nameKey(p));
        return `<label style="display:flex;gap:8px;align-items:center;padding:4px 0;font-size:13.5px;${dupe ? "opacity:.55;" : ""}"><input type="checkbox" class="cs-pick" data-id="${ppEsc(p.id)}" ${dupe || p.active === false ? "" : "checked"} ${dupe ? "disabled" : ""}> <span data-i18n-skip>${p.jersey_number ? "#" + ppEsc(p.jersey_number) + " " : ""}${ppEsc(p.first_name)} ${ppEsc(p.last_name)}</span>${dupe ? `<small class="pp-muted">${ppEsc(_t("already here"))}</small>` : (p.active === false ? `<small class="pp-muted">${ppEsc(_t("inactive"))}</small>` : "")}</label>`;
      }).join("");
    };
    ov.querySelector("#cs-season").addEventListener("change", renderList); renderList();
    const go = ov.querySelector("#cs-go");
    go.addEventListener("click", async () => {
      if (go.disabled) return;
      go.disabled = true;
      try {
        const sea = ov.querySelector("#cs-season").value;
        const ids = new Set([...ov.querySelectorAll(".cs-pick:checked")].map((c) => c.dataset.id));
        const picked = (bySeason[sea] || []).filter((p) => ids.has(p.id) && !have.has(nameKey(p)));
        if (!picked.length) { close(); showMessage("Nothing to copy.", "error"); return; }
        const keepJersey = ov.querySelector("#cs-jersey").checked;
        const used = new Set(currentRosterPlayers.filter((p) => p.active !== false).map((p) => String(p.jersey_number || "").trim()).filter(Boolean));
        const rows = picked.map((p) => {
          let j = keepJersey && p.jersey_number ? String(p.jersey_number).trim() : null;
          if (j && used.has(j)) j = null; else if (j) used.add(j);
          return { organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null,
            first_name: p.first_name, last_name: p.last_name, birth_year: p.birth_year, category: p.category, jersey_number: j, gender: p.gender, license_number: p.license_number,
            has_license: false, active: true, dues_paid: false };
        });
        if (!(await pivotEnsureDataNotice(supabaseClient))) { go.disabled = false; return; }
        const { error: insErr } = await supabaseClient.from("players").insert(rows);
        if (insErr) throw insErr;
        close();
        await loadPlayers(); await loadTree();
        showMessage(_t(rows.length === 1 ? "{n} player copied from {season}." : "{n} players copied from {season}.", { n: rows.length, season: sea }), "success");
      } catch (err) {
        go.disabled = false;
        showMessage(err.message || "Couldn't copy the players.", "error");
      }
    });
  }
  document.getElementById("copy-season-btn").addEventListener("click", openCopyFromSeason);

  // ============================================================================
  // 20. BUTTONS, LOG OUT AND PAGE START
  // Connects the last buttons and starts the page: check the session, load the club, load the team.
  // ============================================================================

  els.addBtn.addEventListener("click", openAdd);
  els.cancelBtn.addEventListener("click", closePanel);
  els.saveBtn.addEventListener("click", savePlayer);

els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    renderColumnsMenu();
    renderTableHead();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) {
      await loadTree();
      if (currentSeason && currentTeam) { renderCurrentSelection(); await loadPlayers(); }
    }
  }
  init();
