/*
 * modules/stats/stats.js
 *
 * Stats: season numbers of a team, calculated from Match day and Attendance. Team, players and
 * opponents, trends, analysis, and export to Excel and PDF. Read-only: nothing is saved here except
 * view preferences in this browser.
 *
 * Contents of this file (search for the title):
 *   1. Connection, helpers and page elements
 *   2. State
 *   3. Club and extra stats
 *   4. List of statistics
 *   5. "Columns" menus and stat pickers
 *   6. View switches
 *   7. Team and season picker
 *   8. Loading the data
 *   9. Attendance percentages
 *  10. Choosing the matches
 *  11. Recalculating everything
 *  12. Team summary
 *  13. Players: averages and table
 *  14. Leaders
 *  15. One player, match by match
 *  16. Playing time balance
 *  17. Trends over the season
 *  18. Opponents
 *  19. Analysis: shared parts
 *  20. Analysis: the five blocks
 *  21. Export to Excel and PDF
 *  22. Page start and tabs
 */

  // ============================================================================
  // 1. CONNECTION, HELPERS AND PAGE ELEMENTS
  // Database connection, number and date formats and shortcuts to the page elements.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function filterByCategory(query, category) { return category ? query.eq("team_category", category) : query.is("team_category", null); }
  function filterByGender(query, gender) { return gender ? query.eq("team_gender", gender) : query.is("team_gender", null); }
  function formatDateDisplay(iso) {
    if (!iso) return "";
    const parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    const [y, m, d] = parts;
    return `${d}.${m}.${y}`;
  }
  // 1 decimal si hace falta, nunca "0.0" feo para enteros -- igual de
  // legible en una tabla densa de muchas columnas.
  function fmtAvg(v, decimals) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return v.toFixed(decimals === undefined ? 1 : decimals);
  }

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    currentSelection: document.getElementById("current-selection"),
    msg: document.getElementById("msg"),
    statsContent: document.getElementById("stats-content"),
    noTeamCard: document.getElementById("no-team-card"),
    summaryTeamLabel: document.getElementById("summary-team-label"),
    playerTeamLabel: document.getElementById("player-team-label"),
    teamRecordArea: document.getElementById("team-record-area"),
    trendChartArea: document.getElementById("trend-chart-area"),
    trendStatPicker: document.getElementById("trend-stat-picker"),
    trendIncludeOpponentCheckbox: document.getElementById("trend-include-opponent"),
    trendViewModeToggle: document.getElementById("trend-view-mode-toggle"),
    playerTableHead: document.getElementById("player-table-head"),
    playerTableBody: document.getElementById("player-table-body"),
    playerTableEmpty: document.getElementById("player-table-empty"),
    playerBarChartArea: document.getElementById("player-bar-chart-area"),
    leaderStatPicker: document.getElementById("leader-stat-picker"),
    leadersHeading: document.getElementById("leaders-heading"),
    playerStatsModeToggle: document.getElementById("player-stats-mode-toggle"),
    leaderStatsModeToggle: document.getElementById("leader-stats-mode-toggle"),
    opponentTableHead: document.getElementById("opponent-table-head"),
    opponentTableBody: document.getElementById("opponent-table-body"),
    opponentTableEmpty: document.getElementById("opponent-table-empty"),
    selectedCard: document.getElementById("tsc-selected-card"),
    selectedIcon: document.getElementById("tsc-selected-icon"),
    selectedName: document.getElementById("tsc-selected-name"),
    selectedSub: document.getElementById("tsc-selected-sub"),
    chipMatches: document.getElementById("tsc-chip-matches"),
    chipCategory: document.getElementById("tsc-chip-category"),
    chipGender: document.getElementById("tsc-chip-gender"),
    matchPickerArea: document.getElementById("match-picker-area"),
    matchPickerSummary: document.getElementById("match-picker-summary"),
    matchPickerList: document.getElementById("match-picker-list"),
    teamColumnsBtn: document.getElementById("team-columns-btn"),
    teamColumnsPanel: document.getElementById("team-columns-panel"),
    playerColumnsBtn: document.getElementById("player-columns-btn"),
    playerColumnsPanel: document.getElementById("player-columns-panel"),
  };

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }

  // ============================================================================
  // 2. STATE
  // Selected team, loaded data and how the user wants to see it.
  // ============================================================================

  let currentOrgId = null;
  let myOrgIds = new Set();
  let currentUserId = null;
  let isPlatformController = false;
  let myRole = null;
  let currentSeason = null;
  let currentTeam = null;
  let currentTeamCategory = "";
  let currentTeamGender = "";
  let matchFields = []; // columnas de stats personalizadas del club (match_stat_fields)
  let lastTreeRows = [];

  // Último fetch completo (sin filtrar por partido), guardado para poder
  // re-aplicar el filtro de partidos / cambiar de stat en los gráficos sin
  // volver a pedir nada a Supabase.
  let allMatchesCache = [];
  let allPlayerStatsCache = [];
  let allMatchAttendanceCache = []; // asistencia (presente/tarde) a partidos: también cuenta como "jugó" para PJ
  let allOpponentStatsCache = [];
  let playersByIdCache = {};

  // Qué partidos entran en las cuentas -- null = todos (el caso de
  // siempre); un Set = solo esos ids. Dani: "que sean todos los partidos,
  // como es ahora, o solo algunos".
  let selectedMatchIds = null;

  // Qué columnas/estadísticas se muestran -- null = todas (por defecto
  // comprensivo); un Set = solo esas. Persistido por club, porque "no
  // tiene sentido que ponga minutos o periodos si no se loguea".
  let visibleTeamStatKeys = null;
  let visiblePlayerStatKeys = null;

  let lastPlayerRows = [];
  let playerSort = { key: "points", dir: "desc" };
  let lastOpponentRows = [];
  let opponentSort = { key: "gp", dir: "desc" };
  // Varios stats a la vez en "Trends over the season" (Dani: poder elegir
  // "puntos y dos puntos" juntos) -- cada uno se dibuja como su propio
  // mini-gráfico, nunca mezclados en una sola escala. null = todavía no
  // se cargó la preferencia guardada (se inicializa a {"points"} por
  // defecto en applyFiltersAndRender, igual que visiblePlayerStatKeys).
  let trendStatKeys = null;
  // Si se incluye al rival en el gráfico de tendencia (checkbox) -- se
  // ignora/deshabilita mientras trendViewMode === "diff", porque un
  // diferencial siempre necesita los dos lados por definición.
  let trendIncludeOpponent = null;
  // "total" (el valor de cada partido, como antes) o "diff" (tu valor
  // menos el del rival ese partido, con signo -- lo que pidió Dani:
  // "-25" el primer partido, "-2" el segundo).
  let trendViewMode = null;
  // Último (matches, playerStats, opponentStats) ya filtrados que se
  // pasó a renderTrendChart() -- así los controles (picker/checkbox/
  // toggle) pueden volver a dibujar el gráfico sin recalcular el filtro
  // de partidos ni releer nada de Supabase.
  let lastVisibleMatches = [], lastVisiblePlayerStats = [], lastVisibleOpponentStats = [];
  let leaderStatKey = "points";
  // "avg" (media por partido) o "total" (suma de la temporada) -- afecta a
  // la tabla "Player averages" y a "Leaders" por igual (un solo switch,
  // los dos controles en pantalla lo reflejan). Persistido por club.
  let playerStatsMode = null;

  // Se incrementa cada vez que se pide un logo de equipo -- para descartar
  // una respuesta vieja que llega tarde si cambiás de equipo rápido (si
  // no, se podría quedar puesto el logo de otro equipo). Mismo patrón que
  // ya usa roster.html.
  let logoRequestToken = 0;

  // ============================================================================
  // 3. CLUB AND EXTRA STATS
  // Finds the club and loads the stat columns the club added.
  // ============================================================================

  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator").eq("id", currentUserId).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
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

  async function loadMatchFields() {
    const { data, error } = await supabaseClient
      .from("match_stat_fields").select("*").eq("organization_id", currentOrgId).eq("enabled", true).order("position");
    if (error) { console.error("loadMatchFields error:", error); return; }
    matchFields = data || [];
  }

  // ============================================================================
  // 4. LIST OF STATISTICS
  // The single list behind every table, chart and menu. Add a new statistic here.
  // ============================================================================

  // =========================================================================
  // Catálogo único de estadísticas -- de aquí salen las columnas de la
  // tabla de jugadores, los tiles del resumen de equipo, y las opciones de
  // los selectores de gráfico/leaders. Un solo sitio para añadir una
  // estadística nueva el día de mañana.
  // =========================================================================
  const STAT_DEFS = [
    { id: "points", label: "Points", short: "Pts" },
    { id: "rebounds", label: "Rebounds", short: "Reb" },
    { id: "assists", label: "Assists", short: "Ast" },
    { id: "fouls", label: "Fouls", short: "Fouls" },
    { id: "minutes", label: "Minutes", short: "Min" },
    { id: "made_1", label: "1PM", short: "1PM" },
    { id: "made_2", label: "2PM", short: "2PM" },
    { id: "made_3", label: "3PM", short: "3PM" },
    { id: "periods_played", label: "Periods played", short: "Per" },
    { id: "periods_sub", label: "Periods as sub", short: "Sub" },
  ];
  // "points/rebounds/assists/fouls" siempre traen 0 por defecto en la BD
  // (nunca null) -- los demás son opcionales de verdad (pueden faltar en
  // hojas viejas), así que se promedian solo sobre los partidos donde sí
  // se registró ese dato en concreto.
  const ALWAYS_ZERO_FIELDS = ["points", "rebounds", "assists", "fouls"];
  const OPTIONAL_FIELDS = ["minutes", "made_1", "made_2", "made_3", "periods_played", "periods_sub"];

  function allStatDefs() {
    return STAT_DEFS.concat(matchFields.map((f) => ({ id: "custom:" + f.key, label: f.label, short: f.label, customKey: f.key })));
  }
  // Nombre del campo en una fila de computePlayerAverages() según el modo
  // elegido -- "avg" (media por partido, los nombres de siempre) o "total"
  // (suma de la temporada, un campo nuevo "_total" paralelo a cada "_avg").
  function playerStatField(def, mode) {
    if (def.customKey) return mode === "total" ? "custom_" + def.customKey + "_total" : "custom_" + def.customKey;
    return mode === "total" ? def.id + "_total" : def.id + "_avg";
  }
  function playerAvgField(def) { return playerStatField(def, "avg"); }
  // "—" si nunca se registró ese dato (igual en avg y en total: un total de
  // 0 sería engañoso si en realidad no hay ningún partido con ese dato).
  // En modo total, sin decimales si el número ya es entero (lo normal),
  // con 1 decimal si no (stat personalizado con valores no enteros).
  function fmtStatCell(v, mode) {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    if (mode === "total") return Number.isInteger(v) ? String(v) : v.toFixed(1);
    return fmtAvg(v);
  }

  document.addEventListener("click", () => { document.querySelectorAll(".columns-panel.open").forEach((p) => p.classList.remove("open")); });

  // ============================================================================
  // 5. "COLUMNS" MENUS AND STAT PICKERS
  // Which statistics are shown; remembered in this browser.
  // ============================================================================

  function loadVisibleSet(storageKey, allIds) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved)) { const s = new Set(saved.filter((id) => allIds.includes(id))); return s.size ? s : new Set(allIds); }
    } catch (e) { /* almacenamiento ilegible -- no pasa nada */ }
    return new Set(allIds); // por defecto, todo visible (lo más amplio)
  }

  function setupColumnsMenu(btnId, panelId, storageKey, getVisibleSet, setVisibleSet, onChange) {
    const btn = document.getElementById(btnId), panel = document.getElementById(panelId);
    const defs = allStatDefs();
    const visible = getVisibleSet();
    panel.innerHTML = defs.map((d) => `<label><input type="checkbox" data-key="${escapeHtml(d.id)}" ${visible.has(d.id) ? "checked" : ""}> ${escapeHtml(d.label)}</label>`).join("");
    btn.onclick = (e) => { e.stopPropagation(); panel.classList.toggle("open"); };
    panel.onclick = (e) => e.stopPropagation();
    panel.querySelectorAll("input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const v = getVisibleSet();
        if (cb.checked) v.add(cb.dataset.key); else v.delete(cb.dataset.key);
        setVisibleSet(v);
        try { localStorage.setItem(storageKey, JSON.stringify([...v])); } catch (e) { /* no pasa nada */ }
        onChange();
      });
    });
  }

  function renderStatPickerRow(container, currentKey, onPick, defsOverride) {
    const defs = defsOverride || allStatDefs();
    container.innerHTML = defs.map((d) => `<button type="button" class="pill-choice${d.id === currentKey ? " active" : ""}" data-key="${escapeHtml(d.id)}">${escapeHtml(d.short || d.label)}</button>`).join("");
    container.querySelectorAll(".pill-choice").forEach((btn) => btn.addEventListener("click", () => onPick(btn.dataset.key)));
  }

  // "Trends over the season" sin guardado de preferencia -> arranca con
  // solo "Puntos" marcado (no con TODO marcado, que sería un montón de
  // mini-gráficos de entrada) -- distinto del resto de los "Columns ▾",
  // que sí arrancan con todo visible.
  function loadTrendStatKeys(storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      const validIds = new Set(allStatDefs().map((d) => d.id));
      if (Array.isArray(saved)) {
        const s = new Set(saved.filter((id) => validIds.has(id)));
        if (s.size) return s;
      }
    } catch (e) { /* almacenamiento ilegible -- no pasa nada */ }
    return new Set(["points"]);
  }

  // Picker de MÚLTIPLES stats a la vez para "Trends over the season"
  // (Dani: poder elegir "puntos y dos puntos" juntos) -- a diferencia de
  // renderStatPickerRow() (un solo elegido), acá cada pill se prende/
  // apaga independientemente, y siempre se deja al menos uno marcado (si
  // no, no habría nada que dibujar).
  function renderTrendStatMultiPicker(container) {
    const defs = allStatDefs();
    container.innerHTML = defs.map((d) => `<button type="button" class="pill-choice${trendStatKeys.has(d.id) ? " active" : ""}" data-key="${escapeHtml(d.id)}">${escapeHtml(d.short || d.label)}</button>`).join("");
    container.querySelectorAll(".pill-choice").forEach((btn) => btn.addEventListener("click", () => {
      const key = btn.dataset.key;
      const next = new Set(trendStatKeys);
      if (next.has(key)) { if (next.size > 1) next.delete(key); } else next.add(key);
      trendStatKeys = next;
      try { localStorage.setItem(`pivot_stats_trend_keys_${currentOrgId}`, JSON.stringify([...next])); } catch (e) { /* no pasa nada */ }
      renderTrendSection();
    }));
  }

  // Switch "Total" / "Differential" del gráfico de tendencia -- "Total" es
  // el valor de cada partido (como antes); "Differential" es tu valor
  // MENOS el del rival ese partido, con signo (lo que pidió Dani:
  // "-25" el primer partido, "-2" el segundo -- ver renderTrendChart()).
  function renderTrendViewModeToggle(container) {
    const opts = [{ key: "total", label: "Total" }, { key: "diff", label: "Differential" }];
    container.innerHTML = opts.map((o) => `<button type="button" class="pill-choice${o.key === trendViewMode ? " active" : ""}" data-mode="${o.key}">${escapeHtml(o.label)}</button>`).join("");
    container.querySelectorAll(".pill-choice").forEach((btn) => btn.addEventListener("click", () => {
      if (btn.dataset.mode === trendViewMode) return;
      trendViewMode = btn.dataset.mode;
      try { localStorage.setItem(`pivot_stats_trend_mode_${currentOrgId}`, trendViewMode); } catch (e) { /* no pasa nada */ }
      renderTrendSection(); // no solo el gráfico -- el checkbox de "Include opponent" también cambia de estado (disabled) según el modo
    }));
  }

  // ============================================================================
  // 6. VIEW SWITCHES
  // Include the opponent, total or difference, averages or totals.
  // ============================================================================

  // Un diferencial siempre necesita los dos lados -- mientras
  // trendViewMode === "diff" el checkbox de "Include opponent" se
  // deshabilita (queda sin efecto) en vez de escondido, para no mover el
  // layout de golpe.
  els.trendIncludeOpponentCheckbox.addEventListener("change", () => {
    trendIncludeOpponent = els.trendIncludeOpponentCheckbox.checked;
    try { localStorage.setItem(`pivot_stats_trend_include_opp_${currentOrgId}`, String(trendIncludeOpponent)); } catch (e) { /* no pasa nada */ }
    renderTrendChart(lastVisibleMatches, lastVisiblePlayerStats, lastVisibleOpponentStats);
  });

  // Vuelve a dibujar todo lo de "Trends over the season" (picker + checkbox
  // + switch + los mini-gráficos) sin recalcular el filtro de partidos --
  // si se pasan (matches, playerStats, opponentStats) se cachean para que
  // los controles de arriba puedan volver a llamar a esto sin argumentos.
  function renderTrendSection(matches, playerStats, opponentStats) {
    if (matches !== undefined) { lastVisibleMatches = matches; lastVisiblePlayerStats = playerStats; lastVisibleOpponentStats = opponentStats; }
    renderTrendStatMultiPicker(els.trendStatPicker);
    els.trendIncludeOpponentCheckbox.checked = trendIncludeOpponent;
    els.trendIncludeOpponentCheckbox.disabled = trendViewMode === "diff";
    renderTrendViewModeToggle(els.trendViewModeToggle);
    renderTrendChart(lastVisibleMatches, lastVisiblePlayerStats, lastVisibleOpponentStats);
  }

  // Switch "Average"/"Totals" -- un solo estado (playerStatsMode) con dos
  // controles en pantalla (tabla de medias + Leaders) que se mantienen en
  // sincro: tocar cualquiera de los dos cambia el mismo valor.
  function renderStatsModeToggle(container) {
    if (!container) return;
    const opts = [{ key: "avg", label: "Average" }, { key: "total", label: "Totals" }];
    container.innerHTML = opts.map((o) => `<button type="button" class="pill-choice${o.key === playerStatsMode ? " active" : ""}" data-mode="${o.key}">${escapeHtml(o.label)}</button>`).join("");
    container.querySelectorAll(".pill-choice").forEach((btn) => btn.addEventListener("click", () => {
      if (btn.dataset.mode === playerStatsMode) return;
      playerStatsMode = btn.dataset.mode;
      try { localStorage.setItem(`pivot_stats_player_mode_${currentOrgId}`, playerStatsMode); } catch (e) { /* no pasa nada */ }
      renderPlayerSection();
    }));
  }

  // ============================================================================
  // 7. TEAM AND SEASON PICKER
  // Same selector as other pages, without editing: teams are managed in Roster.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Selector equipo/temporada -- mismos datos que Match day/Roster (players
  // + teams), pero sin "+ New season/team" ni editar/borrar: esta página
  // es de solo lectura, los equipos se crean desde Roster o Match day.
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
        // Mismo localStorage que Roster/Match day/Training ("último equipo
        // usado en este club") -- así cambiar de página mantiene el
        // contexto, en vez de forzar a elegir equipo otra vez.
        const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${currentOrgId}`) || "null");
        if (saved && rows.some((r) => r.season === saved.season && r.team === saved.team && (r.team_category || "") === (saved.category || "") && (r.team_gender || "") === (saved.gender || ""))) restored = { season: saved.season, team: saved.team, team_category: saved.category || "", team_gender: saved.gender || "" };
      } catch (e) { /* almacenamiento ilegible -- no pasa nada */ }
      const fallback = restored || (await pivotPinnedTeamRow(supabaseClient, currentOrgId, rows)) || [...rows].sort((a, b) => a.team.localeCompare(b.team) || b.season.localeCompare(a.season) || (a.team_category || "").localeCompare(b.team_category || ""))[0];
      currentSeason = fallback.season;
      currentTeam = fallback.team;
      currentTeamCategory = fallback.team_category || "";
      currentTeamGender = fallback.team_gender || "";
    }

    if (rows.length === 0) {
      els.noTeamCard.style.display = "block";
      els.statsContent.style.display = "none";
      return;
    }

    renderTeamGenderCategoryDropdown("team-gender-category-select", rows, { team: currentTeam, team_category: currentTeamCategory, team_gender: currentTeamGender }, (team, category, gender) => {
      currentTeam = team; currentTeamCategory = category || ""; currentTeamGender = gender || "";
      const seasonsForThis = [...new Set(rows.filter((r) => r.team === team && (r.team_category || "") === (category || "") && (r.team_gender || "") === (gender || "")).map((r) => r.season))].sort().reverse();
      selectSeasonTeam(seasonsForThis.includes(currentSeason) ? currentSeason : seasonsForThis[0], team);
    });

    const seasonsForCurrent = currentTeam
      ? [...new Set(rows.filter((r) => r.team === currentTeam && (r.team_category || "") === (currentTeamCategory || "") && (r.team_gender || "") === (currentTeamGender || "")).map((r) => r.season))].sort().reverse()
      : [];
    renderSeasonPicker("season-picker", seasonsForCurrent, currentSeason, (season) => selectSeasonTeam(season, currentTeam));

    if (currentSeason && currentTeam) await selectSeasonTeam(currentSeason, currentTeam, true);
  }

  async function selectSeasonTeam(season, team, skipRerenderPickers) {
    currentSeason = season; currentTeam = team;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada si el almacenamiento está lleno/bloqueado */ }
    const label = currentTeamCategory ? `${team} (${currentTeamCategory}${currentTeamGender ? " " + currentTeamGender : ""}) — ${season}` : `${team} — ${season}`;
    els.currentSelection.textContent = label;
    els.summaryTeamLabel.textContent = label;
    els.playerTeamLabel.textContent = label;
    els.selectedCard.style.display = "flex";
    els.selectedName.textContent = team;
    els.selectedSub.textContent = `Season ${season}`;
    els.chipCategory.textContent = currentTeamCategory || "—";
    els.chipGender.textContent = currentTeamGender || "—";
    // Mismo logo que Match day/Roster: se intenta el logo propio de este
    // equipo (si alguien lo subió al crearlo); si no existe, se queda el
    // balón de reemplazo. Siempre se resetea al balón ANTES de intentar,
    // para no dejar puesto por error el logo del equipo anterior mientras
    // carga el nuevo.
    const BALL_ICON_HTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
    els.selectedIcon.innerHTML = BALL_ICON_HTML;
    logoRequestToken++;
    const myLogoToken = logoRequestToken;
    const teamLogoUrl = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/teams/${encodeURIComponent(team)}.png?t=${Date.now()}`;
    const teamImg = new Image();
    teamImg.onload = () => { if (myLogoToken === logoRequestToken) els.selectedIcon.innerHTML = `<img src="${teamLogoUrl}" alt="" />`; };
    teamImg.src = teamLogoUrl;
    if (!skipRerenderPickers) {
      const seasonsForThis = [...new Set(lastTreeRows.filter((r) => r.team === team && (r.team_category || "") === (currentTeamCategory || "") && (r.team_gender || "") === (currentTeamGender || "")).map((r) => r.season))].sort().reverse();
      renderSeasonPicker("season-picker", seasonsForThis, currentSeason, (s) => selectSeasonTeam(s, team));
    }
    els.noTeamCard.style.display = "none";
    els.statsContent.style.display = "block";
    await loadAndRenderStats();
  }

  // ============================================================================
  // 8. LOADING THE DATA
  // Reads everything once. Changing a filter later only recalculates.
  // ============================================================================

  // =========================================================================
  // Carga de datos: partidos de la temporada/equipo elegido + sus stats.
  // Se pide todo una vez (allMatchesCache/allPlayerStatsCache/...) y de ahí
  // en adelante, cambiar el filtro de partidos o la estadística de un
  // gráfico solo vuelve a calcular en el navegador, sin volver a pedir
  // nada a Supabase.
  // =========================================================================
  async function loadAndRenderStats() {
    els.msg.className = "msg";
    const { data: matches, error } = await filterByGender(filterByCategory(
      supabaseClient.from("matches").select("id, date, opponent, location, home_away, team_score, opponent_score, visibility")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("date", { ascending: true });
    if (error) { showMessage("Couldn't load matches: " + (error.message || "unknown error"), "error"); console.error(error); return; }

    allMatchesCache = matches || [];
    const matchIds = allMatchesCache.map((m) => m.id);

    let playerStats = [], opponentStats = [];
    if (matchIds.length) {
      const [psRes, osRes] = await Promise.all([
        supabaseClient.from("match_player_stats").select("*").in("match_id", matchIds),
        supabaseClient.from("match_opponent_stats").select("*").in("match_id", matchIds),
      ]);
      if (psRes.error) console.error("match_player_stats error:", psRes.error);
      if (osRes.error) console.error("match_opponent_stats error:", osRes.error);
      playerStats = psRes.data || [];
      opponentStats = osRes.data || [];
    }
    allPlayerStatsCache = playerStats;
    allOpponentStatsCache = opponentStats;

    // Dani 2026-11-02: un jugador marcado Presente en un partido cuenta como que jugó ese partido (PJ) aunque
    // ese partido no tenga estadísticas individuales guardadas (p.ej. partidos viejos solo con asistencia).
    allMatchAttendanceCache = matchIds.length
      ? (await fetchAttendanceChunked("match_id", matchIds)).filter((a) => ["present", "late"].includes(a.status))
      : [];
    const playerIds = [...new Set([...playerStats.map((r) => r.player_id), ...allMatchAttendanceCache.map((a) => a.player_id)])];
    playersByIdCache = {};
    if (playerIds.length) {
      const { data: players } = await supabaseClient.from("players").select("id, first_name, last_name, jersey_number").in("id", playerIds);
      (players || []).forEach((p) => { playersByIdCache[p.id] = p; });
    }

    // Cada vez que se cambia de equipo/temporada, el filtro de partidos
    // vuelve a "todos" -- no tendría sentido heredar una selección hecha
    // para otro equipo.
    selectedMatchIds = null;
    renderMatchPicker();
    applyFiltersAndRender();
    loadAttendanceStats();
  }

  // ============================================================================
  // 9. ATTENDANCE PERCENTAGES
  // How often each player came to trainings and matches.
  // ============================================================================

  // =========================================================================
  // Attendance % por jugador (Dani 2026-10-28): de todos los entrenos,
  // partidos y eventos de la temporada/equipo elegido, a cuántos fue cada
  // jugador. Cuenta como "asistió" present o late (excused/absent no).
  // El denominador son las sesiones en las que SE LLEGÓ A PASAR LISTA (hay
  // al menos un registro): una sesión que nadie rellenó no debe bajarle el
  // % a todo el equipo. Es independiente del filtro de partidos de arriba.
  // =========================================================================
  const ATTENDED_STATUSES = ["present", "late"];
  // Dani 2026-10-28: "coach" / "ot" = presente con otro rol (entrenador, oficial de mesa).
  // En entrenos y eventos cuenta como presente; en PARTIDOS no cuenta ni a favor ni
  // en contra (no suma asistencia ni baja el %): ese partido se quita de su cuenta.
  const STAFF_STATUSES = ["coach", "ot"];
  let attRows = [];
  let attInfo = { total: { match: 0, training: 0, event: 0 }, counted: { match: 0, training: 0, event: 0 } };
  let attSort = { key: "overall", dir: "desc" };

  function computeAttendanceStats(players, sessions, attendanceRows) {
    // sessions: { match:[ids], training:[ids], event:[ids] }
    const info = { total: {}, counted: {} };
    const recorded = {};     // tipo -> Set(ids con al menos 1 registro)
    const attendedBy = {};   // playerId -> tipo -> n
    const typeOfId = {};
    ["match", "training", "event"].forEach((t) => { (sessions[t] || []).forEach((id) => { typeOfId[id] = t; }); recorded[t] = new Set(); });
    const attendedKeys = new Set();
    const staffMatchKeys = new Set();
    attendanceRows.forEach((a) => {
      const sid = a.match_id || a.training_id || a.event_id;
      const t = typeOfId[sid];
      if (!t) return;
      recorded[t].add(sid);
      if (ATTENDED_STATUSES.includes(a.status)) attendedKeys.add(sid + "|" + a.player_id);
      if (STAFF_STATUSES.includes(a.status)) { if (t === "match") staffMatchKeys.add(sid + "|" + a.player_id); else attendedKeys.add(sid + "|" + a.player_id); }
    });
    ["match", "training", "event"].forEach((t) => { info.total[t] = (sessions[t] || []).length; info.counted[t] = recorded[t].size; });
    const rows = players.map((p) => {
      const r = { id: p.id, name: `${p.first_name || ""} ${p.last_name || ""}`.trim(), jersey_number: p.jersey_number };
      let sumAtt = 0, sumTot = 0;
      ["match", "training", "event"].forEach((t) => {
        let n = 0, skipped = 0;
        recorded[t].forEach((sid) => { if (attendedKeys.has(sid + "|" + p.id)) n++; else if (t === "match" && staffMatchKeys.has(sid + "|" + p.id)) skipped++; });
        const tot = info.counted[t] - skipped;
        r[t + "_n"] = n; r[t + "_tot"] = tot;
        r[t + "_pct"] = tot ? (n / tot) * 100 : null;
        sumAtt += n; sumTot += tot;
      });
      r.overall_n = sumAtt; r.overall_tot = sumTot;
      r.overall_pct = sumTot ? (sumAtt / sumTot) * 100 : null;
      return r;
    });
    return { rows, info };
  }

  async function fetchAttendanceChunked(column, ids) {
    const out = [], CHUNK = 40, PAGE = 1000;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      let from = 0;
      for (;;) {
        const { data, error } = await supabaseClient.from("attendance").select("*").in(column, slice).order("id").range(from, from + PAGE - 1);
        if (error) { console.error("attendance error:", error); break; }
        out.push(...(data || []));
        if (!data || data.length < PAGE) break;
        from += PAGE;
      }
    }
    return out;
  }

  async function loadAttendanceStats() {
    document.getElementById("att-team-label").textContent = currentTeam || "";
    const scope = (q) => filterByGender(filterByCategory(q.eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam), currentTeamCategory), currentTeamGender);
    const [pl, tr, ev] = await Promise.all([
      scope(supabaseClient.from("players").select("id, first_name, last_name, jersey_number").eq("active", true)),
      scope(supabaseClient.from("trainings").select("id")),
      scope(supabaseClient.from("events").select("id")),
    ]);
    const players = pl.data || [];
    const sessions = { match: allMatchesCache.map((m) => m.id), training: (tr.data || []).map((x) => x.id), event: (ev.data || []).map((x) => x.id) };
    const [m, t, e] = await Promise.all([
      fetchAttendanceChunked("match_id", sessions.match),
      fetchAttendanceChunked("training_id", sessions.training),
      fetchAttendanceChunked("event_id", sessions.event),
    ]);
    const res = computeAttendanceStats(players, sessions, [...m, ...t, ...e]);
    attRows = res.rows; attInfo = res.info;
    renderAttendanceStatsTable();
  }

  function renderAttendanceStatsTable() {
    const table = document.getElementById("att-table"), empty = document.getElementById("att-table-empty");
    const anyCounted = attInfo.counted.match + attInfo.counted.training + attInfo.counted.event > 0;
    if (!attRows.length || !anyCounted) { table.style.display = "none"; empty.style.display = "block"; return; }
    table.style.display = "table"; empty.style.display = "none";
    const types = [["training", "⏱ " + _t("Trainings")], ["match", "🏀 " + _t("Matches")], ["event", "📌 " + _t("Events")]].filter(([t]) => attInfo.counted[t] > 0);
    const cols = [{ id: "name", label: _t("Player"), field: "name" },
      ...types.map(([t, label]) => ({ id: t, label: `${label} (${attInfo.counted[t]})`, field: t + "_pct" })),
      { id: "overall", label: _t("Overall"), field: "overall_pct" }];
    const arrow = (id) => attSort.key === id ? (attSort.dir === "asc" ? " ▲" : " ▼") : "";
    document.getElementById("att-table-head").innerHTML = cols.map((c) => `<th class="sortable" data-id="${c.id}">${escapeHtml(c.label)}${arrow(c.id)}</th>`).join("");
    document.querySelectorAll("#att-table-head th").forEach((th) => th.addEventListener("click", () => {
      const id = th.dataset.id;
      attSort = attSort.key === id ? { key: id, dir: attSort.dir === "asc" ? "desc" : "asc" } : { key: id, dir: id === "name" ? "asc" : "desc" };
      renderAttendanceStatsTable();
    }));
    const field = cols.find((c) => c.id === attSort.key).field;
    const sorted = [...attRows].sort((a, b) => {
      const av = a[field], bv = b[field];
      const cmp = field === "name" ? String(av).localeCompare(String(bv)) : (av == null ? -1 : av) - (bv == null ? -1 : bv);
      return attSort.dir === "asc" ? cmp : -cmp;
    });
    const pctCell = (n, tot, pct) => pct == null ? `<td class="att-pct-cell">—</td>`
      : `<td class="att-pct-cell"><span class="att-pct-bar"><i style="width:${Math.round(pct)}%"></i></span><span class="att-pct-num">${Math.round(pct)}%</span><span class="att-pct-frac">${n}/${tot}</span></td>`;
    document.getElementById("att-table-body").innerHTML = sorted.map((r) => `<tr>
      <td>${escapeHtml(r.name)}</td>
      ${types.map(([t]) => pctCell(r[t + "_n"], r[t + "_tot"], r[t + "_pct"])).join("")}
      ${pctCell(r.overall_n, r.overall_tot, r.overall_pct)}
    </tr>`).join("");
    const skipped = ["training", "match", "event"].map((t) => [t, attInfo.total[t] - attInfo.counted[t]]).filter(([, n]) => n > 0);
    const countLabel = (t, n) => _t(({ training: ["{n} training", "{n} trainings"], match: ["{n} match", "{n} matches"], event: ["{n} event", "{n} events"] })[t][n > 1 ? 1 : 0], { n });
    document.getElementById("att-hint").textContent = _t("Share of this season's trainings, matches and events each player attended (present or late). Click a column header to sort.")
      + (skipped.length ? " " + _t("Not counted because no attendance was taken: {list}.", { list: skipped.map(([t, n]) => countLabel(t, n)).join(", ") }) : "");
  }

  // ============================================================================
  // 10. CHOOSING THE MATCHES
  // All matches by default, or only the ticked ones.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Qué partidos entran en las cuentas de ahora en adelante -- "todos" por
  // defecto (Dani: "que sean todos los partidos, como es ahora, o solo
  // algunos"). El checklist vive colapsado detrás de un <details> para no
  // ensuciar la pantalla en el caso de siempre ("todos").
  // -----------------------------------------------------------------------
  function renderMatchPicker() {
    els.matchPickerArea.style.display = allMatchesCache.length ? "block" : "none";
    const selected = selectedMatchIds || new Set(allMatchesCache.map((m) => m.id));
    const n = allMatchesCache.length, k = selected.size;
    // Qué partidos tienen stats de jugadores guardadas (con datos reales): así se ve de un vistazo
    // si un jugador "falta" porque el partido no tiene sus stats, no porque la página no lo lea.
    const withStatsIds = new Set(allPlayerStatsCache.filter(hasRealPlayData).map((r) => r.match_id));
    const nWith = allMatchesCache.filter((m) => withStatsIds.has(m.id)).length;
    els.matchPickerSummary.textContent = (k === n ? `Matches included: all (${n})` : `Matches included: ${k} of ${n} — choose specific matches ▾`) + ` · ` + _t(`{n} with player stats`, { n: nWith });
    els.matchPickerList.innerHTML = allMatchesCache.map((m) => `
      <label class="match-picker-row">
        <input type="checkbox" data-id="${escapeHtml(m.id)}" ${selected.has(m.id) ? "checked" : ""}>
        <span class="mp-opp">${formatDateDisplay(m.date)} — ${escapeHtml(m.opponent || "(no opponent set)")}</span>
        ${withStatsIds.has(m.id) ? "" : `<span class="mp-score" title="${escapeHtml(_t("This match has no player stats saved (open it in Match day and import or type them)."))}">${escapeHtml(_t("no player stats"))}</span>`}
        <span class="mp-score">${m.team_score != null && m.opponent_score != null ? `${m.team_score}–${m.opponent_score}` : "—"}</span>
      </label>
    `).join("");
    els.matchPickerList.querySelectorAll("input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const current = selectedMatchIds ? new Set(selectedMatchIds) : new Set(allMatchesCache.map((m) => m.id));
        if (cb.checked) current.add(cb.dataset.id); else current.delete(cb.dataset.id);
        selectedMatchIds = current.size === allMatchesCache.length ? null : current;
        renderMatchPicker();
        applyFiltersAndRender();
      });
    });
    document.getElementById("match-picker-select-all").onclick = () => { selectedMatchIds = null; renderMatchPicker(); applyFiltersAndRender(); };
    document.getElementById("match-picker-select-none").onclick = () => { selectedMatchIds = new Set(); renderMatchPicker(); applyFiltersAndRender(); };
  }

  // ============================================================================
  // 11. RECALCULATING EVERYTHING
  // The one place that runs after any filter change.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Aplica el filtro de partidos a los 3 datasets en caché y vuelve a
  // dibujar todo. Esto es lo único que corre cuando cambia el filtro de
  // partidos, el stat del gráfico de tendencia, o el stat de leaders --
  // nunca vuelve a pedir nada a Supabase.
  // -----------------------------------------------------------------------
  function applyFiltersAndRender() {
    const visibleMatches = selectedMatchIds ? allMatchesCache.filter((m) => selectedMatchIds.has(m.id)) : allMatchesCache;
    const visibleIds = new Set(visibleMatches.map((m) => m.id));
    const visiblePlayerStats = allPlayerStatsCache.filter((r) => visibleIds.has(r.match_id));
    const visibleOpponentStats = allOpponentStatsCache.filter((r) => visibleIds.has(r.match_id));

    if (visibleTeamStatKeys === null) visibleTeamStatKeys = loadVisibleSet(`pivot_stats_team_cols_${currentOrgId}`, allStatDefs().map((d) => d.id));
    if (visiblePlayerStatKeys === null) visiblePlayerStatKeys = loadVisibleSet(`pivot_stats_player_cols_${currentOrgId}`, allStatDefs().map((d) => d.id));
    if (playerStatsMode === null) {
      try { playerStatsMode = localStorage.getItem(`pivot_stats_player_mode_${currentOrgId}`) === "total" ? "total" : "avg"; } catch (e) { playerStatsMode = "avg"; }
    }
    if (trendStatKeys === null) trendStatKeys = loadTrendStatKeys(`pivot_stats_trend_keys_${currentOrgId}`);
    if (trendIncludeOpponent === null) {
      try { trendIncludeOpponent = localStorage.getItem(`pivot_stats_trend_include_opp_${currentOrgId}`) !== "false"; } catch (e) { trendIncludeOpponent = true; }
    }
    if (trendViewMode === null) {
      try { trendViewMode = localStorage.getItem(`pivot_stats_trend_mode_${currentOrgId}`) === "diff" ? "diff" : "total"; } catch (e) { trendViewMode = "total"; }
    }

    els.chipMatches.textContent = String(visibleMatches.length);

    renderTeamSummary(visibleMatches, visiblePlayerStats);
    setupColumnsMenu("team-columns-btn", "team-columns-panel", `pivot_stats_team_cols_${currentOrgId}`, () => visibleTeamStatKeys, (v) => { visibleTeamStatKeys = v; }, () => renderTeamSummary(visibleMatches, visiblePlayerStats));

    renderTrendSection(visibleMatches, visiblePlayerStats, visibleOpponentStats);

    lastPlayerRows = computePlayerAverages(visiblePlayerStats, playersByIdCache, allMatchAttendanceCache.filter((a) => visibleIds.has(a.match_id)));
    pmmCtx = { matches: visibleMatches, stats: visiblePlayerStats, attended: allMatchAttendanceCache.filter((a) => visibleIds.has(a.match_id)) };
    renderPlayerSection();
    setupColumnsMenu("player-columns-btn", "player-columns-panel", `pivot_stats_player_cols_${currentOrgId}`, () => visiblePlayerStatKeys, (v) => { visiblePlayerStatKeys = v; }, renderPlayerSection);

    lastOpponentRows = computeOpponentBreakdown(visibleMatches);
    renderOpponentTable();

    renderAnalysis(visibleMatches, visiblePlayerStats, allMatchAttendanceCache.filter((a) => visibleIds.has(a.match_id)));
  }

  // ============================================================================
  // 12. TEAM SUMMARY
  // Wins, losses, points for and against, and team averages.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Resultado de un partido: mismo criterio que la insignia de Match day
  // (W/L/D, o "—" si todavía no se metió el marcador).
  // -----------------------------------------------------------------------
  function matchResult(m) {
    if (m.team_score == null || m.opponent_score == null) return null;
    if (m.team_score === m.opponent_score) return "D";
    return m.team_score > m.opponent_score ? "W" : "L";
  }

  function average(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null; }

  // -----------------------------------------------------------------------
  // "¿Esta fila cuenta como que el jugador JUGÓ este partido?" -- no basta
  // con que exista la fila en match_player_stats: "called up" (convocado)
  // no es lo mismo que "jugó". Mismo criterio que ronda44 (has_stat_data)
  // para el import de Excel, aplicado aquí también al guardado manual de
  // Match day -- un jugador convocado pero sin minutos/stats/participación
  // real no debe contar como un partido jugado en el promedio de temporada
  // (Dani: "Amadou solo tiene un partido, no tiene dos").
  //
  // Fix posterior (Dani, captura de Player averages: "hay gente que no ha
  // jugado partidos y pone 1"): made_1/made_2/made_3 NO son como
  // minutes/periods_played -- en match.html, el guardado de Match day les
  // pone 0 por DEFECTO a TODOS los jugadores convocados (jueguen o no;
  // ver statsByPlayer[...] = {..., made_1: 0, made_2: 0, made_3: 0}), así
  // que casi nunca están realmente en null en la base de datos. Antes,
  // "no es null" se trataba como señal de que jugó -- pero un 0 puesto
  // por defecto no es una señal de nada, y por eso un jugador convocado
  // pero que nunca pisó la cancha (Mathieu Collet, Leti Spasojevic-Knapp,
  // etc. en la captura de Dani) salía con GP=1 igual. made_1/2/3 van
  // ahora en el mismo grupo que points/rebounds/assists/fouls: solo un
  // valor DISTINTO DE CERO cuenta como señal real de haber jugado (igual
  // que ya hacía `has_stat_data` del import de Excel en ronda44, que
  // siempre trató a estos tres igual que a points/rebounds/assists/
  // fouls). minutes/periods_played sí se quedan en el otro grupo: esos
  // dos de verdad quedan en null salvo que alguien escriba un número a
  // mano, así que "no es null" sigue siendo una señal real ahí.
  // -----------------------------------------------------------------------
  function hasRealPlayData(r) {
    if (r.started) return true;
    if ((r.points || 0) !== 0 || (r.rebounds || 0) !== 0 || (r.assists || 0) !== 0 || (r.fouls || 0) !== 0) return true;
    if ((r.made_1 || 0) !== 0 || (r.made_2 || 0) !== 0 || (r.made_3 || 0) !== 0) return true;
    if (r.minutes !== null && r.minutes !== undefined) return true;
    if (r.periods_played !== null && r.periods_played !== undefined) return true;
    if (r.periods_sub !== null && r.periods_sub !== undefined) return true;
    if (r.custom_stats && Object.keys(r.custom_stats).length > 0) return true;
    return false;
  }

  function renderTeamSummary(matches, playerStats) {
    const decided = matches.filter((m) => m.team_score != null && m.opponent_score != null);
    const wins = decided.filter((m) => m.team_score > m.opponent_score).length;
    const losses = decided.filter((m) => m.team_score < m.opponent_score).length;
    const draws = decided.length - wins - losses;
    const avgPF = average(decided.map((m) => m.team_score));
    const avgPA = average(decided.map((m) => m.opponent_score));
    const avgDiff = (avgPF != null && avgPA != null) ? avgPF - avgPA : null;

    const byMatch = {};
    playerStats.forEach((r) => { (byMatch[r.match_id] = byMatch[r.match_id] || []).push(r); });
    const gamesWithStats = Object.keys(byMatch);

    // Solo cuentan los partidos donde esa estadística se midió de verdad
    // (algún jugador con valor != 0; ver stat-measured.js). Si no hay ninguno
    // devuelve null y el tile se oculta en vez de enseñar un 0 falso.
    const measured = PPMeasured.measuredByMatch(playerStats);
    function teamAvgFor(field) {
      const perGame = [];
      gamesWithStats.forEach((mid) => {
        const rows = byMatch[mid];
        const vals = rows.map((r) => PPMeasured.value(measured, r, field)).filter((v) => v !== null);
        if (!vals.length) return;
        perGame.push(vals.reduce((a, v) => a + v, 0));
      });
      return average(perGame);
    }
    function teamAvgCustom(key) { return teamAvgFor("custom:" + key); }
    function teamAvgForDef(def) { return def.customKey ? teamAvgCustom(def.customKey) : teamAvgFor(def.id); }

    const diffClass = avgDiff == null ? "" : (avgDiff > 0 ? "pos" : (avgDiff < 0 ? "neg" : ""));
    const diffSign = avgDiff == null ? "" : (avgDiff > 0 ? "+" : "");
    const visible = visibleTeamStatKeys || new Set(allStatDefs().map((d) => d.id));
    // Tiles sin ningún dato medido: se ocultan solos (y se avisa debajo).
    const tileDefs = allStatDefs().filter((d) => visible.has(d.id));
    const withData = tileDefs.filter((d) => teamAvgForDef(d) !== null);
    const hiddenNoData = tileDefs.length - withData.length;
    const tiles = withData.map((d) => `<div class="stat-tile"><div class="stat-tile-value">${fmtAvg(teamAvgForDef(d))}</div><div class="stat-tile-label">${escapeHtml(d.label)}</div></div>`).join("");

    let html = `
      <div class="record-line">
        <span class="record-badge"><span class="w">${wins}${_t("W||win letter (record)")}</span> – <span class="l">${losses}${_t("L||loss letter (record)")}</span>${draws ? ` – <span class="d">${draws}${_t("D||draw letter (record)")}</span>` : ""}</span>
        <span class="hint">${_t(matches.length === 1 ? "{n} of {total} match has a final score" : "{n} of {total} matches have a final score", { n: decided.length, total: matches.length })}</span>
      </div>
      <div class="stat-tile-grid">
        <div class="stat-tile"><div class="stat-tile-value">${fmtAvg(avgPF)}</div><div class="stat-tile-label">Points for / game</div></div>
        <div class="stat-tile"><div class="stat-tile-value">${fmtAvg(avgPA)}</div><div class="stat-tile-label">Points allowed / game</div></div>
        <div class="stat-tile"><div class="stat-tile-value ${diffClass}">${diffSign}${fmtAvg(avgDiff)}</div><div class="stat-tile-label">Point differential</div></div>
      </div>
      <p class="section-label">Team box-score totals per game (sum of all players' tracked stats — may be lower than the official score above if some matches are missing stats). Use "Columns ▾" above to hide stats you don't log.</p>
      <div class="stat-tile-grid">${tiles || `<p class="hint">${hiddenNoData ? "No box-score stats have been recorded for these matches yet." : `No columns selected — pick at least one from "Columns ▾".`}</p>`}</div>
      ${hiddenNoData && tiles ? `<p class="hint">Stats nobody recorded in these matches are hidden automatically.</p>` : ""}
      <p class="hint" style="margin-top:12px;">No shooting percentage yet — the app only tracks shots <em>made</em> (1PM/2PM/3PM), not attempts. Averages above are makes, not accuracy.</p>
    `;
    els.teamRecordArea.innerHTML = html;
  }

  // ============================================================================
  // 13. PLAYERS: AVERAGES AND TABLE
  // Only counts matches in which the player really played, and only stats that were really recorded.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Jugador por jugador -- mismo criterio que la (oculta) "Season summary"
  // de Match day, ampliado con minutos/tiros/periodos, filtrado a filas que
  // de verdad reflejan haber jugado (ver hasRealPlayData), y con el nombre
  // sacado de players (no solo del roster actual: un jugador que ya no
  // está en el equipo pero jugó partidos esta temporada sigue contando).
  // -----------------------------------------------------------------------
  function computePlayerAverages(playerStats, playersById, attendedRows) {
    const realRows = playerStats.filter(hasRealPlayData);
    // "Medida" = algún jugador del partido tiene un valor distinto de 0 en esa
    // estadística (ver stat-measured.js). Un partido donde solo se anotaron
    // puntos NO mete ceros de rebotes/asistencias en las medias.
    const measured = PPMeasured.measuredByMatch(playerStats);
    const byPlayer = {};
    const newBucket = () => ({ gp: 0, sg: 0, played: new Set(), gs: 0, sums: {}, counts: {}, custom: {}, customCounts: {} });
    // gp (PJ) = partidos con stats reales O con asistencia Presente/Tarde; sg = solo los que tienen stats.
    // MEDIAS (Dani, 2026-12-02: «Leti ha jugado 3 partidos y solo ha metido una canasta (2 puntos): debería
    // salir 2/3, y sale 2,0»): el divisor de cada estadística son los partidos que el jugador JUGÓ (PJ) en
    // los que esa estadística se midió (algún jugador del partido tiene valor, ver stat-measured.js). Un
    // partido en que estuvo Presente y marcó 0 (fila de ceros o sin fila) es un 0 REAL y cuenta; antes solo
    // contaban las filas con algún dato distinto de 0, así que los partidos de «0 puntos» desaparecían de la
    // media y la inflaban (2/1 en vez de 2/3). Los partidos donde NADIE anotó esa estadística siguen sin
    // contar. Minutos y periodos no se tocan: sin dato = sin dato.
    (attendedRows || []).forEach((a) => {
      byPlayer[a.player_id] = byPlayer[a.player_id] || newBucket();
      byPlayer[a.player_id].played.add(a.match_id);
    });
    const rowOf = {};
    playerStats.forEach((r) => { rowOf[r.match_id + "|" + r.player_id] = r; });
    realRows.forEach((r) => {
      byPlayer[r.player_id] = byPlayer[r.player_id] || newBucket();
      const b = byPlayer[r.player_id];
      b.sg++;
      b.played.add(r.match_id);
      if (r.started) b.gs++;
      ALWAYS_ZERO_FIELDS.concat(OPTIONAL_FIELDS).forEach((f) => {
        if (PPMeasured.MATCH_FIELDS.indexOf(f) >= 0) return; // las medidas por partido se suman abajo, sobre todos los partidos jugados
        const v = PPMeasured.value(measured, r, f);
        if (v !== null) { b.sums[f] = (b.sums[f] || 0) + v; b.counts[f] = (b.counts[f] || 0) + 1; }
      });
    });
    Object.keys(byPlayer).forEach((playerId) => {
      const b = byPlayer[playerId];
      b.played.forEach((mid) => {
        const r = rowOf[mid + "|" + playerId];
        const m = measured[mid] || {};
        ALWAYS_ZERO_FIELDS.concat(OPTIONAL_FIELDS).forEach((f) => {
          if (PPMeasured.MATCH_FIELDS.indexOf(f) < 0 || !m[f]) return;
          const v = r ? PPMeasured.value(measured, r, f) : null;
          b.sums[f] = (b.sums[f] || 0) + (v === null ? 0 : v); b.counts[f] = (b.counts[f] || 0) + 1;
        });
        matchFields.forEach((f) => {
          if (!m["custom:" + f.key]) return;
          const v = r ? PPMeasured.value(measured, r, "custom:" + f.key) : null;
          b.custom[f.key] = (b.custom[f.key] || 0) + (v === null ? 0 : v); b.customCounts[f.key] = (b.customCounts[f.key] || 0) + 1;
        });
      });
    });

    return Object.keys(byPlayer).map((playerId) => {
      const b = byPlayer[playerId];
      const p = playersById[playerId];
      const row = {
        player_id: playerId,
        jersey_number: p ? p.jersey_number : "",
        name: p ? `${p.first_name} ${p.last_name}` : "(player no longer on record)",
        gp: b.played.size,
        gs: b.gs,
      };
      // "_avg" = media por partido; "_total" = suma de la temporada. Para
      // los campos opcionales, "total" también es null si nunca se
      // registró ese dato (un total de 0 sería engañoso, igual que ya
      // pasaba con la media).
      ALWAYS_ZERO_FIELDS.concat(OPTIONAL_FIELDS).forEach((f) => {
        row[f + "_avg"] = b.counts[f] ? b.sums[f] / b.counts[f] : null;
        row[f + "_total"] = b.counts[f] ? b.sums[f] : null;
      });
      matchFields.forEach((f) => {
        row["custom_" + f.key] = b.customCounts[f.key] ? b.custom[f.key] / b.customCounts[f.key] : null;
        row["custom_" + f.key + "_total"] = b.customCounts[f.key] ? b.custom[f.key] : null;
      });
      return row;
    });
  }

  const PLAYER_FIXED_COLUMNS = [
    { key: "jersey_number", label: "#", sortable: true },
    { key: "name", label: "Player", sortable: true },
    { key: "gp", label: "GP", sortable: true },
    { key: "gs", label: "GS", sortable: true },
  ];

  // "id" identifica la columna de forma estable (independiente del modo
  // avg/total, para que el orden de un click en el encabezado no se pierda
  // al cambiar de modo); "field" es el nombre real del campo a leer en la
  // fila, que sí depende del modo para las columnas de estadística.
  function playerColumns(mode) {
    const visible = visiblePlayerStatKeys || new Set(allStatDefs().map((d) => d.id));
    const fixed = PLAYER_FIXED_COLUMNS.map((c) => ({ id: c.key, field: c.key, label: c.label, sortable: c.sortable }));
    // Columnas sin ningún dato medido en el equipo: se ocultan solas (si no
    // hay filas todavía se dejan todas, para no vaciar la cabecera).
    const hasData = (d) => !lastPlayerRows.length || lastPlayerRows.some((r) => r[playerStatField(d, mode)] != null);
    const stats = allStatDefs().filter((d) => visible.has(d.id) && hasData(d)).map((d) => ({ id: d.id, field: playerStatField(d, mode), label: d.short || d.label, sortable: true }));
    return fixed.concat(stats);
  }

  function renderSortArrow(key, sortState) {
    if (sortState.key !== key) return "";
    return `<span class="sort-arrow">${sortState.dir === "asc" ? "▲" : "▼"}</span>`;
  }

  function renderPlayerTable() {
    const cols = playerColumns(playerStatsMode);
    els.playerTableHead.innerHTML = cols.map((c) => `<th class="sortable" data-id="${escapeHtml(c.id)}" data-key="${escapeHtml(c.field)}">${escapeHtml(c.label)}${renderSortArrow(c.id, playerSort)}</th>`).join("");
    els.playerTableHead.querySelectorAll("th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const id = th.dataset.id;
        if (playerSort.key === id) playerSort.dir = playerSort.dir === "asc" ? "desc" : "asc";
        else playerSort = { key: id, dir: (id === "name" || id === "jersey_number") ? "asc" : "desc" };
        renderPlayerTable();
      });
    });

    // El campo real a ordenar depende del modo actual aunque el click haya
    // quedado guardado por "id" (p.ej. "points") -- así ordenar por
    // Totales ordena de verdad por la suma, no por la media.
    const fixedIds = new Set(PLAYER_FIXED_COLUMNS.map((c) => c.key));
    const sortField = fixedIds.has(playerSort.key)
      ? playerSort.key
      : (() => { const def = allStatDefs().find((d) => d.id === playerSort.key); return def ? playerStatField(def, playerStatsMode) : "name"; })();

    const sorted = [...lastPlayerRows].sort((a, b) => {
      const av = a[sortField], bv = b[sortField];
      let cmp;
      if (typeof av === "string" || typeof bv === "string") cmp = String(av || "").localeCompare(String(bv || ""));
      else cmp = (av == null ? -Infinity : av) - (bv == null ? -Infinity : bv);
      return playerSort.dir === "asc" ? cmp : -cmp;
    });

    if (!sorted.length) {
      els.playerTableBody.innerHTML = "";
      els.playerTableEmpty.style.display = "block";
      document.getElementById("player-table").style.display = "none";
      return;
    }
    document.getElementById("player-table").style.display = "table";
    els.playerTableEmpty.style.display = "none";
    els.playerTableBody.innerHTML = sorted.map((r) => `
      <tr>
        ${cols.map((c) => {
          if (c.id === "jersey_number") return `<td>${escapeHtml(r.jersey_number || "—")}</td>`;
          if (c.id === "name") return `<td>${escapeHtml(r.name)}</td>`;
          if (c.id === "gp" || c.id === "gs") return `<td>${r[c.field]}</td>`;
          return `<td>${fmtStatCell(r[c.field], playerStatsMode)}</td>`;
        }).join("")}
      </tr>
    `).join("");
  }

  // ============================================================================
  // 14. LEADERS
  // Bar chart of the best players in one statistic.
  // ============================================================================

  // "Leaders": solo ofrece como opción las estadísticas que ya están
  // visibles en "Player averages" arriba (su propio "Columns ▾") -- se le
  // pasa la lista filtrada (defsForLeaders) en vez de allStatDefs().
  function renderPlayerBarChart(defsForLeaders) {
    // OJO: defsForLeaders puede ser legítimamente un array VACÍO (el club
    // ocultó todas las columnas en "Columns ▾") -- eso es distinto de "no
    // me pasaron nada", que es el único caso en que hay que usar
    // allStatDefs() como default. Comprobar ".length" aquí sería un bug:
    // un array vacío es falsy-ish en ese chequeo y taparía el caso real.
    const defs = defsForLeaders !== undefined ? defsForLeaders : allStatDefs();
    if (!defs.length) {
      els.leadersHeading.textContent = "Leaders";
      els.playerBarChartArea.innerHTML = `<div class="empty-state">No stats selected — pick at least one from "Columns ▾" in Player averages above.</div>`;
      return;
    }
    const def = defs.find((d) => d.id === leaderStatKey) || defs[0];
    const field = playerStatField(def, playerStatsMode);
    els.leadersHeading.textContent = playerStatsMode === "total" ? `Leaders — ${def.label} (season total)` : `Leaders — ${def.label} per game`;
    const top = lastPlayerRows.filter((p) => p.gp > 0 && p[field] != null).sort((a, b) => b[field] - a[field]).slice(0, 10);
    if (!top.length) { els.playerBarChartArea.innerHTML = `<div class="empty-state">No "${escapeHtml(def.label)}" logged yet.</div>`; return; }
    const max = Math.max(...top.map((p) => p[field]), 1);
    els.playerBarChartArea.innerHTML = top.map((p) => `
      <div class="bar-row">
        <div class="bar-row-label" title="${escapeHtml(p.name)}">${escapeHtml(p.jersey_number ? `#${p.jersey_number} ` : "")}${escapeHtml(p.name)}</div>
        <div class="bar-row-track"><div class="bar-row-fill" style="width:${Math.max(4, (p[field] / max * 100)).toFixed(1)}%;"></div></div>
        <div class="bar-row-value">${fmtStatCell(p[field], playerStatsMode)}</div>
      </div>
    `).join("");
  }

  // Vuelve a dibujar todo lo que depende de playerStatsMode/leaderStatKey/
  // visiblePlayerStatKeys SIN recalcular lastPlayerRows (los datos no
  // cambiaron, solo cómo se muestran) -- toggle avg/total, elegir otro
  // stat en Leaders, o tocar "Columns ▾" de Player averages pasan por acá.
  function renderPlayerSection() {
    renderStatsModeToggle(els.playerStatsModeToggle);
    renderStatsModeToggle(els.leaderStatsModeToggle);
    renderPlayerTable();
    renderPlayerMatches();

    const leaderDefs = allStatDefs().filter((d) => (visiblePlayerStatKeys || new Set(allStatDefs().map((d2) => d2.id))).has(d.id)
      && (!lastPlayerRows.length || lastPlayerRows.some((r) => r[playerStatField(d, playerStatsMode)] != null)));
    if (leaderDefs.length && !leaderDefs.some((d) => d.id === leaderStatKey)) leaderStatKey = leaderDefs[0].id;
    renderStatPickerRow(els.leaderStatPicker, leaderStatKey, (key) => { leaderStatKey = key; renderPlayerSection(); }, leaderDefs);
    renderPlayerBarChart(leaderDefs);
    renderPlayingTime();
  }

  // ============================================================================
  // 15. ONE PLAYER, MATCH BY MATCH
  // Every match of the chosen player.
  // ============================================================================

  // =========================================================================
  // Jugador partido a partido (Dani, 2026-12-09: «ver los diferentes partidos por jugador, y % de lo que
  // sea con respecto al equipo por jugador y partido»). Una fila por partido jugado por el jugador elegido;
  // bajo cada número, el % que supone del total del equipo ese partido. Total de equipo: para los puntos,
  // el marcador oficial (si el partido lo tiene; si no, la suma de lo apuntado a los jugadores); para el
  // resto, la suma de lo apuntado a todos los jugadores. Sin dato medido en ese partido = «—».
  // =========================================================================
  let pmmPlayerId = null, pmmShowPct = null;
  let pmmCtx = { matches: [], stats: [], attended: [] };
  const PMM_PCT_FIELDS = ["points", "rebounds", "assists", "fouls", "minutes", "made_1", "made_2", "made_3"];

  function pmmFmt(v) { return Number.isInteger(v) ? String(v) : v.toFixed(1); }

  function renderPlayerMatches() {
    const area = document.getElementById("pmm-area"), picker = document.getElementById("pmm-picker");
    if (!area || !picker) return;
    const players = (lastPlayerRows || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const countEl = document.getElementById("pmm-count");
    if (pmmShowPct === null) { try { pmmShowPct = localStorage.getItem(`pivot_stats_pmm_pct_${currentOrgId}`) !== "false"; } catch (e) { pmmShowPct = true; } }
    const cb = document.getElementById("pmm-show-pct");
    cb.checked = pmmShowPct;
    cb.onchange = () => { pmmShowPct = cb.checked; try { localStorage.setItem(`pivot_stats_pmm_pct_${currentOrgId}`, String(pmmShowPct)); } catch (e) { /* no pasa nada */ } renderPlayerMatches(); };
    if (!players.length) {
      picker.innerHTML = ""; if (countEl) countEl.textContent = "";
      area.innerHTML = `<p class="hint">${escapeHtml(_t("No stats recorded for any player yet this season."))}</p>`; return;
    }
    if (!players.some((r) => r.player_id === pmmPlayerId)) pmmPlayerId = players.slice().sort((a, b) => (b.points_avg ?? -1) - (a.points_avg ?? -1))[0].player_id;
    const plabel = (r) => (r.jersey_number ? `#${r.jersey_number} ` : "") + r.name;
    picker.innerHTML = players.map((r) => `<button type="button" class="pill-choice${r.player_id === pmmPlayerId ? " active" : ""}" data-pid="${escapeHtml(String(r.player_id))}">${escapeHtml(plabel(r))}</button>`).join("");
    picker.querySelectorAll(".pill-choice").forEach((b) => b.addEventListener("click", () => {
      const raw = players.find((r) => String(r.player_id) === b.dataset.pid);
      if (raw) { pmmPlayerId = raw.player_id; renderPlayerMatches(); }
    }));
    const me = players.find((r) => r.player_id === pmmPlayerId);
    
    const { matches, stats, attended } = pmmCtx;
    const measured = PPMeasured.measuredByMatch(stats);
    const byMatch = {}, rowOf = {};
    stats.forEach((r) => { (byMatch[r.match_id] = byMatch[r.match_id] || []).push(r); if (r.player_id === pmmPlayerId) rowOf[r.match_id] = r; });
    const played = new Set();
    stats.forEach((r) => { if (r.player_id === pmmPlayerId && hasRealPlayData(r)) played.add(r.match_id); });
    (attended || []).forEach((a) => { if (a.player_id === pmmPlayerId) played.add(a.match_id); });
    const ms = matches.filter((m) => played.has(m.id)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (countEl) countEl.textContent = plabel(me) + " — " + _t("Played {n} of {total} matches", { n: ms.length, total: matches.length });
    if (!ms.length) { area.innerHTML = `<p class="hint">${escapeHtml(_t("This player has not played any of the selected matches."))}</p>`; return; }

    const defs = allStatDefs().filter((d) => (visiblePlayerStatKeys || new Set(allStatDefs().map((d2) => d2.id))).has(d.id))
      .map((d) => ({ d, f: d.customKey ? "custom:" + d.customKey : d.id }));
    const isGated = (f) => f.indexOf("custom:") === 0 || PPMeasured.MATCH_FIELDS.indexOf(f) >= 0;
    const val = (m, f) => {
      const r = rowOf[m.id];
      let v = r ? PPMeasured.value(measured, r, f) : null;
      if (v === null && isGated(f) && measured[m.id] && measured[m.id][f]) v = 0;   // jugó y no apuntó nada, pero ese dato sí se midió: es un 0 real
      return v;
    };
    const team = (m, f) => {
      if (f === "points" && m.team_score !== null && m.team_score !== undefined) return Number(m.team_score);
      let sum = 0, any = false;
      (byMatch[m.id] || []).forEach((r) => { const v = PPMeasured.value(measured, r, f); if (v !== null) { sum += v; any = true; } });
      return any ? sum : null;
    };
    const hasPct = (f) => PMM_PCT_FIELDS.indexOf(f) >= 0 || f.indexOf("custom:") === 0;
    const cols = defs.map((c) => {
      const cells = ms.map((m) => { const v = val(m, c.f); const t = hasPct(c.f) ? team(m, c.f) : null; return { v, pct: v !== null && t !== null && t > 0 ? (v / t) * 100 : null, t }; });
      return Object.assign({}, c, { cells });
    }).filter((c) => c.cells.some((x) => x.v !== null));
    if (!cols.length) { area.innerHTML = `<p class="hint">${escapeHtml(_t("No stats recorded for any player yet this season."))}</p>`; return; }

    const showPct = pmmShowPct;
    const cell = (v, pct) => `<td>${v === null ? "—" : `<span class="pmm-v">${pmmFmt(v)}</span>`}${showPct && v !== null && pct !== null ? `<span class="pmm-pct">${Math.round(pct)}%</span>` : ""}</td>`;
    const letter = (r) => (r === "W" ? _t("W||win letter (record)") : r === "L" ? _t("L||loss letter (record)") : _t("D||draw letter (record)"));
    const body = ms.map((m, i) => {
      const r = matchResult(m);
      const res = r ? `<span class="${r === "W" ? "an-pos" : r === "L" ? "an-neg" : ""}">${letter(r)} ${m.team_score}–${m.opponent_score}</span>` : "—";
      const opp = `${m.home_away === "away" || m.location === "away" ? "@" : "vs"} ${m.opponent || "?"}`;
      return `<tr><td class="pmm-l">${escapeHtml(formatDateDisplay(m.date))}</td><td class="pmm-l">${escapeHtml(opp)}</td><td class="pmm-l">${res}</td>${cols.map((c) => cell(c.cells[i].v, c.cells[i].pct)).join("")}</tr>`;
    });
    // Total: suma del jugador y % sobre la suma del equipo en esos mismos partidos. Media: media de los partidos con dato y media de sus %.
    const totalCells = cols.map((c) => {
      const used = c.cells.filter((x) => x.v !== null);
      const sum = used.reduce((a, x) => a + x.v, 0);
      const withTeam = c.cells.filter((x) => x.v !== null && x.t !== null && x.t > 0);
      const tsum = withTeam.reduce((a, x) => a + x.t, 0), psum = withTeam.reduce((a, x) => a + x.v, 0);
      return cell(used.length ? sum : null, tsum > 0 ? (psum / tsum) * 100 : null);
    });
    const avgCells = cols.map((c) => {
      const used = c.cells.filter((x) => x.v !== null), pcts = c.cells.filter((x) => x.pct !== null);
      return cell(used.length ? used.reduce((a, x) => a + x.v, 0) / used.length : null, pcts.length ? pcts.reduce((a, x) => a + x.pct, 0) / pcts.length : null);
    });
    const head = [_t("Date"), _t("Match"), _t("Result")].concat(cols.map((c) => c.d.short));
    area.innerHTML = `<div class="table-scroll"><table class="an-table pmm-table"><thead><tr>${head.map((h, i) => `<th${i < 3 ? ' class="pmm-l"' : ""}>${escapeHtml(h)}</th>`).join("")}</tr></thead>
      <tbody>${body.join("")}<tr class="pmm-sum"><td colspan="3" class="pmm-l">${escapeHtml(_t("Total"))}</td>${totalCells.join("")}</tr><tr class="pmm-sum"><td colspan="3" class="pmm-l">${escapeHtml(_t("Average"))}</td>${avgCells.join("")}</tr></tbody></table></div>`;
  }

  // ============================================================================
  // 16. PLAYING TIME BALANCE
  // Compares periods or minutes and marks players far below the team average.
  // ============================================================================

  // Reparto del tiempo de juego: periodos por partido (o minutos si no hay
  // periodos) entre los jugadores con datos medidos. La bandera marca a quien
  // está por debajo de la mitad de la media del equipo -- es un aviso para
  // mirar (lesiones, incorporaciones tardías...), no un veredicto.
  function renderPlayingTime() {
    const area = document.getElementById("playtime-area"), hint = document.getElementById("playtime-hint");
    if (!area) return;
    const rows = lastPlayerRows || [];
    const metric = rows.some((r) => r.periods_played_avg != null) ? "periods_played" : (rows.some((r) => r.minutes_avg != null) ? "minutes" : null);
    if (!metric) {
      hint.textContent = _t("Periods or minutes per player will show up here once you record them in Match day.");
      area.innerHTML = ""; return;
    }
    const isPer = metric === "periods_played";
    hint.textContent = isPer
      ? _t("Periods played per match, from what you record in Match day. A flag marks players below half the team average — worth a look, not a verdict (injuries, late arrivals…).")
      : _t("Minutes played per match, from what you record in Match day. A flag marks players below half the team average — worth a look, not a verdict (injuries, late arrivals…).");
    const withData = rows.filter((r) => r[metric + "_avg"] != null).sort((a, b) => b[metric + "_avg"] - a[metric + "_avg"]);
    const totalSum = withData.reduce((a, r) => a + (r[metric + "_total"] || 0), 0);
    const mean = withData.reduce((a, r) => a + r[metric + "_avg"], 0) / (withData.length || 1);
    const max = Math.max(...withData.map((r) => r[metric + "_avg"]), 0.0001);
    const nodata = rows.filter((r) => r[metric + "_avg"] == null && r.gp > 0).length;
    area.innerHTML = withData.map((r) => {
      const v = r[metric + "_avg"], share = totalSum ? Math.round(((r[metric + "_total"] || 0) / totalSum) * 100) : 0;
      const low = withData.length > 1 && v < mean * 0.5;
      return `<div class="bar-row"><div class="bar-row-label" title="${escapeHtml(r.name)}">${escapeHtml(r.jersey_number ? `#${r.jersey_number} ` : "")}${escapeHtml(r.name)}</div>
        <div class="bar-row-track"><div class="bar-row-fill" style="width:${Math.max(3, v / max * 100).toFixed(1)}%;${low ? "background:#b45309;" : ""}"></div></div>
        <div class="bar-row-value">${fmtAvg(v)} · ${share}%${low ? ` <span title="${escapeHtml(_t("Below half the team average"))}">⚑</span>` : ""}</div></div>`;
    }).join("") + `<p class="hint" style="margin-top:10px;">${escapeHtml(_t("Team average: {avg} per match. Share = percentage of all the {unit} recorded.", { avg: fmtAvg(mean), unit: isPer ? _t("periods") : _t("minutes") }))}${nodata ? " " + escapeHtml(_t(nodata === 1 ? "{n} player has played but has none recorded." : "{n} players have played but have none recorded.", { n: nodata })) : ""}</p>`;
  }

  // ============================================================================
  // 17. TRENDS OVER THE SEASON
  // One small chart per chosen statistic, as totals or as difference with the opponent.
  // ============================================================================

  // Redondea hacia arriba a un número "bonito" para los ticks del eje Y
  // (1/2/5 × una potencia de 10) -- evita ejes con "37.4" de máximo.
  function niceCeil(v) {
    if (!(v > 0)) return 1;
    const pow = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / pow;
    const niceN = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return niceN * pow;
  }

  // -----------------------------------------------------------------------
  // Serie de datos del gráfico de tendencia según la estadística elegida.
  // "points" usa el marcador oficial (siempre fiable); el resto suma lo
  // registrado por jugador (y por jugador rival, si hay algo registrado
  // del rival) en cada partido -- solo se incluyen los partidos que
  // tengan AL MENOS una fila de stats (si nadie anotó nada, no hay nada
  // que dibujar para ese partido).
  // -----------------------------------------------------------------------
  function buildTrendSeries(statKey, matches, playerStats, opponentStats) {
    const def = allStatDefs().find((d) => d.id === statKey) || STAT_DEFS[0];
    if (statKey === "points") {
      const decided = matches.filter((m) => m.team_score != null && m.opponent_score != null);
      return {
        hasOpp: true,
        ownLabel: _t("Points for"), oppLabel: _t("Points allowed"),
        games: decided.map((m) => ({ label: formatDateDisplay(m.date), opponent: m.opponent || "?", title: `${formatDateDisplay(m.date)} vs ${m.opponent || "?"}`, own: m.team_score, opp: m.opponent_score })),
      };
    }
    const byMatch = {};
    playerStats.forEach((r) => { (byMatch[r.match_id] = byMatch[r.match_id] || []).push(r); });
    const byMatchOpp = {};
    opponentStats.forEach((r) => { (byMatchOpp[r.match_id] = byMatchOpp[r.match_id] || []).push(r); });
    const hasOpp = opponentStats.length > 0;
    function sumFor(rows) {
      if (!rows) return 0;
      if (def.customKey) return rows.reduce((a, r) => a + ((r.custom_stats && Number(r.custom_stats[def.customKey])) || 0), 0);
      return rows.reduce((a, r) => a + (r[def.id] == null ? 0 : Number(r[def.id])), 0);
    }
    // Solo los partidos donde esa estadística se midió de verdad (si nadie
    // anotó rebotes en un partido, no se dibuja un "0 rebotes" falso).
    const measured = PPMeasured.measuredByMatch(playerStats);
    const fieldId = def.customKey ? "custom:" + def.customKey : def.id;
    const gated = !!def.customKey || PPMeasured.MATCH_FIELDS.indexOf(def.id) >= 0;
    const gamesWithStats = matches.filter((m) => byMatch[m.id] && (!gated || (measured[m.id] && measured[m.id][fieldId]))); // conserva el orden cronológico de `matches`
    return {
      hasOpp,
      ownLabel: hasOpp ? _t("{stat} (own team)", { stat: _t(def.label) }) : _t(def.label), oppLabel: _t("{stat} (opponent)", { stat: _t(def.label) }),
      games: gamesWithStats.map((m) => ({
        label: formatDateDisplay(m.date), opponent: m.opponent || "?", title: `${formatDateDisplay(m.date)} vs ${m.opponent || "?"}`,
        own: sumFor(byMatch[m.id]), opp: hasOpp ? sumFor(byMatchOpp[m.id]) : null,
      })),
    };
  }

  // -----------------------------------------------------------------------
  // Gráfico de tendencia -- SVG a mano (sin librería), con ejes de verdad
  // (Dani: "no hay ejes, en los ejes se debería poner los días o los
  // partidos"): eje Y con 5 marcas numéricas + líneas de cuadrícula, eje X
  // con la fecha de cada partido (recortado a ~6 etiquetas si hay muchos
  // partidos, para que no se amontonen).
  // -----------------------------------------------------------------------
  // Barras agrupadas (una por partido, dos si hay datos del rival) en vez
  // de la línea de antes -- Dani pidió otra opción porque con pocos
  // partidos una línea de 2 puntos se veía muy vacía. Hecho en HTML/CSS
  // normal, sin SVG: así se evita de raíz todo el lío de los fixes
  // anteriores (un <text>/<rect> dentro de un viewBox con
  // preserveAspectRatio="none" se escala distinto en X que en Y) -- acá
  // las alturas son simples porcentajes de CSS, nada que se pueda
  // distorsionar según el ancho real de la tarjeta.
  // Un número con 1 decimal como mucho, nunca ".0" de más en un entero --
  // compartido por los dos modos (total/diff) del gráfico de tendencia.
  function fmtTrendVal(v) { return v % 1 === 0 ? String(v) : v.toFixed(1); }

  // Color por stat en modo "Total" (Dani: "cada vez que hay un nuevo
  // graph hay un color diferente") -- orden FIJO, nunca cíclico al azar
  // (regla de la skill de dataviz), asignado por la posición de cada stat
  // en allStatDefs() para que sea siempre la misma combinación. "Points"
  // se queda con el mismo naranja de marca que ya usa el resto de la app
  // (es el stat por defecto -- así no cambia nada para quien no toca el
  // picker); el resto usa 6 tonos más del set categórico de la skill
  // (validados con scripts/validate_palette.js: todos los checks pasan
  // en el fondo claro de la app). El rojo puro queda afuera de este set
  // a propósito -- Dani pidió reservarlo para "vas perdiendo" en modo
  // Differential, sin que se confunda con la identidad de un stat.
  const TREND_OWN_PALETTE = ["#ec6718", "#2a78d6", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"];
  function trendOwnColor(def) {
    const idx = allStatDefs().findIndex((d) => d.id === def.id);
    return TREND_OWN_PALETTE[(idx < 0 ? 0 : idx) % TREND_OWN_PALETTE.length];
  }
  // Modo "Differential": el color SIEMPRE significa lo mismo (vas
  // ganando / vas perdiendo esa estadística ese partido) sin importar el
  // stat elegido -- Dani lo pidió explícitamente ("ganar verde, perder
  // rojo"), así que a diferencia del color por stat de arriba, estos dos
  // NO varían.
  const TREND_DIFF_AHEAD_COLOR = "#0ca30c";
  const TREND_DIFF_BEHIND_COLOR = "#d03b3b";

  // Mini-gráfico en modo "Total": una barra por partido (dos si se
  // incluye al rival) -- es el gráfico de barras agrupadas de la vuelta
  // anterior, ahora reutilizado una vez por cada stat elegido.
  function renderTrendTotalBars(def, series, showOpp) {
    const games = series.games;
    const ownColor = trendOwnColor(def);
    const allVals = games.flatMap((g) => (showOpp ? [g.own, g.opp] : [g.own]));
    const maxVal = niceCeil(Math.max(...allVals, 1));
    const n = games.length;
    const pctFor = (v) => Math.max(0, Math.min(100, (v / maxVal) * 100)).toFixed(2) + "%";
    const yTicks = [1, 0.75, 0.5, 0.25, 0].map((f) => maxVal * f);
    const yLabelsHtml = yTicks.map((v) => `<span class="trend-axis-label">${fmtTrendVal(v)}</span>`).join("");
    const gridlinesHtml = yTicks.map(() => `<div class="trend-gridline"></div>`).join("");
    const showValueLabels = n <= 8;

    const barsHtml = games.map((g) => {
      const ownBar = `<div class="trend-bar" style="height:${pctFor(g.own)}; background:${ownColor};" title="${escapeHtml(g.title)}: ${escapeHtml(series.ownLabel)} ${fmtTrendVal(g.own)}" tabindex="0">${showValueLabels ? `<span class="trend-bar-value">${fmtTrendVal(g.own)}</span>` : ""}</div>`;
      const oppBar = showOpp ? `<div class="trend-bar" style="height:${pctFor(g.opp)}; background:#2a2456;" title="${escapeHtml(g.title)}: ${escapeHtml(series.oppLabel)} ${fmtTrendVal(g.opp)}" tabindex="0">${showValueLabels ? `<span class="trend-bar-value">${fmtTrendVal(g.opp)}</span>` : ""}</div>` : "";
      return `<div class="trend-bar-group">${ownBar}${oppBar}</div>`;
    }).join("");

    const legendHtml = showOpp ? `
      <div class="chart-legend">
        <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:${ownColor}"></span>${escapeHtml(series.ownLabel)}</span>
        <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:#2a2456"></span>${escapeHtml(series.oppLabel)}</span>
      </div>` : "";
    let note = "";
    if (!series.hasOpp) note = " No opponent data logged for this stat yet, so only your own team is shown.";
    else if (!showOpp) note = " Opponent hidden — check \"Include opponent\" above to compare.";

    return { legendHtml, gridlinesHtml, yLabelsHtml, barsHtml, note, games };
  }

  // Mini-gráfico en modo "Differential": una barra por partido que crece
  // hacia ARRIBA desde una línea de cero si ganaste ese stat ese partido,
  // o hacia ABAJO si lo perdiste -- lo que pidió Dani con su ejemplo
  // ("-25" el primer partido, "-2" el segundo): tu valor menos el del
  // rival, no el valor total de cada uno. Verde/rojo fijos (ver
  // TREND_DIFF_*_COLOR) -- no cambian según el stat elegido, a propósito.
  function renderTrendDiffBars(def, series) {
    const games = series.games;
    const diffs = games.map((g) => ({ ...g, diff: g.own - g.opp }));
    const maxAbs = niceCeil(Math.max(...diffs.map((g) => Math.abs(g.diff)), 1));
    const n = diffs.length;
    const pctFor = (v) => Math.max(0, Math.min(100, (Math.abs(v) / maxAbs) * 100)).toFixed(2) + "%";
    const fmtSigned = (v) => (v > 0 ? "+" + fmtTrendVal(v) : fmtTrendVal(v));
    const yTicks = [maxAbs, maxAbs / 2, 0, -maxAbs / 2, -maxAbs];
    const yLabelsHtml = yTicks.map((v) => `<span class="trend-axis-label">${v > 0 ? "+" : ""}${fmtTrendVal(v)}</span>`).join("");
    const gridlinesHtml = yTicks.map((v) => `<div class="trend-gridline${v === 0 ? " trend-gridline-zero" : ""}"></div>`).join("");
    const showValueLabels = n <= 8;

    const barsHtml = diffs.map((g) => {
      const positive = g.diff >= 0;
      const color = positive ? TREND_DIFF_AHEAD_COLOR : TREND_DIFF_BEHIND_COLOR;
      const labelHtml = showValueLabels ? `<span class="trend-bar-value${positive ? "" : " trend-bar-value-below"}">${fmtSigned(g.diff)}</span>` : "";
      const bar = `<div class="trend-bar" style="height:${pctFor(g.diff)}; background:${color};" title="${escapeHtml(g.title)}: ${escapeHtml(series.ownLabel)} ${fmtTrendVal(g.own)} vs ${escapeHtml(series.oppLabel)} ${fmtTrendVal(g.opp)} (${fmtSigned(g.diff)})" tabindex="0">${labelHtml}</div>`;
      return `<div class="trend-bar-group trend-diff-group">
        <div class="trend-diff-half trend-diff-half-top">${positive ? bar : ""}</div>
        <div class="trend-diff-half trend-diff-half-bottom">${positive ? "" : bar}</div>
      </div>`;
    }).join("");

    const legendHtml = `
      <div class="chart-legend">
        <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:${TREND_DIFF_AHEAD_COLOR}"></span>You ahead</span>
        <span class="chart-legend-item"><span class="chart-legend-swatch" style="background:${TREND_DIFF_BEHIND_COLOR}"></span>Opponent ahead</span>
      </div>`;

    return { legendHtml, gridlinesHtml, yLabelsHtml, barsHtml, note: "", games };
  }

  // Un mini-gráfico completo (título + leyenda + ejes + barras + fechas)
  // para UN stat -- renderTrendChart() llama a esto una vez por cada stat
  // elegido en el picker, así nunca se mezclan dos escalas distintas
  // (puntos y triples, por ejemplo) en el mismo gráfico.
  function renderTrendMiniChart(def, matches, playerStats, opponentStats) {
    const series = buildTrendSeries(def.id, matches, playerStats, opponentStats);
    const CHART_PX_HEIGHT = 190;
    const titleSuffix = trendViewMode === "diff" ? " " + _t("— differential (you − opponent)") : "";

    if (!series.games.length) {
      return `<div class="trend-mini-chart"><div class="trend-mini-title">${escapeHtml(def.label)}</div><div class="empty-state">Nothing logged for this stat yet this season.</div></div>`;
    }
    if (trendViewMode === "diff" && !series.hasOpp) {
      return `<div class="trend-mini-chart"><div class="trend-mini-title">${escapeHtml(_t(def.label))}${titleSuffix}</div><div class="empty-state">${_t('No opponent data logged for {stat} yet, so a differential can\'t be calculated. Switch to "Total" to see your own numbers, or log opponent stats for this field.', { stat: escapeHtml(_t(def.label)).toLowerCase() })}</div></div>`;
    }

    const showOpp = trendIncludeOpponent && series.hasOpp;
    const chart = trendViewMode === "diff" ? renderTrendDiffBars(def, series) : renderTrendTotalBars(def, series, showOpp);

    // Eje X: nombre del rival en vertical, uno por partido -- a diferencia
    // de la fecha horizontal de antes, el texto rotado ocupa poco ancho,
    // así que entran todos sin recortar ni amontonarse (la fecha sigue
    // disponible al pasar el mouse/tocar la barra, vía el `title` de
    // arriba, sin cambios).
    const xLabelsHtml = chart.games.map((g) => `<span class="trend-x-label"><span class="trend-x-label-text" title="${escapeHtml(g.title)}">${escapeHtml(g.opponent)}</span></span>`).join("");

    return `
      <div class="trend-mini-chart">
        <div class="trend-mini-title">${escapeHtml(_t(def.label))}${titleSuffix}</div>
        ${chart.legendHtml}
        <div class="trend-chart-grid" style="height:${CHART_PX_HEIGHT}px;">
          <div class="trend-y-axis">${chart.yLabelsHtml}</div>
          <div class="trend-plot">
            <div class="trend-gridlines">${chart.gridlinesHtml}</div>
            <div class="trend-bars-row">${chart.barsHtml}</div>
          </div>
        </div>
        <div class="trend-x-axis">
          <div></div>
          <div class="trend-x-labels">${xLabelsHtml}</div>
        </div>
        ${chart.note ? `<p class="hint" style="margin-top:8px;">${chart.note}</p>` : ""}
      </div>
    `;
  }

  // Dibuja un mini-gráfico por cada stat elegido (apilados), en vez de un
  // solo gráfico -- Dani pidió poder elegir varios a la vez (p.ej. puntos
  // Y triples), y mezclarlos en una sola escala aplastaría al que tenga
  // números más chicos (triples llega a ~15, puntos a ~100).
  function renderTrendChart(matches, playerStats, opponentStats) {
    lastVisibleMatches = matches; lastVisiblePlayerStats = playerStats; lastVisibleOpponentStats = opponentStats;
    const defs = allStatDefs().filter((d) => trendStatKeys.has(d.id)); // orden estable (el de allStatDefs()), no el de cuándo se tocó cada pill
    if (!defs.length) { els.trendChartArea.innerHTML = `<div class="empty-state">Pick at least one stat above.</div>`; return; }

    const chartsHtml = defs.map((def) => renderTrendMiniChart(def, matches, playerStats, opponentStats)).join("");
    els.trendChartArea.innerHTML = chartsHtml + `<p class="hint" style="margin-top:2px;">Hover (or tab to) a bar to see the exact match and value. Left = earliest, right = most recent.</p>`;
  }

  // ============================================================================
  // 18. OPPONENTS
  // Results grouped by the opponent's name as it was typed.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Desglose por rival -- agrupado por el nombre tal cual se escribió en
  // cada partido (no hay un registro separado de "equipos rivales", así
  // que dos grafías distintas del mismo rival cuentan como rivales
  // distintos -- igual que en el resto de la app).
  // -----------------------------------------------------------------------
  function computeOpponentBreakdown(matches) {
    const decided = matches.filter((m) => m.team_score != null && m.opponent_score != null);
    const byOpponent = {};
    decided.forEach((m) => {
      const key = (m.opponent || "").trim() || "(no opponent set)";
      byOpponent[key] = byOpponent[key] || { opponent: key, gp: 0, w: 0, l: 0, d: 0, pf: [], pa: [], lastDate: null };
      const b = byOpponent[key];
      b.gp++;
      const res = matchResult(m);
      if (res === "W") b.w++; else if (res === "L") b.l++; else if (res === "D") b.d++;
      b.pf.push(m.team_score); b.pa.push(m.opponent_score);
      if (!b.lastDate || m.date > b.lastDate) b.lastDate = m.date;
    });
    return Object.values(byOpponent).map((b) => ({
      opponent: b.opponent, gp: b.gp, w: b.w, l: b.l, d: b.d,
      pf_avg: average(b.pf), pa_avg: average(b.pa),
      diff_avg: average(b.pf) - average(b.pa),
      last_date: b.lastDate,
    }));
  }

  const OPPONENT_COLUMNS = [
    { key: "opponent", label: "Opponent" },
    { key: "gp", label: "GP" },
    { key: "w", label: "W||win letter (record)" },
    { key: "l", label: "L||loss letter (record)" },
    { key: "d", label: "D||draw letter (record)" },
    { key: "pf_avg", label: "PF/G" },
    { key: "pa_avg", label: "PA/G" },
    { key: "diff_avg", label: "Diff/G" },
    { key: "last_date", label: "Last played" },
  ];

  function renderOpponentTable() {
    els.opponentTableHead.innerHTML = OPPONENT_COLUMNS.map((c) => `<th class="sortable" data-key="${c.key}">${escapeHtml(_t(c.label))}${renderSortArrow(c.key, opponentSort)}</th>`).join("");
    els.opponentTableHead.querySelectorAll("th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.key;
        if (opponentSort.key === key) opponentSort.dir = opponentSort.dir === "asc" ? "desc" : "asc";
        else opponentSort = { key, dir: key === "opponent" ? "asc" : "desc" };
        renderOpponentTable();
      });
    });

    const sorted = [...lastOpponentRows].sort((a, b) => {
      const av = a[opponentSort.key], bv = b[opponentSort.key];
      let cmp;
      if (typeof av === "string" || typeof bv === "string") cmp = String(av || "").localeCompare(String(bv || ""));
      else cmp = (av == null ? -Infinity : av) - (bv == null ? -Infinity : bv);
      return opponentSort.dir === "asc" ? cmp : -cmp;
    });

    if (!sorted.length) {
      els.opponentTableBody.innerHTML = "";
      els.opponentTableEmpty.style.display = "block";
      document.getElementById("opponent-table").style.display = "none";
      return;
    }
    document.getElementById("opponent-table").style.display = "table";
    els.opponentTableEmpty.style.display = "none";
    els.opponentTableBody.innerHTML = sorted.map((r) => `
      <tr>
        <td>${escapeHtml(r.opponent)}</td>
        <td>${r.gp}</td>
        <td>${r.w}</td>
        <td>${r.l}</td>
        <td>${r.d}</td>
        <td>${fmtAvg(r.pf_avg)}</td>
        <td>${fmtAvg(r.pa_avg)}</td>
        <td>${r.diff_avg > 0 ? "+" : ""}${fmtAvg(r.diff_avg)}</td>
        <td>${formatDateDisplay(r.last_date)}</td>
      </tr>
    `).join("");
  }

  // ============================================================================
  // 19. ANALYSIS: SHARED PARTS
  // Limits (what is a close game, minimum minutes) and small drawing helpers.
  // ============================================================================

  // =========================================================================
  // Pestaña "Analysis" (2026-12-03): de dónde vienen los puntos, producción por
  // minuto, márgenes / partidos igualados y rendimiento del equipo con y sin
  // cada jugador. Todo se calcula en el navegador con lo que ya está cargado
  // (matches + match_player_stats + asistencia); no pide nada nuevo a Supabase.
  // Mismas reglas que el resto de la página: una estadística solo cuenta en los
  // partidos donde se midió de verdad (stat-measured.js) y "jugó" = hasRealPlayData
  // o Presente/Tarde en la asistencia.
  // =========================================================================
  const AN_CLOSE_MARGIN = 5;        // partido igualado: diferencia de hasta 5 puntos
  const AN_BLOWOUT_MARGIN = 15;     // paliza: 15 o más
  const AN_MIN_RATE_MINUTES = 20;   // minutos mínimos para enseñar la producción por minuto de un jugador
  const AN_MIN_WITH_WITHOUT = 3;    // partidos mínimos CON y SIN el jugador para compararlos
  let anRateBase = 10;              // "por 10 min" o "por 40 min"
  let lastAnalysis = null;

  function anPlayerLabel(playerId) {
    const p = playersByIdCache[playerId];
    if (!p) return _t("(player no longer on record)");
    return (p.jersey_number ? `#${p.jersey_number} ` : "") + `${p.first_name || ""} ${p.last_name || ""}`.trim();
  }
  function anSigned(v, decimals) { if (v === null || v === undefined || Number.isNaN(v)) return "—"; return (v > 0 ? "+" : "") + fmtAvg(v, decimals); }
  function anPct(n, d) { return d > 0 ? Math.round((n / d) * 100) : 0; }
  function anRecord(w, l, d) { return `${w}${_t("W||win letter (record)")} – ${l}${_t("L||loss letter (record)")}${d ? ` – ${d}${_t("D||draw letter (record)")}` : ""}`; }
  function anTile(value, label, cls) { return `<div class="an-tile"><div class="an-tile-value ${cls || ""}">${value}</div><div class="an-tile-label">${escapeHtml(label)}</div></div>`; }
  function anTable(headCells, bodyRows) {
    return `<div class="table-scroll"><table class="an-table"><thead><tr>${headCells.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${bodyRows.join("")}</tbody></table></div>`;
  }

  // Datos de análisis por jugador (todos los que jugaron al menos un partido, los mismos que en "Player averages").
  let anCompareIds = null;   // null = todavía no se ha elegido nada (se proponen los 3 que más anotan)

  function anPlayerRows() {
    return (lastPlayerRows || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }

  function anCompute(matches, playerStats, attendedRows) {
    const measured = PPMeasured.measuredByMatch(playerStats);
    // 1) tiros: puntos por tipo, solo en partidos donde se apuntaron tiros metidos
    const shotMatches = new Set(matches.filter((m) => { const o = measured[m.id]; return o && (o.made_1 || o.made_2 || o.made_3); }).map((m) => m.id));
    const shot = { matchIds: shotMatches, tot: { 1: 0, 2: 0, 3: 0 }, per: {} };
    playerStats.forEach((r) => {
      if (!shotMatches.has(r.match_id)) return;
      const a = Number(r.made_1) || 0, b = Number(r.made_2) || 0, c = Number(r.made_3) || 0;
      if (!a && !b && !c) return;
      shot.tot[1] += a; shot.tot[2] += b * 2; shot.tot[3] += c * 3;
      const p = shot.per[r.player_id] || (shot.per[r.player_id] = { 1: 0, 2: 0, 3: 0 });
      p[1] += a; p[2] += b * 2; p[3] += c * 3;
    });
    // 2) minutos y estadísticas en los partidos donde se apuntaron los minutos del jugador
    const FIELDS = ["points", "rebounds", "assists", "fouls"];
    const rate = {};
    playerStats.forEach((r) => {
      const min = Number(r.minutes);
      if (r.minutes === null || r.minutes === undefined || r.minutes === "" || !(min > 0)) return;
      const b = rate[r.player_id] || (rate[r.player_id] = { min: 0, per: {} });
      b.min += min;
      FIELDS.forEach((f) => {
        const v = PPMeasured.value(measured, r, f);
        if (v === null) return;
        const sp = b.per[f] || (b.per[f] = { sum: 0, min: 0 });
        sp.sum += v; sp.min += min;
      });
    });
    // 3) equipo con y sin cada jugador (partidos con marcador y donde se sabe quién jugó)
    const decided = matches.filter((m) => m.team_score != null && m.opponent_score != null);
    const playedBy = {};
    const add = (mid, pid) => { (playedBy[mid] = playedBy[mid] || new Set()).add(pid); };
    playerStats.filter(hasRealPlayData).forEach((r) => add(r.match_id, r.player_id));
    (attendedRows || []).forEach((a) => add(a.match_id, a.player_id));
    const tracked = decided.filter((m) => playedBy[m.id] && playedBy[m.id].size);
    const ww = {};
    const players = new Set(); tracked.forEach((m) => playedBy[m.id].forEach((p) => players.add(p)));
    players.forEach((pid) => {
      const w = tracked.filter((m) => playedBy[m.id].has(pid)), o = tracked.filter((m) => !playedBy[m.id].has(pid));
      const mg = (l) => (l.length ? average(l.map((m) => m.team_score - m.opponent_score)) : null);
      const wr = (l) => (l.length ? anPct(l.filter((m) => m.team_score > m.opponent_score).length, l.length) : null);
      ww[pid] = { nw: w.length, no: o.length, mw: mg(w), mo: mg(o), ww: wr(w), wo: wr(o), ok: w.length >= AN_MIN_WITH_WITHOUT && o.length >= AN_MIN_WITH_WITHOUT };
    });
    return { shot, rate, ww, nTracked: tracked.length };
  }
  const anRateOf = (b, f) => (b && b.per[f] && b.per[f].min > 0 ? (b.per[f].sum / b.per[f].min) * anRateBase : null);

  // ============================================================================
  // 20. ANALYSIS: THE FIVE BLOCKS
  // Compare players, where the points come from, close games, production per minute, and results
  // with and without each player.
  // ============================================================================

  function renderAnalysis(matches, playerStats, attendedRows) {
    lastAnalysis = { matches, playerStats, attendedRows, data: anCompute(matches, playerStats, attendedRows) };
    renderAnalysisCompare();
    renderAnalysisPoints(matches);
    renderAnalysisMargins(matches);
    renderAnalysisRate();
    renderAnalysisWithWithout();
  }

  // ---- 0. Comparar jugadores ---------------------------------------------
  function renderAnalysisCompare() {
    const area = document.getElementById("an-compare-area");
    if (!area || !lastAnalysis) return;
    const rows = anPlayerRows();
    if (!rows.length) { area.innerHTML = `<p class="hint">${escapeHtml(_t("No stats recorded for any player yet this season."))}</p>`; return; }
    const ids = new Set(rows.map((r) => r.player_id));
    if (anCompareIds === null) anCompareIds = new Set(rows.slice().sort((a, b) => (b.points_avg ?? -1) - (a.points_avg ?? -1)).slice(0, 3).map((r) => r.player_id));
    anCompareIds = new Set([...anCompareIds].filter((id) => ids.has(id)));
    const d = lastAnalysis.data;
    const label = (r) => (r.jersey_number ? `#${r.jersey_number} ` : "") + r.name;
    const picker = `<div class="pill-choice-row" id="an-compare-picker">${rows.map((r) => `<button type="button" class="pill-choice${anCompareIds.has(r.player_id) ? " active" : ""}" data-pid="${escapeHtml(String(r.player_id))}">${escapeHtml(label(r))}</button>`).join("")}</div>
      <div class="an-compare-actions"><button type="button" class="btn btn-secondary" id="an-compare-all">${escapeHtml(_t("Select all"))}</button> <button type="button" class="btn btn-secondary" id="an-compare-none">${escapeHtml(_t("Select none"))}</button></div>`;
    const sel = rows.filter((r) => anCompareIds.has(r.player_id));
    const rate = (r, f) => { const b = d.rate[r.player_id]; return b && b.min >= AN_MIN_RATE_MINUTES ? anRateOf(b, f) : null; };
    const shotShare = (r, k) => { const p = d.shot.per[r.player_id]; if (!p) return null; const t = p[1] + p[2] + p[3]; return t > 0 ? Math.round((p[k] / t) * 100) : null; };
    const wwOk = (r) => { const w = d.ww[r.player_id]; return w && w.ok ? w : null; };
    // hi: true = más es mejor (se resalta); false = neutro (no se resalta nada)
    const M = [
      { l: _t("Matches played"), v: (r) => r.gp, f: (v) => String(v), hi: false },
      { l: _t("Matches started"), v: (r) => r.gs, f: (v) => String(v), hi: false },
      { l: _t("Minutes per match"), v: (r) => r.minutes_avg, f: (v) => fmtAvg(v), hi: false },
      { l: _t("Points per match"), v: (r) => r.points_avg, f: (v) => fmtAvg(v), hi: true },
      { l: _t("Rebounds per match"), v: (r) => r.rebounds_avg, f: (v) => fmtAvg(v), hi: true },
      { l: _t("Assists per match"), v: (r) => r.assists_avg, f: (v) => fmtAvg(v), hi: true },
      { l: _t("Fouls per match"), v: (r) => r.fouls_avg, f: (v) => fmtAvg(v), hi: false },
      { l: _t("Points per {n} min", { n: anRateBase }), v: (r) => rate(r, "points"), f: (v) => fmtAvg(v), hi: true },
      { l: _t("Rebounds per {n} min", { n: anRateBase }), v: (r) => rate(r, "rebounds"), f: (v) => fmtAvg(v), hi: true },
      { l: _t("Assists per {n} min", { n: anRateBase }), v: (r) => rate(r, "assists"), f: (v) => fmtAvg(v), hi: true },
      { l: _t("Share of shot points from free throws"), v: (r) => shotShare(r, 1), f: (v) => v + "%", hi: false },
      { l: _t("Share of shot points from 2-pointers"), v: (r) => shotShare(r, 2), f: (v) => v + "%", hi: false },
      { l: _t("Share of shot points from 3-pointers"), v: (r) => shotShare(r, 3), f: (v) => v + "%", hi: false },
      { l: _t("Team margin with the player"), v: (r) => (wwOk(r) ? wwOk(r).mw : null), f: (v) => anSigned(v, 1), hi: true },
      { l: _t("Team margin without the player"), v: (r) => (wwOk(r) ? wwOk(r).mo : null), f: (v) => anSigned(v, 1), hi: false },
      { l: _t("Win % with the player"), v: (r) => (wwOk(r) ? wwOk(r).ww : null), f: (v) => v + "%", hi: true },
    ];
    let table = "";
    if (sel.length) {
      const body = M.map((m) => {
        const vals = sel.map((r) => m.v(r));
        const nums = vals.filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
        const best = m.hi && nums.length >= 2 ? Math.max(...nums) : null;
        if (!nums.length) return "";   // fila sin ningún dato para estos jugadores: se oculta
        return `<tr><td class="an-metric">${escapeHtml(m.l)}</td>${vals.map((v) => {
          const has = v !== null && v !== undefined && !Number.isNaN(v);
          return `<td class="${has && best !== null && v === best ? "an-best" : ""}">${has ? m.f(v) : "—"}</td>`;
        }).join("")}</tr>`;
      }).filter(Boolean);
      table = `<div class="table-scroll"><table class="an-table an-compare"><thead><tr><th></th>${sel.map((r) => `<th>${escapeHtml(label(r))}</th>`).join("")}</tr></thead><tbody>${body.join("")}</tbody></table></div>
        <p class="hint" style="margin-top:10px;">${escapeHtml(_t("The best value of each row is highlighted (only for stats where more is better). A dash means there is not enough data for that player — see the tables below for why."))}</p>`;
    } else table = `<p class="hint">${escapeHtml(_t("Pick at least one player above."))}</p>`;
    area.innerHTML = picker + table;
    area.querySelectorAll("#an-compare-picker .pill-choice").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.pid; const raw = rows.find((r) => String(r.player_id) === id);
      if (!raw) return;
      if (anCompareIds.has(raw.player_id)) anCompareIds.delete(raw.player_id); else anCompareIds.add(raw.player_id);
      renderAnalysisCompare();
    }));
    const all = document.getElementById("an-compare-all"), none = document.getElementById("an-compare-none");
    if (all) all.addEventListener("click", () => { anCompareIds = new Set(rows.map((r) => r.player_id)); renderAnalysisCompare(); });
    if (none) none.addEventListener("click", () => { anCompareIds = new Set(); renderAnalysisCompare(); });
  }

  // ---- 1. De dónde vienen los puntos --------------------------------------
  function renderAnalysisPoints(matches) {
    const area = document.getElementById("an-points-area");
    if (!area || !lastAnalysis) return;
    const shot = lastAnalysis.data.shot, playerStats = lastAnalysis.playerStats;
    if (!shot.matchIds.size) {
      area.innerHTML = `<p class="hint">${escapeHtml(_t("Shot breakdown will show up here once you record free throws / 2-pointers / 3-pointers made (1PM/2PM/3PM) in Match day."))}</p>`;
      return;
    }
    const tot = shot.tot, shotMatches = shot.matchIds;
    const broken = tot[1] + tot[2] + tot[3];
    const decided = matches.filter((m) => shotMatches.has(m.id) && m.team_score != null && m.opponent_score != null);
    const official = decided.reduce((a, m) => a + m.team_score, 0);
    const brokenInDecided = decided.reduce((a, m) => a + playerStats.filter((r) => r.match_id === m.id).reduce((s, r) => s + (Number(r.made_1) || 0) + 2 * (Number(r.made_2) || 0) + 3 * (Number(r.made_3) || 0), 0), 0);
    const rest = decided.length ? Math.max(0, official - brokenInDecided) : 0;
    const base = broken + (decided.length ? rest : 0) || 1;
    const seg = [
      { k: 1, label: _t("Free throws (1 pt)"), v: tot[1], cls: "an-seg1" },
      { k: 2, label: _t("2-pointers"), v: tot[2], cls: "an-seg2" },
      { k: 3, label: _t("3-pointers"), v: tot[3], cls: "an-seg3" },
    ];
    if (rest > 0) seg.push({ k: 0, label: _t("Not broken down"), v: rest, cls: "an-seg0" });
    const bar = `<div class="an-stack" role="img" aria-label="${escapeHtml(seg.map((s) => `${s.label}: ${anPct(s.v, base)}%`).join(", "))}">${seg.filter((s) => s.v > 0).map((s) => `<i class="${s.cls}" style="flex:${s.v};"></i>`).join("")}</div>`;
    const legend = `<div class="an-legend">${seg.map((s) => `<span class="an-legend-item"><i class="an-sw ${s.cls}"></i>${escapeHtml(s.label)}: <strong>${s.v}</strong> (${anPct(s.v, base)}%)</span>`).join("")}</div>`;
    // Todos los jugadores que han jugado: los que no tienen tiros apuntados salen con "—"
    const rows = anPlayerRows().map((r) => { const p = shot.per[r.player_id]; return { r, p, t: p ? p[1] + p[2] + p[3] : 0 }; })
      .sort((a, b) => (b.t - a.t) || String(a.r.name).localeCompare(String(b.r.name)));
    const lab = (r) => (r.jersey_number ? `#${r.jersey_number} ` : "") + r.name;
    const cell = (x, k) => (x.t > 0 ? `${x.p[k]} <span class="an-sub">(${anPct(x.p[k], x.t)}%)</span>` : "—");
    const table = rows.length ? anTable(
      [_t("Player"), _t("Points from shots"), _t("Free throws"), _t("2-pointers"), _t("3-pointers")],
      rows.map((x) => `<tr class="${x.t > 0 ? "" : "an-low"}"><td>${escapeHtml(lab(x.r))}</td><td>${x.t > 0 ? `<strong>${x.t}</strong>` : "—"}</td><td>${cell(x, 1)}</td><td>${cell(x, 2)}</td><td>${cell(x, 3)}</td></tr>`)
    ) : "";
    area.innerHTML = `
      <p class="hint" style="margin:0 0 10px;">${escapeHtml(_t("Based on {n} matches where shots made were recorded.", { n: shotMatches.size }))}</p>
      ${bar}${legend}
      ${rest > 0 ? `<p class="hint" style="margin:8px 0 0;">${escapeHtml(_t("\"Not broken down\" = points in the official score that nobody's 1PM/2PM/3PM add up to (e.g. shots not logged for every player)."))}</p>` : ""}
      <p class="section-label">${escapeHtml(_t("Per player"))}</p>
      ${table}
      <p class="hint" style="margin-top:10px;">${escapeHtml(_t("A dash means no shots made were recorded for that player in these matches."))}</p>`;
  }

  // ---- 2. Márgenes y partidos igualados -----------------------------------
  function renderAnalysisMargins(matches) {
    const area = document.getElementById("an-margin-area");
    if (!area) return;
    const decided = matches.filter((m) => m.team_score != null && m.opponent_score != null);
    if (!decided.length) { area.innerHTML = `<p class="hint">${escapeHtml(_t("No matches with a final score yet this season."))}</p>`; return; }
    const diffs = decided.map((m) => m.team_score - m.opponent_score);
    const winsD = diffs.filter((d) => d > 0), lossD = diffs.filter((d) => d < 0);
    const close = decided.filter((m) => Math.abs(m.team_score - m.opponent_score) <= AN_CLOSE_MARGIN);
    const cw = close.filter((m) => m.team_score > m.opponent_score).length, cl = close.filter((m) => m.team_score < m.opponent_score).length, cd = close.length - cw - cl;
    const bigW = diffs.filter((d) => d >= AN_BLOWOUT_MARGIN).length, bigL = diffs.filter((d) => d <= -AN_BLOWOUT_MARGIN).length;
    const rec = (list) => { const w = list.filter((m) => m.team_score > m.opponent_score).length, l = list.filter((m) => m.team_score < m.opponent_score).length; return { n: list.length, w, l, d: list.length - w - l }; };
    const home = rec(decided.filter((m) => m.home_away === "home")), away = rec(decided.filter((m) => m.home_away === "away"));
    const tiles = [
      anTile(anSigned(average(winsD), 1), _t("Average margin in wins"), winsD.length ? "pos" : ""),
      anTile(anSigned(average(lossD), 1), _t("Average margin in losses"), lossD.length ? "neg" : ""),
      anTile(close.length ? anRecord(cw, cl, cd) : "—", _t("Close games (≤ {n} pts)", { n: AN_CLOSE_MARGIN })),
      anTile(`${bigW}${_t("W||win letter (record)")} · ${bigL}${_t("L||loss letter (record)")}`, _t("Big margins (≥ {n} pts)", { n: AN_BLOWOUT_MARGIN })),
    ];
    if (home.n) tiles.push(anTile(anRecord(home.w, home.l, home.d), _t("At home")));
    if (away.n) tiles.push(anTile(anRecord(away.w, away.l, away.d), _t("Away")));
    const last = decided.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(-5);
    const chips = last.map((m) => {
      const r = matchResult(m), d = m.team_score - m.opponent_score;
      const cls = r === "W" ? "w" : r === "L" ? "l" : "d";
      return `<span class="an-chip ${cls}" title="${escapeHtml(`${formatDateDisplay(m.date)} · ${m.opponent || ""} · ${m.team_score}–${m.opponent_score}`)}">${r === "W" ? _t("W||win letter (record)") : r === "L" ? _t("L||loss letter (record)") : _t("D||draw letter (record)")} ${d > 0 ? "+" : ""}${d}</span>`;
    }).join("");
    area.innerHTML = `<div class="an-tile-grid">${tiles.join("")}</div>
      <p class="section-label">${escapeHtml(_t("Last results (oldest → newest)"))}</p>
      <div class="an-chips">${chips}</div>
      <p class="hint" style="margin-top:10px;">${escapeHtml(_t("Home / Away follow what is set in each match in Match day."))}</p>`;
  }

  // ---- 3. Producción por minuto ------------------------------------------
  function renderAnalysisRate() {
    const area = document.getElementById("an-rate-area"), toggle = document.getElementById("an-rate-toggle");
    if (!area || !lastAnalysis) return;
    if (toggle) {
      toggle.innerHTML = [10, 40].map((n) => `<button type="button" class="pill-choice${n === anRateBase ? " active" : ""}" data-base="${n}">${escapeHtml(_t("Per {n} min", { n }))}</button>`).join("");
      toggle.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { anRateBase = Number(b.dataset.base); renderAnalysisRate(); renderAnalysisCompare(); }));
    }
    const rate = lastAnalysis.data.rate;
    const FIELDS = ["points", "rebounds", "assists", "fouls"];
    const rows = anPlayerRows().map((r) => ({ r, b: rate[r.player_id] }));
    if (!rows.some((x) => x.b)) {
      area.innerHTML = `<p class="hint">${escapeHtml(_t("Minutes per player will show up here once you record them in Match day."))}</p>`;
      return;
    }
    const enough = (x) => x.b && x.b.min >= AN_MIN_RATE_MINUTES;
    rows.sort((x, y) => (enough(y) - enough(x)) || ((anRateOf(y.b, "points") ?? -1) - (anRateOf(x.b, "points") ?? -1)) || String(x.r.name).localeCompare(String(y.r.name)));
    const lab = (r) => (r.jersey_number ? `#${r.jersey_number} ` : "") + r.name;
    const table = anTable(
      [_t("Player"), _t("Minutes"), _t("PTS"), _t("REB"), _t("AST"), _t("PF")],
      rows.map((x) => `<tr class="${enough(x) ? "" : "an-low"}"><td>${escapeHtml(lab(x.r))}</td><td>${x.b ? fmtAvg(x.b.min, 0) : "—"}</td>${FIELDS.map((f) => `<td>${x.b ? fmtAvg(anRateOf(x.b, f)) : "—"}</td>`).join("")}</tr>`)
    );
    const low = rows.filter((x) => x.b && !enough(x)).length, none = rows.filter((x) => !x.b).length;
    area.innerHTML = table + (low > 0 ? `<p class="hint" style="margin-top:10px;">${escapeHtml(_t("Greyed rows have fewer than {min} recorded minutes: with so few minutes the rate swings wildly, so read it with care.", { min: AN_MIN_RATE_MINUTES }))}</p>` : "")
      + (none > 0 ? `<p class="hint" style="margin-top:6px;">${escapeHtml(_t("A dash in Minutes means no minutes were recorded for that player."))}</p>` : "");
  }

  // ---- 4. Con y sin cada jugador -----------------------------------------
  function renderAnalysisWithWithout() {
    const area = document.getElementById("an-with-area");
    if (!area || !lastAnalysis) return;
    const ww = lastAnalysis.data.ww;
    const rows = anPlayerRows().map((r) => ({ r, w: ww[r.player_id] }));
    if (!lastAnalysis.data.nTracked) {
      area.innerHTML = `<p class="hint">${escapeHtml(_t("No matches with a final score and with attendance or stats recorded yet."))}</p>`;
      return;
    }
    rows.sort((a, b) => ((b.w && b.w.ok) - (a.w && a.w.ok)) || (((b.w && b.w.ok) ? b.w.mw - b.w.mo : 0) - ((a.w && a.w.ok) ? a.w.mw - a.w.mo : 0)) || String(a.r.name).localeCompare(String(b.r.name)));
    const sgn = (v) => `<span class="${v > 0 ? "an-pos" : v < 0 ? "an-neg" : ""}">${anSigned(v, 1)}</span>`;
    const lab = (r) => (r.jersey_number ? `#${r.jersey_number} ` : "") + r.name;
    const why = (w) => {
      if (!w) return _t("Not in any match with a final score");
      if (w.no === 0) return _t("Played every match");
      if (w.nw < AN_MIN_WITH_WITHOUT) return _t("Fewer than {n} matches played", { n: AN_MIN_WITH_WITHOUT });
      return _t("Fewer than {n} matches missed", { n: AN_MIN_WITH_WITHOUT });
    };
    area.innerHTML = anTable(
      [_t("Player"), _t("Matches with / without"), _t("Margin with"), _t("Margin without"), _t("Win % with"), _t("Win % without"), _t("Difference in margin")],
      rows.map((x) => x.w && x.w.ok
        ? `<tr><td>${escapeHtml(lab(x.r))}</td><td>${x.w.nw} / ${x.w.no}</td><td>${anSigned(x.w.mw, 1)}</td><td>${anSigned(x.w.mo, 1)}</td><td>${x.w.ww}%</td><td>${x.w.wo}%</td><td><strong>${sgn(x.w.mw - x.w.mo)}</strong></td></tr>`
        : `<tr class="an-low"><td>${escapeHtml(lab(x.r))}</td><td>${x.w ? x.w.nw + " / " + x.w.no : "—"}</td><td colspan="5">${escapeHtml(why(x.w))}</td></tr>`)
    ) + `<p class="hint" style="margin-top:10px;">${escapeHtml(_t("A player needs at least {n} matches played and {n} missed to be compared. Margin = average points scored minus points allowed. This is a comparison, not proof of cause: the opponent, who else played and a few matches can explain a lot. Use it as a conversation starter.", { n: AN_MIN_WITH_WITHOUT }))}</p>`;
  }

  // ============================================================================
  // 21. EXPORT TO EXCEL AND PDF
  // Collects the blocks as they are on screen and writes the files.
  // ============================================================================


  els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // -----------------------------------------------------------------------
  // Exportar (Excel y PDF) -- al final de la página. Sale de lo que ya está en
  // pantalla para el equipo y los partidos elegidos: mismas tablas y cifras,
  // ni más ni menos, de TODAS las pestañas (resumen, jugadores, asistencia,
  // análisis, rivales). Los gráficos y «Jugador partido a partido» (que depende
  // del jugador elegido) no se incluyen.
  // -----------------------------------------------------------------------
  function exTxt(el) { return (el.textContent || "").replace(/[▲▼]/g, "").replace(/\s+/g, " ").trim(); }
  function exTable(table) {
    const rows = Array.from(table.querySelectorAll("tr")).map((tr) => Array.from(tr.children).map(exTxt)).filter((r) => r.some((c) => c !== ""));
    return rows.length >= 2 ? rows : null;
  }
  function teamFileLabel() { return [currentTeam, currentTeamCategory, currentTeamGender].filter(Boolean).join(" "); }

  function collectExportBlocks() {
    const blocks = [];
    document.querySelectorAll("#stats-content .team-bar-card[data-stab]").forEach((card) => {
      if (card.id === "pmm-card") return;
      const h2 = card.querySelector("h2");
      if (!h2) return;
      const title = exTxt(h2).split(" — ")[0];
      const parts = [];
      let tiles = null;
      card.querySelectorAll("table, .stat-tile, .an-tile, .record-badge").forEach((el) => {
        if (el.tagName !== "TABLE" && el.closest("table")) return;
        if (el.tagName === "TABLE") { tiles = null; const m = exTable(el); if (m) parts.push({ type: "table", rows: m }); return; }
        if (el.classList.contains("record-badge")) { parts.push({ type: "tiles", items: [[_t("Record"), exTxt(el)]] }); tiles = null; return; }
        const lab = el.querySelector(".stat-tile-label, .an-tile-label"), val = el.querySelector(".stat-tile-value, .an-tile-value");
        if (!lab || !val) return;
        if (!tiles) { tiles = { type: "tiles", items: [] }; parts.push(tiles); }
        tiles.items.push([exTxt(lab), exTxt(val)]);
      });
      if (parts.length) blocks.push({ title, parts });
    });
    // Lista de partidos (fecha, rival, marcador, resultado) justo después del resumen
    const ms = (lastVisibleMatches || []).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    if (ms.length) {
      const rows = [[_t("Date"), _t("Opponent"), _t("Home/Away"), _t("Score"), _t("Result")]].concat(ms.map((m) => {
        const r = matchResult(m);
        const away = m.home_away === "away" || m.location === "away";
        return [formatDateDisplay(m.date), m.opponent || "—", away ? _t("Away") : _t("Home"),
          (m.team_score != null && m.opponent_score != null) ? `${m.team_score} - ${m.opponent_score}` : "—",
          r === "W" ? _t("W||win letter (record)") : r === "L" ? _t("L||loss letter (record)") : r === "D" ? _t("D||draw letter (record)") : "—"];
      }));
      blocks.splice(Math.min(1, blocks.length), 0, { title: _t("Matches"), parts: [{ type: "table", rows }] });
    }
    return blocks;
  }

  async function exportLogoDataUrl() {
    try {
      const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png`);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const raw = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => resolve(null); r.readAsDataURL(blob); });
      if (!raw) return null;
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const c = document.createElement("canvas"); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
            c.getContext("2d").drawImage(img, 0, 0);
            resolve(window.pivotTrimLogo ? window.pivotTrimLogo(c) : c.toDataURL("image/png"));
          } catch (e2) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = raw;
      });
    } catch (e) { return null; }
  }

  function exportReady() {
    if (!currentSeason || !currentTeam) { showMessage("Pick a season/team first.", "error"); return null; }
    const blocks = collectExportBlocks();
    if (!blocks.length) { showMessage("Nothing to export yet: no stats recorded for this team.", "error"); return null; }
    return blocks;
  }
  function exportInfo() {
    const club = els.orgName.textContent || "PlayPivot";
    const teamTxt = currentTeam + (currentTeamCategory ? " (" + currentTeamCategory + ")" : "");
    return { club, teamTxt, subtitle: _t("Statistics — {team} — {season}", { team: teamTxt, season: currentSeason }) };
  }

  async function exportToExcel() {
    const blocks = exportReady(); if (!blocks) return;
    if (!(await pivotLoadLib("xlsx"))) return;
    const info = exportInfo();
    const wb = XLSX.utils.book_new();
    const used = new Set();
    blocks.forEach((b) => {
      const aoa = [[info.club], [_t("Team: {team} — Season: {season}", { team: info.teamTxt, season: currentSeason })], [_t("Generated {date}", { date: pivotToday() })], [], [b.title], []];
      b.parts.forEach((p) => {
        if (p.type === "table") aoa.push(...p.rows);
        else p.items.forEach((it) => aoa.push(it));
        aoa.push([]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const ncol = aoa.reduce((m, r) => Math.max(m, r.length), 0);
      ws["!cols"] = Array.from({ length: ncol }, (_, c) => ({ wch: Math.min(34, Math.max(10, ...aoa.map((r) => String(r[c] ?? "").length + 2))) }));
      let name = b.title.replace(/[\\/?*\[\]:]/g, " ").slice(0, 31).trim() || "Sheet";
      let k = 2; while (used.has(name.toLowerCase())) name = name.slice(0, 28) + " " + (k++);
      used.add(name.toLowerCase());
      XLSX.utils.book_append_sheet(wb, ws, name);
    });
    XLSX.writeFile(wb, `${teamFileLabel()}_${currentSeason}_${_t("statistics||file name word")}.xlsx`);
  }

  async function exportToPdf() {
    const blocks = exportReady(); if (!blocks) return;
    const logoDataUrl = await exportLogoDataUrl();
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const { ink, muted, line: lineGray, zebra, navy } = PivotPdf.COLORS;
    const pageW = 842, pageH = 595, marginX = 36, contentW = pageW - marginX * 2, bottom = pageH - 34;
    const info = exportInfo();
    // Las «tiles» (cifras sueltas) se dibujan como una tabla de 2 filas: etiquetas y valores, en tandas de 8.
    const tables = [];
    blocks.forEach((b) => {
      const ts = [];
      b.parts.forEach((p) => {
        if (p.type === "table") ts.push(p.rows);
        else for (let i = 0; i < p.items.length; i += 8) { const ch = p.items.slice(i, i + 8); ts.push([ch.map((x) => x[0]), ch.map((x) => x[1])]); }
      });
      tables.push({ title: b.title, ts });
    });
    await PivotPdf.prepare(doc, [info.club, info.subtitle].concat(tables.flatMap((t) => [t.title].concat(t.ts.flat(2)))));
    let y = PivotPdf.header(doc, { club: info.club, subtitle: info.subtitle, logo: logoDataUrl, pageW, marginX });
    const ensure = (h) => { if (y + h > bottom) { doc.addPage(); y = 44; return true; } return false; };
    const rowH = 14, fs = 8;
    tables.forEach((t) => {
      ensure(rowH * 4);
      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...navy);
      doc.text(PivotPdf.fit(doc, t.title, contentW), marginX, y);
      y += 16;
      t.ts.forEach((rows) => {
        const headers = rows[0], body = rows.slice(1);
        doc.setFont("helvetica", "bold"); doc.setFontSize(fs);
        const colW = PivotPdf.columnWidths(doc, headers, body, contentW, 10);
        const colX = []; { let acc = marginX; colW.forEach((w) => { colX.push(acc); acc += w; }); }
        const drawHead = () => {
          doc.setFont("helvetica", "bold"); doc.setFontSize(fs); doc.setTextColor(...muted);
          headers.forEach((h, i) => doc.text(PivotPdf.fit(doc, h, colW[i] - 6), colX[i], y));
          doc.setDrawColor(...lineGray); doc.setLineWidth(0.5); doc.line(marginX, y + 4, pageW - marginX, y + 4);
          y += rowH;
        };
        ensure(rowH * 3); drawHead();
        doc.setFont("helvetica", "normal"); doc.setFontSize(fs);
        body.forEach((r, i) => {
          if (ensure(rowH)) { drawHead(); doc.setFont("helvetica", "normal"); doc.setFontSize(fs); }
          if (i % 2 === 1) { doc.setFillColor(...zebra); doc.rect(marginX, y - rowH * 0.72, contentW, rowH, "F"); }
          doc.setTextColor(...ink);
          r.forEach((c, j) => doc.text(PivotPdf.fit(doc, c, colW[j] - 6), colX[j], y));
          y += rowH;
        });
        y += 8;
      });
      y += 8;
    });
    PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) });
    doc.save(`${teamFileLabel()}_${currentSeason}_${_t("statistics||file name word")}.pdf`);
  }
  document.getElementById("export-xlsx-btn").addEventListener("click", exportToExcel);
  document.getElementById("export-pdf-btn").addEventListener("click", exportToPdf);

  // ============================================================================
  // 22. PAGE START AND TABS
  // Starts the page and shows one tab at a time: summary, players, opponents.
  // ============================================================================

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) {
      await loadMatchFields();
      await loadTree();
    }
  }
  init();

  // Pestañas de Estadísticas (2026-11-07): Resumen · Jugadores · Rivales.
  (function initStatsTabs() {
    const TABS = ["summary", "players", "analysis", "opponents"];
    const bar = document.getElementById("stab-bar");
    if (!bar) return;
    function show(tab) {
      if (!TABS.includes(tab)) tab = "summary";
      document.querySelectorAll("#stats-content [data-stab]").forEach((c) => c.classList.toggle("stab-off", c.dataset.stab !== tab));
      bar.querySelectorAll(".stab").forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
      try { sessionStorage.setItem("pivot-stats-tab", tab); } catch (e) {}
    }
    bar.addEventListener("click", (e) => { const b = e.target.closest(".stab"); if (b) show(b.dataset.tab); });
    let initial = "summary";
    try { initial = sessionStorage.getItem("pivot-stats-tab") || "summary"; } catch (e) {}
    window.showStatsTab = show;
    show(initial);
  })();
