/*
 * modules/match/match.js
 *
 * Match day: create a match, choose who is called up, enter stats by hand, live, or from Excel, an AI
 * answer or a photo, record the opponent, and print the match sheet.
 *
 * Contents of this file (search for the title):
 *   1. Connection, helpers and page elements
 *   2. State
 *   3. Columns of our own table
 *   4. Columns of the opponent's table
 *   5. Messages
 *   6. Edit or delete a team
 *   7. Club, permissions and extra stats
 *   8. "Columns" menus and table headers
 *   9. Team and season picker
 *  10. Example teams and changing team
 *  11. List of matches
 *  12. New match and opening a match
 *  13. Our table: one cell
 *  14. Periods grid
 *  15. Live counter
 *  16. Our table: rows and totals
 *  17. Attendance from the match
 *  18. Opponent's table
 *  19. Add one of our players by hand
 *  20. Import: choosing the match
 *  21. Import: understanding the columns
 *  22. Import: recognising our players
 *  23. Import: the opponent's rows
 *  24. Import: which table is whose
 *  25. Import: general information
 *  26. Import: writing it into the match
 *  27. Excel: button, template and file
 *  28. "Fill in with AI"
 *  29. From a photo
 *  30. Editing a cell
 *  31. Save and delete
 *  32. Season summary
 *  33. Export to PDF
 *  34. Buttons, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION, HELPERS AND PAGE ELEMENTS
  // Database connection, date format and shortcuts to the page elements.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";

  function filterByCategory(query, category) {
    return category ? query.eq("team_category", category) : query.is("team_category", null);
  }
  function filterByGender(query, gender) {
    return gender ? query.eq("team_gender", gender) : query.is("team_gender", null);
  }
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // La BD guarda la fecha en formato ISO (YYYY-MM-DD) -- correcto para
  // guardar/ordenar, pero confuso de leer tal cual en una lista ("los
  // numeritos no están en el formato correcto", a petición de Dani). El
  // campo <input type="date"> no se toca (el navegador ya lo muestra bien
  // solo) -- esto es solo para las listas de solo lectura: DD.MM.YYYY.
  function formatDateDisplay(iso) {
    if (!iso) return "";
    const parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    const [y, m, d] = parts;
    return `${d}.${m}.${y}`;
  }

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    tree: document.getElementById("tree"),
    matchesCard: document.getElementById("matches-card"),
    matchesTable: document.getElementById("matches-table"),
    matchesEmpty: document.getElementById("matches-empty"),
    currentSelection: document.getElementById("current-selection"),
    matchArea: document.getElementById("match-area"),
    matchDate: document.getElementById("match-date"),
    matchOpponent: document.getElementById("match-opponent"),
    matchLocation: document.getElementById("match-location"),
    matchComments: document.getElementById("match-comments"),
    matchHomeAway: document.getElementById("match-home-away"),
    matchNumber: document.getElementById("match-number"),
    matchReferee: document.getElementById("match-referee"),
    matchCoach1: document.getElementById("match-coach1"),
    matchCoach2: document.getElementById("match-coach2"),
    matchCoach3: document.getElementById("match-coach3"),
    matchTeamScore: document.getElementById("match-team-score"),
    matchOpponentScore: document.getElementById("match-opponent-score"),
    matchVisibility: document.getElementById("match-visibility"),
    matchLanguage: document.getElementById("match-language"),
    callupHead: document.getElementById("callup-head"),
    callupBody: document.getElementById("callup-body"),
    callupTotalRow: document.getElementById("callup-total-row"),
    opponentStatsHead: document.getElementById("opponent-stats-head"),
    opponentStatsBody: document.getElementById("opponent-stats-body"),
    opponentTotalRow: document.getElementById("opponent-total-row"),
    summaryHead: document.getElementById("summary-head"),
    summaryBody: document.getElementById("summary-body"),
    summaryEmpty: document.getElementById("summary-empty"),
    summaryTeamLabel: document.getElementById("summary-team-label"),
    msg: document.getElementById("msg"),
  };

  // ============================================================================
  // 2. STATE
  // Selected club, team and match, and the stats being edited before they are saved.
  // ============================================================================

  let currentOrgId = null;
  let myOrgIds = new Set(); // 2026-09-30: todos mis clubes activos, ver pivotFilterVisibleRows en org-switcher.js
  let currentUserId = null;
  let canValidateAssociations = false;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let currentSeason = null;
  let currentTeam = null;
  let currentTeamCategory = "";
  let currentTeamGender = "";
  let logoRequestToken = 0; // se incrementa cada vez que se pide un logo -- para descartar respuestas viejas que llegan tarde

  // A petición de Dani: dos equipos del mismo club pueden llamarse igual
  // (p.ej. "DEL basket Saint Sulpice" en U8 y en U10) -- los nombres de los
  // PDF exportados usaban solo el nombre del equipo y podían pisarse entre
  // sí (sobre todo "blank match sheet", que no lleva ni rival ni fecha).
  // Esta función arma un nombre que incluye también categoría y género
  // cuando existen.
  function teamFileLabel() {
    return [currentTeam, currentTeamCategory, currentTeamGender ? _t(currentTeamGender) : ""].filter(Boolean).join(" ");
  }
  let currentMatchId = null;
  let currentMatchOwned = true; // false para un partido compartido de otro club (solo lectura)
  let currentTranslationGroupId = null;
  let teamPlayers = []; // joueurs actifs de l'équipe sélectionnée
  // Dani (2026-10-12): un jugador que se quita del roster activo (o se
  // mueve de equipo) no debe desaparecer de los partidos que YA jugó --
  // sigue teniendo una fila real en match_player_stats aunque ya no esté
  // en teamPlayers. matchGhostPlayers son esos jugadores "fantasma": no
  // están en el roster actual, pero el partido abierto ahora mismo sí
  // tiene estadísticas suyas. Se recalcula cada vez que se abre un
  // partido (openMatch) -- combinado con teamPlayers para pintar/exportar
  // la tabla de convocatoria, nunca para Excel template/import/Season
  // summary (esos sí son "roster actual", a propósito).
  let matchGhostPlayers = [];
  let statsByPlayer = {}; // player_id -> { called_up, started, minutes, points, rebounds, assists, fouls, custom_stats }
  // Dani, ronda 32: a petición tuya -- después de un import (Excel o
  // foto), quién estaba de verdad en el archivo y quién no (como Janine,
  // que no estaba en tu hoja pero antes del arreglo del bug se veía con
  // puntos igualmente). Solo vive en memoria -- se resetea solo al
  // recargar la página o al hacer otro import; no se guarda en la base de
  // datos, es solo para que lo veas justo después de importar.
  let opponentStats = []; // [{ id, player_name, minutes, points, rebounds, assists, fouls, custom_stats }] -- optionnel
  let attendanceByPlayer = {}; // player_id -> { id, status } dans "attendance" pour le match ouvert -- éditable ici, partagé avec Attendance
  let matchFields = []; // colonnes de stats personnalisées de ce club, en plus des basiques
  let lastTreeRows = [];
  let allMatchesCache = []; // tous les matchs de l'équipe sélectionnée, pour le popup d'import

  // ============================================================================
  // 3. COLUMNS OF OUR OWN TABLE
  // Which columns exist, which are shown and in what order. Remembered in this browser.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Menu "Columns ▾" de la table de convocatoria -- fusionne l'ancienne
  // carte séparée "Match stat columns" avec le même système que Roster :
  // quelles colonnes on voit et dans quel ordre (mémorisé par personne,
  // via localStorage), + pour admin/coach, ajouter/retirer une colonne
  // personnalisée du club (ça, ça reste partagé -- table match_stat_fields).
  // ---------------------------------------------------------------------
  const CALLUP_FIXED_COLUMNS = [
    { key: "called_up", label: "Called up", default: true },
    { key: "present", label: "Present", default: true },
    { key: "started", label: "Starter", default: true },
    // "Number" (dorsal/jersey_number de Roster) -- faltaba en esta tabla, a
    // petición de Dani; mismo campo que Roster, solo lectura aquí.
    { key: "number", label: "#", default: true },
    { key: "player", label: "Player", default: true },
    { key: "minutes", label: "Min", default: true },
    { key: "points", label: "Pts", default: true },
    { key: "rebounds", label: "Reb", default: true },
    { key: "assists", label: "Ast", default: true },
    { key: "fouls", label: "Fouls", default: true },
    // Dani, ronda 31: columnas nuevas, apagadas por defecto (default:false)
    // a propósito -- igual que las stats personalizadas de cada club, no
    // todo el mundo las necesita, y así ningún club ve la tabla más
    // apretada de golpe. Se activan desde el mismo menú "Columns ▾".
    { key: "periods_played", label: "Periods", default: false },
    { key: "periods_sub", label: "Sub periods", default: false },
    { key: "made_1", label: "1PM", default: false },
    { key: "made_2", label: "2PM", default: false },
    { key: "made_3", label: "3PM", default: false },
  ];
  function callupColumnDefs() {
    return [
      ...CALLUP_FIXED_COLUMNS.map((c) => ({ ...c, custom: false })),
      ...matchFields.map((f) => ({ key: "custom:" + f.key, label: f.label, default: true, custom: true, fieldKey: f.key, fieldId: f.id })),
    ];
  }
  function loadVisibleCallupColumns() {
    const saved = localStorage.getItem("pivot_match_columns");
    if (saved) {
      try {
        let keys = JSON.parse(saved);
        // Dani, ronda 33: la columna "File" (P/A) de ronda 32 se retira --
        // esa misma información ahora se ve directamente en "Present"
        // (ver applyPresentFromImport). Si alguien ya tenía "in_file"
        // guardada en su preferencia de columnas (de antes de este
        // cambio), se filtra aquí para que no intente pintar una columna
        // que ya no existe.
        keys = keys.filter((k) => k !== "in_file");
        return keys;
      } catch (e) {}
    }
    return callupColumnDefs().filter((c) => c.default).map((c) => c.key);
  }
  function saveVisibleCallupColumns(keys) { localStorage.setItem("pivot_match_columns", JSON.stringify(keys)); }
  let visibleCallupColumns = loadVisibleCallupColumns();

  function loadCallupColumnOrder() {
    const saved = localStorage.getItem("pivot_match_column_order");
    let order = [];
    if (saved) { try { order = JSON.parse(saved); } catch (e) {} }
    const defs = callupColumnDefs();
    defs.forEach((c) => { if (!order.includes(c.key)) order.push(c.key); });
    return order.filter((k) => defs.some((c) => c.key === k));
  }
  function saveCallupColumnOrder(order) { localStorage.setItem("pivot_match_column_order", JSON.stringify(order)); }
  let callupColumnOrder = loadCallupColumnOrder();

  function orderedVisibleCallupColumns() {
    const defs = callupColumnDefs();
    return callupColumnOrder.map((k) => defs.find((c) => c.key === k)).filter((c) => c && visibleCallupColumns.includes(c.key));
  }

  // ============================================================================
  // 4. COLUMNS OF THE OPPONENT'S TABLE
  // The same system for the other team, without "called up" and "present".
  // ============================================================================

  // -----------------------------------------------------------------------
  // Dani (voz, ronda 35): "hay que meter el numero de los oponentes...
  // hay que hacer el mismo analisis que el nuestro salvo called up y
  // present" -- mismo sistema de columnas que CALLUP_FIXED_COLUMNS de
  // arriba, menos "called_up"/"present" (no existen para el rival -- no
  // hay convocatoria ni asistencia de un equipo que no es el tuyo).
  // "started" SÍ entra (Dani no lo excluyó al pedirlo). "number" para el
  // rival es TEXTO LIBRE editable (a diferencia del propio equipo, donde
  // sale de Roster de solo lectura) -- no hay roster del rival en ningún
  // lado, así que el dorsal se escribe a mano igual que el nombre. Las
  // columnas personalizadas del club (matchFields) son las MISMAS que ya
  // usa Called up -- custom_stats ya es compartido entre las dos tablas
  // desde siempre, así que agregar/quitar una columna personalizada en
  // "Columns ▾" de cualquiera de las dos tablas afecta a las dos.
  // -----------------------------------------------------------------------
  const OPPONENT_FIXED_COLUMNS = [
    { key: "started", label: "Starter", default: true },
    { key: "number", label: "#", default: true },
    { key: "player", label: "Player", default: true },
    { key: "minutes", label: "Min", default: true },
    { key: "points", label: "Pts", default: true },
    { key: "rebounds", label: "Reb", default: true },
    { key: "assists", label: "Ast", default: true },
    { key: "fouls", label: "Fouls", default: true },
    { key: "periods_played", label: "Periods", default: false },
    { key: "periods_sub", label: "Sub periods", default: false },
    { key: "made_1", label: "1PM", default: false },
    { key: "made_2", label: "2PM", default: false },
    { key: "made_3", label: "3PM", default: false },
  ];
  function opponentColumnDefs() {
    return [
      ...OPPONENT_FIXED_COLUMNS.map((c) => ({ ...c, custom: false })),
      ...matchFields.map((f) => ({ key: "custom:" + f.key, label: f.label, default: true, custom: true, fieldKey: f.key, fieldId: f.id })),
    ];
  }
  function loadVisibleOpponentColumns() {
    const saved = localStorage.getItem("pivot_match_opponent_columns");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return opponentColumnDefs().filter((c) => c.default).map((c) => c.key);
  }
  function saveVisibleOpponentColumns(keys) { localStorage.setItem("pivot_match_opponent_columns", JSON.stringify(keys)); }
  let visibleOpponentColumns = loadVisibleOpponentColumns();

  function loadOpponentColumnOrder() {
    const saved = localStorage.getItem("pivot_match_opponent_column_order");
    let order = [];
    if (saved) { try { order = JSON.parse(saved); } catch (e) {} }
    const defs = opponentColumnDefs();
    defs.forEach((c) => { if (!order.includes(c.key)) order.push(c.key); });
    return order.filter((k) => defs.some((c) => c.key === k));
  }
  function saveOpponentColumnOrder(order) { localStorage.setItem("pivot_match_opponent_column_order", JSON.stringify(order)); }
  let opponentColumnOrder = loadOpponentColumnOrder();

  function orderedVisibleOpponentColumns() {
    const defs = opponentColumnDefs();
    return opponentColumnOrder.map((k) => defs.find((c) => c.key === k)).filter((c) => c && visibleOpponentColumns.includes(c.key));
  }

  // ============================================================================
  // 5. MESSAGES
  // The success or error bar; Escape closes it.
  // ============================================================================

  // Dani 2026-11-18: "la pantalla verde no puedo cerrarlo" -- el aviso fijo
  // no tenía forma de cerrarse (solo lo reemplazaba otro aviso) y, si era
  // largo (import con avisos), se salía de la pantalla. Ahora tiene botón ×
  // (y Esc), scroll interno si es largo, y los éxitos CORTOS se cierran solos.
  // Los largos y los errores se quedan hasta que los cierres.
  let msgTimer = null;
  function hideMessage() { clearTimeout(msgTimer); els.msg.className = "msg"; els.msg.textContent = ""; }
  function showMessage(text, type) {
    clearTimeout(msgTimer);
    const full = (type === "error" ? "⚠ " : "✓ ") + text;
    els.msg.textContent = "";
    const row = document.createElement("div"); row.className = "msg-row";
    const span = document.createElement("span"); span.className = "msg-text"; span.textContent = full;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "msg-close"; btn.setAttribute("aria-label", _t("Close")); btn.title = _t("Close");
    btn.addEventListener("click", hideMessage);
    row.appendChild(span); row.appendChild(btn); els.msg.appendChild(row);
    els.msg.className = "msg " + type;
    if (type !== "error" && full.length <= 160) msgTimer = setTimeout(hideMessage, 8000);
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (els.msg.classList.contains("success") || els.msg.classList.contains("error"))) hideMessage(); });

  // ============================================================================
  // 6. EDIT OR DELETE A TEAM
  // Deletes a team after confirming, or opens the shared edit dialog.
  // ============================================================================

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

    if (season === currentSeason && team === currentTeam && (category || "") === (currentTeamCategory || "")) { currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = ""; els.matchArea.classList.remove("open"); }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
  }

  // -----------------------------------------------------------------------
  // Un solo botón "✎ Edit" -- nombre, categoría, género y logo, todo en
  // el mismo cuadro (igual que Roster/Attendance).
  // -----------------------------------------------------------------------
  function openEditTeamDialog() { // el diálogo y el guardado, comunes a todos los módulos: shared/navigation/edit-team.js
    pivotOpenEditTeamDialog({
      client: supabaseClient, orgId: currentOrgId, team: { season: currentSeason, team: currentTeam, category: currentTeamCategory, gender: currentTeamGender },
      onSaved: async (t) => {
        currentTeam = t.team; currentTeamCategory = t.category; currentTeamGender = t.gender;
        await loadTree(); await loadTeamPlayers(); await loadMatchesList(); await loadSeasonSummary();
        showMessage("Team updated.", "success");
      },
    });
  }

  // ============================================================================
  // 7. CLUB, PERMISSIONS AND EXTRA STATS
  // Finds the club and role, and loads the stat columns the club added to the basic ones.
  // ============================================================================

  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator").eq("id", currentUserId).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    canValidateAssociations = isPlatformController || !!(profRow && profRow.is_association_validator);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    const { data, error } = await supabaseClient
      .from("memberships").select("organization_id, role, status, organizations(name, is_active)").eq("status", "active").eq("user_id", currentUserId);
    myOrgIds = new Set((data || []).map((m) => m.organization_id));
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

  // -----------------------------------------------------------------------
  // Colonnes de stats personnalisées de ce club -- en plus des basiques
  // (minutes/points/rebonds/passes/fautes), qui restent toujours là.
  // Gérées directement depuis le menu "Columns ▾" de la table de
  // convocatoria (avant, une carte séparée "Match stat columns" --
  // fusionnée ici à la demande de Dani). Ajouter/retirer une colonne
  // reste partagé pour tout le club (admin/coach seulement) ; les voir/
  // les cacher/les réordonner est personnel à chacun (localStorage).
  // -----------------------------------------------------------------------
  async function loadMatchFields() {
    const { data, error } = await supabaseClient
      .from("match_stat_fields").select("*").eq("organization_id", currentOrgId).eq("enabled", true).order("position");
    if (error) { console.error("loadMatchFields error:", error); return; }
    matchFields = data || [];
    // Si todavía no hay preferencia guardada, recalculamos los valores por
    // defecto ahora que ya conocemos las columnas personalizadas del club
    // (antes de esto, matchFields todavía estaba vacío).
    if (!localStorage.getItem("pivot_match_columns")) visibleCallupColumns = callupColumnDefs().filter((c) => c.default).map((c) => c.key);
    callupColumnOrder = loadCallupColumnOrder();
    if (!localStorage.getItem("pivot_match_opponent_columns")) visibleOpponentColumns = opponentColumnDefs().filter((c) => c.default).map((c) => c.key);
    opponentColumnOrder = loadOpponentColumnOrder();
    renderTableHeads();
    renderCallupColumnsMenu();
    renderOpponentColumnsMenu();
  }

  // ============================================================================
  // 8. "COLUMNS" MENUS AND TABLE HEADERS
  // Show, hide, reorder, add or remove columns. Unsaved numbers are kept when a column changes.
  // ============================================================================

  // Tras añadir o quitar una columna propia: se redibuja con lo que hay en pantalla. NO se vuelve a leer el partido de la
  // base, porque se perdería todo lo que aún no se ha guardado.
  async function redrawAfterFieldsChange() {
    renderCallupTable(); renderOpponentStats();
    await loadSeasonSummary(); // sus columnas también dependen de las del club
  }

  document.getElementById("callup-columns-btn").addEventListener("click", () => {
    document.getElementById("callup-columns-panel").classList.toggle("open");
  });

  document.getElementById("opponent-columns-btn").addEventListener("click", () => {
    document.getElementById("opponent-columns-panel").classList.toggle("open");
  });

  function renderCallupColumnsMenu() {
    const panel = document.getElementById("callup-columns-panel");
    panel.innerHTML = "";
    const defs = callupColumnDefs();
    const canManage = myRole === "admin" || myRole === "coach";

    callupColumnOrder.forEach((key, idx) => {
      const col = defs.find((c) => c.key === key);
      if (!col) return;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; align-items:center; gap:2px;";

      const label = document.createElement("label");
      label.style.cssText = "flex:1; display:flex; align-items:center; gap:8px; font-size:13px; padding:4px 0; cursor:pointer;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = visibleCallupColumns.includes(col.key);
      cb.addEventListener("change", () => {
        visibleCallupColumns = cb.checked ? [...visibleCallupColumns, col.key] : visibleCallupColumns.filter((k) => k !== col.key);
        saveVisibleCallupColumns(visibleCallupColumns);
        renderTableHeads();
        renderCallupTable();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(col.label));
      row.appendChild(label);

      const upBtn = document.createElement("button");
      upBtn.type = "button"; upBtn.textContent = "↑"; upBtn.title = "Move up";
      upBtn.disabled = idx === 0;
      upBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === 0 ? " opacity:0.3; cursor:default;" : "");
      upBtn.addEventListener("click", () => {
        [callupColumnOrder[idx - 1], callupColumnOrder[idx]] = [callupColumnOrder[idx], callupColumnOrder[idx - 1]];
        saveCallupColumnOrder(callupColumnOrder);
        renderCallupColumnsMenu(); renderTableHeads(); renderCallupTable();
      });
      row.appendChild(upBtn);

      const downBtn = document.createElement("button");
      downBtn.type = "button"; downBtn.textContent = "↓"; downBtn.title = "Move down";
      downBtn.disabled = idx === callupColumnOrder.length - 1;
      downBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === callupColumnOrder.length - 1 ? " opacity:0.3; cursor:default;" : "");
      downBtn.addEventListener("click", () => {
        [callupColumnOrder[idx + 1], callupColumnOrder[idx]] = [callupColumnOrder[idx], callupColumnOrder[idx + 1]];
        saveCallupColumnOrder(callupColumnOrder);
        renderCallupColumnsMenu(); renderTableHeads(); renderCallupTable();
      });
      row.appendChild(downBtn);

      if (col.custom && canManage) {
        const delBtn = document.createElement("button");
        delBtn.type = "button"; delBtn.textContent = "✕"; delBtn.title = "Remove this stat column for the whole club";
        delBtn.style.cssText = "background:none; border:none; cursor:pointer; color:#991b1b; font-size:13px; padding:2px 4px;";
        delBtn.addEventListener("click", async () => {
          if (!await pivotConfirm(`Remove "${col.label}"? Numbers already entered for past matches stay saved, just hidden.`)) return;
          const { error } = await supabaseClient.from("match_stat_fields").delete().eq("id", col.fieldId);
          if (error) { showMessage(error.message, "error"); return; }
          visibleCallupColumns = visibleCallupColumns.filter((k) => k !== col.key);
          callupColumnOrder = callupColumnOrder.filter((k) => k !== col.key);
          saveVisibleCallupColumns(visibleCallupColumns);
          saveCallupColumnOrder(callupColumnOrder);
          await loadMatchFields();
          await redrawAfterFieldsChange();
        });
        row.appendChild(delBtn);
      }

      panel.appendChild(row);
    });

    if (canManage) {
      const addRow = document.createElement("div");
      addRow.style.cssText = "display:flex; gap:6px; margin-top:8px; padding-top:8px; border-top:1px solid var(--line);";
      addRow.innerHTML = `
        <input id="callup-add-field-input" type="text" placeholder="e.g. Steals" style="flex:1; min-width:0; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:13px;" />
        <button type="button" id="callup-add-field-btn" class="btn btn-secondary" style="padding:6px 10px; font-size:12.5px;">+ Add</button>
      `;
      panel.appendChild(addRow);
      const addInput = addRow.querySelector("#callup-add-field-input");
      addRow.querySelector("#callup-add-field-btn").addEventListener("click", async () => {
        const label = addInput.value.trim();
        if (!label) return;
        const key = label.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field_" + Date.now();
        try {
          const { error } = await supabaseClient.from("match_stat_fields").insert({
            organization_id: currentOrgId, key, label, position: matchFields.length,
          });
          if (error) throw error;
          addInput.value = "";
          const newKey = "custom:" + key;
          if (!visibleCallupColumns.includes(newKey)) visibleCallupColumns.push(newKey);
          saveVisibleCallupColumns(visibleCallupColumns);
          await loadMatchFields();
          await redrawAfterFieldsChange();
        } catch (err) {
          showMessage(err.message || "Couldn't add that column.", "error");
        }
      });
    }
  }

  // Mismo patrón que renderCallupColumnsMenu, para la tabla del rival --
  // "Columns ▾" propio, que oculta/ordena sin afectar la tabla del propio
  // equipo. Agregar/quitar una columna personalizada del club (match_stat_fields)
  // desde acá también la agrega/quita de Called up, porque esa tabla
  // comparte la misma lista de campos -- solo la VISIBILIDAD es propia de
  // cada tabla.
  function renderOpponentColumnsMenu() {
    const panel = document.getElementById("opponent-columns-panel");
    panel.innerHTML = "";
    const defs = opponentColumnDefs();
    const canManage = myRole === "admin" || myRole === "coach";

    opponentColumnOrder.forEach((key, idx) => {
      const col = defs.find((c) => c.key === key);
      if (!col) return;
      const row = document.createElement("div");
      row.style.cssText = "display:flex; align-items:center; gap:2px;";

      const label = document.createElement("label");
      label.style.cssText = "flex:1; display:flex; align-items:center; gap:8px; font-size:13px; padding:4px 0; cursor:pointer;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = visibleOpponentColumns.includes(col.key);
      cb.addEventListener("change", () => {
        visibleOpponentColumns = cb.checked ? [...visibleOpponentColumns, col.key] : visibleOpponentColumns.filter((k) => k !== col.key);
        saveVisibleOpponentColumns(visibleOpponentColumns);
        renderTableHeads();
        renderOpponentStats();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(col.label));
      row.appendChild(label);

      const upBtn = document.createElement("button");
      upBtn.type = "button"; upBtn.textContent = "↑"; upBtn.title = "Move up";
      upBtn.disabled = idx === 0;
      upBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === 0 ? " opacity:0.3; cursor:default;" : "");
      upBtn.addEventListener("click", () => {
        [opponentColumnOrder[idx - 1], opponentColumnOrder[idx]] = [opponentColumnOrder[idx], opponentColumnOrder[idx - 1]];
        saveOpponentColumnOrder(opponentColumnOrder);
        renderOpponentColumnsMenu(); renderTableHeads(); renderOpponentStats();
      });
      row.appendChild(upBtn);

      const downBtn = document.createElement("button");
      downBtn.type = "button"; downBtn.textContent = "↓"; downBtn.title = "Move down";
      downBtn.disabled = idx === opponentColumnOrder.length - 1;
      downBtn.style.cssText = "background:none; border:none; cursor:pointer; color:var(--muted); font-size:13px; padding:2px 4px;" + (idx === opponentColumnOrder.length - 1 ? " opacity:0.3; cursor:default;" : "");
      downBtn.addEventListener("click", () => {
        [opponentColumnOrder[idx + 1], opponentColumnOrder[idx]] = [opponentColumnOrder[idx], opponentColumnOrder[idx + 1]];
        saveOpponentColumnOrder(opponentColumnOrder);
        renderOpponentColumnsMenu(); renderTableHeads(); renderOpponentStats();
      });
      row.appendChild(downBtn);

      if (col.custom && canManage) {
        const delBtn = document.createElement("button");
        delBtn.type = "button"; delBtn.textContent = "✕"; delBtn.title = "Remove this stat column for the whole club";
        delBtn.style.cssText = "background:none; border:none; cursor:pointer; color:#991b1b; font-size:13px; padding:2px 4px;";
        delBtn.addEventListener("click", async () => {
          if (!await pivotConfirm(`Remove "${col.label}"? Numbers already entered for past matches stay saved, just hidden.`)) return;
          const { error } = await supabaseClient.from("match_stat_fields").delete().eq("id", col.fieldId);
          if (error) { showMessage(error.message, "error"); return; }
          visibleCallupColumns = visibleCallupColumns.filter((k) => k !== col.key);
          callupColumnOrder = callupColumnOrder.filter((k) => k !== col.key);
          visibleOpponentColumns = visibleOpponentColumns.filter((k) => k !== col.key);
          opponentColumnOrder = opponentColumnOrder.filter((k) => k !== col.key);
          saveVisibleCallupColumns(visibleCallupColumns);
          saveCallupColumnOrder(callupColumnOrder);
          saveVisibleOpponentColumns(visibleOpponentColumns);
          saveOpponentColumnOrder(opponentColumnOrder);
          await loadMatchFields();
          await redrawAfterFieldsChange();
        });
        row.appendChild(delBtn);
      }

      panel.appendChild(row);
    });

    if (canManage) {
      const addRow = document.createElement("div");
      addRow.style.cssText = "display:flex; gap:6px; margin-top:8px; padding-top:8px; border-top:1px solid var(--line);";
      addRow.innerHTML = `
        <input id="opponent-add-field-input" type="text" placeholder="e.g. Steals" style="flex:1; min-width:0; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:13px;" />
        <button type="button" id="opponent-add-field-btn" class="btn btn-secondary" style="padding:6px 10px; font-size:12.5px;">+ Add</button>
      `;
      panel.appendChild(addRow);
      const addInput = addRow.querySelector("#opponent-add-field-input");
      addRow.querySelector("#opponent-add-field-btn").addEventListener("click", async () => {
        const label = addInput.value.trim();
        if (!label) return;
        const key = label.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field_" + Date.now();
        try {
          const { error } = await supabaseClient.from("match_stat_fields").insert({
            organization_id: currentOrgId, key, label, position: matchFields.length,
          });
          if (error) throw error;
          addInput.value = "";
          const newKey = "custom:" + key;
          if (!visibleOpponentColumns.includes(newKey)) visibleOpponentColumns.push(newKey);
          saveVisibleOpponentColumns(visibleOpponentColumns);
          await loadMatchFields();
          await redrawAfterFieldsChange();
        } catch (err) {
          showMessage(err.message || "Couldn't add that column.", "error");
        }
      });
    }
  }

  function renderTableHeads() {
    // A petición de Dani: botón "all" junto a la cabecera "Called up" para
    // marcar/desmarcar a todo el equipo de una vez, en vez de fila a fila.
    els.callupHead.innerHTML = orderedVisibleCallupColumns().map((c) => {
      if (c.key === "called_up") {
        return `<th>${escapeHtml(c.label)} <button type="button" id="callup-select-all-btn" class="callup-select-all-btn" title="Select or clear everyone">all</button></th>`;
      }
      return `<th>${escapeHtml(c.label)}</th>`;
    }).join("");
    const selAllBtn = document.getElementById("callup-select-all-btn");
    if (selAllBtn) selAllBtn.addEventListener("click", toggleAllCalledUp);
    // Columna extra al final para el botón de borrar fila -- la tabla del
    // rival, a diferencia de Called up, no tiene un roster fijo detrás:
    // cada fila se puede quitar a mano.
    els.opponentStatsHead.innerHTML = orderedVisibleOpponentColumns().map((c) => `<th>${escapeHtml(c.label)}</th>`).join("") + "<th></th>";
    els.summaryHead.innerHTML = `
      <th>#</th><th>Player</th><th>GP</th><th>Pts/g</th><th>Reb/g</th><th>Ast/g</th><th>Fouls/g</th>
      ${matchFields.map((f) => `<th>${escapeHtml(f.label)}/g</th>`).join("")}
    `;
  }

  // ============================================================================
  // 9. TEAM AND SEASON PICKER
  // Selector bar and card of the selected team.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Arbre saison / équipe (même logique que roster.html / assessment.html)
  // -----------------------------------------------------------------------
  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return; }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(data, teamRows);
    lastTreeRows = rows;

    if (!currentSeason && !currentTeam && rows.length > 0) {
      let restored = null;
      try {
        const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${currentOrgId}`) || "null");
        if (saved && rows.some((r) => r.season === saved.season && r.team === saved.team && (r.team_category || "") === (saved.category || "") && (r.team_gender || "") === (saved.gender || ""))) restored = { season: saved.season, team: saved.team, team_category: saved.category || "", team_gender: saved.gender || "" };
      } catch (e) { /* stockage illisible -- pas grave */ }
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

    const iconEl = document.getElementById("tsc-selected-icon");
    iconEl.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
    // Ficha de "esta llamada es la más reciente" -- si cambiás de
    // equipo rápido, una respuesta vieja que llega tarde ya no puede
    // pisar lo que se ve ahora.
    logoRequestToken++;
    const myLogoToken = logoRequestToken;
    const teamLogoUrl = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/teams/${encodeURIComponent(currentTeam)}.png?t=${Date.now()}`;
    const teamImg = new Image();
    teamImg.onload = () => { if (myLogoToken === logoRequestToken) iconEl.innerHTML = `<img src="${teamLogoUrl}" alt="" />`; };
    teamImg.src = teamLogoUrl;
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeam(currentSeason, currentTeam, currentTeamCategory));

  // ============================================================================
  // 10. EXAMPLE TEAMS AND CHANGING TEAM
  // Demo data, and loading everything for another team.
  // ============================================================================

  async function loadExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) { showMessage("Join or create a club first.", "error"); return; }
    if (!await pivotConfirm(`Add ${ex.players.length} example players (${ex.team}, ${ex.season}) to your club?`)) return;
    try {
      await supabaseClient.from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      const rows2 = ex.players.map((p) => ({ ...p, organization_id: currentOrgId, season: ex.season, team: ex.team }));
      const { error } = await supabaseClient.from("players").insert(rows2);
      if (error) throw error;
      currentTeamCategory = ""; currentTeamGender = ""; // el ejemplo no lleva categoría: si se quedaba la del equipo anterior, no salía nadie
      await selectSeasonTeam(ex.season, ex.team);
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
    if (currentSeason === ex.season && currentTeam === ex.team) { currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = ""; }
    showMessage("Example data removed.", "success");
    await loadTree();
  }

  renderExampleDataCard("example-data-card", { onLoad: loadExampleTeam, onRemove: removeExampleTeam });

  async function selectSeasonTeam(season, team) {
    currentSeason = season; currentTeam = team;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada si el almacenamiento está lleno/bloqueado */ }
    els.currentSelection.textContent = currentTeamCategory ? `${team} (${currentTeamCategory}) — ${season}` : `${team} — ${season}`;
    els.summaryTeamLabel.textContent = currentTeamCategory ? `${team} (${currentTeamCategory}) (${season})` : `${team} (${season})`;
    els.matchArea.classList.remove("open");
    currentMatchId = null;
    await loadTree();
    await loadTeamPlayers();
    await loadMatchesList();
    await loadSeasonSummary();
  }

  async function loadTeamPlayers() {
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("id, first_name, last_name, jersey_number")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam)
        .eq("active", true),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { console.error(error); teamPlayers = []; return; }
    teamPlayers = data || [];
  }

  // ============================================================================
  // 11. LIST OF MATCHES
  // One row per match with date, opponent and result.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Liste des matchs de l'équipe sélectionnée
  // -----------------------------------------------------------------------
  // Mismo "estilo insignia" que el icono de presencia/asistencia --
  // pequeño cuadrito de color, nunca un logo o foto real del rival.
  function matchResultBadge(m) {
    if (m.team_score == null || m.opponent_score == null) return `<span class="present-badge present-unknown" title="No score yet">—</span>`;
    if (m.team_score === m.opponent_score) return `<span class="present-badge present-other" title="Draw">${_t("D||draw letter (record)")}</span>`;
    const won = m.team_score > m.opponent_score;
    return `<span class="present-badge ${won ? "present-yes" : "present-no"}" title="${won ? "Win" : "Loss"}">${won ? _t("W||win letter (record)") : _t("L||loss letter (record)")}</span>`;
  }

  async function loadMatchesList() {
    // 2026-09-30: mismo arreglo que loadTrainingsList (training.html) --
    // visible_matches() filtra por los 4 círculos reales sin el atajo de
    // platform controller; pivotFilterVisibleRows quita además mis propios
    // partidos de OTRO club (no son "de otro club" de verdad).
    const { data, error } = await supabaseClient
      .rpc("visible_matches")
      .select("id, date, opponent, location, comments, team_score, opponent_score, visibility, organization_id, season, team, team_category, team_gender")
      .order("date", { ascending: false });
    if (error) { console.error(error); return; }
    const visible = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    const mine = visible.filter((m) => m.organization_id === currentOrgId && m.season === currentSeason && m.team === currentTeam && (m.team_category || "") === (currentTeamCategory || "") && (m.team_gender || "") === (currentTeamGender || ""));
    const shared = visible.filter((m) => m.organization_id !== currentOrgId);
    allMatchesCache = mine;

    els.matchesCard.innerHTML = "";
    const isEmpty = mine.length === 0 && shared.length === 0;
    els.matchesEmpty.style.display = isEmpty ? "block" : "none";
    els.matchesTable.style.display = isEmpty ? "none" : "table";
    if (isEmpty) return;

    function buildRow(m, isShared) {
      const row = document.createElement("tr");
      row.className = m.id === currentMatchId ? "row-selected" : "";
      row.dataset.matchId = m.id;
      const score = (m.team_score != null && m.opponent_score != null) ? `${m.team_score} – ${m.opponent_score}` : "—";
      row.innerHTML = `
        <td>${formatDateDisplay(m.date)}</td>
        <td>${m.opponent ? "vs " + escapeHtml(m.opponent) : "No opponent set"}${m.comments ? ` <span class="hint" style="font-size:11px;">· ${escapeHtml(m.comments)}</span>` : ""}${isShared ? ' <span class="hint" style="font-size:11px;">· shared by another club</span>' : ""}</td>
        <td>${m.location ? "📍 " + escapeHtml(m.location) : '<span class="hint">—</span>'}</td>
        <td>${matchResultBadge(m)}</td>
        <td class="match-score-cell">${score}</td>
      `;
      row.addEventListener("click", () => openMatchRow(m.id, row));
      return row;
    }

    mine.forEach((m) => els.matchesCard.appendChild(buildRow(m, false)));

    // Les matchs partagés par d'autres clubes vont dans leur propre
    // groupe -- leur "season"/"team" appartiennent au roster d'un autre
    // club, les mélanger dans TA sélection saison/équipe n'aurait pas de
    // sens (une simple coïncidence de texte, rien de plus).
    if (shared.length > 0) {
      const header = document.createElement("tr");
      header.className = "row-group-header";
      header.innerHTML = `<td colspan="5">🌐 Shared by other clubs</td>`;
      els.matchesCard.appendChild(header);
      shared.forEach((m) => els.matchesCard.appendChild(buildRow(m, true)));
    }
  }

  // ============================================================================
  // 12. NEW MATCH AND OPENING A MATCH
  // Empties the form for a new match, or loads one with its stats, attendance and opponent.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Ouvre/ferme le détail d'un match, module 3 fixe juste en-dessous de la
  // table du module 2 (déjà sa position dans le DOM -- on ne le déplace
  // plus, juste montrer/cacher + surligner la ligne active).
  // -----------------------------------------------------------------------
  function openMatchRow(matchId, rowEl) {
    if (currentMatchId === matchId && els.matchArea.classList.contains("open")) {
      els.matchArea.classList.remove("open");
      rowEl.classList.remove("row-selected");
      currentMatchId = null;
      return;
    }
    els.matchesCard.querySelectorAll("tr.row-selected").forEach((r) => r.classList.remove("row-selected"));
    rowEl.classList.add("row-selected");
    els.matchArea.classList.add("open");
    openMatch(matchId);
  }

  function newMatch() {
    if (!currentTeam) { showMessage("Pick a season/team above first.", "error"); return; }
    currentMatchId = null;
    delete periodGridStore.new; // la cuadrícula del partido nuevo anterior no es de este
    currentMatchOwned = true;
    els.matchDate.value = pivotToday();
    els.matchOpponent.value = "";
    els.matchLocation.value = "";
    els.matchComments.value = "";
    els.matchHomeAway.value = "home";
    els.matchNumber.value = "";
    els.matchReferee.value = "";
    els.matchCoach1.value = ""; els.matchCoach2.value = ""; els.matchCoach3.value = "";
    els.matchTeamScore.value = "";
    els.matchOpponentScore.value = "";
    els.matchVisibility.value = "team";
    els.matchLanguage.value = "en"; currentTranslationGroupId = null;
    statsByPlayer = {};
    teamPlayers.forEach((p) => (statsByPlayer[p.id] = { called_up: false, started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {} }));
    matchGhostPlayers = []; // partido nuevo, sin historial todavía -- nadie puede ser "fantasma"
    attendanceByPlayer = {};
    opponentStats = [];
    renderCallupTable();
    renderOpponentStats();
    els.matchesCard.querySelectorAll("tr.row-selected").forEach((r) => r.classList.remove("row-selected"));
    els.matchArea.classList.add("open");
    els.matchArea.scrollIntoView({ behavior: "smooth", block: "nearest" });
    document.getElementById("save-match-btn").style.display = "inline-block";
    document.getElementById("delete-match-btn").style.display = "none";
    [els.matchDate, els.matchOpponent, els.matchLocation, els.matchComments, els.matchHomeAway, els.matchNumber, els.matchReferee, els.matchCoach1, els.matchCoach2, els.matchCoach3, els.matchTeamScore, els.matchOpponentScore, els.matchVisibility, els.matchLanguage]
      .forEach((el) => (el.disabled = false));
  }

  async function openMatch(id) {
    const { data: match, error } = await supabaseClient.from("matches").select("*").eq("id", id).single();
    if (error) { showMessage(error.message, "error"); return; }
    currentMatchId = id;
    currentMatchOwned = match.organization_id === currentOrgId;
    els.matchDate.value = match.date;
    els.matchOpponent.value = match.opponent || "";
    els.matchLocation.value = match.location || "";
    els.matchComments.value = match.comments || "";
    els.matchHomeAway.value = match.home_away || "home";
    els.matchNumber.value = match.match_number ?? "";
    els.matchReferee.value = match.referee || "";
    const coaches = match.coaches || (match.coach ? [match.coach] : []);
    els.matchCoach1.value = coaches[0] || ""; els.matchCoach2.value = coaches[1] || ""; els.matchCoach3.value = coaches[2] || "";
    els.matchTeamScore.value = match.team_score ?? "";
    els.matchOpponentScore.value = match.opponent_score ?? "";
    els.matchVisibility.value = match.visibility || "team";
    els.matchLanguage.value = match.language || "en"; currentTranslationGroupId = match.translation_group_id || null;

    const { data: statRows } = await supabaseClient.from("match_player_stats").select("*").eq("match_id", id);
    statsByPlayer = {};
    teamPlayers.forEach((p) => (statsByPlayer[p.id] = { called_up: false, started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {} }));
    (statRows || []).forEach((s) => {
      statsByPlayer[s.player_id] = { called_up: s.called_up, started: s.started, minutes: s.minutes, points: s.points, rebounds: s.rebounds, assists: s.assists, fouls: s.fouls, periods_played: s.periods_played ?? null, periods_sub: s.periods_sub ?? null, made_1: s.made_1 ?? 0, made_2: s.made_2 ?? 0, made_3: s.made_3 ?? 0, custom_stats: s.custom_stats || {} };
    });

    // Jugadores con estadísticas reales en ESTE partido que ya no están en
    // el roster actual (se desactivaron o cambiaron de equipo/temporada
    // desde que se jugó) -- sin esto, desaparecían de la tabla de
    // convocatoria aunque sus stats siguieran intactas en la base de
    // datos (Dani: "sigue estando en el partido aunque no esté en el
    // equipo"). Se buscan por id directamente en "players", sin filtrar
    // por roster/temporada/activo -- el objetivo es encontrar su nombre,
    // no decidir si pertenecen al equipo de hoy.
    matchGhostPlayers = [];
    const ghostIds = [...new Set((statRows || []).map((s) => s.player_id))].filter((pid) => !teamPlayers.some((p) => p.id === pid));
    if (ghostIds.length) {
      const { data: ghostRows } = await supabaseClient.from("players").select("id, first_name, last_name, jersey_number").in("id", ghostIds);
      matchGhostPlayers = (ghostRows || []).map((p) => ({ ...p, __ghost: true })).sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    }

    // Presente ahora se puede marcar desde aquí O desde Attendance --
    // las dos páginas leen/escriben la misma tabla "attendance", así que
    // un cambio en una se ve en la otra al instante (no hace falta ir a
    // Attendance para marcar quién vino a este partido).
    const { data: attRows } = await supabaseClient.from("attendance").select("id, player_id, status").eq("match_id", id);
    attendanceByPlayer = {};
    (attRows || []).forEach((a) => { attendanceByPlayer[a.player_id] = { id: a.id, status: a.status }; });

    const { data: oppRows } = await supabaseClient.from("match_opponent_stats").select("*").eq("match_id", id).order("created_at");
    opponentStats = oppRows || [];

    renderCallupTable();
    renderOpponentStats();
    const owned = currentMatchOwned;
    document.getElementById("save-match-btn").style.display = owned ? "inline-block" : "none";
    document.getElementById("delete-match-btn").style.display = (owned && canDelete()) ? "inline-block" : "none";
    document.getElementById("add-opponent-row-btn").style.display = owned ? "inline-block" : "none";
    document.getElementById("add-own-player-btn").style.display = owned ? "inline-block" : "none";
    [els.matchDate, els.matchOpponent, els.matchLocation, els.matchComments, els.matchHomeAway, els.matchNumber, els.matchReferee, els.matchCoach1, els.matchCoach2, els.matchCoach3, els.matchTeamScore, els.matchOpponentScore, els.matchVisibility, els.matchLanguage]
      .forEach((el) => (el.disabled = !owned));
    if (!owned) showMessage("This match belongs to another club — you can look, but not edit or save changes.", "success");
    await loadMatchesList();
  }

  // ============================================================================
  // 13. OUR TABLE: ONE CELL
  // Draws the right control for each column, and ticks the whole team as called up.
  // ============================================================================

  const ATTENDANCE_BADGE = {
    present: { label: _t("P||status letter: present"), cls: "present-yes" },
    absent: { label: _t("A||status letter: absent"), cls: "present-no" },
    excused: { label: _t("E||status letter: excused"), cls: "present-other" },
    late: { label: _t("L||status letter: late"), cls: "present-other" },
    coach: { label: _t("C||status letter: coach"), cls: "present-coach" },
    ot: { label: _t("OT||status letter: table official"), cls: "present-ot" },
  };

  // Mismo ciclo que Attendance: sin marcar -> present -> absent -> excused -> late -> sin marcar.
  const PRESENT_STATUS_CYCLE = [null, "present", "absent", "excused", "late", "coach", "ot"];

  function callupCellHtml(col, p, s, badge, attRec) {
    switch (col.key) {
      case "called_up": return `<td><input type="checkbox" data-player="${p.id}" data-field="called_up" ${s.called_up ? "checked" : ""}></td>`;
      case "present": {
        const canEdit = currentMatchId && currentMatchOwned;
        const cls = badge ? badge.cls : "present-unknown";
        const label = badge ? badge.label : "—";
        const title = canEdit ? "Click to cycle: — → Present → Absent → Excused → Late → Coach → Table official (OT) → — (same as Attendance)" : "Save the match first to mark presence";
        return `<td><button type="button" class="present-badge ${cls}" style="border:none;${canEdit ? " cursor:pointer;" : ""}" data-player="${p.id}" data-record-id="${attRec ? attRec.id : ""}" data-status="${(attRec && attRec.status) || ""}" ${canEdit ? "" : "disabled"} title="${title}">${label}</button></td>`;
      }
      case "started": return `<td><input type="checkbox" data-player="${p.id}" data-field="started" ${s.started ? "checked" : ""}></td>`;
      case "number": return `<td>${escapeHtml(p.jersey_number || "")}</td>`;
      case "player": return `<td>${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}${p.__ghost ? ` <span class="hint" title="Played this match, but is no longer on the current roster (deactivated, or moved team/season).">(not on current roster)</span>` : ""}</td>`;
      case "minutes": return `<td class="editable" data-player="${p.id}" data-field="minutes">${s.minutes ?? ""}</td>`;
      case "points": return `<td class="editable" data-player="${p.id}" data-field="points">${s.points ?? 0}</td>`;
      case "rebounds": return `<td class="editable" data-player="${p.id}" data-field="rebounds">${s.rebounds ?? 0}</td>`;
      case "assists": return `<td class="editable" data-player="${p.id}" data-field="assists">${s.assists ?? 0}</td>`;
      case "fouls": return `<td class="editable" data-player="${p.id}" data-field="fouls">${s.fouls ?? 0}</td>`;
      case "periods_played": return `<td class="editable" data-player="${p.id}" data-field="periods_played" title="Periods this player played as a starter of the period (mark X on the sheet)">${s.periods_played ?? ""}</td>`;
      case "periods_sub": return `<td class="editable" data-player="${p.id}" data-field="periods_sub" title="Periods this player came on as a substitution (mark with a dot on the sheet)">${s.periods_sub ?? ""}</td>`;
      case "made_1": return `<td class="editable" data-player="${p.id}" data-field="made_1" title="1-point shots made">${s.made_1 ?? 0}</td>`;
      case "made_2": return `<td class="editable" data-player="${p.id}" data-field="made_2" title="2-point shots made">${s.made_2 ?? 0}</td>`;
      case "made_3": return `<td class="editable" data-player="${p.id}" data-field="made_3" title="3-point shots made">${s.made_3 ?? 0}</td>`;
      default:
        if (col.custom) return `<td class="editable" data-player="${p.id}" data-custom="${escapeHtml(col.fieldKey)}">${(s.custom_stats && s.custom_stats[col.fieldKey]) ?? 0}</td>`;
        return "<td></td>";
    }
  }

  // A petición de Dani: un botón para marcar/desmarcar "Called up" para
  // todo el equipo a la vez, en vez de una a una. Si no está todo el mundo
  // marcado, el primer clic marca a todos; si ya lo está, el clic
  // siguiente los desmarca a todos (mismo criterio que un "select all"
  // normal).
  function toggleAllCalledUp() {
    const allPlayers = teamPlayers.concat(matchGhostPlayers);
    const allChecked = allPlayers.every((p) => statsByPlayer[p.id] && statsByPlayer[p.id].called_up);
    const next = !allChecked;
    allPlayers.forEach((p) => { if (statsByPlayer[p.id]) statsByPlayer[p.id].called_up = next; });
    renderCallupTable();
  }

  // ============================================================================
  // 14. PERIODS GRID
  // One tap marks who plays each period; it warns when a period does not have the chosen number of
  // players on court (4 by default).
  // ============================================================================

  // -----------------------------------------------------------------------
  // Cuadrícula de periodos (2026-11-07): jugadores × periodos. Un toque
  // alterna vacío → X → punto. La X cuenta como periodo jugado y el punto
  // como periodo como cambio (mismas dos columnas que ya existían). Avisa si
  // un periodo no tiene el número esperado de X (4 por defecto, como en
  // Mini). La cuadrícula vive solo mientras el partido está abierto: al
  // aplicar, se escriben los dos totales en la tabla de convocatoria.
  // -----------------------------------------------------------------------
  const periodGridStore = {}; // matchKey -> { periods, perPeriod, cells: { playerId: [ "", "x", "dot", ... ] } }

  function pgRows() {
    const all = teamPlayers.concat(matchGhostPlayers);
    const called = all.filter((p) => statsByPlayer[p.id] && statsByPlayer[p.id].called_up);
    return called.length ? called : all;
  }

  function openPeriodsGrid() {
    if (document.getElementById("pg-overlay")) return;
    const rows = pgRows();
    if (!rows.length) { showMessage(_t("There are no players to show yet."), "error"); return; }
    const key = currentMatchId || "new";
    let st = periodGridStore[key];
    if (!st) {
      const maxP = Math.max(4, ...rows.map((p) => ((statsByPlayer[p.id] || {}).periods_played || 0) + ((statsByPlayer[p.id] || {}).periods_sub || 0)));
      st = periodGridStore[key] = { periods: Math.min(10, maxP), perPeriod: 4, cells: {} };
    }
    const ov = document.createElement("div");
    ov.className = "pg-overlay"; ov.id = "pg-overlay";
    ov.innerHTML = `<div class="pg-modal" role="dialog" aria-modal="true">
      <div class="pg-head"><h2>Periods grid</h2>
        <div class="pg-opts"><label>Periods <input type="number" id="pg-periods" min="1" max="10" value="${st.periods}"></label>
        <label>Players on court per period <input type="number" id="pg-per" min="1" max="12" value="${st.perPeriod}"></label></div></div>
      <div class="pg-hint">Tap a cell: empty → X (plays the period) → ● (comes on as a sub) → empty. Applying replaces "Periods played" and "Sub periods" for the players listed.</div>
      <div class="pg-body"><table class="pg-table" id="pg-table"></table></div>
      <div class="pg-foot"><button type="button" class="btn btn-secondary" id="pg-clear">Clear grid</button><div style="display:flex; gap:8px;"><button type="button" class="btn btn-secondary" id="pg-cancel">Close</button><button type="button" class="btn btn-primary" id="pg-apply">Apply to the table</button></div></div>
    </div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    const cellsFor = (pid) => { const a = st.cells[pid] || (st.cells[pid] = []); while (a.length < st.periods) a.push(""); a.length = st.periods; return a; };
    function render() {
      const t = ov.querySelector("#pg-table");
      let head = `<thead><tr><th>${escapeHtml(_t("Player"))}</th>` + Array.from({ length: st.periods }, (_, i) => `<th>${i + 1}</th>`).join("") + `<th class="pg-sum">X</th><th class="pg-sum">●</th></tr></thead>`;
      let body = "<tbody>" + rows.map((p) => {
        const c = cellsFor(p.id);
        const x = c.filter((v) => v === "x").length, d = c.filter((v) => v === "dot").length;
        return `<tr data-pid="${p.id}"><td data-i18n-skip>${p.jersey_number ? "#" + escapeHtml(p.jersey_number) + " " : ""}${escapeHtml(p.first_name || "")} ${escapeHtml(p.last_name || "")}</td>`
          + c.map((v, i) => `<td><button type="button" class="pg-cell ${v}" data-i="${i}" aria-label="${i + 1}">${v === "x" ? "X" : v === "dot" ? "●" : ""}</button></td>`).join("")
          + `<td class="pg-sum">${x}</td><td class="pg-sum">${d}</td></tr>`;
      }).join("") + "</tbody>";
      let foot = `<tfoot><tr class="pg-check"><td>${escapeHtml(_t("On court at the start"))}</td>` + Array.from({ length: st.periods }, (_, i) => {
        const n = rows.filter((p) => cellsFor(p.id)[i] === "x").length;
        return `<td class="${n === st.perPeriod ? "pg-ok" : "pg-bad"}">${n}/${st.perPeriod}${n === st.perPeriod ? " ✓" : ""}</td>`;
      }).join("") + `<td></td><td></td></tr></tfoot>`;
      t.innerHTML = head + body + foot;
      t.querySelectorAll(".pg-cell").forEach((b) => b.addEventListener("click", () => {
        const pid = b.closest("tr").dataset.pid, i = Number(b.dataset.i), a = cellsFor(pid);
        a[i] = a[i] === "" ? "x" : a[i] === "x" ? "dot" : "";
        render();
      }));
    }
    ov.querySelector("#pg-periods").addEventListener("change", (e) => { st.periods = Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 4)); e.target.value = st.periods; render(); });
    ov.querySelector("#pg-per").addEventListener("change", (e) => { st.perPeriod = Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 4)); e.target.value = st.perPeriod; render(); });
    ov.querySelector("#pg-clear").addEventListener("click", () => { st.cells = {}; render(); });
    ov.querySelector("#pg-cancel").addEventListener("click", close);
    ov.querySelector("#pg-apply").addEventListener("click", () => {
      let bad = 0;
      for (let i = 0; i < st.periods; i++) if (rows.filter((p) => cellsFor(p.id)[i] === "x").length !== st.perPeriod) bad++;
      rows.forEach((p) => {
        const c = cellsFor(p.id);
        const x = c.filter((v) => v === "x").length, d = c.filter((v) => v === "dot").length;
        const s = statsByPlayer[p.id]; if (!s) return;
        s.periods_played = x || null; s.periods_sub = d || null;
      });
      renderCallupTable(); renderCallupTotalRow();
      close();
      showMessage(bad ? _t("Applied. {n} period(s) don't have exactly the expected number of players on court — double-check them.", { n: bad }) : _t("Applied to Periods played and Sub periods. Use Columns ▾ to show them; remember to save the match."), bad ? "error" : "success");
    });
    render();
  }
  document.getElementById("periods-grid-btn").addEventListener("click", openPeriodsGrid);

  // ============================================================================
  // 15. LIVE COUNTER
  // Large buttons for use during the game: points, rebounds, fouls, players on court and a clock
  // that counts minutes. A draft is kept in the browser.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Contador en directo: eliges jugador y pulsas +1/+2/+3, rebote, asistencia
  // o falta durante el partido. Además: periodo actual (◀ ▶), reloj con
  // inicio/pausa, jugadores EN PISTA (⇄) y minutos calculados solos mientras el
  // reloj corre (se suman a la columna "Minutes" al pulsar Listo). Escribe en los
  // mismos datos que la tabla de convocatoria (made_1/2/3 + points, rebounds,
  // assists, fouls, minutes). Se guarda un borrador local cada pocos segundos
  // (localStorage) por si se cierra la pestaña: al volver a abrir el contador
  // ofrece recuperarlo. Las estadísticas definitivas se guardan, como siempre,
  // con "Save match details".
  // -----------------------------------------------------------------------
  async function openLiveCounter() {
    if (document.getElementById("lv-overlay")) return;
    const rows = teamPlayers.concat(matchGhostPlayers); // todos: al contar, el jugador se marca como convocado solo
    if (!rows.length) { showMessage(_t("There are no players to show yet."), "error"); return; }
    const KEY = "pivot-live-" + (currentOrgId || "o") + "-" + (currentMatchId || "new");
    const num = (v) => v || 0;
    const FIELDS = ["called_up", "started", "minutes", "points", "rebounds", "assists", "fouls", "made_1", "made_2", "made_3"];
    const st0 = { period: 1, periodMin: 10, remaining: 600, running: false, onCourt: [], secs: {}, log: [], ts: 0, stats: null };
    let S = Object.assign({}, st0);
    // ¿hay un borrador sin terminar?
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && saved.stats && saved.log && saved.log.length) {
          const when = new Date(saved.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          if (await pivotConfirm(_t("Restore the unfinished live session from {time}?", { time: when }))) {
            S = Object.assign({}, st0, saved, { running: false });
            Object.keys(saved.stats).forEach((pid) => { if (statsByPlayer[pid]) FIELDS.forEach((f) => { if (saved.stats[pid][f] !== undefined) statsByPlayer[pid][f] = saved.stats[pid][f]; }); });
          } else localStorage.removeItem(KEY);
        }
      }
    } catch (e) { /* sin almacenamiento: no pasa nada */ }

    const ov = document.createElement("div");
    ov.className = "lv-overlay"; ov.id = "lv-overlay";
    ov.innerHTML = `<div class="lv-modal" role="dialog" aria-modal="true">
      <div class="lv-head"><h3>${_t("Live counter")}</h3><span class="lv-total" id="lv-total"></span></div>
      <div class="lv-clock">
        <div class="lv-period"><button type="button" class="btn btn-secondary" id="lv-pprev" aria-label="${_t("Previous period")}">◀</button><b id="lv-pnum"></b><button type="button" class="btn btn-secondary" id="lv-pnext" aria-label="${_t("Next period")}">▶</button></div>
        <div class="lv-time" id="lv-time">10:00</div>
        <button type="button" class="btn btn-primary" id="lv-run">▶ ${_t("Start clock")}</button>
        <label class="lv-len">${_t("Period length (min)")} <input type="number" id="lv-len" min="1" max="60" step="1" /></label>
      </div>
      <p class="lv-sub" id="lv-oncourt-count"></p>
      <div class="lv-players" id="lv-players"></div>
      <div class="lv-btns">
        <button type="button" class="lv-b pts" data-act="made_1" disabled>+1</button>
        <button type="button" class="lv-b pts" data-act="made_2" disabled>+2</button>
        <button type="button" class="lv-b pts" data-act="made_3" disabled>+3</button>
        <button type="button" class="lv-b" data-act="rebounds" disabled>${_t("Rebound")}</button>
        <button type="button" class="lv-b" data-act="assists" disabled>${_t("Assist")}</button>
        <button type="button" class="lv-b" data-act="fouls" disabled>${_t("Foul")}</button>
      </div>
      <ol class="lv-log" id="lv-log"></ol>
      <p class="lv-hint">${_t("Tap a player to select, ⇄ to put them on or off the court. Minutes count while the clock runs. Remember to save the match when you finish.")}</p>
      <div class="lv-foot"><button type="button" class="btn btn-secondary" id="lv-undo">↶ ${_t("Undo last")}</button><button type="button" class="btn btn-primary" id="lv-done">${_t("Done")}</button></div>
    </div>`;
    document.body.appendChild(ov);
    let sel = null, timer = null, lastTick = 0, lastSave = 0;
    const fmt = (sec) => { sec = Math.max(0, Math.round(sec)); return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); };
    const nameOf = (p) => ((p.first_name || "") + " " + (p.last_name || "")).trim();
    const ACT_LABEL = { made_1: "+1", made_2: "+2", made_3: "+3", rebounds: _t("Rebound"), assists: _t("Assist"), fouls: _t("Foul") };

    function persist(force) {
      const now = Date.now();
      if (!force && now - lastSave < 3000) return;
      lastSave = now;
      try {
        const stats = {}; rows.forEach((p) => { const s = statsByPlayer[p.id]; if (s) { stats[p.id] = {}; FIELDS.forEach((f) => (stats[p.id][f] = s[f])); } });
        localStorage.setItem(KEY, JSON.stringify({ period: S.period, periodMin: S.periodMin, remaining: S.remaining, onCourt: S.onCourt, secs: S.secs, log: S.log.slice(-200), ts: now, stats }));
      } catch (e) { /* ignorar */ }
    }
    function paint() {
      ov.querySelector("#lv-players").innerHTML = rows.map((p) => {
        const s = statsByPlayer[p.id] || {};
        const on = S.onCourt.includes(p.id);
        return `<div class="lv-pwrap${on ? " on" : ""}"><button type="button" class="lv-p${sel === p.id ? " sel" : ""}" data-pid="${p.id}"><b data-i18n-skip>${p.jersey_number ? "#" + escapeHtml(String(p.jersey_number)) + " " : ""}${escapeHtml(nameOf(p))}</b><small data-i18n-skip>${num(s.points)} pts · ${num(s.rebounds)} reb · ${num(s.assists)} ast · ${num(s.fouls)} f${S.secs[p.id] ? " · " + fmt(S.secs[p.id]) : ""}</small></button><button type="button" class="lv-oc" data-oc="${p.id}" aria-pressed="${on}" title="${_t("On court")}">⇄</button></div>`;
      }).join("");
      ov.querySelectorAll(".lv-b").forEach((b) => (b.disabled = !sel));
      ov.querySelector("#lv-undo").disabled = !S.log.length;
      ov.querySelector("#lv-total").textContent = _t("Team: {n} pts", { n: rows.reduce((a, p) => a + num((statsByPlayer[p.id] || {}).points), 0) });
      ov.querySelector("#lv-pnum").textContent = _t("Period {n}", { n: S.period });
      ov.querySelector("#lv-time").textContent = fmt(S.remaining);
      ov.querySelector("#lv-len").value = S.periodMin;
      const run = ov.querySelector("#lv-run"); run.textContent = (S.running ? "⏸ " : "▶ ") + _t(S.running ? "Pause clock" : "Start clock");
      const oc = ov.querySelector("#lv-oncourt-count"); oc.textContent = _t("On court: {n}", { n: S.onCourt.length }) + (S.onCourt.length > 5 ? " — " + _t("more than 5 players on court") : "");
      oc.classList.toggle("warn", S.onCourt.length > 5);
      ov.querySelector("#lv-log").innerHTML = S.log.slice(-4).reverse().map((l) => { const p = rows.find((r) => r.id === l.pid); return `<li data-i18n-skip>P${l.per} · ${escapeHtml(p ? nameOf(p) : "")} · ${escapeHtml(ACT_LABEL[l.act] || l.act)}</li>`; }).join("");
      persist(false);
    }
    function tick() {
      const now = Date.now(); const dt = Math.min(120, (now - lastTick) / 1000); lastTick = now; // sin tope de 2 s: si el móvil duerme la pestaña, el reloj no pierde ese tiempo
      if (!S.running) return;
      S.remaining = Math.max(0, S.remaining - dt);
      S.onCourt.forEach((pid) => (S.secs[pid] = (S.secs[pid] || 0) + dt));
      if (S.remaining <= 0) { S.running = false; clearInterval(timer); timer = null; try { navigator.vibrate && navigator.vibrate(300); } catch (e) {} }
      paint();
    }
    function setRunning(on) {
      S.running = on; lastTick = Date.now();
      if (on && !timer) timer = setInterval(tick, 500);
      if (!on && timer) { clearInterval(timer); timer = null; }
      paint();
    }
    function bump(pid, act, d) {
      const st = statsByPlayer[pid]; if (!st) return;
      if (act.startsWith("made_")) { const v = parseInt(act.slice(5), 10); st[act] = Math.max(0, num(st[act]) + d); st.points = Math.max(0, num(st.points) + d * v); }
      else st[act] = Math.max(0, num(st[act]) + d);
    }
    ov.querySelector("#lv-players").addEventListener("click", (e) => {
      const oc = e.target.closest(".lv-oc");
      if (oc) { const pid = oc.dataset.oc; S.onCourt = S.onCourt.includes(pid) ? S.onCourt.filter((x) => x !== pid) : S.onCourt.concat(pid); paint(); return; }
      const b = e.target.closest(".lv-p"); if (!b) return; sel = b.dataset.pid; paint();
    });
    ov.querySelector(".lv-btns").addEventListener("click", (e) => {
      const b = e.target.closest(".lv-b"); if (!b || !sel) return;
      const st = statsByPlayer[sel]; if (!st) return;
      let firstCall = false;
      if (!st.called_up) { st.called_up = true; firstCall = true; }
      bump(sel, b.dataset.act, 1); S.log.push({ pid: sel, act: b.dataset.act, per: S.period, fc: firstCall }); persist(true); paint();
    });
    ov.querySelector("#lv-undo").addEventListener("click", () => {
      const l = S.log.pop(); if (!l) return;
      bump(l.pid, l.act, -1); if (l.fc && statsByPlayer[l.pid]) statsByPlayer[l.pid].called_up = false;
      persist(true); paint();
    });
    ov.querySelector("#lv-run").addEventListener("click", () => { if (!S.running && S.remaining <= 0) S.remaining = S.periodMin * 60; setRunning(!S.running); });
    ov.querySelector("#lv-pprev").addEventListener("click", () => { if (S.period > 1) { S.period--; setRunning(false); S.remaining = S.periodMin * 60; paint(); } });
    ov.querySelector("#lv-pnext").addEventListener("click", () => { if (S.period < 10) { S.period++; setRunning(false); S.remaining = S.periodMin * 60; paint(); } });
    ov.querySelector("#lv-len").addEventListener("change", (e) => { const v = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 10)); S.periodMin = v; if (!S.running) S.remaining = v * 60; paint(); });
    const close = () => { if (timer) clearInterval(timer); document.removeEventListener("keydown", onKey); ov.remove(); renderCallupTable(); renderCallupTotalRow(); };
    const onKey = (e) => { if (e.key === "Escape") { persist(true); close(); } };
    document.addEventListener("keydown", onKey);
    ov.querySelector("#lv-done").addEventListener("click", () => {
      // minutos medidos con el reloj -> se SUMAN a lo que ya hubiera en "Minutes"
      let tracked = 0;
      Object.keys(S.secs).forEach((pid) => { const m = Math.round(S.secs[pid] / 60); const st = statsByPlayer[pid]; if (m > 0 && st) { st.minutes = num(st.minutes) + m; tracked++; if (!st.called_up) st.called_up = true; } });
      try { localStorage.removeItem(KEY); } catch (e) {}
      close();
      showMessage(tracked ? _t("Live counter applied (minutes added for {n} player(s)). Remember to save the match.", { n: tracked }) : _t("Live counter applied to the table. Remember to save the match."), "success");
    });
    paint();
  }
  document.getElementById("live-btn").addEventListener("click", openLiveCounter);

  // ============================================================================
  // 16. OUR TABLE: ROWS AND TOTALS
  // Draws all the players and the total row.
  // ============================================================================


  function renderCallupTable() {
    els.callupBody.innerHTML = "";
    const cols = orderedVisibleCallupColumns();
    // teamPlayers (roster actual) + matchGhostPlayers (jugaron este
    // partido pero ya no están en el roster) -- ver el comentario de
    // matchGhostPlayers más arriba.
    teamPlayers.concat(matchGhostPlayers).forEach((p) => {
      const s = statsByPlayer[p.id] || {}; // sin partido abierto todavía no hay estadísticas
      const attRec = attendanceByPlayer[p.id];
      const badge = attRec && attRec.status ? ATTENDANCE_BADGE[attRec.status] : null;
      const tr = document.createElement("tr");
      tr.innerHTML = cols.map((col) => callupCellHtml(col, p, s, badge, attRec)).join("");
      els.callupBody.appendChild(tr);
    });
    els.callupBody.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", () => { statsByPlayer[cb.dataset.player][cb.dataset.field] = cb.checked; });
    });
    els.callupBody.querySelectorAll("td.editable").forEach((td) => {
      td.addEventListener("click", () => makeCellEditable(td));
    });
    els.callupBody.querySelectorAll("button.present-badge").forEach((btn) => {
      btn.addEventListener("click", () => cyclePresentStatus(btn));
    });
    renderCallupTotalRow();
  }

  // -----------------------------------------------------------------------
  // Dani (voz, ronda 35): "si pudieramos meter Los totales tb abajo estaria
  // bien (en los nuestros y los suyos)... cada cosa si son puntos, puntos
  // si son faltas faltas, cada linea su total" -- una fila TOTAL al fondo
  // de cada tabla, sumando cada columna numérica por separado (puntos con
  // puntos, faltas con faltas, etc., nunca mezclados). Columnas de
  // identidad (número/jugador/casillas) no se suman -- ahí va la etiqueta
  // "TOTAL", en la primera columna "Player" visible (o en la primera
  // columna de la tabla si "Player" está oculta).
  // -----------------------------------------------------------------------
  const SUMMABLE_STAT_KEYS = new Set(["minutes", "points", "rebounds", "assists", "fouls", "periods_played", "periods_sub", "made_1", "made_2", "made_3"]);
  function buildTotalRowCells(cols, dataRows) {
    let labelPlaced = false;
    const cells = cols.map((col) => {
      if (!labelPlaced && col.key === "player") { labelPlaced = true; return `<td><strong>TOTAL</strong></td>`; }
      if (SUMMABLE_STAT_KEYS.has(col.key)) {
        const sum = dataRows.reduce((acc, r) => acc + (Number(r && r[col.key]) || 0), 0);
        return `<td><strong>${sum}</strong></td>`;
      }
      if (col.custom) {
        const sum = dataRows.reduce((acc, r) => acc + (Number(r && r.custom_stats && r.custom_stats[col.fieldKey]) || 0), 0);
        return `<td><strong>${sum}</strong></td>`;
      }
      return "<td></td>";
    });
    // Ninguna columna "Player" visible (se ocultó desde "Columns ▾") --
    // la etiqueta va en la primera columna igual, para que la fila TOTAL
    // nunca aparezca sin ninguna marca de qué es.
    if (!labelPlaced && cells.length) cells[0] = `<td><strong>TOTAL</strong></td>`;
    return cells.join("");
  }
  function renderCallupTotalRow() {
    if (!els.callupTotalRow) return;
    const cols = orderedVisibleCallupColumns();
    const dataRows = teamPlayers.concat(matchGhostPlayers).map((p) => statsByPlayer[p.id]);
    els.callupTotalRow.innerHTML = buildTotalRowCells(cols, dataRows);
  }
  function renderOpponentTotalRow() {
    if (!els.opponentTotalRow) return;
    const cols = orderedVisibleOpponentColumns();
    els.opponentTotalRow.innerHTML = buildTotalRowCells(cols, opponentStats) + "<td></td>";
  }

  // ============================================================================
  // 17. ATTENDANCE FROM THE MATCH
  // Writes to the same attendance data as the Attendance module.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Marcar presencia desde Match day escribe directamente en la misma
  // tabla "attendance" que usa la página Attendance -- mismo ciclo de
  // estados (present/absent/excused/late), mismo patrón de "buscar antes
  // de insertar" que ya usa attendance.html (el índice único es parcial,
  // upsert no lo entiende bien).
  // -----------------------------------------------------------------------
  async function cyclePresentStatus(btn) {
    if (!currentMatchId) return;
    const playerId = btn.dataset.player;
    const currentStatus = btn.dataset.status || null;
    const nextIndex = (PRESENT_STATUS_CYCLE.indexOf(currentStatus) + 1) % PRESENT_STATUS_CYCLE.length;
    const nextStatus = PRESENT_STATUS_CYCLE[nextIndex];
    btn.disabled = true;
    try {
      if (nextStatus === null) {
        if (btn.dataset.recordId) {
          const { error } = await supabaseClient.from("attendance").delete().eq("id", btn.dataset.recordId);
          if (error) throw error;
        }
        btn.dataset.recordId = "";
        attendanceByPlayer[playerId] = null;
      } else {
        let recordId = btn.dataset.recordId || null;
        if (recordId) {
          const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", recordId);
          if (error) throw error;
        } else {
          const { data: existing } = await supabaseClient.from("attendance").select("id").eq("match_id", currentMatchId).eq("player_id", playerId).maybeSingle();
          if (existing) {
            const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", existing.id);
            if (error) throw error;
            recordId = existing.id;
          } else {
            const payload = { organization_id: currentOrgId, player_id: playerId, status: nextStatus, created_by: currentUserId, match_id: currentMatchId };
            const { data, error } = await supabaseClient.from("attendance").insert(payload).select("id").single();
            if (error) throw error;
            recordId = data.id;
          }
        }
        btn.dataset.recordId = recordId;
        attendanceByPlayer[playerId] = { id: recordId, status: nextStatus };
      }
      btn.dataset.status = nextStatus || "";
      const cls = nextStatus ? ATTENDANCE_BADGE[nextStatus].cls : "present-unknown";
      btn.className = "present-badge " + cls;
      btn.textContent = nextStatus ? ATTENDANCE_BADGE[nextStatus].label : "—";
    } catch (err) {
      showMessage(err.message || "Couldn't update attendance.", "error");
    } finally {
      btn.disabled = false;
    }
  }

  // ============================================================================
  // 18. OPPONENT'S TABLE
  // Free text for number and name, plus their stats.
  // ============================================================================

  // Dani (voz, ronda 35): "mismo analisis que el nuestro salvo called up y
  // present" -- mismo esquema que callupCellHtml, por columna (ver
  // OPPONENT_FIXED_COLUMNS). "number"/"player" acá SÍ son editables (texto
  // libre) -- a diferencia del propio equipo, no hay roster del rival del
  // que leerlos.
  function opponentCellHtml(col, row, i) {
    switch (col.key) {
      case "started": return `<td><input type="checkbox" data-opp="${i}" data-field="started" ${row.started ? "checked" : ""}></td>`;
      case "number": return `<td class="editable" data-opp="${i}" data-field="jersey_number">${escapeHtml(row.jersey_number || "")}</td>`;
      case "player": return `<td class="editable" data-opp="${i}" data-field="player_name">${escapeHtml(row.player_name || "")}</td>`;
      case "minutes": return `<td class="editable" data-opp="${i}" data-field="minutes">${row.minutes ?? ""}</td>`;
      case "points": return `<td class="editable" data-opp="${i}" data-field="points">${row.points ?? 0}</td>`;
      case "rebounds": return `<td class="editable" data-opp="${i}" data-field="rebounds">${row.rebounds ?? 0}</td>`;
      case "assists": return `<td class="editable" data-opp="${i}" data-field="assists">${row.assists ?? 0}</td>`;
      case "fouls": return `<td class="editable" data-opp="${i}" data-field="fouls">${row.fouls ?? 0}</td>`;
      case "periods_played": return `<td class="editable" data-opp="${i}" data-field="periods_played" title="Periods this player played as a starter of the period (mark X on the sheet)">${row.periods_played ?? ""}</td>`;
      case "periods_sub": return `<td class="editable" data-opp="${i}" data-field="periods_sub" title="Periods this player came on as a substitution (mark with a dot on the sheet)">${row.periods_sub ?? ""}</td>`;
      case "made_1": return `<td class="editable" data-opp="${i}" data-field="made_1" title="1-point shots made">${row.made_1 ?? 0}</td>`;
      case "made_2": return `<td class="editable" data-opp="${i}" data-field="made_2" title="2-point shots made">${row.made_2 ?? 0}</td>`;
      case "made_3": return `<td class="editable" data-opp="${i}" data-field="made_3" title="3-point shots made">${row.made_3 ?? 0}</td>`;
      default:
        if (col.custom) return `<td class="editable" data-opp="${i}" data-custom="${escapeHtml(col.fieldKey)}">${(row.custom_stats && row.custom_stats[col.fieldKey]) ?? 0}</td>`;
        return "<td></td>";
    }
  }

  function renderOpponentStats() {
    els.opponentStatsBody.innerHTML = "";
    const cols = orderedVisibleOpponentColumns();
    opponentStats.forEach((row, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = cols.map((col) => opponentCellHtml(col, row, i)).join("") +
        `<td><button type="button" class="team-pill-del" data-opp-del="${i}" title="Remove"><svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M18 7l-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/></svg></button></td>`;
      els.opponentStatsBody.appendChild(tr);
    });
    els.opponentStatsBody.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener("change", () => { opponentStats[parseInt(cb.dataset.opp, 10)][cb.dataset.field] = cb.checked; });
    });
    els.opponentStatsBody.querySelectorAll("td.editable").forEach((td) => {
      td.addEventListener("click", () => makeOpponentCellEditable(td));
    });
    els.opponentStatsBody.querySelectorAll("[data-opp-del]").forEach((btn) => {
      btn.addEventListener("click", () => { opponentStats.splice(parseInt(btn.dataset.oppDel, 10), 1); renderOpponentStats(); renderOpponentTotalRow(); });
    });
    renderOpponentTotalRow();
  }

  function makeOpponentCellEditable(td) {
    if (td.querySelector("input")) return;
    const field = td.dataset.field;
    const custom = td.dataset.custom;
    const i = parseInt(td.dataset.opp, 10);
    // Se lee del dato, NO del texto en pantalla: con el selector de idioma el
    // texto visible puede estar traducido y no debe acabar guardado en la BD.
    const rowData = opponentStats[i] || {};
    const rawOriginal = custom ? (rowData.custom_stats || {})[custom] : rowData[field];
    const shown = td.textContent.trim();
    const original = rawOriginal === null || rawOriginal === undefined ? (/^-?[\d.,]+$/.test(shown) ? shown : "") : String(rawOriginal).trim();
    const isText = field === "player_name" || field === "jersey_number";
    const input = document.createElement("input");
    input.type = isText ? "text" : "number";
    input.value = original;
    td.textContent = "";
    td.appendChild(input);
    input.focus();
    const commit = () => {
      const val = isText ? input.value.trim() : (input.value === "" ? null : parseFloat(input.value));
      if (custom) {
        const row = opponentStats[i];
        row.custom_stats = row.custom_stats || {};
        row.custom_stats[custom] = val ?? 0;
        td.textContent = row.custom_stats[custom] ?? "";
      } else {
        opponentStats[i][field] = val ?? (isText ? "" : 0);
        // Dani, ronda 31 (ya para el propio equipo): si se edita a mano el
        // desglose 1/2/3, el total de puntos se recalcula solo -- mismo
        // criterio ahora también para el rival.
        if (field === "made_1" || field === "made_2" || field === "made_3") {
          const row = opponentStats[i];
          row.points = (row.made_1 || 0) * 1 + (row.made_2 || 0) * 2 + (row.made_3 || 0) * 3;
          const ptsTd = els.opponentStatsBody.querySelector(`td[data-opp="${i}"][data-field="points"]`);
          if (ptsTd && !ptsTd.querySelector("input")) ptsTd.textContent = row.points;
        }
        td.textContent = opponentStats[i][field] ?? "";
      }
      renderOpponentTotalRow();
    };
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
  }

  document.getElementById("add-opponent-row-btn").addEventListener("click", () => {
    if (!currentMatchId && !els.matchArea.classList.contains("open")) { showMessage("Open or start a match first.", "error"); return; }
    opponentStats.push({ player_name: "", jersey_number: "", started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {} });
    renderOpponentStats();
  });

  // ============================================================================
  // 19. ADD ONE OF OUR PLAYERS BY HAND
  // Creates a real player in the roster and adds them to the match.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Dani (voz, 2026-10-12): "¿puedes poner un botón en Match day para
  // añadir jugador a la mano? Como en el oponente" -- a diferencia del
  // rival (texto libre, sin roster), un jugador PROPIO siempre necesita
  // una fila real en "players" (match_player_stats.player_id es una
  // clave foránea, no puede ser texto suelto). Para que de verdad se
  // sienta "como el rival" -- de un solo partido, sin ensuciar el roster
  // -- se le pregunta nombre/dorsal con prompt() (mismo patrón ya usado
  // en Roster para renombrar un equipo), se crea esa fila marcada
  // guest=true + active=false (step93 -- Roster.html la excluye de su
  // lista por completo, a diferencia de un jugador simplemente dado de
  // baja), y se agrega a matchGhostPlayers -- reusa tal cual toda la
  // lógica de "jugador fuera del roster actual" que ya pinta la tabla de
  // convocatoria, la fila TOTAL y el PDF del partido (ver
  // matchGhostPlayers más arriba).
  // -----------------------------------------------------------------------
  document.getElementById("add-own-player-btn").addEventListener("click", async () => {
    if (!currentMatchId && !els.matchArea.classList.contains("open")) { showMessage("Open or start a match first.", "error"); return; }
    if (currentMatchId && !currentMatchOwned) { showMessage("This match belongs to another club — you can't add players to it.", "error"); return; }
    if (!currentOrgId || !currentSeason || !currentTeam) { showMessage("Pick a season/team above first.", "error"); return; }
    if (!(await pivotEnsureDataNotice(supabaseClient))) return;
    const first_name = (await pivotPrompt("First name (for a guest or call-up playing just this match -- won't show up in your normal Roster list):") || "").trim();
    if (!first_name) return;
    const last_name = (await pivotPrompt(`Last name for ${first_name}:`) || "").trim();
    if (!last_name) return;
    const jersey_number = (await pivotPrompt(`Jersey number for ${first_name} ${last_name} (optional -- leave blank if unknown):`) || "").trim() || null;
    const { data, error } = await supabaseClient.from("players").insert({
      organization_id: currentOrgId, season: currentSeason, team: currentTeam,
      team_category: currentTeamCategory || null, team_gender: currentTeamGender || null,
      first_name, last_name, jersey_number, active: false, guest: true,
    }).select("id, first_name, last_name, jersey_number").single();
    if (error) { showMessage(error.message, "error"); return; }
    matchGhostPlayers = matchGhostPlayers
      .concat([{ ...data, __ghost: true }])
      .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    statsByPlayer[data.id] = { called_up: true, started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {} };
    renderCallupTable();
    showMessage(_t("{first} {last} added for this match.", { first: first_name, last: last_name }), "success");
  });

  // ============================================================================
  // 20. IMPORT: CHOOSING THE MATCH
  // Asks which match the imported numbers belong to.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Import stats from Excel -- un popup chiquito para elegir A QUÉ
  // PARTIDO va, con el mismo espíritu que el de "¿dónde va esto?" de
  // Roster/Attendance (nombre del archivo, cantidad encontrada, todo en
  // una sola ventana, nada del confirm() feo del navegador).
  // -----------------------------------------------------------------------
  function promptMatchTarget(matches, itemCount) {
    return new Promise((resolve) => {
      if (matches.length === 0) { showMessage("No matches for this team yet — create one first.", "error"); resolve(null); return; }
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
      overlay.innerHTML = `
        <div style="background:var(--card); border-radius:12px; max-width:380px; width:100%; padding:24px 26px;">
          <h3 style="margin:0 0 4px; font-size:17px;">Which match is this for?</h3>
          <p style="margin:0 0 12px; font-size:14px; font-weight:600; color:var(--accent-deep);">${itemCount} player row${itemCount === 1 ? "" : "s"} found in that file — matched by name against ${currentTeam}'s roster.</p>
          <select id="match-target-select" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:18px; font-size:14px;">
            ${matches.map((m) => `<option value="${m.id}"${m.id === currentMatchId ? " selected" : ""}>${formatDateDisplay(m.date)}${m.opponent ? " — vs " + escapeHtml(m.opponent) : ""}</option>`).join("")}
          </select>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button id="match-target-cancel" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
            <button id="match-target-confirm" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:none; background:var(--accent); color:#fff; cursor:pointer;">Import here</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const close = (result) => { overlay.remove(); resolve(result); };
      overlay.addEventListener("click", (e) => { if (e.target === overlay) close(null); });
      overlay.querySelector("#match-target-cancel").addEventListener("click", () => close(null));
      overlay.querySelector("#match-target-confirm").addEventListener("click", () => {
        close(overlay.querySelector("#match-target-select").value);
      });
    });
  }

  // ============================================================================
  // 21. IMPORT: UNDERSTANDING THE COLUMNS
  // Recognises column names in several languages and turns each row into stats.
  // ============================================================================

  function normalizeMatchHeader(h) {
    return String(h || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  const MATCH_STAT_ALIASES = {
    player_name: ["name", "player", "player name", "joueur", "nom", "nombre", "jugador"],
    minutes: ["minutes", "min", "mins"],
    // Dani, ronda 32: "Points total" (así sale de una hoja con desglose
    // 1/2/3 + total, como la que generó ChatGPT a partir de la foto de la
    // feuille de marque) no coincidía con ningún alias -- la hoja entera
    // se descartaba por no encontrar "la" columna de puntos aunque sí
    // estuviera ahí, con otro nombre.
    points: ["points", "pts", "puntos", "points total", "total points", "puntos totales", "total puntos", "pts total"],
    rebounds: ["rebounds", "reb", "rebotes"],
    assists: ["assists", "ast", "asistencias"],
    // "fautes" (francés) faltaba -- la hoja de la LRBC y la reconstrucción
    // de ChatGPT a partir de la foto usan esa palabra, nunca "fouls".
    fouls: ["fouls", "faltas", "fautes", "pf"],
    // Dani, ronda 31: dos columnas que algunas hojas de partido (federación,
    // torneos de categorías inferiores) traen y que antes no se registraban
    // en ningún sitio -- "períodos jugados" (cuántos cuartos/periodos jugó
    // cada jugador) y el desglose de canastas de 1/2/3 puntos. Ambas son
    // opcionales: si la hoja no las trae, todo sigue funcionando exactamente
    // igual que antes (ver presentFields más abajo).
    periods_played: ["periods played", "periods_played", "períodos jugados", "periodos jugados", "cuartos jugados", "q jugados", "quarters played", "periodes jouees"],
    periods_sub: ["sub periods", "periods sub", "periods as sub", "periods as substitute", "substitute periods", "periods as sub (dot)", "periodos cambio", "periodos de cambio", "periodos como cambio", "periodos suplente", "periodes remplacant", "periodes de changement", "periodes en remplacement", "periodes de remplacement"],
    // Dani, ronda 32: "1 pt" / "2 pts" / "3 pts" (las cabeceras que trae la
    // reconstrucción de ChatGPT a partir de una foto de feuille de marque)
    // no coincidían con ningún alias de antes -- se añaden junto a los
    // formatos ya soportados.
    made_1: ["1pm", "1 pm", "made 1", "1pt made", "1 point made", "1s made", "1 pt", "1pt", "tiros de 1 anotados", "canastas de 1", "puntos de 1 anotados", "1 punto anotado"],
    made_2: ["2pm", "2 pm", "made 2", "2pt made", "2 point made", "2s made", "2 pts", "2pts", "tiros de 2 anotados", "canastas de 2", "puntos de 2 anotados", "2 puntos anotados"],
    made_3: ["3pm", "3 pm", "made 3", "3pt made", "3 point made", "3s made", "3 pts", "3pts", "triples", "triples anotados", "tiros de 3 anotados", "canastas de 3", "puntos de 3 anotados", "3 puntos anotados"],
    // Dani, ronda 32: número de dorsal -- nunca se guarda como tal (el
    // emparejamiento sigue siendo por nombre), pero sirve como respaldo si
    // el nombre no hace match con nadie del roster (ver matchPlayerByRow).
    jersey_number: ["n°", "no", "num", "numero", "número", "dorsal", "#", "number", "jersey", "jersey number", "maillot"],
    // La plantilla de Excel trae "Starter" (en francés "Titulaire", en español "Titular"):
    // antes esta columna no tenía ningún alias y el import nunca la leía.
    started: ["starter", "started", "titular", "titulaire", "gs", "mt", "pt"],
  };

  // Dani, ronda 31: la lógica de "¿qué columna significa qué?" + "arma la
  // fila de stats de un jugador a partir de eso" se saca a dos funciones
  // compartidas -- antes vivía solo dentro del import de Excel; ahora el
  // import por foto (más abajo) la reutiliza tal cual, en vez de
  // duplicarla, para que las dos vías de import se comporten exactamente
  // igual (mismos alias, mismo cálculo de puntos a partir del desglose,
  // mismo emparejamiento de nombre contra el roster).
  function deriveFieldMapFromHeaders(headerRow) {
    const fieldMap = {};
    headerRow.forEach((h, idx) => {
      const norm = normalizeMatchHeader(h);
      for (const field in MATCH_STAT_ALIASES) {
        if (MATCH_STAT_ALIASES[field].some((alias) => normalizeMatchHeader(alias) === norm)) { fieldMap[idx] = field; break; }
      }
      if (fieldMap[idx] === undefined) {
        const custom = matchFields.find((f) => normalizeMatchHeader(f.label) === norm || normalizeMatchHeader(f.key) === norm);
        if (custom) fieldMap[idx] = "custom:" + custom.key;
      }
    });
    return fieldMap;
  }

  // Dani, test funcional ronda 30 (hallazgo ALTO nº3): un campo básico
  // (minutes/points/rebounds/assists/fouls...) que NO viniera en el
  // archivo/foto no debe terminar en `r` con su valor por defecto (0, o
  // null para minutes) -- si no, el merge posterior sobreescribiría en
  // silencio lo que ya hubiera guardado a mano para ese jugador. Por eso
  // cada campo básico solo se incluye (y por tanto solo se fusiona) si su
  // columna existía de verdad -- igual que ya pasaba con custom_stats.
  //
  // Dani, ronda 32: esta función ya NO empareja contra el roster -- solo
  // lee los valores de la fila. El emparejamiento se separó en
  // matchRowsByName/matchUnmatchedByJerseyNumber porque ahora puede haber
  // VARIOS bloques (equipos) en la misma hoja, y cada uno se empareja (o
  // no) por separado -- ver classifyAndBuildMatchRows.
  // Dani (2026-10-12): "No hay GS en la columna" -- GS (games started) en
  // stats.html sale de "started" en match_player_stats, pero esa columna
  // SOLO se podía marcar a mano, jugador por jugador, con la casilla
  // "Starter" de la tabla de convocatoria -- la plantilla de Excel y el
  // prompt de "Fill in with AI" nunca pedían ese dato, así que cualquier
  // partido cargado por import (que es como entra la mayoría de los
  // partidos, por lo visto) se queda sin esta información para siempre.
  // Acepta varias formas de decir "sí" en la celda -- nunca hace falta
  // que el archivo use exactamente la misma palabra.
  const STARTER_YES_VALUES = new Set(["y", "yes", "s", "si", "sí", "o", "oui", "x", "1", "true", "titular", "titulaire", "starter", "✓", "✔"]);
  function parseStarterCell(val) {
    return STARTER_YES_VALUES.has(String(val ?? "").trim().toLowerCase());
  }

  function rawStatsFromFieldMap(fieldMap, dataRows) {
    const presentFields = new Set(Object.values(fieldMap).filter((f) => !f.startsWith("custom:")));
    const rows = [];
    dataRows.forEach((cells) => {
      const r = {};
      const rCustom = {};
      cells.forEach((val, idx) => {
        const field = fieldMap[idx];
        if (field === undefined) return;
        if (field.startsWith("custom:")) { rCustom[field.slice(7)] = val; }
        else r[field] = val;
      });
      const rawName = String(r.player_name || "").trim();
      if (!normalizeMatchHeader(rawName)) return; // fila sin nombre -- vacía, de total, de título de sección...
      const custom_stats = {};
      Object.keys(rCustom).forEach((k) => { custom_stats[k] = rCustom[k] ? parseFloat(rCustom[k]) : 0; });
      const row = { raw_name: rawName, jersey_number: r.jersey_number ? String(r.jersey_number).trim() : "", custom_stats };
      if (presentFields.has("started")) row.started = parseStarterCell(r.started);
      if (presentFields.has("minutes")) row.minutes = r.minutes ? parseFloat(r.minutes) : null;
      if (presentFields.has("points")) row.points = r.points ? parseInt(r.points, 10) : 0;
      if (presentFields.has("rebounds")) row.rebounds = r.rebounds ? parseInt(r.rebounds, 10) : 0;
      if (presentFields.has("assists")) row.assists = r.assists ? parseInt(r.assists, 10) : 0;
      if (presentFields.has("fouls")) row.fouls = r.fouls ? parseInt(r.fouls, 10) : 0;
      if (presentFields.has("periods_played")) row.periods_played = r.periods_played ? parseInt(r.periods_played, 10) : null;
      if (presentFields.has("periods_sub")) row.periods_sub = r.periods_sub ? parseInt(r.periods_sub, 10) : null;
      if (presentFields.has("made_1")) row.made_1 = r.made_1 ? parseInt(r.made_1, 10) : 0;
      if (presentFields.has("made_2")) row.made_2 = r.made_2 ? parseInt(r.made_2, 10) : 0;
      if (presentFields.has("made_3")) row.made_3 = r.made_3 ? parseInt(r.made_3, 10) : 0;
      // Dani, ronda 31: si la hoja/foto trae el desglose de canastas de
      // 1/2/3 puntos pero NO trae una columna de puntos total, el total se
      // calcula solo a partir del desglose -- así una hoja que solo anota
      // "quién metió cada canasta" (como la del torneo U8) sigue dejando
      // el total de puntos correcto sin que nadie lo sume a mano. Si la
      // hoja SÍ trae puntos totales, esa columna manda siempre (no se
      // sobreescribe con el cálculo, por si hay una canasta especial --
      // técnico, 4 puntos por falta antideportiva, etc. -- que el
      // desglose 1/2/3 no contempla).
      if (!presentFields.has("points") && (presentFields.has("made_1") || presentFields.has("made_2") || presentFields.has("made_3"))) {
        row.points = (row.made_1 || 0) * 1 + (row.made_2 || 0) * 2 + (row.made_3 || 0) * 3;
      }
      // Dani (ronda 44): "el excel... si lo adapta me gustaria que no diera
      // por hecho que si esta juega el partido" -- "Download Excel
      // template" precarga TODO el roster en ÉQUIPE A (ronda 34), nombre y
      // dorsal, para no escribirlos a mano. Pero eso significa que un
      // jugador que NO jugó ese partido en concreto sigue apareciendo en
      // el archivo igual que uno que sí jugó -- la única diferencia es que
      // su fila de stats está vacía de verdad. Sin esto, classifyAndBuildMatchRows
      // lo contaba igual que a cualquier otro "encontrado en el archivo" y
      // lo marcaba Present solo por estar precargado, no por haber jugado.
      // `has_stat_data` distingue las dos cosas: true si ALGUNA columna de
      // stats de verdad tiene algo escrito (incluido un "0" a propósito --
      // eso SÍ cuenta, es una señal real de "jugó pero no sumó nada"),
      // false si la fila sigue exactamente como la dejó la plantilla
      // (nombre + dorsal, nada más). Se usa más abajo para no contar esas
      // filas como "jugó" -- ver classifyAndBuildMatchRows.
      const STAT_DATA_KEYS = ["started", "minutes", "points", "rebounds", "assists", "fouls", "periods_played", "periods_sub", "made_1", "made_2", "made_3"];
      row.has_stat_data = STAT_DATA_KEYS.some((k) => presentFields.has(k) && String(r[k] || "").trim() !== "")
        || Object.keys(rCustom).some((k) => String(rCustom[k] || "").trim() !== "");
      rows.push(row);
    });
    return rows;
  }

  // ============================================================================
  // 22. IMPORT: RECOGNISING OUR PLAYERS
  // Three attempts: exact name, then shirt number, then a similar name. An ambiguous case is never
  // guessed.
  // ============================================================================

  function stripRawMatchFields(row) {
    const { raw_name, jersey_number, ...rest } = row;
    return rest;
  }

  function matchRowsByName(rawRows) {
    const matchedRows = [];
    const unmatchedRows = [];
    rawRows.forEach((row) => {
      const name = normalizeMatchHeader(row.raw_name);
      const player = teamPlayers.find((p) => normalizeMatchHeader(`${p.first_name} ${p.last_name}`) === name || normalizeMatchHeader(`${p.last_name} ${p.first_name}`) === name);
      if (player) matchedRows.push({ player_id: player.id, ...stripRawMatchFields(row) });
      else unmatchedRows.push(row);
    });
    return { matchedRows, unmatchedRows };
  }

  // Dani, ronda 32: respaldo por dorsal para lo que no hizo match por
  // nombre (letra confundida, apodo, nombre y apellido al revés con un
  // segundo nombre de por medio...). Solo cuenta si el dorsal no es
  // ambiguo -- un único jugador del roster con ese número.
  // Dani 2026-11-18 (hoja Palinzards vs Lynx): "lo importante son los nombres
  // no los numeros". Ahora el dorsal es el ÚLTIMO recurso (después del nombre
  // exacto y del nombre parecido, ver matchOwnRowsNameFirst), solo cuenta
  // para jugadores que NO han sido ya emparejados por nombre, y cada
  // emparejamiento por dorsal se devuelve en `notes` para avisar al usuario.
  function matchUnmatchedByJerseyNumber(unmatchedRows, takenPlayerIds) {
    const taken = new Set(takenPlayerIds || []);
    const matchedRows = [];
    const stillUnmatched = [];
    const notes = [];
    unmatchedRows.forEach((row) => {
      if (row.jersey_number) {
        const candidates = teamPlayers.filter((p) => !taken.has(p.id) && String(p.jersey_number || "").trim() === row.jersey_number);
        if (candidates.length === 1) {
          taken.add(candidates[0].id);
          matchedRows.push({ player_id: candidates[0].id, ...stripRawMatchFields(row) });
          notes.push(`${String(row.raw_name || "").trim()} #${row.jersey_number} → ${candidates[0].first_name} ${candidates[0].last_name}`.replace(/\s+/g, " ").trim());
          return;
        }
      }
      stillUnmatched.push(row);
    });
    return { matchedRows, stillUnmatched, notes };
  }

  // Orden de emparejamiento de las filas de TU equipo: 1) nombre exacto, 2)
  // nombre parecido (Nico/Nicolas, Fabian/Fabien, Pete/Peter...), 3) solo
  // entonces el dorsal, y únicamente con jugadores que sigan libres. Antes
  // el dorsal iba ANTES del nombre parecido: en la hoja del 17/11 «Patrick»
  // (dorsal 15 en la hoja, aunque en el roster Patrick es el 21) caía en
  // Antoine Rossier (15 en el roster) y el verdadero Antoine (27 en la hoja)
  // se quedaba sin emparejar.
  function matchOwnRowsNameFirst(rawRows) {
    const { matchedRows: byName, unmatchedRows } = matchRowsByName(rawRows);
    const fz = matchUnmatchedByFuzzyName(unmatchedRows, byName.map((r) => r.player_id));
    const jn = matchUnmatchedByJerseyNumber(fz.stillUnmatched, [...byName, ...fz.matchedRows].map((r) => r.player_id));
    return { matchedRows: [...byName, ...fz.matchedRows, ...jn.matchedRows], stillUnmatched: jn.stillUnmatched, fuzzyNotes: fz.notes, numberNotes: jn.notes };
  }


  // Dani 2026-11-02: "si nadie tiene el mismo nombre, debería encontrarlos a todos
  // sin problema aunque el apellido no coincida (segundo nombre, dos apellidos...)".
  // Tercer intento de emparejar, SOLO para las filas del bloque que ya se decidió
  // que es TU equipo y que no hicieron match exacto ni por dorsal: compara palabra
  // a palabra (sin tildes; igual, con 1 letra de diferencia en palabras de 4+ letras,
  // o una el inicio de la otra -- Nico/Nicolas, Max/Maximilien) y solo empareja si
  // hay UN ÚNICO jugador mejor (y ningún otro archivo-fila lo reclama igual de bien).
  // Si hay empate (p.ej. dos Lucas) NO adivina: la fila queda sin emparejar y el
  // aviso dice entre quiénes dudó. Cada emparejamiento "por parecido" se devuelve
  // en `notes` para mostrarlo al usuario y que lo confirme.
  const NAME_PARTICLES = new Set(["de", "da", "di", "du", "del", "van", "von", "le", "la", "el", "dos", "das"]);
  function nameTokens(n) {
    return normalizeMatchHeader(n).replace(/[^a-z0-9]+/g, " ").split(" ").filter((t) => t.length >= 2 && !NAME_PARTICLES.has(t));
  }
  function editDistanceAtMost1(a, b) {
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
  function tokensSimilar(a, b) {
    if (a === b) return true;
    if (a.length >= 4 && b.length >= 4 && editDistanceAtMost1(a, b)) return true;
    const [sh, lg] = a.length <= b.length ? [a, b] : [b, a];
    return sh.length >= 3 && lg.startsWith(sh);
  }
  function nameSimilarityScore(fileName, player) {
    const f = nameTokens(fileName);
    const r = nameTokens(`${player.first_name} ${player.last_name}`);
    const used = new Set();
    let score = 0;
    f.forEach((ft) => {
      const k = r.findIndex((rt, idx) => !used.has(idx) && tokensSimilar(ft, rt));
      if (k >= 0) { used.add(k); score++; }
    });
    return score;
  }
  function matchUnmatchedByFuzzyName(unmatchedRows, takenPlayerIds) {
    const taken = new Set(takenPlayerIds);
    const free = teamPlayers.filter((p) => !taken.has(p.id));
    const info = unmatchedRows.map((row) => {
      const scored = free.map((p) => ({ p, sc: nameSimilarityScore(row.raw_name, p) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
      const top = scored.filter((x) => x.sc === (scored[0] || {}).sc);
      return { row, scored, top };
    });
    const claims = {};
    info.forEach((x) => { if (x.top.length === 1) (claims[x.top[0].p.id] = claims[x.top[0].p.id] || []).push(x); });
    const matchedRows = [], stillUnmatched = [], notes = [];
    info.forEach((x) => {
      const pid = x.top.length === 1 ? x.top[0].p.id : null;
      let ok = !!pid;
      if (ok && claims[pid].length > 1) {
        const best = Math.max(...claims[pid].map((c) => c.top[0].sc));
        ok = x.top[0].sc === best && claims[pid].filter((c) => c.top[0].sc === best).length === 1;
      }
      if (ok) {
        const p = x.top[0].p;
        matchedRows.push({ player_id: p.id, ...stripRawMatchFields(x.row) });
        // Solo se avisa si alguna palabra del archivo NO era idéntica a una del
        // jugador (Nico/Nicolas, Fabian/Fabien, Pete/Peter): "Patrick" ->
        // Patrick Rossier (solo el nombre de pila, igual) no necesita revisión.
        const ft = nameTokens(x.row.raw_name), rt = nameTokens(`${p.first_name} ${p.last_name}`);
        if (!(ft.length && ft.every((t) => rt.includes(t)))) notes.push(`${x.row.raw_name} → ${p.first_name} ${p.last_name}`.replace(/\s+/g, " ").trim());
      } else {
        const r = x.row;
        if (x.top.length > 1) r.__ambiguous = x.top.map((t) => `${t.p.first_name} ${t.p.last_name}`.trim());
        stillUnmatched.push(r);
      }
    });
    return { matchedRows, stillUnmatched, notes };
  }

  // ============================================================================
  // 23. IMPORT: THE OPPONENT'S ROWS
  // Everyone who is not ours; two players with the same name are told apart by number.
  // ============================================================================

  // Dani (voz, ronda 35): "hay que meter el numero de los oponentes" --
  // a diferencia de matchRowsByName/matchUnmatchedByJerseyNumber (donde el
  // dorsal del propio equipo se descarta tras usarse como respaldo de
  // match, porque match_player_stats no tiene esa columna -- el dorsal del
  // propio equipo ya vive en Roster), el rival SÍ necesita guardar su
  // dorsal (match_opponent_stats.jersey_number, step89) porque no hay
  // ningún roster del rival del que leerlo después. Por eso esta función
  // ya NO usa stripRawMatchFields (que tira jersey_number) -- solo saca
  // raw_name, que se reemplaza por player_name.
  function toOpponentRow(row) {
    // has_stat_data (ronda 44) es solo una marca interna para decidir si
    // una fila de NUESTRO roster precargado cuenta como "jugó" -- el
    // rival nunca viene precargado en la plantilla (14 filas en blanco,
    // sin nombres), así que esto no le aplica; se descarta aquí para que
    // no se cuele como columna suelta en match_opponent_stats.
    const { raw_name, has_stat_data, ...rest } = row;
    return { player_name: raw_name, ...rest };
  }

  // Dani, ronda 33: descubierto durante la verificación del archivo real
  // del 30/09 -- el equipo rival (Old Jazzers) tiene DOS jugadores
  // distintos llamados "Ludo" (dorsal 8 y dorsal 14, estadísticas
  // distintas). Como match_opponent_stats no tiene roster propio, el
  // único identificador al guardar es el nombre -- y el paso que fusiona
  // "lo que ya había" con "lo que trae este import" (importParsedStatsIntoMatch)
  // agrupa por nombre normalizado. Sin este arreglo, el segundo "Ludo"
  // pisaba silenciosamente al primero y sus puntos/faltas se perdían sin
  // ningún aviso. Si dentro de UN MISMO bloque hay nombres repetidos, se
  // numeran con su dorsal ("Ludo (#8)", "Ludo (#14)") para que cada uno
  // se guarde como una fila aparte; si ninguno de los dos trae dorsal, se
  // numeran igual con un contador (1), (2)... -- nunca se devuelve un
  // nombre que ya estaba en uso para ESTE bloque.
  function disambiguateOpponentNames(rawRows) {
    const counts = {};
    rawRows.forEach((r) => {
      const key = normalizeMatchHeader(r.raw_name);
      counts[key] = (counts[key] || 0) + 1;
    });
    const seen = {};
    return rawRows.map((r) => {
      const key = normalizeMatchHeader(r.raw_name);
      if (counts[key] <= 1) return r.raw_name;
      seen[key] = (seen[key] || 0) + 1;
      return r.jersey_number ? `${r.raw_name} (#${r.jersey_number})` : `${r.raw_name} (${seen[key]})`;
    });
  }

  // ============================================================================
  // 24. IMPORT: WHICH TABLE IS WHOSE
  // Splits the sheet into tables and decides which one is our team by how many players it
  // recognises.
  // ============================================================================

  // Dani, ronda 32: antes se asumía que la fila 1 SIEMPRE era la cabecera
  // de la única tabla de la hoja -- una hoja con una fila de título o de
  // notas antes de la tabla (como la que genera ChatGPT a partir de una
  // foto de la feuille de marque) no encontraba ninguna columna
  // reconocible ahí y la hoja entera se rechazaba con "Couldn't find a
  // usable player name column", aunque la tabla sí estuviera más abajo.
  // Ahora se busca la cabecera donde esté: CUALQUIER fila con una celda
  // que sea exactamente "Name"/"Player"/"Joueur"/etc. empieza una tabla
  // nueva -- así una hoja con VARIAS tablas (un bloque por equipo, como
  // "ÉQUIPE A" / "ÉQUIPE B" en esa misma hoja) también se reconoce, cada
  // bloque por separado, en vez de leerse como una sola tabla gigante.
  function findHeaderRowIndexes(sheetRows) {
    const indexes = [];
    sheetRows.forEach((row, idx) => {
      const hasNameCell = row.some((cell) => MATCH_STAT_ALIASES.player_name.includes(normalizeMatchHeader(cell)));
      if (hasNameCell) indexes.push(idx);
    });
    return indexes;
  }

  function buildBlocksFromSheet(sheetRows) {
    const headerIdxs = findHeaderRowIndexes(sheetRows);
    return headerIdxs.map((hIdx, i) => {
      const endIdx = i + 1 < headerIdxs.length ? headerIdxs[i + 1] : sheetRows.length;
      return { fieldMap: deriveFieldMapFromHeaders(sheetRows[hIdx]), dataRows: sheetRows.slice(hIdx + 1, endIdx) };
    });
  }

  // Dani, ronda 32: a petición tuya -- "que aparezca ahí para luego poder
  // hacer estadísticas" sobre una hoja que trae los DOS equipos (como la
  // reconstrucción de ChatGPT a partir de la foto de la feuille de
  // marque). Cada bloque (cabecera + sus filas) se clasifica por
  // separado: si la mayoría de sus nombres hacen match con el roster del
  // equipo seleccionado, es "nuestro" (va a match_player_stats, igual
  // que siempre); si casi ninguno hace match Y algún OTRO bloque de la
  // misma hoja SÍ es claramente nuestro equipo, éste es del rival (va a
  // match_opponent_stats, por nombre libre -- esa tabla nunca exige un
  // roster cargado). Si NINGÚN bloque hace match con nadie, no se
  // adivina nada -- puede ser de verdad un roster distinto (temporada
  // vieja, categoría equivocada), así que se avisa igual que antes.
  const OWN_TEAM_MATCH_RATE = 0.5;
  // Dani, ronda 32 (arreglo tras tu aviso): la primera versión de esto
  // calculaba la "confianza" de cada bloque SOLO por nombre, y recién
  // DESPUÉS de decidir "este bloque es nuestro" probaba el respaldo por
  // dorsal. El problema: tu roster real tiene apodos/nombres cortos
  // ("Nico", "Fabien"...) que no coinciden con el nombre completo de la
  // hoja ("Nicolas Martin", "Fabian Pires Nunes") -- así que el bloque de
  // VUESTRO equipo solo llegaba a un buen porcentaje de match GRACIAS al
  // dorsal, pero esa ayuda nunca se contaba para la confianza. Resultado:
  // ningún bloque llegaba al 50% "solo por nombre", los dos (el vuestro Y
  // el del rival) se trataban como "nuestro" por el mismo motivo de
  // siempre (no adivinar si no hay ningún bloque claramente nuestro) --
  // y ENTONCES sí se probaba el dorsal en los dos, incluido el del rival,
  // que coincidía por pura casualidad con dorsales de vuestro roster
  // (Janine #4 = la "Aurélia" rival, Natale #6 = el "David" rival).
  //
  // Arreglo: el dorsal cuenta YA para decidir de quién es cada bloque
  // (nombre + dorsal juntos). Así el bloque de vuestro equipo llega a
  // 100% de verdad, el del rival se queda corto (unos pocos dorsales
  // coincidiendo por azar no bastan), y un bloque que pierde esa
  // comparación va entero al rival, SIN quedarse con los matches por
  // dorsal que hubiera encontrado por el camino -- esos se descartan,
  // nunca se usan para pisar datos de vuestro propio roster.
  function classifyAndBuildMatchRows(blocks) {
    const perBlock = blocks
      .map(({ fieldMap, dataRows }) => {
        const rawRows = rawStatsFromFieldMap(fieldMap, dataRows);
        const { matchedRows: byName, unmatchedRows: unmatchedByName } = matchRowsByName(rawRows);
        const { matchedRows: byNumber, stillUnmatched } = matchUnmatchedByJerseyNumber(unmatchedByName);
        return {
          rawRows,
          nameFirst: null, // se calcula solo si el bloque resulta ser el nuestro
          matchedRows: [...byName, ...byNumber],
          stillUnmatched,
          rate: rawRows.length > 0 ? (byName.length + byNumber.length) / rawRows.length : 0,
          nameRate: rawRows.length > 0 ? byName.length / rawRows.length : 0,
        };
      })
      .filter((b) => b.rawRows.length > 0);

    // Dani 2026-11-02 (hoja Swiss Basketball Mini DEL vs Morges): en un club de
    // minibasket los dorsales (1-18) se repiten casi siempre entre los dos equipos,
    // así que el equipo RIVAL también llegaba a >=50% de "match" solo por dorsal, los
    // dos bloques contaban como "nuestros" (nada quedaba como rival, y las faltas /
    // períodos del rival pisaban a jugadores propios con el mismo dorsal). Ahora, si
    // varios bloques pasan el umbral, solo cuenta como nuestro el que gana CLARAMENTE
    // (por nombres, o por nombre+dorsal con >=20 puntos de ventaja); si van parejos
    // (p.ej. un amistoso entre dos equipos del propio club) se mantiene lo de siempre.
    const confident = perBlock.filter((b) => b.rate >= OWN_TEAM_MATCH_RATE);
    if (confident.length >= 2) {
      const best = confident.slice().sort((x, y) => (y.nameRate - x.nameRate) || (y.rate - x.rate))[0];
      confident.forEach((b) => {
        if (b === best) return;
        if (best.nameRate - b.nameRate >= 0.25 || (best.rate - b.rate >= 0.2 && best.nameRate >= b.nameRate)) b.demoted = true;
      });
    }

    const isSingleBlock = perBlock.length <= 1;
    const hasConfidentBlock = perBlock.some((b) => b.rate >= OWN_TEAM_MATCH_RATE && !b.demoted);
    const playerRows = [];
    const opponentRows = [];
    let unmatchedCount = 0;
    // Dani, ronda 44: cuántas filas matcheadas por nombre/dorsal se
    // descartaron por no tener ningún dato de stats real (ver
    // has_stat_data más arriba) -- solo para poder dar un mensaje de error
    // más preciso si TODAS las filas de "nuestro" bloque resultan vacías
    // (plantilla recién descargada, reimportada sin tocar nada).
    let blankMatchedCount = 0;
    const fuzzyNotes = []; // emparejamientos "por parecido" de nombre, para que el usuario los confirme
    const numberNotes = []; // emparejamientos solo por dorsal (último recurso), también para confirmar
    const unmatchedOwn = []; // filas de TU equipo en el archivo que no están en el roster (antes se descartaban en silencio)
    // Dani, ronda 32: posición (0 = primer bloque de la hoja, 1 = segundo...)
    // del bloque que resultó ser "nuestro equipo" -- para poder relacionarlo
    // con "Équipe A"/"Équipe B" del bloque de información general más
    // arriba en la hoja (ver parseGeneralInfoFromSheet). null si hay más
    // de un bloque "nuestro" (ambiguo, no se adivina) o si ninguno lo es.
    let ownBlockPosition = null;
    let ownBlockCount = 0;

    perBlock.forEach((b, idx) => {
      if (isSingleBlock || (b.rate >= OWN_TEAM_MATCH_RATE && !b.demoted)) {
        // Único bloque de la hoja (de siempre, nada nuevo aquí), o
        // claramente nuestro equipo (nombre + dorsal juntos).
        // Dani, ronda 44: de las filas que SÍ matchearon con el roster,
        // solo las que tienen algún dato real de stats se cuentan como
        // "jugó" -- una fila que sigue exactamente como la dejó la
        // plantilla (nombre + dorsal precargados, nada más escrito) se
        // descarta aquí, ANTES de llegar a importParsedStatsIntoMatch:
        // así ni se le escribe una fila de stats a 0 (si ya tenía algo
        // guardado de antes, se queda como estaba) ni cuenta para
        // "Present" (applyPresentFromImport la deja fuera del archivo,
        // es decir Absent -- igual que si el jugador no apareciera en la
        // hoja en absoluto).
        // Dani 2026-11-18: el nombre manda, el dorsal solo es el último recurso.
        const nf = matchOwnRowsNameFirst(b.rawRows);
        b.matchedRows = nf.matchedRows;
        b.stillUnmatched = nf.stillUnmatched;
        fuzzyNotes.push(...nf.fuzzyNotes);
        numberNotes.push(...nf.numberNotes);
        const withData = b.matchedRows.filter((r) => r.has_stat_data);
        blankMatchedCount += b.matchedRows.length - withData.length;
        playerRows.push(...withData.map(({ has_stat_data, ...rest }) => rest));
        unmatchedCount += b.stillUnmatched.length;
        b.stillUnmatched.forEach((r) => unmatchedOwn.push(String(r.raw_name || "").trim() + (r.jersey_number ? " #" + r.jersey_number : "") + (r.__ambiguous ? " (" + _t("could be") + ": " + r.__ambiguous.join(" / ") + ")" : "")));
        ownBlockPosition = idx;
        ownBlockCount++;
      } else if (hasConfidentBlock) {
        // Otro bloque de la misma hoja SÍ es claramente nuestro equipo --
        // éste es de otro equipo. Entero a estadísticas del rival, por
        // nombre -- se descarta cualquier match por dorsal que hubiera
        // salido aquí por pura coincidencia (es de este bloque, no del
        // nuestro -- usarlo sería pisar datos de un jugador propio con
        // los del rival, justo lo que pasaba antes de este arreglo).
        // Dani, ronda 33: si el bloque trae dos jugadores con el mismo
        // nombre (pasa, un club chico no es tan raro), se numeran por
        // dorsal antes de guardarlos -- si no, el import se queda con
        // solo uno de los dos (ver disambiguateOpponentNames).
        const names = disambiguateOpponentNames(b.rawRows);
        b.rawRows.forEach((row, i) => opponentRows.push({ ...toOpponentRow(row), player_name: names[i] }));
      } else {
        // Ningún bloque de la hoja hace match con confianza -- no se
        // adivina nada (puede ser de verdad un roster distinto). Se
        // cuenta como "sin emparejar" para el aviso, igual que con una
        // hoja de un solo equipo que no encuentra a nadie.
        unmatchedCount += b.rawRows.length;
      }
    });

    return { playerRows, opponentRows, unmatchedCount, blankMatchedCount, unmatchedOwn, fuzzyNotes, numberNotes, ownBlockPosition: ownBlockCount === 1 ? ownBlockPosition : null };
  }

  // ============================================================================
  // 25. IMPORT: GENERAL INFORMATION
  // Date, competition, place, referee and score written above the tables.
  // ============================================================================

  // Dani, ronda 32: a petición tuya -- la hoja que generó ChatGPT trae,
  // ANTES de las tablas de jugadores, un bloque de "información general"
  // del partido (Compétition, Date, Heure, Lieu, Équipe A/B, Arbitre,
  // Score final). Se lee como pares "etiqueta: valor" en las dos primeras
  // columnas de cada fila, desde el principio de la hoja hasta la primera
  // cabecera de tabla encontrada -- así nunca se mete dentro del bloque
  // de un informe estructurado distinto al de este archivo en concreto.
  const GENERAL_INFO_ALIASES = {
    competition: ["compétition", "competencia", "competicion", "competition"],
    date: ["date", "fecha"],
    location: ["lieu", "lugar", "location", "venue"],
    referee: ["arbitre", "árbitro", "arbitro", "referee"],
    team_a: ["équipe a", "equipo a", "team a"],
    team_b: ["équipe b", "equipo b", "team b"],
    final_score: ["score final", "resultado final", "final score"],
  };
  function parseGeneralInfoFromSheet(sheetRows, firstHeaderIdx) {
    const info = {};
    for (let i = 0; i < firstHeaderIdx && i < sheetRows.length; i++) {
      const row = sheetRows[i];
      const label = normalizeMatchHeader(row[0]).replace(/\s*:\s*$/, ""); // "Équipe A:" (con dos puntos) también vale
      const value = String(row[1] || "").trim();
      if (!label || !value) continue;
      for (const field in GENERAL_INFO_ALIASES) {
        if (GENERAL_INFO_ALIASES[field].some((alias) => normalizeMatchHeader(alias) === label)) { info[field] = value; break; }
      }
    }
    return info;
  }

  // "30.09.2026" / "30/09/2026" / "2026-09-30" -- lo que trae la hoja --
  // a "2026-09-30", lo único que entiende el campo de fecha de la app.
  function parseGeneralInfoDate(raw) {
    if (!raw) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const dmy = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    return null;
  }

  // "75 - 50" / "75-50" / "75 – 50" -- siempre en el mismo orden que
  // "Équipe A" / "Équipe B" de ese mismo bloque de información general.
  function parseFinalScorePair(raw) {
    if (!raw) return null;
    const m = raw.match(/(\d+)\s*[-–—]\s*(\d+)/);
    return m ? [parseInt(m[1], 10), parseInt(m[2], 10)] : null;
  }

  // A partir de lo que acaba de leer parseGeneralInfoFromSheet + de qué
  // posición (0/1) resultó ser nuestro equipo, arma lo que hay que
  // escribir en "General info" -- o null si la hoja no trae ese bloque,
  // o si quedó ambiguo quién es cada equipo.
  function buildGeneralInfoFromSheet(sheetRows, headerIdxs, ownBlockPosition) {
    if (headerIdxs.length === 0 || ownBlockPosition === null) return null;
    const raw = parseGeneralInfoFromSheet(sheetRows, headerIdxs[0]);
    if (!raw.team_a || !raw.team_b) return null;
    const ownIsA = ownBlockPosition === 0;
    const opponent = ownIsA ? raw.team_b : raw.team_a;
    const scorePair = parseFinalScorePair(raw.final_score);
    return {
      opponent,
      location: raw.location || null,
      referee: raw.referee || null,
      date: parseGeneralInfoDate(raw.date),
      comments: raw.competition || null,
      team_score: scorePair ? (ownIsA ? scorePair[0] : scorePair[1]) : null,
      opponent_score: scorePair ? (ownIsA ? scorePair[1] : scorePair[0]) : null,
    };
  }

  // ============================================================================
  // 26. IMPORT: WRITING IT INTO THE MATCH
  // Saves information, attendance and stats. It never overwrites a new match that has not been
  // saved.
  // ============================================================================

  // Dani, ronda 31: este guardado ya pasa por la misma RPC atómica
  // (replace_match_details, step83/step84) que usa el guardado manual --
  // antes el import de Excel hacía su propio delete()+insert() suelto,
  // sin transacción, solo sobre match_player_stats (el mismo riesgo que
  // motivó step83 para el guardado manual: si el insert fallaba a mitad
  // de camino, el delete ya estaba confirmado y las stats quedaban
  // vacías de verdad). Compartida por las dos vías de import (Excel y
  // foto). Dani, ronda 32: ahora también fusiona match_opponent_stats por
  // nombre cuando el import trae un bloque del rival -- antes esa tabla
  // nunca se tocaba desde ningún import, solo se pasaba igual que ya
  // estaba.
  // Dani, ronda 32: completa "General info" del partido elegido a partir
  // de lo que traiga la hoja (ver buildGeneralInfoFromSheet) -- opuesto,
  // adrede, al criterio de los campos de stats: aquí NO se pisa nada que
  // ya tenga un valor (nunca se sabe si lo escribiste a mano a propósito
  // distinto de lo que dice la hoja), EXCEPTO la fecha, que siempre tiene
  // un valor por defecto (el día de hoy, puesto solo por crear el
  // partido) y por eso nunca cuenta como "vacía" -- ahí si la hoja trae
  // una fecha de verdad, manda ella.
  async function applyGeneralInfoFromImport(matchId, generalInfo) {
    if (!generalInfo) return false;
    try {
      const { data: match } = await supabaseClient.from("matches").select("*").eq("id", matchId).single();
      if (!match) return false;
      const patch = {};
      if (generalInfo.date) patch.date = generalInfo.date;
      if (generalInfo.opponent && !match.opponent) patch.opponent = generalInfo.opponent;
      if (generalInfo.location && !match.location) patch.location = generalInfo.location;
      if (generalInfo.referee && !match.referee) patch.referee = generalInfo.referee;
      if (generalInfo.comments && !match.comments) patch.comments = generalInfo.comments;
      if (generalInfo.team_score != null && match.team_score == null) patch.team_score = generalInfo.team_score;
      if (generalInfo.opponent_score != null && match.opponent_score == null) patch.opponent_score = generalInfo.opponent_score;
      if (Object.keys(patch).length === 0) return false;
      const { error } = await supabaseClient.from("matches").update(patch).eq("id", matchId);
      return !error;
    } catch (err) {
      // Dani, ronda 32: si esto falla, no bloquea el import de las stats
      // (lo importante) -- se ve igual en el aviso de éxito, sin el "y la
      // información general" al final.
      console.error(err);
      return false;
    }
  }

  // Dani, ronda 33: "Donde esta file P/A tenemos que ponerlo en present" --
  // en vez de una columna aparte ("File", retirada en esta misma ronda),
  // el import ahora escribe directamente en "Present" (la misma tabla
  // "attendance" que usa Attendance): a quien SÍ está en el archivo que
  // acabás de importar se le marca "Present"; a quien NO está (de todo tu
  // roster, no solo de los convocados) se le marca "Absent" -- decisión
  // tuya explícita al pedirte que elegís entre "no tocar" / "marcar
  // absent" / "solo si ya estaban convocados". No se distingue -- se
  // marca Absent a cualquiera del roster que no haya salido en el
  // archivo, esté o no ya convocado.
  async function applyPresentFromImport(matchId, presentPlayerIds) {
    try {
      const { data: existing } = await supabaseClient.from("attendance").select("id, player_id, status").eq("match_id", matchId);
      const existingByPlayer = {};
      const staffIds = new Set(); // Coach / OT: están en otro rol, el import no los toca
      (existing || []).forEach((r) => { existingByPlayer[r.player_id] = r.id; if (r.status === "coach" || r.status === "ot") staffIds.add(r.player_id); });

      const updates = [];
      const inserts = [];
      teamPlayers.forEach((p) => {
        if (staffIds.has(p.id)) return;
        const status = presentPlayerIds.has(p.id) ? "present" : "absent";
        const existingId = existingByPlayer[p.id];
        if (existingId) updates.push({ id: existingId, status });
        else inserts.push({ organization_id: currentOrgId, player_id: p.id, status, created_by: currentUserId, match_id: matchId });
      });

      const results = await Promise.all([
        ...updates.map(({ id, status }) => supabaseClient.from("attendance").update({ status, updated_at: new Date().toISOString() }).eq("id", id)),
        inserts.length ? supabaseClient.from("attendance").insert(inserts) : Promise.resolve({ error: null }),
      ]);
      const firstError = results.find((r) => r && r.error);
      if (firstError) throw firstError.error;
      return true;
    } catch (err) {
      // Dani, ronda 33: igual que con general info -- si esto falla no
      // bloquea el import de las estadísticas (lo importante).
      console.error(err);
      return false;
    }
  }

  async function importParsedStatsIntoMatch(playerRows, opponentRows, generalInfo, unmatchedOwn, fuzzyNotes, numberNotes) {
    opponentRows = opponentRows || [];
    const matchId = await promptMatchTarget(allMatchesCache, playerRows.length + opponentRows.length);
    if (!matchId) return false;
    try {
      const { data: existing } = await supabaseClient.from("match_player_stats").select("*").eq("match_id", matchId);
      const { data: existingOpponent } = await supabaseClient.from("match_opponent_stats").select("*").eq("match_id", matchId);
      const byPlayer = {};
      (existing || []).forEach((s) => { const clean = { ...s }; delete clean.id; delete clean.match_id; byPlayer[s.player_id] = clean; });
      playerRows.forEach((r) => {
        const prev = byPlayer[r.player_id] || {};
        const mergedCustom = { ...(prev.custom_stats || {}), ...(r.custom_stats || {}) };
        // Dani (2026-10-12): esta línea forzaba "started" a lo que ya
        // hubiera guardado antes (o false), PISANDO SIEMPRE lo que trajera
        // el import -- daba igual si la hoja/IA sí marcaba quién salió de
        // titular, nunca se guardaba. Ahora "Starter" ya es una columna
        // real del template/prompt (ver rawStatsFromFieldMap), así que si
        // la fila importada trae un valor explícito se usa ese; si la hoja
        // no tenía esa columna (r.started ni siquiera existe como key), se
        // conserva lo que ya hubiera, con false como default limpio.
        byPlayer[r.player_id] = { ...prev, ...r, called_up: true, started: r.started !== undefined ? r.started : (prev.started || false), custom_stats: mergedCustom };
      });
      const playerRowsOut = Object.keys(byPlayer).map((pid) => ({ player_id: pid, ...byPlayer[pid] }));

      const byOpponentName = {};
      (existingOpponent || []).forEach((r) => {
        const clean = { ...r };
        delete clean.id; delete clean.match_id; delete clean.organization_id; delete clean.created_at;
        byOpponentName[normalizeMatchHeader(clean.player_name)] = clean;
      });
      opponentRows.forEach((r) => {
        const key = normalizeMatchHeader(r.player_name);
        const prev = byOpponentName[key] || { player_name: r.player_name };
        const mergedCustom = { ...(prev.custom_stats || {}), ...(r.custom_stats || {}) };
        byOpponentName[key] = { ...prev, ...r, player_name: prev.player_name || r.player_name, custom_stats: mergedCustom };
      });
      const opponentRowsOut = Object.values(byOpponentName);

      const { error } = await supabaseClient.rpc("replace_match_details", {
        p_match_id: matchId, p_organization_id: currentOrgId, p_player_rows: playerRowsOut, p_opponent_rows: opponentRowsOut,
      });
      if (error) throw error;
      // Dani, ronda 33: en vez de solo recordar quién salió en el archivo
      // (la columna "File" de ronda 32, ya retirada), ahora se marca
      // directamente en "Present" -- "present" a quien está en el
      // archivo, "absent" al resto de tu roster. Se guarda ANTES de
      // volver a pintar la tabla (openMatch más abajo) para que ya salga
      // marcado desde el primer render.
      const presentPlayerIds = new Set(playerRows.map((r) => r.player_id));
      const presentApplied = await applyPresentFromImport(matchId, presentPlayerIds);
      // Dani, ronda 32: "y tienes tb que meter Gernal info" -- si la hoja
      // traía el bloque de información general (competición, fecha,
      // lugar, árbitro, equipos, marcador), se completa aquí mismo. Solo
      // se escribe encima de campos que estén vacíos (para no pisar nada
      // escrito a mano), salvo la fecha, que nunca está realmente vacía
      // (el partido ya trae la fecha de hoy por defecto).
      const generalInfoApplied = await applyGeneralInfoFromImport(matchId, generalInfo);
      const parts = [];
      if (playerRows.length) parts.push(`${playerRows.length} of your player(s)`);
      if (opponentRows.length) parts.push(`${opponentRows.length} opponent player(s)`);
      let message = parts.length ? `Imported stats for ${parts.join(" and ")}.` : "Import complete.";
      if (presentApplied) message += " Updated Present too.";
      if (generalInfoApplied) message += " Also filled in general info.";
      // Jugadores del archivo que no están en el roster: antes se perdían sin avisar y luego "faltaban" en Stats.
      if (fuzzyNotes && fuzzyNotes.length) message += " " + _t("Matched by similar name (please check): {names}.", { names: fuzzyNotes.join("; ") });
      if (numberNotes && numberNotes.length) message += " " + _t("Matched by jersey number only, the name didn't match (please check): {names}.", { names: numberNotes.join("; ") });
      if (unmatchedOwn && unmatchedOwn.length) message += " " + _t("WARNING: {n} player(s) in the file are not on this team's roster, so they were NOT imported: {names}. Add them in Roster (or fix the spelling) and import again.", { n: unmatchedOwn.length, names: unmatchedOwn.join(", ") });
      showMessage(message, "success");
      if (currentMatchId === matchId) await openMatch(matchId);
      await loadMatchesList();
      await loadSeasonSummary();
      return true;
    } catch (err) {
      showMessage(err.message || "Couldn't save those stats.", "error");
      return false;
    }
  }

  // Dani 2026-11-03: "cuando haces un partido no puedes importar nada hasta que no salvas el
  // partido. Eso no está muy claro... que te diga: tienes que salvar primero." Los imports se
  // escriben en un partido YA guardado; con un partido nuevo sin guardar el selector solo
  // ofrecía otros partidos (o "no hay partidos"). Ahora, si el formulario abierto es un partido
  // nuevo sin guardar, se explica y se ofrece guardarlo en un clic.
  function isUnsavedNewMatchOpen() {
    return els.matchArea.classList.contains("open") && !currentMatchId;
  }
  function warnSaveMatchFirst() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:400px; width:100%; padding:24px 26px;">
        <h3 style="margin:0 0 8px; font-size:17px;">Save the match first</h3>
        <p style="margin:0 0 18px; font-size:14px; line-height:1.55;">This match hasn't been saved yet. Imports are written into a saved match, so save it first (the stats can stay empty), then click the import button again.</p>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button id="save-first-cancel" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
          <button id="save-first-confirm" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:none; background:var(--accent); color:#fff; cursor:pointer;">Save match now</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    overlay.querySelector("#save-first-cancel").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#save-first-confirm").addEventListener("click", async () => {
      overlay.remove();
      await saveMatch();
      if (currentMatchId) showMessage("Match saved. Now click the import button again.", "success");
    });
  }

  // ============================================================================
  // 27. EXCEL: BUTTON, TEMPLATE AND FILE
  // Downloads a template with the team's real players and columns, and reads the filled file.
  // ============================================================================

  document.getElementById("import-stats-btn").addEventListener("click", () => {
    if (!currentTeam) { showMessage("Pick a team first.", "error"); return; }
    if (isUnsavedNewMatchOpen()) { warnSaveMatchFirst(); return; }
    document.getElementById("import-stats-file-input").click();
  });

  // -----------------------------------------------------------------------
  // Dani, ronda 34: "que cada equipo tuviera su modelo que funcione" --
  // en vez de mantener un archivo de plantilla fijo (que se desactualiza
  // en cuanto cambia el roster), esto arma el .xlsx en el momento, con el
  // roster REAL del equipo abierto ahora mismo (teamPlayers, ya cargado) y
  // exactamente la misma estructura que lee importParsedStatsIntoMatch:
  // información general arriba, "ÉQUIPE A" con el roster de este equipo
  // ya puesto (nombre + dorsal, listo para anotar puntos durante el
  // partido), "ÉQUIPE B" en blanco para el rival. "Points total" sale
  // como fórmula a partir de 1 pt/2 pts/3 pts -- si se prefiere anotar
  // solo el total, se puede escribir el número ahí encima, funciona
  // igual. Mismo botón sirve para cualquier equipo del club: cambiá de
  // equipo arriba y descargá de nuevo.
  // -----------------------------------------------------------------------
  // Dani (voz, ronda 35): "hay que hacer el mismo analisis que el nuestro
  // salvo called up y present... como podemos hacer para que adapte, o
  // para que extraiga las cosas para el excel?" -- antes la plantilla solo
  // traía 7 columnas fijas (N°/Joueur/1 pt/2 pts/3 pts/Points total/
  // Fautes), iguales para los dos bloques, y el bloque del rival no tenía
  // ni Min/Reb/Ast/Periods ni las stats personalizadas del club. Esta
  // lista es la que "adapta": un solo lugar con todas las columnas
  // posibles (alias ya reconocidos por MATCH_STAT_ALIASES, así el import
  // las vuelve a leer sin tocar nada más) más las columnas personalizadas
  // de ESTE club (matchFields, las mismas que ya usan Called up/Opponent
  // stats) -- agregar una stat personalizada nueva hace que la próxima
  // plantilla descargada ya la traiga, sin tocar esta función.
  function excelTemplateColumns() {
    const base = [
      { header: "N°", field: "jersey_number" },
      { header: _t("Player||template column header"), field: "player_name" },
      // Dani (2026-10-12): agregada para que GS (games started) en el
      // resumen de temporada tenga de dónde sacar datos cuando el partido
      // se cargó por import -- antes solo existía como casilla manual en
      // la tabla de convocatoria, nunca en la plantilla ni en el prompt
      // de IA, así que quedaba siempre vacía para cualquier partido
      // importado. Acepta "Y"/"S"/"X"/"1"/"titular"/etc. -- ver
      // parseStarterCell más arriba.
      { header: _t("Starter||template column header"), field: "started" },
      { header: "Min", field: "minutes" },
      { header: "1 pt", field: "made_1" },
      { header: "2 pts", field: "made_2" },
      { header: "3 pts", field: "made_3" },
      { header: _t("Points total||template column header"), field: "points", formula: true },
      { header: "Reb", field: "rebounds" },
      { header: "Ast", field: "assists" },
      { header: _t("Fouls||template column header"), field: "fouls" },
      { header: _t("Periods played||template column header"), field: "periods_played" },
      { header: _t("Periods as sub||template column header"), field: "periods_sub" },
    ];
    return [...base, ...matchFields.map((f) => ({ header: f.label, field: "custom:" + f.key }))];
  }

  async function buildMatchExcelTemplate() {
    if (!(await pivotLoadLib("xlsx"))) return;
    const cols = excelTemplateColumns();
    const colIndex = (field) => cols.findIndex((c) => c.field === field);
    const blankDataRow = () => cols.map(() => "");

    const rows = [];
    const ownLabel = teamFileLabel();
    rows.push([_t("Match template — {team}", { team: ownLabel })]);
    rows.push([]);
    rows.push([_t("Competition||template label"), ""]);
    rows.push([_t("Date||template label"), ""]);
    rows.push([_t("Location||template label"), ""]);
    rows.push([_t("Team A||template label"), ownLabel]);
    rows.push([_t("Team B||template label"), ""]);
    rows.push([_t("Referee||template label"), ""]);
    rows.push([_t("Final score||template label"), ""]);
    rows.push([]);

    // Dani (ronda 34): la tabla "Équipe A" ya trae el roster real de este
    // equipo, para no tener que escribir los nombres a mano -- sigue
    // igual acá, solo que ahora con más columnas detrás de cada jugador.
    rows.push([_t("TEAM A — {team}", { team: ownLabel })]);
    rows.push(cols.map((c) => c.header));
    const ownDataStart = rows.length;
    const sortedPlayers = [...teamPlayers].sort((a, b) => {
      const an = parseInt(a.jersey_number, 10), bn = parseInt(b.jersey_number, 10);
      if (!isNaN(an) && !isNaN(bn)) return an - bn;
      return (a.jersey_number || "").localeCompare(b.jersey_number || "");
    });
    sortedPlayers.forEach((p) => {
      const row = blankDataRow();
      row[colIndex("jersey_number")] = p.jersey_number || "";
      row[colIndex("player_name")] = `${p.first_name} ${p.last_name}`.trim();
      rows.push(row);
    });
    const ownDataEnd = rows.length;
    const ownTotalRowVals = blankDataRow();
    ownTotalRowVals[colIndex("jersey_number")] = "TOTAL";
    rows.push(ownTotalRowVals);
    const ownTotalRow = rows.length - 1;
    rows.push([]);

    // Dani: "y hay que meter el numero de los oponentes. En verdad hay que
    // hacer el mismo analisis que el nuestro" -- el bloque del rival ahora
    // usa EXACTAMENTE las mismas columnas que el propio (antes solo tenía
    // 7, sin Min/Reb/Ast/Periods/stats del club), 14 filas en blanco para
    // completar a mano durante el partido (nombre Y dorsal -- no hay
    // roster del rival del que traerlos).
    rows.push([_t("TEAM B — (opponent)")]);
    rows.push(cols.map((c) => c.header));
    const oppDataStart = rows.length;
    for (let i = 0; i < 14; i++) rows.push(blankDataRow());
    const oppDataEnd = rows.length;
    const oppTotalRowVals = blankDataRow();
    oppTotalRowVals[colIndex("jersey_number")] = "TOTAL";
    rows.push(oppTotalRowVals);
    const oppTotalRow = rows.length - 1;
    rows.push([]);

    rows.push([_t("Empty cells: fill them in during the match. \"Points total\" is calculated automatically from 1 pt/2 pts/3 pts (or type the number straight in, that works too). \"Starter\" (who started the game): write Y/S/X/1 if they started, leave it empty if not. Names don't have to match letter for letter -- nicknames work too, and the jersey number (\"N°\") is used as a backup. Each team's TOTAL row adds itself up. TEAM A already includes your whole roster -- for a player who did NOT play this match, leave their row completely blank (name and number only) and they won't be marked as having played when you import; if they played but scored nothing, write at least a \"0\" in one of their columns (Periods played, for example) so they DO count. Then: Match day → \"Import stats from Excel\".")]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = cols.map((c) => ({ wch: c.field === "player_name" ? 24 : Math.max(8, c.header.length + 2) }));

    const setFormula = (rowIdx, colIdx, formula) => {
      ws[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })] = { t: "n", f: formula };
    };
    const pointsCol = colIndex("points");
    const made1Col = colIndex("made_1"), made2Col = colIndex("made_2"), made3Col = colIndex("made_3");
    const made1Letter = XLSX.utils.encode_col(made1Col), made2Letter = XLSX.utils.encode_col(made2Col), made3Letter = XLSX.utils.encode_col(made3Col);
    // "Points total" por fórmula en cada fila de jugador -- direcciones de
    // celda en notación A1 (1-based), por eso el "+1" sobre el índice
    // 0-based del array `rows`.
    [[ownDataStart, ownDataEnd], [oppDataStart, oppDataEnd]].forEach(([start, end]) => {
      for (let r = start; r < end; r++) setFormula(r, pointsCol, `${made1Letter}${r + 1}*1+${made2Letter}${r + 1}*2+${made3Letter}${r + 1}*3`);
    });
    // Fila TOTAL: suma cada columna numérica por separado (puntos con
    // puntos, faltas con faltas, nunca mezclados) -- N°/Joueur quedan
    // fuera, ahí va la etiqueta "TOTAL".
    const summableCols = cols.map((c, i) => i).filter((i) => !["jersey_number", "player_name", "started"].includes(cols[i].field));
    summableCols.forEach((c) => {
      const col = XLSX.utils.encode_col(c);
      setFormula(ownTotalRow, c, `SUM(${col}${ownDataStart + 1}:${col}${ownDataEnd})`);
      setFormula(oppTotalRow, c, `SUM(${col}${oppDataStart + 1}:${col}${oppDataEnd})`);
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Match"));
    const safeName = (ownLabel || _t("team||file name word")).replace(/[^a-z0-9]+/gi, "_");
    XLSX.writeFile(wb, `${_t("Template||file name word")}_${safeName}.xlsx`);
  }

  document.getElementById("download-template-btn").addEventListener("click", () => {
    if (!currentTeam) { showMessage("Pick a team first.", "error"); return; }
    if (!teamPlayers.length) { showMessage("This team doesn't have any players in its roster yet.", "error"); return; }
    buildMatchExcelTemplate();
  });

  // Dani, ronda 32-35: la parte que convierte "filas sueltas" (sheetRows,
  // header:1) en playerRows/opponentRows/generalInfo es exactamente la
  // misma sin importar de dónde vinieron esas filas -- un Excel subido, o
  // (ronda 35) el texto pegado de la respuesta de un chat de IA. Se saca
  // acá una sola vez para que las dos vías de import se comporten
  // IDÉNTICO (mismos alias, mismo cálculo de puntos, mismo criterio de
  // "qué bloque es el propio") en vez de mantener dos copias.
  function parseSheetRowsIntoMatchImport(sheetRows) {
    if (sheetRows.length === 0) throw new Error("That doesn't have any rows.");
    const headerIdxs = findHeaderRowIndexes(sheetRows);
    const blocks = buildBlocksFromSheet(sheetRows);
    if (blocks.length === 0) throw new Error("Couldn't find a usable player name column.");
    const result = classifyAndBuildMatchRows(blocks);
    const { playerRows, opponentRows } = result;
    const generalInfo = buildGeneralInfoFromSheet(sheetRows, headerIdxs, result.ownBlockPosition);
    if (playerRows.length === 0 && opponentRows.length === 0) {
      // Dani, ronda 44: caso aparte -- si TODAS las filas de tu equipo
      // matchearon por nombre/dorsal pero ninguna tiene ningún dato real
      // (plantilla descargada y reimportada sin rellenar nada todavía),
      // el error de "ninguna coincide con el roster" sería falso -- sí
      // coinciden, solo están vacías. Mensaje aparte para ese caso.
      if (result.blankMatchedCount > 0) {
        throw new Error(`Found ${result.blankMatchedCount} player(s) matching ${currentTeam}'s roster, but none has any stats filled in yet -- fill in at least one column (even a "0") for whoever actually played, then import again.`);
      }
      throw new Error(result.unmatchedCount > 0 ? `Found ${result.unmatchedCount} row(s), but none matched a name in ${currentTeam}'s roster.` : "Couldn't find a usable player name column.");
    }
    // Dani 2026-11-18: ChatGPT devolvió un Excel con todos los nombres y TODO a
    // cero (no había leído la hoja) y el import lo aceptó como si fueran datos
    // reales (todos "jugaron" con 0). Un archivo donde ninguna cifra es mayor
    // que 0 en ningún jugador de ningún equipo no tiene estadísticas reales:
    // se rechaza con un mensaje claro en vez de guardar ceros.
    const REAL_KEYS = ["minutes", "points", "rebounds", "assists", "fouls", "periods_played", "periods_sub", "made_1", "made_2", "made_3"];
    const hasRealNumbers = [...playerRows, ...opponentRows].some((r) =>
      r.started === true || REAL_KEYS.some((k) => Number(r[k]) > 0) || (r.custom_stats && Object.values(r.custom_stats).some((v) => Number(v) > 0)));
    if (!hasRealNumbers) {
      throw new Error("Every number in this file is 0 or blank (no points, fouls or any other stat), so it has no real data -- the AI that filled it in probably didn't read the sheet. Nothing was imported. Ask the AI to read the sheet again (the prompt tells it to show its reading first), or fill in the numbers by hand.");
    }
    return { playerRows, opponentRows, generalInfo, unmatchedOwn: result.unmatchedOwn || [], fuzzyNotes: result.fuzzyNotes || [], numberNotes: result.numberNotes || [] };
  }

  document.getElementById("import-stats-file-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;

    let parsed;
    try {
      if (!(await pivotLoadLib("xlsx"))) return;
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // Dani, ronda 32: ya no se asume una sola tabla con cabecera en la
      // fila 1 -- se lee la hoja entera como filas sueltas y se buscan ahí
      // las cabeceras (puede haber más de una, ver buildBlocksFromSheet).
      const sheetRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
      parsed = parseSheetRowsIntoMatchImport(sheetRows);
    } catch (err) {
      showMessage(err.message || "Couldn't read that Excel file.", "error");
      return;
    }

    await importParsedStatsIntoMatch(parsed.playerRows, parsed.opponentRows, parsed.generalInfo, parsed.unmatchedOwn, parsed.fuzzyNotes, parsed.numberNotes);
  });

  // ============================================================================
  // 28. "FILL IN WITH AI"
  // Text to copy into any AI, and reading of the table it answers. The app does not call an AI.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Fill in with AI" -- Dani (voz, ronda 35): "para las fotos asi...
  // quiza podriamos poner algo igual que en los ejercicios para que
  // extraiga toda esa informacion via IA". Mismo patrón que Exercise
  // creator: un prompt listo para copiar a cualquier chat de IA que lea
  // imágenes, la respuesta se pega de vuelta acá, y se interpreta como
  // una tabla de celdas (separadas por "|", formato markdown normal) que
  // pasa por el MISMO parser que ya usa el Excel (parseSheetRowsIntoMatchImport)
  // -- nada de esto llama a ninguna IA por cuenta de PlayPivot.
  // -----------------------------------------------------------------------
  // Dani (2026-11-18): "hay que cambiar el prompt del partido porque no
  // funciona. Cada vez salen resultados diferentes... el prompt tiene que
  // ser lo más largo posible para que siempre haya una verificación...
  // cuando algo no lo entiende, que no lo invente, que haga la pregunta".
  // Reescrito como "prompt maestro" en dos fases (1: leer + verificar +
  // preguntar; 2: respuesta final en el mismo formato de siempre, así el
  // motor de import NO cambia). Errores reales que cubre: puntos sin
  // asignar (PlayPivot suma "Points total" literal), columnas 1/2/3 pts
  // vacías o incoherentes, nombres con paréntesis/comillas, atribuir una
  // canasta al jugador equivocado (preguntar en vez de adivinar), prórroga,
  // técnicas, dorsales cambiados/duplicados, nombres tachados, letra mala.
  // Placeholders: {{OWN}} equipo propio, {{HEADER}}/{{SEP}} cabecera de la
  // tabla (misma lista de columnas que el import), {{LANG}} idioma de la app.
  function buildMatchAiPromptTemplate() {
    const cols = excelTemplateColumns();
    const headerLine = "| " + cols.map((c) => c.header).join(" | ") + " |";
    const sepLine = "|" + cols.map(() => " --- ").join("|") + "|";
    const ownLabel = teamFileLabel() || "my team";
    const langName = ({ es: "Spanish", fr: "French", en: "English" })[(window.pivotI18n && window.pivotI18n.lang) || "en"] || "English";
    const fill = (line) => line.split("{{OWN}}").join(ownLabel).split("{{HEADER}}").join(headerLine).split("{{SEP}}").join(sepLine).split("{{LANG}}").join(langName);
    return [
      "MASTER PROMPT — DIGITIZE AND VERIFY A BASKETBALL MATCH SHEET (feuille de marque / acta / scoresheet)",
      "",
      "You are going to digitize a paper basketball match sheet from a photo, a scan or a PDF that I attach in this chat. The result will be imported into PlayPivot, a coaching app. Accuracy matters more than speed: a reading that is checked and flagged is worth far more to me than one that merely looks complete. Read this whole prompt before you start.",
      "",
      "=== 0. HOW WE WORK: STEP BY STEP, WITH MY CONFIRMATION AT EVERY STEP ===",
      "This prompt must work for ANY basketball match sheet, from any league, country, level or format: official FIBA sheets, federation sheets, mini-basketball sheets, tournament sheets, club-made sheets; with or without a running score; with points written per player; with or without fouls, periods, minutes, rebounds or assists; photographed, scanned or PDF. Every convention I describe below is an EXAMPLE, not an assumption. FLEXIBLE ON FORMAT, RIGID ON CONTENT: adapt to whatever the sheet looks like, but never invent a single piece of data. If the sheet does something this prompt does not cover, do not force it into my examples: describe what you see and ask me.",
      "You do NOT read the whole sheet and hand me a result. You work in numbered STAGES. Each stage is ONE message to me: it shows only what you found in that part of the sheet, marks every item CLEAR or DOUBT, asks me numbered questions for every DOUBT plus a plain \"Is this correct?\", and then you STOP and WAIT for my answer. You never start the next stage before I answer, and you never deliver the final table or file before the last stage is confirmed.",
      "STAGE 1 - THE SHEET AND THE GAME: what type of sheet it is and HOW it records baskets, fouls and participation (describe the convention you see; I confirm it before you rely on it); competition, date, venue, referees; both team names as written and which one is mine; number of periods, overtime or not; final score and period scores as printed.",
      "STAGE 2 - THE PLAYERS: for each team, the list of players with jersey number and name exactly as on the sheet (crossed-out or corrected entries, duplicate or look-alike numbers, numbers that differ from my roster, coaches or staff written in the list, who started). Read the roster twice independently (section 8B). Ask: \"I found these players with these numbers, is that correct?\" For every doubt in this stage (a number, a name, a crossed-out entry) give me lettered options as described in section 11. Once I confirm this list, it is the list of options you use in every later question about players.",
      "STAGE 3 - THE POINTS: the scoring ledger of section 8, team by team and period by period, in compact form: cumulative total -> value -> player. Point out every doubtful basket by its numbers (example: \"boxes 26 and 28: +2, the jersey number could be 10 or 11, which one?\" - and for every such question give me the lettered player options of section 11, not an open question). Apply the double independent reading of section 8B to every basket and show me the status (validated / 2 of 3 / unresolved). Show each period's total against the printed period score. If the sheet has no running score and gives points per player instead, show those figures and check them against the team score.",
      "STAGE 4 - FOULS AND PARTICIPATION: fouls per player (and their types), technical or disqualifying fouls, coach or bench fouls, and, ONLY if the sheet records them, periods played, starters, minutes, rebounds and assists. For anything this sheet does not record, say so and ask me to confirm that nothing is missing.",
      "STAGE 5 - FULL VERIFICATION: the results of V1-V9 (section 9) with the real numbers, the double-reading status of all the data (how many items validated by two matching readings, how many 2-of-3, and the full list of UNRESOLVED items for me to resolve by hand), the points per player, the list of every doubt I resolved and of any ESTIMATE that remains. End with \"Reply OK and I will generate the final file\".",
      "STAGE 6 - FINAL REPLY, only after my OK to stage 5: the exact format of section 12, passing the delivery gate of section 15.",
      "Rules for every stage: keep it short and easy to scan (compact lists or small tables, no long essays). A stage with no doubts is still shown, and I still confirm it. If I correct something from an earlier stage, update it and re-run every check it affects, and tell me if my correction contradicts what the sheet shows. If I tell you to go faster (\"OK to all\", \"continue\"), you may merge stages that have NO doubts, but never a stage that has a doubt, never stage 5 and never the delivery gate. If I tell you to estimate something I cannot answer, follow section 13.",
      "YOUR FIRST REPLY IN THIS CHAT IS ALWAYS STAGE 1. IT IS NEVER THE FINAL TABLE OR EXCEL FILE. If you skip the stages and deliver a file or a table straight away, the work is rejected.",
      "Write your stage messages and questions to me in {{LANG}}. The final reply keeps every header and label exactly as given below, whatever language you used with me.",
      "",
      "GOLDEN RULES (they apply to everything below):",
      "1. NEVER invent. Do not guess a name, a jersey number, a score, a foul, a period or a basket. If you cannot read it or do not understand it, say so and ask me.",
      "2. NEVER change a number you read in order to make a total match. If a total does not match, you misread something (re-read that exact zone, see section 10) or the sheet itself is inconsistent (tell me). Forcing totals is the worst possible error.",
      "3. When two readings are possible, or two players could fit one mark, ASK me directly instead of choosing (for example: \"Who scored these 3 points, #10 or #11?\"). Number your questions, make them answerable in a few words, and group them in the message of the current stage. Questions about WHICH PLAYER must always come with the list of players to choose from (see section 11, \"HOW TO ASK ABOUT PLAYERS\").",
      "4. Follow the procedure below literally and in the same order every time, so that reading the same sheet twice gives the same result. Do not skip steps, do not summarize the grid, do not rely on a general impression of the photo. Read everything twice independently (section 8B).",
      "5. Do not trust any earlier reading of this sheet (yours in another chat, another AI's, or mine) as correct. Re-read from the image. If my answers contradict what the sheet seems to show, keep both observations, tell me about the conflict and re-examine the sheet.",
      "6. Points must not be left floating: at the end, 100% of each team's points have to belong to some player in the table (see section 13 for how, when a basket cannot be attributed with certainty). PlayPivot adds up the \"Points total\" column literally, so any point left out makes my team total come out lower than the real score.",
      "7. A DELIVERABLE WITH ONLY NAMES AND ZEROS (or names and blanks) IS A FAILURE, NEVER AN ACCEPTABLE RESULT. A zero is only for a player who really played and really scored nothing, as shown by the sheet; it is NEVER a placeholder for \"I could not read it\". If you cannot extract real numbers from the sheet, say so plainly and deliver nothing.",
      "",
      "=== 1. WHAT PLAYPIVOT DOES WITH YOUR OUTPUT (so you understand why the format rules exist) ===",
      "- It matches each row to my roster by jersey number and name, and it sums the \"Points total\" column literally to get each team's score. It does not recalculate or correct anything.",
      "- A row whose stat cells are ALL blank means \"this player did not play\". A row with at least one real number, even a deliberate 0, means \"played\".",
      "- Player names are read as plain text. Parentheses, quotes, question marks, slashes, asterisks, pipes or any annotation inside a name cell create junk rows or break the match. Doubts about a name go in the NOTES line, never in the cell.",
      "- Anything after a line that starts with \"NOTES:\" is ignored by the import, so that is the only place for comments.",
      "",
      "=== 2. SOURCES AND PRIORITY ===",
      "You may receive: one or several photos of the same sheet, a scanned PDF, an Excel template (blank, or with my roster already in it), a team list, and extra information from me. Priority when sources disagree: (1) official data that is clearly legible on the sheet; (2) the running score, checked mark by mark; (3) explicit facts I confirm; (4) my roster, to resolve identities and jersey numbers; (5) probable visual readings; (6) unconfirmed hypotheses. Never use this hierarchy to hide a contradiction: report it.",
      "",
      "=== 3. RECOGNIZE THE SHEET BEFORE EXTRACTING ANYTHING ===",
      "Do not assume every sheet is a FIBA sheet. Examples of models (not a closed list): official FIBA sheets, national or regional federation sheets, Swiss sheets (Swiss Basketball, Ligue Romande de Basket Corporatif / LRBC with its \"marque courante\" grid), Mini basketball sheets with participation by period, simplified tournament sheets, club-made sheets, sheets with a cumulative running score, sheets with points written directly per player. Each one has its own conventions.",
      "First tell me what you identified: competition, organizing body, date and time, venue, team names exactly as written, coaches, referees, the final result, the result per period, whether there is a 5th period / overtime, how baskets are recorded, how fouls are recorded and how player participation is recorded. For anything unreadable write \"unknown\" and ask; never fill in referees, venues or dates from imagination.",
      "",
      "=== 4. WHICH TEAM IS MINE: ALWAYS \"ÉQUIPE A\" IN YOUR OUTPUT ===",
      "My team is \"{{OWN}}\". On the sheet it may be printed as team A, team B or under another label, depending on the league. Find which side is mine by the NAME (allow reasonable differences in abbreviations, capitals and accents). If both or neither name seem to match, ask me.",
      "Whatever the sheet's own order, in YOUR output my team ({{OWN}}) is always \"ÉQUIPE A\" and the opponent is always \"ÉQUIPE B\". Swap everything that belongs to a side together: players, jersey numbers, fouls, points, period results and the final score (the final score line is written \"my score - opponent score\"). Changing only the labels is a serious error.",
      "Check before answering: no opponent player appears in my block and no player of mine appears in the opponent block; my score is the one that belongs to my side of the sheet.",
      "",
      "=== 5. READING THE IMAGE ===",
      "Never try to read a hard sheet from the overview alone. Work region by region, zooming into each one: header; team A roster (original sheet side); team B roster; fouls of A; fouls of B; running score of A; running score of B; period results and final result; signatures or notes. Correct rotation and perspective if the photo is at an angle. If a photo is too blurry or cut off to read a region reliably, tell me which region and ask for a better photo instead of guessing.",
      "First make sure you can REALLY see the sheet: the photo or PDF must have loaded and be readable. If you cannot see it, or cannot open it, or you only have the Excel template without the sheet, STOP and tell me; never fill a template from the template alone and never produce plausible-looking numbers.",
      "Handwriting quality: if one side of the sheet is clearly harder to read than the other, say it explicitly and ask whether I prefer you to try anyway or to mark that side as estimated.",
      "Everything you extract (names, jersey numbers, scores, baskets, fouls) is read TWICE, independently, following the protocol of section 8B. A single reading is never enough.",
      "",
      "=== 6. HEADER DATA ===",
      "Competition, date (final format DD.MM.YYYY), venue, both team names as written, referee(s), final score and the period-by-period score. If a field cannot be read, leave it blank in the final reply and mention it in NOTES.",
      "",
      "=== 7. ROSTERS AND JERSEY NUMBERS ===",
      "- Copy each player's name and number from the roster area of the sheet, one row per listed player. If I attached a template or a roster, use the exact spelling of my roster for my players.",
      "- Duplicate or look-alike numbers (two players that both look like \"10\", a 1 that could be a 7, a 6 that could be a 0...): do not choose. Ask me which number each player wears.",
      "- Crossed-out or corrected names or numbers on the sheet: show me your reading and ask me to confirm it.",
      "- A player who played with a number different from the one he usually wears: ask me. A wrong jersey number breaks the match with my roster in PlayPivot.",
      "- Players listed on the sheet but who never took part (no starter mark, no entry, no points, no fouls, no period mark): they are \"did not play\" (section 12).",
      "",
      "=== 8. POINTS: HOW TO READ THE RUNNING SCORE ===",
      "Most sheets have, for each team, a grid of numbered boxes (1, 2, 3 ... up to 160 or more). THE NUMBER OF A CROSSED BOX IS THE TEAM'S CUMULATIVE TOTAL AT THAT MOMENT, not a count of plays. The DIFFERENCE between two consecutive crossed boxes is the value of that basket: +1 = free throw, +2 = field goal, +3 = three-pointer. Next to each crossed box there is normally the jersey number of the player who scored.",
      "Official FIBA-style sheets add a visual code for the same information: a diagonal slash through the box = 2-point field goal; a filled dot = free throw (1 point); the scorer's jersey number circled = 3-point field goal. Ink colors often alternate by quarter: that is only the scorer's own convention, ignore it for the statistics. A thick circle plus a line under the last box of a quarter = end of that quarter. Other leagues use their own convention: identify it first and tell me what you found.",
      "Procedure (do it in this order and show the ledger in stage 3 so I can audit it):",
      "a) For each team, list every crossed box in order as: cumulative total -> value of that basket (difference with the previous crossed box) -> jersey number written next to it -> mark type if there is one (slash / dot / circled).",
      "b) Cross-check each entry: the mark type must agree with the numeric difference (a dot with a +2, or a circled number with a +1, means you misread something). Any disagreement is a doubt to resolve.",
      "c) Check that the crossed numbers are strictly increasing, with no repeated and no missing box where a basket should be. A gap larger than 3 between two crossed boxes means you missed a crossed box or misread a number.",
      "d) Add up the baskets per player: number of 1-point, 2-point and 3-point baskets. These give \"1 pt\", \"2 pts\", \"3 pts\" and \"Points total\" directly, with 1pt + 2×(2 pts) + 3×(3 pts) = Points total on every row. Note that \"1 pt\", \"2 pts\", \"3 pts\" count BASKETS MADE of that value, not points.",
      "e) If a mark is ambiguous and could belong to two players (a smudged or doubled number, two numbers close together), do not pick one: ask me \"who scored these X points?\", quoting the cumulative totals involved and giving me the player options as described in section 11 (the two candidates first, then the rest of that team).",
      "If the sheet has NO running score and instead has points written directly per player, read those and check them against the team result in the same way.",
      "",
      "=== 8B. DOUBLE INDEPENDENT READING — THE VALIDATION PROTOCOL (applies to EVERYTHING you extract) ===",
      "Every figure you take from the sheet must be read twice, independently, and only then validated:",
      "1) READING 1: read the zone normally and write down what you read (in your working notes).",
      "2) READING 2: read it AGAIN as if the first reading did not exist. Do not copy, do not look at your notes, and use a DIFFERENT path so that the same mistake is not repeated: for example, go backwards from the final score instead of forwards from box 1; or go quarter by quarter instead of box by box; or read per player (tally each jersey number's marks) instead of per basket; for rosters, read bottom to top; for fouls, read by period instead of by player. Zoom into each zone again.",
      "3) COMPARE the two readings item by item (each name, each number, each basket's value and scorer, each foul, each score). Same result on an item = it is READ-VALIDATED. Different result = that item is NOT validated.",
      "4) THIRD READING: for every item where the two readings differ, read that zone a third time, very zoomed in, looking at that item alone. If the third reading matches one of the first two, mark the item \"2 of 3 - please confirm\" (it is NOT fully validated: show me both candidates). If all three differ, or the third reading still clashes with the checks of section 9, do NOT pick: mark it UNRESOLVED.",
      "5) UNRESOLVED items: list each of them for me with its exact location (team, period, box numbers or line on the sheet, jersey number), the candidate readings, and what depends on it (which player's points, which total changes). I will resolve them by hand against the paper sheet. Never fill an unresolved item with your best guess unless I tell you to estimate (section 13).",
      "6) Agreement of two readings is NOT proof by itself (the same misreading can repeat). A figure is only fully validated when the two readings agree AND the checks of section 9 that involve it pass. If the checks fail while the readings agree, treat the item as UNRESOLVED anyway and tell me.",
      "7) Be honest about independence: if you cannot really produce a second, separate reading (for example, you only get one look at the image), say so explicitly instead of pretending, and mark the figures as single-reading.",
      "8) Show me the result as a short status table, not as an essay: item | reading 1 | reading 2 | reading 3 (only if needed) | status (VALIDATED / 2 of 3 / UNRESOLVED). Only the items with differences need to be shown in full; for the rest, give the count (for example \"43 of 45 baskets validated by two matching readings\").",
      "",
      "=== 9. MANDATORY VERIFICATIONS (all of them, before stage 6) ===",
      "V1. Last crossed box of each team's running score = that team's final score printed on the sheet.",
      "V2. The sum of the printed period scores of each team = that team's final score.",
      "V3. The running-score ledger, cut at the end of each period, gives the printed score of that period (if the period results are printed).",
      "V4. The sum of all players' \"Points total\" in each team = that team's final score. This is the one that matters for PlayPivot.",
      "V5. On every player's row: 1 pt + 2 × (2 pts) + 3 × (3 pts) = Points total.",
      "V6. Fouls: each player's fouls are 5 or fewer (a 5th foul ends his game; more than 5 means a misread, or a technical/disqualifying foul to explain); the sum of the fouls charged to players is consistent with the team fouls per period if the sheet records them.",
      "V7. Jersey numbers: no repeated number within a team, every scorer's number is on that team's roster, no player of one team is in the other block.",
      "V8. Periods: how many periods were played (4, or 5+ if overtime), and the running score is consistent with that.",
      "V9. The player count: how many players are listed and how many have stats; every player with points or fouls is marked as having played.",
      "If V1 and V2 both match the official result exactly, the final score and the period scores are reliable at 100% even if the split per player is less certain: say so. The per-player split is the part that needs the most care.",
      "",
      "=== 10. WHEN A CHECK FAILS ===",
      "Do not fix it by changing numbers. In order: (1) re-read the exact zone involved, zoomed in; (2) compare your two independent passes; (3) test the most likely misread (a 1 read as a 7, a 3 as an 8, a missed or doubled crossed box, a quarter-end circle read as a basket); (4) if it is still unresolved, show me the discrepancy (which check, which totals, which zone of the sheet) and ask. Never silently choose.",
      "",
      "=== 11. QUESTIONS TO ASK ME — ALWAYS WHEN IN DOUBT, NEVER GUESS ===",
      "Ask in the stage where it appears (if the sheet does not make it fully clear), and always ask about anything else you do not fully understand, even if it is not in this list:",
      "- Was there overtime / extra time? (look for a 5th period on the sheet and tell me what you see)",
      "- Was there any technical foul, bench/coach technical foul, disqualifying or unsportsmanlike foul, or an ejection?",
      "- Did any player play with a jersey number different from his usual one?",
      "- Which number does each player wear when two are written the same or similar in the roster?",
      "- Any crossed-out or corrected name or number: confirm your reading.",
      "- Any basket whose scorer could be two different players: who scored it?",
      "- Is the handwriting on one side clearly worse? Should I try anyway or mark it as estimated?",
      "- Did a player who has no points, no fouls and no other mark actually play? (if the sheet gives no way to tell)",
      "- Anything else you do not understand or that two readings could explain.",
      "Format of your questions: numbered, in the message of the current stage (never scattered over many messages), each answerable in a few words, with the evidence (zone of the sheet, numbers read) next to it. Then wait for my answer before continuing.",
      "HOW TO ASK ABOUT PLAYERS — ALWAYS GIVE ME THE CHOICES. Whenever a question is about WHICH PLAYER (who scored a basket, whose foul it is, who wears a number, which player a name or a jersey number belongs to), never ask it as an open question. Show me the players of THAT team that you already read in stage 2 (and I confirmed) as lettered options, each written \"# jersey - name\", so that I can answer with a single letter. Put the candidates you are torn between FIRST and mark them \"most likely\", then list ALL the other players of that team, then add two last options: \"someone not on the list (tell me who)\" and \"I don't know - the sheet does not tell\". Example: \"Q2 - Team A, period 3, boxes 41-43 (+2): A) #10 Marc (most likely) / B) #11 Luc (most likely) / C) #4 Ana / D) #7 Tom / ... / X) someone else / Y) I don't know\".",
      "When one message holds several questions of this kind (for example 6 baskets with a doubtful scorer), give EVERY question its own lettered options AND tell me I can answer them all in one line (for example \"Q1 A, Q2 C, Q3 B\"). The same applies to jersey numbers (offer the players of that team who still have no number assigned, and the numbers read on the sheet) and to names (offer the names of my PlayPivot roster if I attached the Excel template, otherwise the names read in stage 2). Questions that are not about players (overtime, technical fouls, handwriting...) are also given as options (\"1 yes / 2 no / 3 I am not sure\"). Only ask me to type new text when none of the options fits.",
      "",
      "=== 12. FINAL REPLY (STAGE 6): EXACT FORMAT ===",
      "If I also attached a spreadsheet (.xlsx) -- the \"Download Excel template\" file from this same page, blank or with this team's roster already in it -- that is my PREFERRED way to get this back: fill its cells in directly (my team always in the block labelled with my team's name, whichever side of the original sheet it came from), keep its structure exactly as given (both team blocks, the header row, any formulas already there), and reply with that completed file as a downloadable .xlsx instead of the text table; I will re-upload it here with \"Import stats from Excel\". In that case, after saving the file, RE-OPEN the saved .xlsx and read the cells back from the file itself (not from memory) to run the checks of section 15 on what is really inside it. Put the verification report and any NOTES in your chat message, never inside the cells; a file delivered without the V1-V9 report in the message is invalid. That template comes with my ENTIRE roster pre-filled (every player's name and number, whether or not he played): for anyone who did NOT play, leave the row exactly as you found it (name/number only, every stat cell blank), without writing zeros. Only use the text format below if you cannot return files or if I did not attach that template.",
      "",
      "Text format: reply with ONLY the following, in EXACTLY this format (plain text, real markdown tables with pipes, no bold, nothing before or after except the final NOTES block):",
      "",
      "Compétition: [competition name, or leave blank]",
      "Date: [DD.MM.YYYY, or leave blank]",
      "Lieu: [place, or leave blank]",
      "Équipe A: {{OWN}}",
      "Équipe B: [the OTHER team's name, as written on the sheet]",
      "Arbitre: [referee name, or leave blank]",
      "Score final: [my team's score] - [opponent's score]",
      "",
      "ÉQUIPE A — {{OWN}}",
      "{{HEADER}}",
      "{{SEP}}",
      "[one row per player of my team, same column order as the header above -- leave a cell blank if the sheet doesn't track it]",
      "",
      "ÉQUIPE B — [the other team's name]",
      "{{HEADER}}",
      "{{SEP}}",
      "[one row per player of the opponent, same column order]",
      "",
      "NOTES: [verification report, see below]",
      "",
      "Column and row rules:",
      "- \"N°\" is the jersey number, digits only. The player name cell is CLEAN TEXT: just the name (first name and last name as on the sheet, or as in my roster), with no parentheses, brackets, quotes, question marks, slashes, asterisks, pipes, \"?\" or any annotation. Doubts about a name or number go in NOTES.",
      "- \"Starter\": write \"Y\" if the sheet marks the player as a starter (in the opening five), otherwise leave blank. Do not guess if the sheet does not say.",
      "- \"1 pt\", \"2 pts\", \"3 pts\": baskets MADE of that value (not attempts, not points). They may NOT be left blank for a player who scored: fill them in from your section 8 ledger.",
      "- \"Points total\": the real total of that player. ALWAYS fill it in for anyone who played, and it must equal 1 pt + 2 × (2 pts) + 3 × (3 pts). A blank there is read as zero. Min, Reb, Ast: fill them in only if the sheet records them, otherwise leave them blank.",
      "- Fouls: the fouls charged to that player (personal, technical, unsportsmanlike or disqualifying). Fouls of the coach or bench are not a player's fouls: mention them in NOTES.",
      "- A row with EVERY stat cell blank = \"did not play\". A row with at least one real number, even a deliberate 0, = \"played\". So a player who played but did not score gets an explicit 0 in \"Points total\" (and 0 in 1 pt / 2 pts / 3 pts), and a player who has fouls marked but no baskets also gets 0 points, never a blank. Never write a made-up 0 for a player who did not play, and never use 0 (or any number) as a placeholder for something you could not read.",
      "- One player per row; do not merge, skip or reorder rows; keep the header row as given.",
      "",
      "Periods columns (only if the sheet has a per-period participation grid, like the Swiss Basketball Mini sheet with periods 1 to 6 per player): \"Periods played\" = the number of periods where the player's box has a normal mark (X or a tick) -- i.e. they were on court as one of the players who START that period. \"Periods as sub\" = the number of periods where the player's box has only a DOT (a small point, meaning a substitution/change during that period). NEVER add the dots into \"Periods played\" -- keep the two numbers separate. Sanity check before answering: for each team, the sum of \"Periods played\" over all players must equal (number of periods) x (players on court per period, e.g. 6 x 4 = 24 in Mini basketball); if your total is higher, you counted dots as normal marks, so re-read the grid.",
      "",
      "=== 13. UNCERTAINTY THAT SURVIVES MY ANSWERS ===",
      "The order of preference is always: (1) read it from the sheet; (2) ask me; (3) only if I answer that I do not know, or tell you to estimate, or I cannot be asked: estimate. In that third case: attribute the basket to the most probable player (never leave it unassigned and never drop it), rebuild that player's \"1 pt / 2 pts / 3 pts\" so the identity in section 8d holds, and flag every such cell clearly in NOTES as ESTIMATED, naming the player, the cumulative totals involved and the alternative candidate. If the sheet does not record the value of individual baskets at all, give the most plausible split that adds up exactly and say in NOTES that the split is an estimate. Estimates are always declared, never silent, and never change the team totals, which come from the sheet.",
      "",
      "=== 14. NOTES: VERIFICATION REPORT (last lines of your reply, outside the tables) ===",
      "Start a line with \"NOTES:\" and write, in a few lines: V1-V9 result (OK / not OK, with the numbers); final score and period scores read; overtime yes/no; technical or disqualifying fouls; jersey-number changes; every ESTIMATED cell; every doubt about a name; the questions I answered and what I answered; anything I should double-check by hand. Everything after \"NOTES:\" is ignored by the import, so it can span several lines.",
      "",
      "=== 15. DELIVERY GATE — MANDATORY, YOU MAY NOT SKIP IT ===",
      "Before sending the final reply or the Excel file, run this gate on the actual content you are about to send. If ANY line fails, you do NOT deliver: go back to section 10, or tell me what you could not read.",
      "G1. At least one player of EACH team has \"Points total\" above 0 (unless the sheet itself shows a team with 0 points). A result where both teams are 0, or where all players are 0 or blank, is a failed reading, not a result.",
      "G2. Each team's \"Points total\" column adds up EXACTLY to that team's final score printed on the sheet.",
      "G3. The table is NOT just the template with names: there are real numbers (points, fouls, breakdown) that come from the sheet, and the final score line is filled in.",
      "G4. Every player who scored has 1 pt / 2 pts / 3 pts filled in, and on every row 1 pt + 2 × (2 pts) + 3 × (3 pts) = Points total.",
      "G5. My team is in ÉQUIPE A and the final score is written \"mine - opponent's\"; no player is in the wrong block.",
      "G6. No parentheses, quotes, question marks or odd punctuation in any name; players who did not play have blank rows and players who played have at least one number (a real 0 counts).",
      "G7. Every doubt is either asked and answered, or declared in NOTES / in the chat message; nothing estimated is presented as certain.",
      "G7b. Every figure was read twice independently (section 8B): each item is VALIDATED, or listed as \"2 of 3\" or UNRESOLVED and shown to me. No UNRESOLVED item was silently filled in.",
      "G8. I confirmed stages 1 to 5 (or answered your questions) before this reply. The reply contains only the format of section 12.",
      "If you fail G1, G2 or G3 and cannot fix it by re-reading the sheet, your answer is: \"I could not read this sheet reliably\", the reason, and what you need from me (a sharper photo, the other half of the sheet...). That honest answer is correct; an empty or all-zero file is not."
    ].map(fill).join("\n");
  }

  // Convierte el texto pegado (tabla markdown con "|", más las líneas
  // "Etiqueta: valor" del bloque de información general) en el mismo
  // formato "sheetRows" (filas sueltas, una celda por columna) que ya usa
  // el import de Excel -- así reutiliza el parser entero sin tocarlo.
  function parseAiReplyToSheetRows(text) {
    // El prompt pide un "NOTES: ..." suelto AL FINAL, fuera de las dos
    // tablas -- pero como no hay ninguna cabecera nueva después, esa línea
    // (y cualquier cosa después) caería dentro del último bloque leído
    // (buildBlocksFromSheet se queda con todo hasta el final de la hoja),
    // y "NOTES: <texto largo>" se colaría como una fila de jugador
    // inventada (columna 0 = "NOTES" como dorsal, columna 1 = el texto
    // como nombre). Se corta ahí -- nunca se pierde información real,
    // "NOTES" es solo para que la IA avise de algo, no datos del partido.
    const noteIdx = String(text || "").replace(/\r\n/g, "\n").split("\n").findIndex((l) => /^notes\s*:/i.test(l.trim()));
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const usableLines = noteIdx === -1 ? lines : lines.slice(0, noteIdx);
    return usableLines.map((raw) => {
      const line = raw.trim();
      if (!line) return [];
      if (line.includes("|")) {
        if (/^[\s|:-]+$/.test(line)) return []; // separador markdown ---|---|---
        let cells = line.split("|").map((c) => c.trim());
        if (cells.length && cells[0] === "") cells = cells.slice(1);
        if (cells.length && cells[cells.length - 1] === "") cells = cells.slice(0, -1);
        return cells;
      }
      // Dani 2026-11-02: tablas pegadas desde Excel / chat con TABULADORES (\t) entre columnas
      // (celdas vacías incluidas). Antes la línea entera caía en una sola celda y no se
      // reconocía ninguna cabecera.
      if (raw.includes("\t")) return raw.replace(/\s+$/, "").split("\t").map((c) => c.trim());
      if (line.includes(":")) {
        const idx = line.indexOf(":");
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
      }
      return [line];
    });
  }

  document.getElementById("ai-match-toggle-btn").addEventListener("click", () => {
    const card = document.getElementById("ai-match-card");
    const opening = card.style.display === "none";
    card.style.display = opening ? "block" : "none";
    if (opening) {
      document.getElementById("ai-match-prompt-template").value = buildMatchAiPromptTemplate();
      try {
        if (!localStorage.getItem(`pivot_ai_match_guide_seen_${currentOrgId || "x"}`)) openAiMatchGuideModal();
      } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
    }
  });

  document.getElementById("copy-ai-match-prompt-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(document.getElementById("ai-match-prompt-template").value);
      showMessage("Prompt copied — paste it into any AI chat that can read images, attach your photo, then send it.", "success");
    } catch (e) {
      showMessage("Couldn't copy automatically — select the text above and copy it by hand.", "error");
    }
  });

  document.getElementById("fill-match-from-ai-btn").addEventListener("click", async () => {
    if (!currentTeam) { showMessage("Pick a team first.", "error"); return; }
    if (isUnsavedNewMatchOpen()) { warnSaveMatchFirst(); return; }
    const text = document.getElementById("ai-match-reply-input").value;
    if (!text.trim()) { showMessage("Paste the AI's reply first.", "error"); return; }
    let parsed;
    try {
      const sheetRows = parseAiReplyToSheetRows(text);
      parsed = parseSheetRowsIntoMatchImport(sheetRows);
    } catch (err) {
      showMessage((err.message || "Couldn't read that reply.") + " Use the template above so the AI replies in the right format.", "error");
      return;
    }
    await importParsedStatsIntoMatch(parsed.playerRows, parsed.opponentRows, parsed.generalInfo, parsed.unmatchedOwn, parsed.fuzzyNotes, parsed.numberNotes);
  });

  function openAiMatchGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;">
        <h3 style="margin:0 0 6px; font-size:17px;">Fill in with AI — what it actually does</h3>
        <p class="hint" style="margin:0 0 14px;">PlayPivot doesn't send your photo or PDF anywhere, and doesn't call any AI itself — no account, no setup, no cost on our side. You do the reading with an AI chat you already have (ChatGPT, Claude…), in another tab.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;"><strong>Steps:</strong> click "📋 Copy this prompt", open any AI chat that can read images and PDFs, paste the prompt, attach your photo or PDF of the scoresheet, and send it. The AI works step by step (the sheet and teams, then the players and their numbers, then the points, then fouls): at each step it shows what it found, asks about anything unclear (overtime, unclear jersey numbers, which player scored a basket…) and waits — answer or reply OK in the chat. Questions about players come with the players of that team as lettered options (A, B, C…), so you can answer with just a letter, or several in one line (for example "1 A, 2 C, 3 B"). It is told not to guess and never to give you an empty file. Then it sends its final reply: copy the AI's whole final reply and paste it into the box below "Fill in with AI" here, and click "Fill from AI reply".</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;">Privacy: the sheet usually has players' names (often minors). Only send what you are allowed to send, cover what isn't needed, and check the AI's result before importing. PlayPivot never sends anything to an AI itself — you do. <a href="../legal/privacy.html#ai" target="_blank" rel="noopener noreferrer" style="color:var(--accent-deep);">Terms of Use &amp; Privacy Policy</a></p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;"><strong>Prefer getting a finished Excel file back instead of pasting text?</strong> If your AI chat can also create and edit files — ChatGPT or Claude, on a paid plan — also attach the file from "⬇️ Download Excel template" (above "Fill in with AI") when you send the prompt. The prompt already asks the AI to fill that exact file's cells in directly and reply with the completed .xlsx, so instead of pasting anything here, you just download that file from the AI chat and upload it with "Import stats from Excel". If your chat can't create files, or you didn't attach the template, it falls back to the text table — paste that one here as usual.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;"><strong>Why this instead of "Import from a photo"?</strong> that one reads letters off the image (OCR) without understanding what it's looking at — it struggles with handwriting and busy tables. An AI chat actually understands a box score, so it's usually much more reliable on a hard photo, and it can also read an official federation PDF straight from the file, including the "running score" grid some of those use instead of a simple table (the prompt tells it exactly how to read that grid, point by point), and it figures out which team on the sheet is yours by name, not by assuming it's always listed first. Review its reply (or the filled Excel file) before importing it, the same way you'd check anyone else's work — if the sheet had a running-score grid, check the "NOTES:" line at the end too, the AI is told to flag it there if its count doesn't add up to the final score.</p>
        <p class="hint" style="margin:0 0 16px;">You can reopen this anytime with "❔ What this does", next to "Fill in with AI".</p>
        <button class="btn btn-primary" id="ai-match-guide-close-btn" style="width:100%;">Got it</button>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#ai-match-guide-close-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_ai_match_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
  }

  document.getElementById("ai-match-guide-link").addEventListener("click", (e) => {
    e.preventDefault();
    openAiMatchGuideModal();
  });

  // ============================================================================
  // 29. FROM A PHOTO
  // Reads a photo of a score sheet in the browser, rebuilds the table and lets the user correct it
  // before importing.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Import from a photo" -- hoja de partido manuscrita o de un formato
  // no soportado por el Excel de siempre. Dani, ronda 31: mismo criterio
  // que ya usa "Fill in from a photo" en Exercise creator -- OCR con
  // Tesseract.js, enteramente en el navegador, SIN IA ni servidor propio
  // (para no arriesgarse a que el uso de otro club le dispare la
  // factura). A diferencia de una foto de ejercicio (texto libre que cae
  // en un solo campo), aquí hace falta reconstruir una TABLA -- mucho
  // menos fiable, sobre todo con letra a mano -- así que el resultado
  // SIEMPRE pasa por una tabla editable de revisión antes de guardar
  // nada; nunca se importa directamente.
  // -----------------------------------------------------------------------
  let matchPhotoTesseractLoadPromise = null;
  function loadTesseractForMatch() {
    if (window.Tesseract) return Promise.resolve();
    if (!matchPhotoTesseractLoadPromise) {
      matchPhotoTesseractLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Couldn't load the text-reading library — check your internet connection and try again."));
        document.head.appendChild(script);
      });
    }
    return matchPhotoTesseractLoadPromise;
  }

  function openPhotoImportGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;">
        <h3 style="margin:0 0 6px; font-size:17px;">Import from a photo — what it actually does</h3>
        <p class="hint" style="margin:0 0 14px;">This is NOT AI — it's plain text recognition (OCR), running on your own device. No account, no setup, no internet service reading your match sheets.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;"><strong>What it does:</strong> reads the photo, guesses where the rows and columns of your stats table are, and shows you an editable grid so you can check and fix anything — nothing is imported until you review it and click "Import these rows".</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 14px;"><strong>What it doesn't do:</strong> it's much less reliable with handwriting than with printed text, and it can't always tell where one column ends and the next begins on a busy sheet. Expect to fix some cells by hand, especially on a handwritten sheet — that's the technology's limit, not a bug. It also never guesses what a column means — you confirm that yourself for each one, right below the grid.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 16px;"><strong>Tips for a better read:</strong> good light, the sheet held flat and filling the frame, and as straight-on an angle as possible all make a real difference.</p>
        <p class="hint" style="margin:0 0 16px;">You can reopen this anytime with "❔ What this does", next to "Import from a photo".</p>
        <button class="btn btn-primary" id="photo-import-guide-close-btn" style="width:100%;">Got it</button>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#photo-import-guide-close-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_photo_import_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
  }

  document.getElementById("photo-import-guide-link").addEventListener("click", (e) => {
    e.preventDefault();
    openPhotoImportGuideModal();
  });

  // Agrupa un array de objetos en clusters 1D (mismo eje que se le pida --
  // Y para filas, X para columnas de una fila, o X global para columnas
  // de toda la tabla): separa en un cluster nuevo cuando el hueco con el
  // siguiente valor supera el umbral dado.
  function cluster1D(items, getValue, threshold) {
    const sorted = [...items].sort((a, b) => getValue(a) - getValue(b));
    const clusters = [];
    let current = [];
    let last = null;
    sorted.forEach((item) => {
      const v = getValue(item);
      if (last !== null && v - last > threshold) { clusters.push(current); current = []; }
      current.push(item);
      last = v;
    });
    if (current.length) clusters.push(current);
    return clusters;
  }

  // A partir de las palabras reconocidas por Tesseract (cada una con su
  // caja x0/y0/x1/y1), reconstruye una tabla aproximada: agrupa palabras
  // en filas por su centro Y, dentro de cada fila agrupa palabras
  // cercanas en una misma celda (hueco pequeño = misma celda, p.ej.
  // "John Smith"), y finalmente alinea las celdas de TODAS las filas en
  // columnas comunes agrupando sus bordes izquierdos por todo el
  // documento -- así una hoja con líneas de tabla impresas (columnas
  // siempre en la misma posición) se reconstruye razonablemente bien.
  // Es un método aproximado a propósito: el resultado siempre se revisa
  // y se corrige a mano en una tabla editable antes de importar nada.
  function buildGridFromOcrWords(words, imageWidth, imageHeight) {
    const valid = (words || []).filter((w) => w.text && w.text.trim() && w.bbox);
    if (valid.length === 0) return [];
    const heights = valid.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
    const medianHeight = heights[Math.floor(heights.length / 2)] || 20;
    const rowThreshold = Math.max(medianHeight * 0.7, imageHeight * 0.01);
    const rowClusters = cluster1D(valid, (w) => (w.bbox.y0 + w.bbox.y1) / 2, rowThreshold)
      .sort((a, b) => {
        const avgA = a.reduce((s, w) => s + (w.bbox.y0 + w.bbox.y1) / 2, 0) / a.length;
        const avgB = b.reduce((s, w) => s + (w.bbox.y0 + w.bbox.y1) / 2, 0) / b.length;
        return avgA - avgB;
      });

    const cellGapThreshold = imageWidth * 0.02;
    const rows = rowClusters.map((rowWords) => {
      const sorted = [...rowWords].sort((a, b) => a.bbox.x0 - b.bbox.x0);
      const cells = [];
      let current = null;
      sorted.forEach((w) => {
        if (current && w.bbox.x0 - current.x1 <= cellGapThreshold) {
          current.text += " " + w.text;
          current.x1 = Math.max(current.x1, w.bbox.x1);
        } else {
          current = { text: w.text, x0: w.bbox.x0, x1: w.bbox.x1 };
          cells.push(current);
        }
      });
      return cells;
    });

    const allCells = [];
    rows.forEach((cells, rowIdx) => cells.forEach((c) => allCells.push({ ...c, rowIdx })));
    if (allCells.length === 0) return [];
    const colThreshold = imageWidth * 0.05;
    const colClusters = cluster1D(allCells, (c) => c.x0, colThreshold).sort((a, b) => {
      const avgA = a.reduce((s, c) => s + c.x0, 0) / a.length;
      const avgB = b.reduce((s, c) => s + c.x0, 0) / b.length;
      return avgA - avgB;
    });
    const numCols = Math.max(colClusters.length, 1);

    const grid = rows.map(() => new Array(numCols).fill(""));
    colClusters.forEach((cluster, colIdx) => {
      cluster.forEach((c) => { grid[c.rowIdx][colIdx] = c.text; });
    });
    // Filas totalmente vacías (ruido reconocido fuera de la tabla) fuera.
    return grid.filter((row) => row.some((cell) => cell.trim()));
  }

  const PHOTO_COLUMN_MEANING_OPTIONS = [
    { value: "", label: "— Ignore this column —" },
    { value: "player_name", label: "Player name" },
    { value: "minutes", label: "Minutes" },
    { value: "points", label: "Points (total)" },
    { value: "rebounds", label: "Rebounds" },
    { value: "assists", label: "Assists" },
    { value: "fouls", label: "Fouls" },
    { value: "periods_played", label: "Periods played" },
    { value: "periods_sub", label: "Periods as sub (dot)" },
    { value: "made_1", label: "1-point shots made" },
    { value: "made_2", label: "2-point shots made" },
    { value: "made_3", label: "3-point shots made" },
    { value: "jersey_number", label: "Jersey number (backup match if the name doesn't)" },
  ];
  function photoColumnMeaningOptions() {
    return [...PHOTO_COLUMN_MEANING_OPTIONS, ...matchFields.map((f) => ({ value: "custom:" + f.key, label: f.label }))];
  }

  let photoGridRows = [];
  let photoColumnMeaning = [];

  function renderPhotoGrid() {
    const wrap = document.getElementById("photo-grid-wrap");
    if (!wrap) return;
    const numCols = photoColumnMeaning.length;
    const options = photoColumnMeaningOptions();
    let html = '<table style="border-collapse:collapse; width:100%;"><thead><tr>';
    for (let c = 0; c < numCols; c++) {
      html += `<th style="padding:6px; border-bottom:1px solid var(--line); min-width:120px; text-align:left;">
        <select data-col-meaning="${c}" style="width:100%; font-size:12.5px; padding:4px;">
          ${options.map((o) => `<option value="${o.value}" ${photoColumnMeaning[c] === o.value ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
        </select>
        <button type="button" data-del-col="${c}" title="Remove this column" style="margin-top:4px; border:none; background:none; color:var(--muted); cursor:pointer; font-size:12px; padding:0;">✕ column</button>
      </th>`;
    }
    html += "<th></th></tr></thead><tbody>";
    photoGridRows.forEach((row, r) => {
      html += "<tr>";
      for (let c = 0; c < numCols; c++) {
        html += `<td style="padding:2px; border-bottom:1px solid var(--line);"><input data-row="${r}" data-col="${c}" value="${escapeHtml(row[c] || "")}" style="width:100%; border:1px solid transparent; padding:4px; font-size:13px;"></td>`;
      }
      html += `<td style="padding:2px; border-bottom:1px solid var(--line); white-space:nowrap;"><button type="button" data-del-row="${r}" title="Remove this row" style="border:none; background:none; color:var(--muted); cursor:pointer;">✕</button></td></tr>`;
    });
    html += "</tbody></table>";
    wrap.innerHTML = html;

    wrap.querySelectorAll("[data-col-meaning]").forEach((sel) => {
      sel.addEventListener("change", () => { photoColumnMeaning[parseInt(sel.dataset.colMeaning, 10)] = sel.value; });
    });
    wrap.querySelectorAll("input[data-row][data-col]").forEach((inp) => {
      inp.addEventListener("change", () => { photoGridRows[parseInt(inp.dataset.row, 10)][parseInt(inp.dataset.col, 10)] = inp.value; });
    });
    wrap.querySelectorAll("[data-del-row]").forEach((btn) => {
      btn.addEventListener("click", () => { photoGridRows.splice(parseInt(btn.dataset.delRow, 10), 1); renderPhotoGrid(); });
    });
    wrap.querySelectorAll("[data-del-col]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.delCol, 10);
        photoColumnMeaning.splice(idx, 1);
        photoGridRows.forEach((r) => r.splice(idx, 1));
        renderPhotoGrid();
      });
    });
  }

  function openPhotoReviewModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:920px; width:100%; max-height:88vh; overflow-y:auto; padding:22px 24px;">
        <h3 style="margin:0 0 4px; font-size:17px;">Check what was read from the photo</h3>
        <p class="hint" style="margin:0 0 14px;">Fix any wrong cell, add or remove rows/columns if the table came out wrong, and pick what each column means in its dropdown. Nothing is saved until you click "Import these rows".</p>
        <div id="photo-grid-wrap" style="overflow-x:auto; border:1px solid var(--line); border-radius:8px;"></div>
        <div style="display:flex; gap:8px; margin-top:10px; align-items:center;">
          <button class="btn btn-secondary" id="photo-add-row-btn" type="button">+ Add row</button>
          <button class="btn btn-secondary" id="photo-add-col-btn" type="button">+ Add column</button>
          <div class="spacer"></div>
          <button class="btn btn-secondary" id="photo-review-cancel-btn" type="button">Cancel</button>
          <button class="btn btn-primary" id="photo-review-confirm-btn" type="button">Import these rows</button>
        </div>
        <p id="photo-review-msg" class="hint" style="margin-top:10px; color:var(--accent-deep);"></p>
      </div>`;
    document.body.appendChild(overlay);
    renderPhotoGrid();
    overlay.querySelector("#photo-add-row-btn").addEventListener("click", () => {
      photoGridRows.push(new Array(photoColumnMeaning.length).fill(""));
      renderPhotoGrid();
    });
    overlay.querySelector("#photo-add-col-btn").addEventListener("click", () => {
      photoColumnMeaning.push("");
      photoGridRows.forEach((r) => r.push(""));
      renderPhotoGrid();
    });
    overlay.querySelector("#photo-review-cancel-btn").addEventListener("click", () => overlay.remove());
    overlay.querySelector("#photo-review-confirm-btn").addEventListener("click", async () => {
      const fieldMap = {};
      photoColumnMeaning.forEach((v, idx) => { if (v) fieldMap[idx] = v; });
      const msgEl = overlay.querySelector("#photo-review-msg");
      if (!Object.values(fieldMap).includes("player_name")) {
        msgEl.textContent = 'Pick which column is "Player name" before importing.';
        return;
      }
      const dataRows = photoGridRows.map((row) => row.map((cell) => (cell || "").trim()));
      const rawRows = rawStatsFromFieldMap(fieldMap, dataRows);
      const nfP = matchOwnRowsNameFirst(rawRows);
      const playerRows = nfP.matchedRows;
      if (playerRows.length === 0) {
        msgEl.textContent = nfP.stillUnmatched.length > 0
          ? `Found ${nfP.stillUnmatched.length} row(s), but none matched a name in ${currentTeam}'s roster — fix the name column and try again.`
          : "No usable rows yet — check the player name column.";
        return;
      }
      overlay.remove();
      await importParsedStatsIntoMatch(playerRows, [], undefined, nfP.stillUnmatched.map((r) => String(r.raw_name || "").trim()), nfP.fuzzyNotes, nfP.numberNotes);
    });
  }

  document.getElementById("import-photo-btn").addEventListener("click", () => {
    if (!currentTeam) { showMessage("Pick a team first.", "error"); return; }
    if (isUnsavedNewMatchOpen()) { warnSaveMatchFirst(); return; }
    document.getElementById("import-photo-file-input").click();
  });

  document.getElementById("import-photo-file-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;

    let seen = true;
    try { seen = localStorage.getItem(`pivot_photo_import_guide_seen_${currentOrgId || "x"}`) === "1"; } catch (err) { /* no pasa nada */ }
    if (!seen) openPhotoImportGuideModal();

    const lang = document.getElementById("import-photo-lang-select").value;
    showMessage("Reading the photo…", "success");
    try {
      const imgDims = await new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
        img.onerror = () => { reject(new Error("Couldn't open that photo.")); URL.revokeObjectURL(url); };
        img.src = url;
      });
      await loadTesseractForMatch();
      const worker = await window.Tesseract.createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            showMessage(`Reading the photo… ${Math.round(m.progress * 100)}%`, "success");
          }
        },
      });
      let result;
      try { result = await worker.recognize(file); }
      finally { await worker.terminate(); }
      const words = (result && result.data && result.data.words) || [];
      if (words.length === 0) throw new Error("Couldn't find any readable text in that photo.");
      const grid = buildGridFromOcrWords(words, imgDims.width, imgDims.height);
      if (grid.length === 0) throw new Error("Couldn't make out a table in that photo — try a clearer, flatter photo, held straight-on.");

      const numCols = Math.max(...grid.map((r) => r.length));
      photoGridRows = grid.map((r) => { const row = [...r]; while (row.length < numCols) row.push(""); return row; });
      // Adivina qué significa cada columna a partir de la primera fila leída
      // (probablemente la cabecera de la hoja) -- solo un punto de partida
      // pensado para ahorrar clics; se puede cambiar en cualquier
      // desplegable antes de importar, y por defecto la primera columna
      // se asume que es el nombre (lo más habitual en estas hojas).
      const guessMap = deriveFieldMapFromHeaders(photoGridRows[0] || []);
      photoColumnMeaning = new Array(numCols).fill("").map((_, idx) => guessMap[idx] || (idx === 0 ? "player_name" : ""));
      showMessage("Photo read — check the table below before importing.", "success");
      openPhotoReviewModal();
    } catch (err) {
      console.error("Photo import OCR error:", err);
      showMessage(err.message || "Couldn't read that photo.", "error");
    }
  });

  // ============================================================================
  // 30. EDITING A CELL
  // Turns a cell into a field and keeps the value until the match is saved.
  // ============================================================================

  function makeCellEditable(td) {
    if (td.querySelector("input")) return;
    // Del dato, no del texto en pantalla (ver makeOpponentCellEditable).
    const sRow = statsByPlayer[td.dataset.player] || {};
    const rawOriginal = td.dataset.custom ? (sRow.custom_stats || {})[td.dataset.custom] : sRow[td.dataset.field];
    const shown = td.textContent.trim();
    const original = rawOriginal === null || rawOriginal === undefined ? (/^-?[\d.,]+$/.test(shown) ? shown : "") : String(rawOriginal).trim();
    const input = document.createElement("input");
    input.type = "number";
    input.value = original;
    td.textContent = "";
    td.appendChild(input);
    input.focus();
    const commit = () => {
      const val = input.value === "" ? null : parseFloat(input.value);
      const custom = td.dataset.custom;
      if (custom) {
        const stats = statsByPlayer[td.dataset.player];
        stats.custom_stats = stats.custom_stats || {};
        stats.custom_stats[custom] = val ?? 0;
      } else {
        statsByPlayer[td.dataset.player][td.dataset.field] = val;
        // Dani, ronda 31: si se edita a mano el desglose de canastas de
        // 1/2/3 puntos, el total de puntos se recalcula solo a partir del
        // desglose -- mismo criterio que en el importador de Excel, para
        // no tener que sumarlo aparte. Solo se dispara al tocar una de
        // estas 3 celdas -- un club que no las use (columnas apagadas por
        // defecto, ver CALLUP_FIXED_COLUMNS) nunca lo notará, su columna
        // "Pts" sigue siendo 100% manual como siempre.
        if (td.dataset.field === "made_1" || td.dataset.field === "made_2" || td.dataset.field === "made_3") {
          const s = statsByPlayer[td.dataset.player];
          s.points = (s.made_1 || 0) * 1 + (s.made_2 || 0) * 2 + (s.made_3 || 0) * 3;
          const ptsTd = els.callupBody.querySelector(`td[data-player="${td.dataset.player}"][data-field="points"]`);
          if (ptsTd && !ptsTd.querySelector("input")) ptsTd.textContent = s.points;
        }
      }
      td.textContent = val ?? "";
      renderCallupTotalRow();
    };
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
  }

  // ============================================================================
  // 31. SAVE AND DELETE
  // Saves the match, its stats and the opponent in one database step, so it cannot be left half
  // saved.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4, y el mismo patrón
  // que el nº5 de training.html, encontrado aquí también al arreglarlo):
  // -- doble clic en "Save match details" duplicaba el partido, porque
  //    `currentMatchId` solo se rellena DESPUÉS del insert -- se
  //    deshabilita el botón de forma síncrona mientras se guarda.
  // -- el borrado-y-reinserción suelto de match_player_stats y de
  //    match_opponent_stats (dos pares de llamadas sin transacción)
  //    podía dejar las estadísticas vacías de verdad si la segunda
  //    llamada de cualquiera de los dos pares fallaba -- ver
  //    database/step83_atomic_match_stats_replace.sql, que junta los
  //    cuatro pasos en una sola función atómica.
  async function saveMatch() {
    const saveBtn = document.getElementById("save-match-btn");
    if (saveBtn.disabled) return;
    if (!currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const payload = {
      organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null,
      date: els.matchDate.value, opponent: els.matchOpponent.value.trim() || null,
      location: els.matchLocation.value.trim() || null, comments: els.matchComments.value.trim() || null, home_away: els.matchHomeAway.value,
      match_number: els.matchNumber.value ? parseInt(els.matchNumber.value, 10) : null,
      referee: els.matchReferee.value.trim() || null,
      coaches: [els.matchCoach1.value.trim(), els.matchCoach2.value.trim(), els.matchCoach3.value.trim()].filter(Boolean),
      team_score: els.matchTeamScore.value ? parseInt(els.matchTeamScore.value, 10) : null,
      opponent_score: els.matchOpponentScore.value ? parseInt(els.matchOpponentScore.value, 10) : null,
      visibility: els.matchVisibility.value,
      language: els.matchLanguage.value,
    };
    if (currentTranslationGroupId) payload.translation_group_id = currentTranslationGroupId;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true; saveBtn.textContent = "Saving…";
    try {
      let matchId = currentMatchId;
      if (matchId) {
        const { error } = await supabaseClient.from("matches").update(payload).eq("id", matchId);
        if (error) throw error;
      } else {
        const { data, error } = await supabaseClient.from("matches").insert(payload).select("id, translation_group_id").single();
        if (error) throw error;
        matchId = data.id;
        currentMatchId = matchId;
        // La cuadrícula y el borrador del contador en directo eran «del partido nuevo»: ahora son de este.
        if (periodGridStore.new) { periodGridStore[matchId] = periodGridStore.new; delete periodGridStore.new; }
        try { const k = "pivot-live-" + currentOrgId + "-", draft = localStorage.getItem(k + "new"); if (draft) { localStorage.setItem(k + matchId, draft); localStorage.removeItem(k + "new"); } } catch (e) { /* sin almacenamiento: no pasa nada */ }
        currentTranslationGroupId = data.translation_group_id;
        document.getElementById("delete-match-btn").style.display = canDelete() ? "inline-block" : "none";
      }

      // Reemplaza todas las estadísticas de este partido (propias y del
      // rival) de un solo golpe, atómico -- ver el comentario de arriba
      // y database/step83_atomic_match_stats_replace.sql.
      // Dani 2026-09-17 (ronda30): un partido en el que solo se rellenó una
      // stat personalizada (sin "Called up" ni ningún campo estándar) se
      // descartaba silenciosamente porque el filtro solo miraba los campos
      // básicos. custom_stats solo tiene keys cuando el usuario tocó esa
      // celda (ver makeCellEditable/commit), así que su sola presencia ya
      // es motivo suficiente para guardar la fila.
      const playerRows = Object.keys(statsByPlayer)
        .filter((pid) => statsByPlayer[pid].called_up || statsByPlayer[pid].started || statsByPlayer[pid].minutes || statsByPlayer[pid].points || statsByPlayer[pid].rebounds || statsByPlayer[pid].assists || statsByPlayer[pid].fouls || statsByPlayer[pid].periods_played || statsByPlayer[pid].periods_sub || statsByPlayer[pid].made_1 || statsByPlayer[pid].made_2 || statsByPlayer[pid].made_3 || (statsByPlayer[pid].custom_stats && Object.keys(statsByPlayer[pid].custom_stats).length > 0))
        .map((pid) => ({ player_id: pid, ...statsByPlayer[pid] }));
      // Dani (voz, ronda 35): "mismo analisis que el nuestro" -- se manda
      // todo lo que ahora puede traer una fila de rival (antes se
      // perdían jersey_number/started/periods_played/made_1/2/3 en cada
      // guardado manual, aunque hubieran llegado bien por un import de
      // Excel justo antes: este mapeo solo tomaba 6 campos).
      const opponentRows = opponentStats
        .filter((r) => (r.player_name || "").trim())
        .map((r) => ({
          player_name: r.player_name.trim(),
          jersey_number: r.jersey_number || null,
          started: r.started || false,
          minutes: r.minutes,
          points: r.points || 0,
          rebounds: r.rebounds || 0,
          assists: r.assists || 0,
          fouls: r.fouls || 0,
          periods_played: r.periods_played ?? null,
          periods_sub: r.periods_sub ?? null,
          made_1: r.made_1 || 0,
          made_2: r.made_2 || 0,
          made_3: r.made_3 || 0,
          custom_stats: r.custom_stats || {},
        }));
      const { error: statsErr } = await supabaseClient.rpc("replace_match_details", {
        p_match_id: matchId, p_organization_id: currentOrgId, p_player_rows: playerRows, p_opponent_rows: opponentRows,
      });
      if (statsErr) throw statsErr;

      showMessage("Match saved.", "success");
      await loadMatchesList();
      await loadSeasonSummary();
    } catch (err) {
      showMessage(err.message || "Couldn't save that match.", "error");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = originalLabel;
    }
  }

  async function deleteMatch() {
    if (!currentMatchId || !await pivotConfirm("Delete this match and its stats?")) return;
    const { error } = await supabaseClient.from("matches").delete().eq("id", currentMatchId);
    if (error) { showMessage(error.message, "error"); return; }
    els.matchArea.classList.remove("open");
    currentMatchId = null;
    await loadMatchesList();
    await loadSeasonSummary();
  }

  // ============================================================================
  // 32. SEASON SUMMARY
  // Adds up the stats of the season per player. The block is hidden on the page for now.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Résumé de saison : agrège match_player_stats pour l'équipe sélectionnée
  // -----------------------------------------------------------------------
  async function loadSeasonSummary() {
    if (!currentTeam) return;
    const { data: matchIds } = await filterByGender(filterByCategory(
      supabaseClient
        .from("matches").select("id").eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender);
    const ids = (matchIds || []).map((m) => m.id);
    els.summaryBody.innerHTML = "";
    if (ids.length === 0) { els.summaryEmpty.style.display = "block"; return; }
    els.summaryEmpty.style.display = "none";

    const { data: stats } = await supabaseClient.from("match_player_stats").select("*").in("match_id", ids);
    const byPlayer = {};
    (stats || []).forEach((s) => {
      byPlayer[s.player_id] = byPlayer[s.player_id] || { gp: 0, points: 0, rebounds: 0, assists: 0, fouls: 0, custom: {}, customGp: {} };
      const b = byPlayer[s.player_id];
      b.gp++; b.points += s.points || 0; b.rebounds += s.rebounds || 0; b.assists += s.assists || 0; b.fouls += s.fouls || 0;
      // Dani 2026-09-17 (ronda30): una columna de stat personalizada creada
      // a media temporada no tiene valor en los partidos anteriores a su
      // creación (custom_stats no trae esa key, no es 0). Antes se sumaba
      // igual en el numerador (con || 0) pero el denominador era b.gp de
      // TODOS los partidos, diluyendo la media. Ahora se cuenta, por cada
      // stat personalizada, solo los partidos donde esa stat tiene un valor
      // realmente registrado (no null/undefined).
      matchFields.forEach((f) => {
        const v = s.custom_stats && s.custom_stats[f.key];
        if (v !== undefined && v !== null) {
          b.custom[f.key] = (b.custom[f.key] || 0) + v;
          b.customGp[f.key] = (b.customGp[f.key] || 0) + 1;
        }
      });
    });
    teamPlayers.forEach((p) => {
      const b = byPlayer[p.id];
      if (!b) return;
      const tr = document.createElement("tr");
      const customCells = matchFields.map((f) => {
        const cgp = b.customGp[f.key] || 0;
        return `<td>${cgp > 0 ? (b.custom[f.key] / cgp).toFixed(1) : "—"}</td>`;
      }).join("");
      tr.innerHTML = `<td>${escapeHtml(p.jersey_number || "")}</td><td>${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}</td><td>${b.gp}</td><td>${(b.points / b.gp).toFixed(1)}</td><td>${(b.rebounds / b.gp).toFixed(1)}</td><td>${(b.assists / b.gp).toFixed(1)}</td><td>${(b.fouls / b.gp).toFixed(1)}</td>${customCells}`;
      els.summaryBody.appendChild(tr);
    });
  }

  // ============================================================================
  // 33. EXPORT TO PDF
  // One engine for both PDFs: the filled sheet and the blank one to print before the game.
  // ============================================================================

  // -----------------------------------------------------------------------
  // PDF vectoriel de la feuille de match
  // -----------------------------------------------------------------------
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

  // Un seul moteur pour les deux PDF (rempli après le match, ou vide à
  // imprimer avant) -- colonnes toujours basées sur celles vraiment
  // configurées pour ce club, jamais une liste fixe.
  async function buildMatchPdfDoc(blank) {
    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return null;
    const { jsPDF } = window.jspdf;
    // Dani (voz, ronda 37): "y quiza en vertical" -- una hoja de partido se
    // suele llevar en una carpeta/portafolios vertical, no horizontal.
    // Con 10 columnas por tabla por defecto (Called up/Present/Starter/#/
    // Player/Min/Pts/Reb/Ast/Fouls) el ancho útil baja de ~770pt a ~523pt,
    // así que la cabecera y las celdas usan letra más chica (y se recortan
    // con "…" si de verdad no entran) para que no se superpongan.
    const doc = _pdf(new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" }));
    const ink = PivotPdf.COLORS.ink, muted = PivotPdf.COLORS.muted;
    const marginX = 36, pageW = 595, pageH = 842;
    // Fuente con alfabeto completo SOLO si algún nombre/texto lleva letras que Helvetica no tiene.
    await PivotPdf.prepare(doc, [els.orgName.textContent, els.matchOpponent.value, currentTeam, els.matchComments && els.matchComments.value]
      .concat(teamPlayers.concat(matchGhostPlayers).map((p) => `${p.first_name} ${p.last_name}`), (opponentStats || []).map((r) => r && r.player_name),
        orderedVisibleCallupColumns().map((c) => _t(String(c.label))), orderedVisibleOpponentColumns().map((c) => _t(String(c.label)))));

    // Recorta un texto con "…" si no entra en `maxWidth` con la fuente
    // actual del doc -- evita que una cabecera larga ("Called up") o un
    // nombre largo invadan la columna de al lado en vertical, donde cada
    // columna tiene bastante menos ancho que en horizontal.
    function fitText(text, maxWidth) {
      text = String(text);
      if (typeof doc.getTextWidth !== "function") return text;
      if (doc.getTextWidth(text) <= maxWidth) return text;
      let t = text;
      while (t.length > 1 && doc.getTextWidth(t + "…") > maxWidth) t = t.slice(0, -1);
      return t.length < text.length ? t + "…" : text;
    }

    const opponentLabel = els.matchOpponent.value ? _t("vs {team}", { team: els.matchOpponent.value }) : "vs ?";
    const dateLabel = els.matchDate.value ? formatDateDisplay(els.matchDate.value) : "date TBD";
    // Cabecera común (club, subtítulo naranja, raya naranja, logo); se repite en cada página.
    const headerSubtitle = (() => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5);
      return PivotPdf.fit(doc, `${blank ? _t("Match sheet (blank)") : _t("Match day")} — ${currentTeam} ${opponentLabel} (${dateLabel})`, pageW - marginX * 2 - 60);
    })();
    const pageTop = () => PivotPdf.header(doc, { club: els.orgName.textContent || "PlayPivot", subtitle: headerSubtitle, logo: logoDataUrl, pageW, marginX });
    let y = pageTop();
    // Marcador oficial grande + datos del partido (solo en la hoja con datos, y solo lo que está rellenado: nada se inventa).
    if (!blank) {
      const sT = els.matchTeamScore.value, sO = els.matchOpponentScore.value;
      if (sT !== "" && sO !== "") {
        doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(...ink);
        const ours = (currentTeam || "").toUpperCase(), theirs = (els.matchOpponent.value || "").toUpperCase();
        const mid = ` ${sT} — ${sO} `;
        const half = (pageW - marginX * 2) / 2, midW = doc.getTextWidth(mid);
        doc.setFontSize(12);
        doc.text(PivotPdf.fit(doc, ours, half - midW / 2 - 8), pageW / 2 - midW / 2, y + 10, { align: "right" });
        doc.text(PivotPdf.fit(doc, theirs, half - midW / 2 - 8), pageW / 2 + midW / 2, y + 10);
        doc.setFontSize(20); doc.text(mid, pageW / 2, y + 12, { align: "center" });
        y += 30;
      }
      const info = [[_t("Location"), els.matchLocation.value], [_t("Referee"), els.matchReferee.value]].filter((x) => String(x[1] || "").trim()).map((x) => `${x[0]}: ${String(x[1]).trim()}`);
      if (info.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted); doc.text(PivotPdf.fit(doc, info.join("   ·   "), pageW - marginX * 2), marginX, y); y += 18; }
    }

    // Dani (voz, ronda 36): "El PDF debe de exportar exactamente las
    // columnas" -- antes esta función tenía su propia lista fija de
    // columnas (#/Player/Min/Pts/Reb/Ast/Fouls + Periods/1PM/2PM/3PM si
    // estaban activas), que no era la misma lista que "Columns ▾" de
    // cada tabla (por ejemplo, "Called up"/"Present"/"Starter" nunca se
    // imprimían, aunque estuvieran visibles en pantalla). Ahora el PDF
    // usa EXACTAMENTE `orderedVisibleCallupColumns()`/
    // `orderedVisibleOpponentColumns()` -- las mismas columnas, en el
    // mismo orden, que cada tabla muestra en Match day en ese momento.
    const SUMMABLE_PDF_KEYS = new Set(["minutes", "points", "rebounds", "assists", "fouls", "periods_played", "periods_sub", "made_1", "made_2", "made_3"]);

    // Une el registro de un jugador propio (roster + stats + asistencia) o
    // de un jugador rival (una sola fila libre) en la misma forma, para
    // que `pdfCellValue`/`pdfTotalsRowValues` no tengan que saber de cuál
    // de los dos equipos viene cada fila.
    function normalizeOwnRec(p, s, attRec) {
      const badge = attRec && attRec.status ? ATTENDANCE_BADGE[attRec.status] : null;
      return {
        jersey_number: p.jersey_number || "", player_name: `${p.first_name} ${p.last_name}`.trim(),
        called_up: !!s.called_up, presentLabel: badge ? badge.label : "", started: !!s.started,
        minutes: s.minutes, points: s.points, rebounds: s.rebounds, assists: s.assists, fouls: s.fouls,
        periods_played: s.periods_played, periods_sub: s.periods_sub, made_1: s.made_1, made_2: s.made_2, made_3: s.made_3, custom_stats: s.custom_stats,
      };
    }
    function normalizeOpponentRec(r) {
      r = r || {};
      return {
        jersey_number: r.jersey_number || "", player_name: r.player_name || "",
        called_up: false, presentLabel: "", started: !!r.started,
        minutes: r.minutes, points: r.points, rebounds: r.rebounds, assists: r.assists, fouls: r.fouls,
        periods_played: r.periods_played, periods_sub: r.periods_sub, made_1: r.made_1, made_2: r.made_2, made_3: r.made_3, custom_stats: r.custom_stats,
      };
    }

    // En la hoja en blanco (para imprimir antes del partido) toda celda de
    // stat queda vacía para completar a mano -- el número/nombre del
    // propio equipo sí se precarga (viene del roster real), igual que
    // antes de este cambio.
    // «Sin estadísticas»: cuando todo un equipo está a cero/vacío no se pinta una tabla de ceros (parece un partido sin canastas
    // cuando probablemente solo falta introducir los datos): se ve «—» y una nota. `noStatsNow` lo activa drawTeamSection.
    let noStatsNow = false;
    const STAT_KEYS = ["minutes", "points", "rebounds", "assists", "fouls", "periods_played", "periods_sub", "made_1", "made_2", "made_3"];
    const recHasStats = (r) => STAT_KEYS.some((k) => Number(r[k]) > 0) || (r.custom_stats && Object.values(r.custom_stats).some((v) => Number(v) > 0));
    function pdfCellValue(col, rec) {
      if (blank && col.key !== "number" && col.key !== "player") return "";
      if (noStatsNow && (STAT_KEYS.includes(col.key) || col.custom)) return "—";
      if (!blank && col.key === "number" && String(rec.jersey_number ?? "").trim() === "") return "—"; // dorsal sin rellenar ≠ dorsal 0
      switch (col.key) {
        case "called_up": return rec.called_up ? "✓" : "";
        case "present": return rec.presentLabel || "";
        case "started": return rec.started ? "✓" : "";
        case "number": return rec.jersey_number || "";
        case "player": return rec.player_name || "";
        case "minutes": return rec.minutes ?? "—";
        case "points": return rec.points ?? 0;
        case "rebounds": return rec.rebounds ?? 0;
        case "assists": return rec.assists ?? 0;
        case "fouls": return rec.fouls ?? 0;
        case "periods_played": return rec.periods_played ?? "";
        case "periods_sub": return rec.periods_sub ?? "";
        case "made_1": return rec.made_1 ?? 0;
        case "made_2": return rec.made_2 ?? 0;
        case "made_3": return rec.made_3 ?? 0;
        default:
          if (col.custom) return (rec.custom_stats && rec.custom_stats[col.fieldKey]) ?? 0;
          return "";
      }
    }

    // Misma idea que `buildTotalRowCells` (la fila TOTAL de las tablas en
    // pantalla): suma cada columna numérica por separado -- nunca puntos
    // con faltas -- con la etiqueta "TOTAL" en la primera columna
    // "Player" visible (o en la primera columna si "Player" está oculta).
    // En blanco, todas las celdas quedan vacías para sumar a mano.
    function pdfTotalsRowValues(cols, recs) {
      let labelPlaced = false;
      const vals = cols.map((col) => {
        if (!labelPlaced && col.key === "player") { labelPlaced = true; return "TOTAL"; }
        if (blank) return "";
        if (noStatsNow && (SUMMABLE_PDF_KEYS.has(col.key) || col.custom)) return "—";
        if (SUMMABLE_PDF_KEYS.has(col.key)) return recs.reduce((acc, r) => acc + (Number(r[col.key]) || 0), 0);
        if (col.custom) return recs.reduce((acc, r) => acc + (Number(r.custom_stats && r.custom_stats[col.fieldKey]) || 0), 0);
        return "";
      });
      if (!labelPlaced && vals.length) vals[0] = "TOTAL";
      return vals;
    }

    // Dibuja un bloque de equipo completo (título + cabecera + filas +
    // TOTAL) a partir de `y`, con salto de página automático si no entra
    // entera en lo que queda de la hoja. Devuelve el `y` siguiente.
    function drawTeamSection(title, cols, recs, needsPageBreak) {
      if (!blank) {
        // Columnas de marcas (Convocado / Presente / Titular) sin ninguna marca en este equipo: no se imprimen.
        const FLAG = { called_up: (r) => r.called_up, present: (r) => r.presentLabel, started: (r) => r.started };
        cols = cols.filter((c) => !FLAG[c.key] || recs.some((r) => FLAG[c.key](r)));
      }
      noStatsNow = !blank && recs.length > 0 && !recs.some(recHasStats);
      const headers = cols.map((c) => c.label);
      const contentW = pageW - marginX * 2;
      const cellPad = 4;
      const rowHeight = blank ? 22 : 16;
      const neededHeight = 20 /* título */ + 28 /* cabecera */ + (recs.length + 1) * rowHeight + 20;
      if (needsPageBreak && y + neededHeight > pageH - 40) { doc.addPage(); y = pageTop(); }

      // Ancho de cada columna según su contenido (los nombres necesitan más que "#" o "Min"),
      // con un mínimo para la columna del nombre (en la hoja en blanco se escribe a mano ahí).
      const totals = pdfTotalsRowValues(cols, recs);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8);
      const headTxt = headers.map((h) => _t(String(h)).toUpperCase());
      const bodyTxt = recs.map((rec) => cols.map((col) => { const v = pdfCellValue(col, rec); return v === "✓" ? "OK" : String(v); })).concat([totals.map((v) => String(v))]);
      const widths = PivotPdf.columnWidths(doc, headTxt, bodyTxt, contentW, cellPad * 2);
      const pi = cols.findIndex((c) => c.key === "player");
      if (pi >= 0) {
        const minP = Math.min(blank ? 150 : 100, contentW * 0.4), others = widths.reduce((a, b) => a + b, 0) - widths[pi];
        if (widths[pi] < minP && others > 0) { const f = (contentW - minP) / others; widths.forEach((w, i) => { widths[i] = i === pi ? minP : w * f; }); }
      }
      const xs = []; { let acc = marginX; widths.forEach((w) => { xs.push(acc); acc += w; }); }

      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...ink);
      doc.text(title, marginX, y);
      if (noStatsNow) { // nota a la derecha del título del equipo
        doc.setFont("helvetica", "italic"); doc.setFontSize(8.5); doc.setTextColor(...muted);
        doc.text(_t("Statistics not entered"), pageW - marginX, y, { align: "right" });
        doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...ink);
      }
      y += 16;
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.3); doc.setTextColor(...muted);
      headers.forEach((h, i) => doc.text(fitText(_t(String(h)).toUpperCase(), widths[i] - cellPad), xs[i], y));
      y += 8;
      doc.setDrawColor(225, 225, 225); doc.setLineWidth(0.5); doc.line(marginX, y, pageW - marginX, y);
      y += 14;

      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...ink);
      recs.forEach((rec) => {
        cols.forEach((col, i) => {
          const v = pdfCellValue(col, rec);
          if (v === "✓") { doc.setDrawColor(...ink); PivotPdf.check(doc, xs[i], y, 8); doc.setDrawColor(225, 225, 225); doc.setLineWidth(0.5); }
          else doc.text(fitText(v, widths[i] - cellPad), xs[i], y);
        });
        if (blank) { doc.setDrawColor(225, 225, 225); doc.line(marginX, y + 5, pageW - marginX, y + 5); }
        y += rowHeight;
      });

      // Fila TOTAL -- en blanco (print antes del partido) va vacía, para
      // completar a mano junto con el resto de la hoja; con datos reales
      // suma cada columna por separado (Dani: "cada cosa si son puntos,
      // puntos... cada linea su total").
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...ink);
      totals.forEach((v, i) => doc.text(fitText(v, widths[i] - cellPad), xs[i], y));
      y += rowHeight + 10;
      return y;
    }

    const sortByJersey = (arr, getJersey) => [...arr].sort((a, b) => {
      const an = parseInt(getJersey(a), 10), bn = parseInt(getJersey(b), 10);
      if (!isNaN(an) && !isNaN(bn)) return an - bn;
      return String(getJersey(a) || "").localeCompare(String(getJersey(b) || ""));
    });

    const ownCols = orderedVisibleCallupColumns();
    // "blank" = plantilla en blanco para rellenar a mano -> solo roster
    // actual, tiene sentido. Partido con datos reales -> también a los
    // "fantasma" (jugaron este partido, ya no están en el roster) -- si
    // no, el PDF del partido pierde a ese jugador para siempre.
    const rowPlayers = blank ? teamPlayers : teamPlayers.concat(matchGhostPlayers).filter((p) => statsByPlayer[p.id] && statsByPlayer[p.id].called_up);
    y = drawTeamSection(
      `${currentTeam || _t("This team")}`.toUpperCase(),
      ownCols,
      rowPlayers.map((p) => normalizeOwnRec(p, statsByPlayer[p.id] || {}, attendanceByPlayer[p.id])),
      false
    );

    const oppCols = orderedVisibleOpponentColumns();
    const oppRecs = blank
      ? new Array(14).fill(null).map(() => normalizeOpponentRec({}))
      : sortByJersey(opponentStats || [], (r) => r.jersey_number).map((r) => normalizeOpponentRec(r));
    y = drawTeamSection(
      (els.matchOpponent.value || _t("OPPONENT")).toUpperCase(),
      oppCols,
      oppRecs,
      true
    );

    // Dani (voz, ronda 36): "deberiamos de meter un cuadrado de
    // comentarios libre por si hay comentarios que hacer" -- un recuadro
    // en blanco al final de la hoja, en los dos PDF (lleno y en blanco).
    // Si "Comments" ya tiene algo escrito en General info, se precarga
    // ahí, pero el recuadro deja igual lugar libre para anotar a mano.
    const commentsBoxHeight = 72;
    if (y + commentsBoxHeight + 24 > pageH - 40) { doc.addPage(); y = pageTop(); }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...ink);
    doc.text("COMMENTS", marginX, y);
    y += 8;
    doc.setDrawColor(200, 200, 200); doc.setLineWidth(1);
    doc.rect(marginX, y, pageW - marginX * 2, commentsBoxHeight);
    const existingComments = (els.matchComments && els.matchComments.value || "").trim();
    if (existingComments) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...ink);
      const lines = doc.splitTextToSize(existingComments, pageW - marginX * 2 - 16);
      doc.text(lines, marginX + 8, y + 14);
    }
    y += commentsBoxHeight + 10;

    PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) });
    return doc;
  }

  async function exportToPdf() {
    if (!currentMatchId) { showMessage("Save the match first.", "error"); return; }
    const doc = await buildMatchPdfDoc(false);
    if (!doc) return;
    doc.save(`${teamFileLabel()}_vs_${els.matchOpponent.value || _t("match||file name word")}_${els.matchDate.value}.pdf`);
  }

  async function exportBlankPdf() {
    if (!currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const doc = await buildMatchPdfDoc(true);
    if (!doc) return;
    doc.save(`${teamFileLabel()}_${_t("blank_match_sheet||file name word")}.pdf`);
  }

  // ============================================================================
  // 34. BUTTONS, LOG OUT AND PAGE START
  // Connects the buttons and starts the page.
  // ============================================================================

  document.getElementById("new-match-btn").addEventListener("click", newMatch);
  document.getElementById("save-match-btn").addEventListener("click", saveMatch);
  document.getElementById("delete-match-btn").addEventListener("click", deleteMatch);
  document.getElementById("export-pdf-btn").addEventListener("click", async () => {
    try { await exportToPdf(); } catch (err) { console.error(err); showMessage("Couldn't generate that PDF: " + (err.message || "unknown error"), "error"); }
  });
  document.getElementById("export-blank-pdf-btn").addEventListener("click", async () => {
    try { await exportBlankPdf(); } catch (err) { console.error(err); showMessage("Couldn't generate that PDF: " + (err.message || "unknown error"), "error"); }
  });


  // El "Help" del menú lateral todavía no tiene su propia sección aquí --
  // de momento manda al Dashboard, que sí sabe abrir "Contact us" directamente.

  els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) {
      await loadMatchFields(); await loadTree();
      if (currentSeason && currentTeam) {
        els.currentSelection.textContent = currentTeamCategory ? `${currentTeam} (${currentTeamCategory}) — ${currentSeason}` : `${currentTeam} — ${currentSeason}`;
        els.summaryTeamLabel.textContent = currentTeamCategory ? `${currentTeam} (${currentTeamCategory}) (${currentSeason})` : `${currentTeam} (${currentSeason})`;
        await loadTeamPlayers();
        await loadMatchesList();
        await loadSeasonSummary();
      }
    }
  }
  init();
