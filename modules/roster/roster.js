/*
 * modules/roster/roster.js
 *
 * Roster: the players of each team. Create and edit teams, add players one by one, edit any cell in
 * place, open a player's card, import and export Excel, print a PDF, and copy players from
 * another season.
 *
 * Contents of this file (search for the title):
 *   1. (Moved to shared/core/page-common.js)
 *   2. Table columns
 *   2b. The club's own data (step107)
 *   3. Page elements and current state
 *   4. Checks and messages
 *   5. "Columns" menu
 *   6. Team and season picker
 *   7. Edit or delete a team
 *   8. Changing team
 *   9. Club and permissions
 *  10. Player table
 *  11. (Moved to shared/player-card/)
 *  12. Rows and in-place editing
 *  13. "Add a player" panel
 *  14. Delete a player
 *  15. Export to PDF and Excel
 *  16. Import from Excel
 *  17. Import and export buttons
 *  18. Copy players between seasons
 *  19. Buttons, log out and page start
 */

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
  const columnLabel = (c) => (c.own ? c.label : _t(c.label));   // what the club wrote is never translated

  // Une seule fonction dont tout le monde se sert (tableau, Excel, PDF)
  // pour "quelles colonnes, dans quel ordre" -- comme ça, exporter
  // correspond toujours exactement à ce que le tableau montre.
  function orderedVisibleColumns() {
    return columnOrder.map((k) => COLUMN_DEFS.find((c) => c.key === k)).filter((c) => c && visibleColumns.includes(c.key));
  }

  // ============================================================================
  // 2b. THE CLUB'S OWN DATA (step107)
  // Up to ten names chosen by the club admin (shirt size, school…). Each one is one more column "x:<id>"; the
  // values are in players.extra. Without step107 nothing of this is shown.
  // ============================================================================
  let ownDataReady = false;
  const ownColumns = () => COLUMN_DEFS.filter((c) => c.own);
  const withOwnData = (p) => { ownColumns().forEach((c) => { p[c.key] = (p.extra || {})[c.own] ?? null; }); return p; };
  const canChooseData = () => ownDataReady && (isPlatformController || myRole === "admin");
  const setPlayerExtra = async (playerId, field, value) => {
    const { data, error } = await supabaseClient.rpc("set_player_extra", { p_player: playerId, p_field: field, p_value: value });
    return error || (data ? null : { message: "Couldn't save that — try again." });
  };

  async function loadOwnData() {
    const fields = await pivotClubPlayerFields(currentOrgId);
    ownDataReady = !!fields;
    for (let i = COLUMN_DEFS.length - 1; i >= 0; i--) if (COLUMN_DEFS[i].own) COLUMN_DEFS.splice(i, 1);
    (fields || []).forEach((f) => COLUMN_DEFS.push({ key: "x:" + f.id, own: f.id, label: f.label, type: "text" }));
    columnOrder = loadColumnOrder();
    renderColumnsMenu(); renderTableHead();
    document.getElementById("own-data-fields").innerHTML = ownColumns().map((c) => `<div class="field"><label for="f-${c.key}">${escapeHtml(c.label)}</label><input id="f-${c.key}" type="text" maxlength="120" autocomplete="off" /></div>`).join("");
    document.getElementById("own-data-add").hidden = !canChooseData();
  }

  async function addOwnData() {
    const typed = await pivotPrompt("What other data do you want to keep for each player? For example: shirt size, school.", "", { ok: "Next" });
    const label = (typed || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if (!label) return;
    if (COLUMN_DEFS.some((c) => normName(columnLabel(c)) === normName(label))) { showMessage("There is already a column with that name.", "error"); return; }
    const sure = await pivotConfirm(_t("“{name}” will be seen by everyone who can see the players of the team. Do not use it for health, injuries, phone numbers, addresses, photos or ID numbers. Your club must have the right to keep it.", { name: label }), { ok: "I understand, add it", danger: false });
    if (!sure) return;
    const { data, error } = await supabaseClient.from("club_player_fields").insert({ organization_id: currentOrgId, label }).select("id").single();
    if (error || !data) { showMessage(error && /10 data/.test(error.message) ? "A club can have 10 data of its own at most." : "Couldn't save that — only an admin of the whole club can do it.", "error"); return; }
    visibleColumns = [...visibleColumns, "x:" + data.id]; saveVisibleColumns(visibleColumns);
    await loadOwnData(); await loadPlayers();
    showMessage(_t("“{name}” added. Click on its column to write in it.", { name: label }), "success");
  }

  async function removeOwnData(col) {
    if (!(await pivotConfirm(_t("Delete “{name}” and everything written in it, for all the players of the club? This can't be undone.", { name: col.label }), { danger: true, ok: "Delete" }))) return;
    const { data, error } = await supabaseClient.from("club_player_fields").delete().eq("id", col.own).eq("organization_id", currentOrgId).select("id");
    if (error || !data || !data.length) { showMessage("Couldn't delete that — only an admin of the whole club can do it.", "error"); return; }
    visibleColumns = visibleColumns.filter((k) => k !== col.key); saveVisibleColumns(visibleColumns);
    await loadOwnData(); await loadPlayers();
    showMessage(_t("“{name}” deleted.", { name: col.label }), "success");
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
      const name = document.createElement("span");
      name.textContent = columnLabel(col); name.setAttribute("data-i18n-skip", "");
      label.appendChild(name);
      row.appendChild(label);
      if (col.own && canChooseData()) {
        const del = document.createElement("button");
        del.type = "button"; del.className = "own-data-del"; del.textContent = "✕"; del.title = _t("Delete");
        del.addEventListener("click", () => removeOwnData(col));
        row.appendChild(del);
      }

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
    if (canChooseData()) {
      const add = document.createElement("button");
      add.type = "button"; add.className = "own-data-new"; add.textContent = "+ Add other data";
      add.addEventListener("click", addOwnData);
      els.columnsPanel.appendChild(add);
    }
  }
  els.columnsBtn.addEventListener("click", () => els.columnsPanel.classList.toggle("open"));

  function renderTableHead() {
    els.tableHead.innerHTML = "";
    orderedVisibleColumns().forEach((c) => {
      const th = document.createElement("th");
      th.textContent = columnLabel(c); th.setAttribute("data-i18n-skip", "");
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
  // El equipo elegido, para el código común de equipos (shared/navigation/team-page.js)
  const teamState = {
    get: () => ({ season: currentSeason, team: currentTeam, category: currentTeamCategory, gender: currentTeamGender }),
    set: (t) => {
      if ("season" in t) currentSeason = t.season;
      if ("team" in t) currentTeam = t.team;
      currentTeamCategory = t.category; currentTeamGender = t.gender;
    },
  };
  async function loadTree() {
    const rows = await pivotLoadTeamPicker({ orgId: currentOrgId, state: teamState, select: selectSeasonTeam, clubName: () => els.orgName.textContent, onRows: (r) => { lastTreeRows = r; } });
    if (!rows) return;
    updateSelectedSummaryCard();
  }

  function updateSelectedSummaryCard() { pivotShowTeamCard(currentOrgId, teamState.get()); }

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
    const done = await pivotDeleteTeam({ orgId: currentOrgId, state: teamState, season, team, category });
    if (!done) return;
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
  async function loadMyOrganization() { // lo hace shared/core/page-common.js; aquí solo se guarda lo que usa esta página
    const me = await pivotLoadMyClub(els.orgName, els.orgLogo);
    currentUserId = me.userId; isPlatformController = me.isPlatformController; canValidateAssociations = me.canValidateAssociations; myRole = me.role;
    if (!me.orgId) return null;
    currentOrgId = me.orgId;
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
    renderPlayers((data || []).map(withOwnData));
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = (data || []).length;
  }

  function renderPlayers(players) {
    currentRosterPlayers = players;
    els.body.innerHTML = "";
    els.emptyState.style.display = players.length === 0 ? "block" : "none";
    players.forEach((p) => els.body.appendChild(renderRow(p)));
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
    actionsTd.innerHTML = pivotPlayerName(p.id, _t("Player card||button in the player list"));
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
        const error = col.own ? await setPlayerExtra(player.id, col.own, newValue)
          : (await supabaseClient.from("players").update({ [col.key]: newValue }).eq("id", player.id)).error;
        if (error) { showMessage(error.message, "error"); td.textContent = formatCellValue(original, col); }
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
    ownColumns().forEach((c) => { document.getElementById("f-" + c.key).value = ""; });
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
  // thenPersonal: opens the card of the new player at its locked part (photo, AVS number, address, e-mail)
  async function savePlayer(thenPersonal) {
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
    const own = ownColumns().map((c) => [c.own, document.getElementById("f-" + c.key).value.trim()]).filter(([, v]) => v);
    if (own.length) payload.extra = Object.fromEntries(own);
    const originalLabel = els.saveBtn.textContent, personalBtn = document.getElementById("save-personal-btn");
    els.saveBtn.disabled = personalBtn.disabled = true; els.saveBtn.textContent = "Saving…";
    try {
      // el botón ya está bloqueado (síncrono) antes de esperar al aviso: un doble clic no duplica
      if (!(await pivotEnsureDataNotice(supabaseClient))) return;
      const { data: added, error } = await supabaseClient.from("players").insert(payload).select("id").single();
      if (error) throw error;
      closePanel();
      await loadPlayers();
      await loadTree();
      if (thenPersonal === true) pivotOpenPlayerCard(added.id, { at: "private" });
    } catch (err) {
      showMessage(err.message || "Couldn't save that player.", "error");
    } finally {
      els.saveBtn.disabled = personalBtn.disabled = false; els.saveBtn.textContent = originalLabel;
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

  async function exportToPdf() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("*")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { showMessage(error.message, "error"); return; }
    const players = (data || []).map(withOwnData);

    const logoDataUrl = await pivotClubLogo(currentOrgId);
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
    const headers = cols.map((c) => columnLabel(c).toUpperCase());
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
    const players = (data || []).map(withOwnData);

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

    const headerRow = cols.map(columnLabel);
    const dataRows = players.map((p) => cols.map((c) => {
      let v = p[c.key];
      if (c.type === "checkbox") return v ? _t("Yes") : _t("No");
      if (c.type === "select" && v) return _t(String(v));      // posición, género, visibilidad en el idioma elegido
      return v ?? "";
    }));

    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.aoa_to_sheet([...infoRows, headerRow, ...dataRows]);
    ws["!cols"] = cols.map((c) => ({ wch: Math.max(columnLabel(c).length + 2, 12) }));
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

  function buildFieldMap(headers) {
    const map = {}; // en-tête original -> champ canonique
    headers.forEach((h) => {
      const norm = normalizeHeader(h);
      const own = COLUMN_DEFS.find((c) => normalizeHeader(columnLabel(c)) === norm); // la cabecera que pone nuestro propio «Exportar a Excel», en este idioma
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
          ...(ownColumns().length ? { extra: Object.fromEntries(ownColumns().map((c) => [c.own, String(r[c.key] ?? "").trim().slice(0, 120)]).filter(([, v]) => v)) } : {}),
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
  // 18. COPY PLAYERS BETWEEN SEASONS
  // Brings players from another season into the chosen one, skipping the ones already there, or creates a
  // new season of the team with the players of the chosen one.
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
    let q = supabaseClient.from("players").select("id, season, first_name, last_name, birth_year, category, jersey_number, gender, license_number, active" + (ownColumns().length ? ", extra" : ""))
      .eq("organization_id", currentOrgId).eq("team", currentTeam).eq("guest", false);
    q = currentTeamCategory ? q.eq("team_category", currentTeamCategory) : q.is("team_category", null);
    q = currentTeamGender ? q.eq("team_gender", currentTeamGender) : q.is("team_gender", null);
    const { data, error } = await q;
    if (error) { showMessage(error.message || "Couldn't read the other seasons.", "error"); return; }
    const bySeason = {};
    (data || []).forEach((p) => { (bySeason[p.season] = bySeason[p.season] || []).push(p); });
    const here = { season: currentSeason, team: currentTeam, category: currentTeamCategory || "", gender: currentTeamGender || "" };
    const seasons = Object.keys(bySeason).filter((x) => x !== here.season).sort().reverse();
    const same = (r) => r.team === here.team && (r.team_category || "") === here.category && (r.team_gender || "") === here.gender;
    const has = [here.season, ...lastTreeRows.filter(same).map((r) => r.season), ...seasons];
    const free = guessSeasonOptions().seasons.filter((x) => !has.includes(x));
    const canBring = seasons.length > 0, canCreate = !!bySeason[here.season] && free.length > 0;
    if (!canBring && !canCreate) { showMessage("There are no players to copy yet. Add them first; then you can take them to a new season.", "error"); return; }
    let creating = !canBring;
    const ov = document.createElement("div");
    ov.className = "pp-overlay"; ov.id = "pp-overlay";
    ov.innerHTML = `<div class="pp-modal" role="dialog" aria-modal="true" style="max-width:560px;">
      <div class="pp-head"><div><h2>${escapeHtml(_t("Copy players"))}</h2><div class="pp-sub" data-i18n-skip>${escapeHtml(here.team)} · ${escapeHtml(here.season)}</div></div>
        <button type="button" class="btn btn-secondary" id="cs-close">Close</button></div>
      <div class="pp-body">
        <div class="cs-ways" ${canBring && canCreate ? "" : "hidden"}>
          <label><input type="radio" name="cs-way" value="bring" ${creating ? "" : "checked"}> ${escapeHtml(_t("Bring players here from another season"))}</label>
          <label><input type="radio" name="cs-way" value="create" ${creating ? "checked" : ""}> ${escapeHtml(_t("Create a new season with these players"))}</label>
        </div>
        <div id="cs-new" class="cs-new">
          <label class="pp-muted">${escapeHtml(_t("New season"))}<select id="cs-new-season" data-i18n-skip>${free.map((x) => `<option value="${escapeHtml(x)}" ${x === pivotNextSeason(has) ? "selected" : ""}>${escapeHtml(x)}</option>`).join("")}</select></label>
          <label class="pp-muted">${escapeHtml(_t("Category"))}<select id="cs-new-category">${pivotCategoryOptions(here.category)}</select></label>
        </div>
        <div id="cs-from"><label class="pp-muted" for="cs-season" style="display:block;margin:10px 0 4px;">${escapeHtml(_t("Copy from season"))}</label>
        <select id="cs-season" data-i18n-skip style="width:100%;padding:8px;">${seasons.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)} (${bySeason[x].length})</option>`).join("")}</select></div>
        <div id="cs-list" style="margin:12px 0;max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px;"></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;"><input type="checkbox" id="cs-jersey" checked> ${escapeHtml(_t("Keep jersey numbers (when free)"))}</label>
        <p class="pp-muted" id="cs-hint" style="font-size:12.5px;margin:8px 0 0;"></p>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;"><button type="button" class="btn btn-secondary" id="cs-cancel">Cancel</button><button type="button" class="btn btn-primary" id="cs-go"></button></div>
      </div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector("#cs-close").addEventListener("click", close);
    ov.querySelector("#cs-cancel").addEventListener("click", close);
    const inTeam = new Set((bySeason[here.season] || []).map(nameKey)), have = { has: (k) => !creating && inTeam.has(k) };   // a new season starts empty
    const fromSeason = () => (creating ? here.season : ov.querySelector("#cs-season").value);
    const renderList = () => {
      const sea = fromSeason();
      ov.querySelector("#cs-new").hidden = !creating; ov.querySelector("#cs-from").hidden = creating;
      ov.querySelector("#cs-go").textContent = _t(creating ? "Create the season and copy" : "Copy selected");
      ov.querySelector("#cs-hint").textContent = creating ? _t("The team keeps its name and its logo. “Ready” (license) and cotisation start unchecked for the new season.") : _t("Players already on this team (same name) are skipped. “Ready” (license) and cotisation start unchecked for the new season.");
      const list = (bySeason[sea] || []).slice().sort((a, b) => String(a.last_name).localeCompare(String(b.last_name)));
      ov.querySelector("#cs-list").innerHTML = list.map((p) => {
        const dupe = have.has(nameKey(p));
        return `<label style="display:flex;gap:8px;align-items:center;padding:4px 0;font-size:13.5px;${dupe ? "opacity:.55;" : ""}"><input type="checkbox" class="cs-pick" data-id="${escapeHtml(p.id)}" ${dupe || p.active === false ? "" : "checked"} ${dupe ? "disabled" : ""}> <span data-i18n-skip>${p.jersey_number ? "#" + escapeHtml(p.jersey_number) + " " : ""}${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}</span>${dupe ? `<small class="pp-muted">${escapeHtml(_t("already here"))}</small>` : (p.active === false ? `<small class="pp-muted">${escapeHtml(_t("inactive"))}</small>` : "")}</label>`;
      }).join("");
    };
    ov.querySelector("#cs-season").addEventListener("change", renderList); renderList();
    ov.querySelectorAll('[name="cs-way"]').forEach((r) => r.addEventListener("change", () => { creating = r.value === "create" && r.checked; renderList(); }));
    const go = ov.querySelector("#cs-go");
    go.addEventListener("click", async () => {
      if (go.disabled) return;
      go.disabled = true;
      try {
        const sea = fromSeason(), to = creating ? { ...here, season: ov.querySelector("#cs-new-season").value, category: ov.querySelector("#cs-new-category").value } : here;
        const ids = new Set([...ov.querySelectorAll(".cs-pick:checked")].map((c) => c.dataset.id));
        const picked = (bySeason[sea] || []).filter((p) => ids.has(p.id) && !have.has(nameKey(p)));
        if (!picked.length) { close(); showMessage("Nothing to copy.", "error"); return; }
        const keepJersey = ov.querySelector("#cs-jersey").checked;
        const used = new Set((creating ? [] : bySeason[here.season] || []).filter((p) => p.active !== false).map((p) => String(p.jersey_number || "").trim()).filter(Boolean));
        const rows = picked.map((p) => {
          let j = keepJersey && p.jersey_number ? String(p.jersey_number).trim() : null;
          if (j && used.has(j)) j = null; else if (j) used.add(j);
          return { organization_id: currentOrgId, season: to.season, team: to.team, team_category: to.category || null, team_gender: to.gender || null,
            first_name: p.first_name, last_name: p.last_name, birth_year: p.birth_year, category: p.category, jersey_number: j, gender: p.gender, license_number: p.license_number,
            has_license: false, active: true, dues_paid: false, ...(ownColumns().length ? { extra: p.extra || {} } : {}) };
        });
        if (!(await pivotEnsureDataNotice(supabaseClient))) { go.disabled = false; return; }
        if (creating) {
          // with another category the season may exist already: never mix two rosters
          const { data: there, error: readErr } = await filterByGender(filterByCategory(supabaseClient.from("players").select("id").eq("organization_id", currentOrgId).eq("season", to.season).eq("team", to.team), to.category), to.gender).limit(1);
          if (readErr) throw readErr;
          if (there && there.length) throw new Error(_t("This team already has players in {season}.", { season: to.season }));
          const { error: teamErr } = await pivotCreateTeam(supabaseClient, { organization_id: currentOrgId, season: to.season, team: to.team, team_category: to.category, team_gender: to.gender });
          if (teamErr) throw teamErr;
        }
        const { error: insErr } = await supabaseClient.from("players").insert(rows);
        if (insErr) throw insErr;
        close();
        if (creating) { teamState.set({ category: to.category, gender: to.gender }); selectSeasonTeam(to.season, to.team); }
        else { await loadPlayers(); await loadTree(); }
        showMessage(creating ? _t("Season {season} created with {n} player(s).", { season: to.season, n: rows.length }) : _t(rows.length === 1 ? "{n} player copied from {season}." : "{n} players copied from {season}.", { n: rows.length, season: sea }), "success");
      } catch (err) {
        go.disabled = false;
        showMessage(err.message || "Couldn't copy the players.", "error");
      }
    });
  }
  document.getElementById("copy-season-btn").addEventListener("click", openCopyFromSeason);
  document.addEventListener("pivot-player-changed", () => { if (currentTeam) loadPlayers(); });   // changed from the player card

  // ============================================================================
  // 19. BUTTONS, LOG OUT AND PAGE START
  // Connects the last buttons and starts the page: check the session, load the club, load the team.
  // ============================================================================

  els.addBtn.addEventListener("click", openAdd);
  els.cancelBtn.addEventListener("click", closePanel);
  els.saveBtn.addEventListener("click", () => savePlayer(false));
  document.getElementById("save-personal-btn").addEventListener("click", () => savePlayer(true));
  document.getElementById("own-data-add").addEventListener("click", addOwnData);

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
      await loadOwnData();
      supabaseClient.rpc("club_has_private_data", { p_org: orgId }).then(({ data }) => { document.getElementById("save-personal-btn").hidden = data !== true; });
      await loadTree();
      if (currentSeason && currentTeam) { renderCurrentSelection(); await loadPlayers(); }
    }
  }
  init();
