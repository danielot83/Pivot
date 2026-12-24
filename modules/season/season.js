/*
 * modules/season/season.js
 *
 * Season plan: objectives per season and month, compared with what was really trained. Shows themes,
 * monthly targets, session feedback, tips and a season report.
 *
 * Contents of this file (search for the title):
 *   1. Connection, helpers and page elements
 *   2. State, club and team picker
 *   3. Themes, periods and data in memory
 *   4. Permissions
 *   5. Objectives and season data
 *   6. Calculations
 *   7. Checking an objective
 *   8. Season at a glance
 *   9. Time calculator
 *  10. List of objectives
 *  11. Main theme and themes worked
 *  12. Session feedback
 *  13. Tips
 *  14. Monthly plan
 *  15. Period buttons and full redraw
 *  16. Objective form
 *  17. Changing team and log out
 *  18. Season report
 *  19. Page start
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
    statsContent: document.getElementById("season-content"),
    noTeamCard: document.getElementById("no-team-card"),
    selectedCard: document.getElementById("tsc-selected-card"),
    selectedIcon: document.getElementById("tsc-selected-icon"),
    selectedName: document.getElementById("tsc-selected-name"),
    selectedSub: document.getElementById("tsc-selected-sub"),
    chipMatches: document.getElementById("tsc-chip-matches"),
    chipCategory: document.getElementById("tsc-chip-category"),
    chipGender: document.getElementById("tsc-chip-gender"),
  };
  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }

  // ============================================================================
  // 2. STATE, CLUB AND TEAM PICKER
  // Selected team, club and role.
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
  let lastTreeRows = [];
  let logoRequestToken = 0;

  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller, is_association_validator").eq("id", currentUserId).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    const { data, error } = await supabaseClient
      .from("memberships").select("organization_id, role, status, team_season, team_name, organizations(name, is_active)").eq("status", "active").eq("user_id", currentUserId);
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
    myTeamScope = (chosen.team_season || chosen.team_name) ? { season: chosen.team_season, team: chosen.team_name } : null;
    if (!isPlatformController) pivotUpdateSidebarUser(null, myRole === "admin" ? "Club admin" : "Coach");
    els.orgName.textContent = (chosen.organizations && chosen.organizations.name) || "";
    els.orgLogo.onload = () => { els.orgLogo.style.display = "inline-block"; };
    els.orgLogo.onerror = () => { els.orgLogo.style.display = "none"; };
    els.orgLogo.src = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png?t=${Date.now()}`;
    return currentOrgId;
  }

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

  // ============================================================================
  // 3. THEMES, PERIODS AND DATA IN MEMORY
  // The training themes, the period on screen and everything already loaded.
  // ============================================================================

  // =========================================================================
  // Season plan (organizador de temporada): una página por equipo+temporada.
  // Todo se calcula con datos que ya existen (entrenos, ejercicios, asistencia,
  // partidos, evaluaciones) más los objetivos de la tabla season_objectives
  // (step95): globales (los fija la plataforma) y del equipo (su admin).
  // =========================================================================
  const THEMES = (typeof CATEGORIES !== "undefined") ? CATEGORIES : [];
  const pad2 = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayStr = () => ymd(new Date());
  const f1 = (v) => (v === null || v === undefined || Number.isNaN(v) ? "—" : (Math.round(v * 10) / 10).toString());
  const pctTxt = (v) => (v === null || v === undefined || Number.isNaN(v) ? "—" : f1(v) + "%");

  let myTeamScope = null;      // {season, team} si el admin está fijado a un equipo; null = todo el club
  let allObjectives = [], objectives = [], objectivesOk = true, monthlyOk = true; // allObjectives = filas de la tabla; objectives = las que valen para el periodo elegido
  let period = null;           // null = toda la temporada; "YYYY-MM" = un mes
  let includePlanned = false;
  let ctx = null;              // datos crudos de la temporada elegida
  let metrics = null;          // resultado de computeMetrics()
  let formState = null;        // {scope, id|null}

  // ============================================================================
  // 4. PERMISSIONS
  // Who may change the objectives of this team.
  // ============================================================================

  function canManageTeam() {
    return isPlatformController || (myRole === "admin" && (!myTeamScope || (myTeamScope.season === currentSeason && myTeamScope.team === currentTeam)));
  }

  async function fetchIn(table, select, col, ids, size) {
    let out = []; size = size || 40;
    for (let i = 0; i < ids.length; i += size) {
      const chunk = ids.slice(i, i + size);
      let from = 0;
      for (;;) {
        const { data, error } = await supabaseClient.from(table).select(select).in(col, chunk).range(from, from + 999);
        if (error) { console.error("fetchIn " + table, error); return out; }
        out = out.concat(data || []);
        if (!data || data.length < 1000) break;
        from += 1000;
      }
    }
    return out;
  }

  // ============================================================================
  // 5. OBJECTIVES AND SEASON DATA
  // Reads objectives, sessions, exercises, attendance and matches. A month uses the season's
  // objective unless it has its own.
  // ============================================================================

  const sameTeamFilter = (q) => filterByGender(filterByCategory(q.eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam), currentTeamCategory), currentTeamGender);

  // Objetivos que valen para un periodo. Temporada: solo los de temporada (month vacío).
  // Mes: cada objetivo de temporada se hereda tal cual, salvo que ese mes tenga el suyo propio
  // (misma clase y misma temática) que lo sustituye; los objetivos que solo existen en ese mes se añaden.
  // Los objetivos libres de temporada (se marcan a mano) no se heredan en los meses.
  function effectiveObjectives(all, month) {
    const base = all.filter((o) => !o.month);
    if (!month) return base;
    const key = (o) => (o.kind === "custom" ? null : o.kind + "|" + (o.theme || ""));
    const ms = all.filter((o) => o.month === month), byKey = {};
    ms.forEach((o) => { const k = key(o); if (k) (byKey[k] = byKey[k] || []).push(o); });
    const out = [], used = new Set();
    base.forEach((o) => {
      const k = key(o); if (!k) return;
      const ov = byKey[k];
      if (ov) { if (!used.has(k)) { used.add(k); ov.forEach((x) => out.push(Object.assign({}, x, { _override: true, _base: o }))); } return; }
      out.push(Object.assign({}, o, { _inherited: true }));
    });
    ms.forEach((o) => { const k = key(o); if (k && used.has(k)) return; out.push(Object.assign({}, o, { _monthOnly: true })); });
    return out;
  }
  const monthLabel = (ym, long) => { try { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString((window.pivotI18n && pivotI18n.locale && pivotI18n.locale()) || "en", long ? { month: "long", year: "numeric" } : { month: "short" }); } catch (e) { return ym; } };
  function seasonMonths() {
    const set = new Set(), m = /^(\d{4})-(\d{2}|\d{4})$/.exec(currentSeason || "");
    if (m) { const y = Number(m[1]); for (let k = 8; k < 18; k++) { const yy = y + (k > 11 ? 1 : 0), mm = (k % 12) + 1; set.add(`${yy}-${pad2(mm)}`); } } // septiembre – junio
    if (ctx) { ctx.trainings.forEach((t) => t.date && set.add(t.date.slice(0, 7))); ctx.matches.forEach((x) => x.date && set.add(x.date.slice(0, 7))); }
    allObjectives.forEach((o) => o.month && set.add(o.month));
    return [...set].sort();
  }
  async function loadObjectives() {
    mxEdit = null; // una celda de la matriz a medio editar no sobrevive a una recarga de objetivos
    const r = await supabaseClient.from("season_objectives").select("*").order("position", { ascending: true }).order("created_at", { ascending: true });
    if (r.error) { objectivesOk = false; allObjectives = []; objectives = []; return; }
    objectivesOk = true;
    // ¿existe ya la columna "month" (step96)? Sin ella el selector de mes sigue sirviendo para ver cifras, pero no se pueden guardar objetivos mensuales.
    const mr = await supabaseClient.from("season_objectives").select("month").limit(1);
    monthlyOk = !mr.error;
    allObjectives = (r.data || []).filter((o) => o.scope === "global"
      ? (o.active !== false || isPlatformController)
      : (o.organization_id === currentOrgId && o.season === currentSeason && o.team === currentTeam
         && (o.team_category || "") === (currentTeamCategory || "") && (o.team_gender || "") === (currentTeamGender || "")
         && (o.active !== false || canManageTeam())));
    objectives = effectiveObjectives(allObjectives, period);
  }

  async function loadSeasonData() {
    const [trR, maR, plR] = await Promise.all([
      sameTeamFilter(supabaseClient.from("trainings").select("id, date, title, main_objective, rating, planned_minutes, next_training_notes")).order("date", { ascending: true }),
      sameTeamFilter(supabaseClient.from("matches").select("id, date, opponent, team_score, opponent_score")).order("date", { ascending: true }),
      sameTeamFilter(supabaseClient.from("players").select("id, first_name, last_name, active")),
    ]);
    if (trR.error) { showMessage("Couldn't load trainings: " + (trR.error.message || "unknown error"), "error"); }
    const trainings = (trR.data || []), matches = (maR.data || []), players = (plR.data || []).filter((p) => p.active !== false);
    const tids = trainings.map((t) => t.id), mids = matches.map((m) => m.id), pids = players.map((p) => p.id);
    const tex = await fetchIn("training_exercises", "training_id, exercise_id, duration_minutes, is_pause, is_match, is_freetext", "training_id", tids);
    const exIds = [...new Set(tex.map((r) => r.exercise_id).filter(Boolean))];
    const exs = await fetchIn("exercises", "id, name, categories", "id", exIds, 100);
    const exCats = {}, exNames = {}; exs.forEach((e) => { exCats[e.id] = Array.isArray(e.categories) ? e.categories : []; exNames[e.id] = e.name || ""; });
    const att = await fetchIn("attendance", "player_id, status, training_id", "training_id", tids);
    const mps = await fetchIn("match_player_stats", "match_id, player_id, started, minutes, periods_played", "match_id", mids);
    const asm = await fetchIn("player_assessments", "player_id, date", "player_id", pids);
    await loadObjectives();
    // Feedback de las sesiones (cuestionario + valoración por ejercicio). Sin el SQL step97 no existen las tablas:
    // la tarjeta lo explica y el resto de la página funciona igual.
    let fbOk = true, fbq = [], fbx = [];
    try {
      const probe = await supabaseClient.from("training_feedback").select("training_id").limit(1);
      if (probe.error) fbOk = false;
      else {
        fbq = await fetchIn("training_feedback", "training_id, answers", "training_id", tids);
        fbx = await fetchIn("training_exercise_feedback", "training_id, exercise_id, position, verdict, reasons, note", "training_id", tids);
      }
    } catch (e) { fbOk = false; }
    ctx = { trainings, matches, players, tex, exCats, exNames, att, mps, asm, fbOk, fbq, fbx };
  }

  // ============================================================================
  // 6. CALCULATIONS
  // Minutes per theme, sessions, attendance and results of the period.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Cálculo de indicadores
  // ---------------------------------------------------------------------
  function computeMetrics(per = period) {
    const today = todayStr();
    let { trainings, matches, mps } = ctx; const { players, tex, exCats, exNames, att, asm } = ctx;
    if (per) { // un mes: solo entrenos y partidos de ese mes (ejercicios, asistencia y estadísticas se filtran por ellos)
      trainings = trainings.filter((t) => (t.date || "").slice(0, 7) === per);
      matches = matches.filter((x) => (x.date || "").slice(0, 7) === per);
      const mset = new Set(matches.map((x) => x.id)); mps = mps.filter((r) => mset.has(r.match_id));
    }
    const counted = trainings.filter((t) => includePlanned || t.date <= today);
    const countedIds = new Set(counted.map((t) => t.id));
    const pastTr = trainings.filter((t) => t.date <= today);
    const byTheme = {}; let noThemeMin = 0, totalMin = 0; const withRows = new Set(), noThemeSess = new Set(), undef = {}; let pauseMin = 0; const pauseSess = new Set();
    tex.forEach((r) => {
      if (!countedIds.has(r.training_id)) return;
      if (r.is_pause) { pauseMin += Number(r.duration_minutes) || 0; pauseSess.add(r.training_id); return; }
      withRows.add(r.training_id);
      const dur = Number(r.duration_minutes) || 0;
      const cats = (!r.is_match && !r.is_freetext && r.exercise_id) ? (exCats[r.exercise_id] || []) : [];
      totalMin += dur;
      if (r.is_match) { // un bloque de partido es su propia fila ("Match"); ya no suma a Competición
        const bm = byTheme.Match = byTheme.Match || { full: 0, sessions: new Set() };
        bm.full += dur; bm.sessions.add(r.training_id); return;
      }
      if (!cats.length) {
        noThemeMin += dur; noThemeSess.add(r.training_id);
        // de dónde sale lo "sin definir": texto libre, partido, ejercicio sin temática, o ejercicio que no se puede leer
        const why = r.is_freetext ? "freetext" : (r.exercise_id && exCats[r.exercise_id] !== undefined) ? "nocat" : "missing";
        const u = undef[why] = undef[why] || { min: 0, names: new Set() };
        u.min += dur; if (why === "nocat" && exNames[r.exercise_id]) u.names.add(exNames[r.exercise_id]);
        return;
      }
      cats.forEach((c) => { const b = byTheme[c] = byTheme[c] || { full: 0, sessions: new Set() }; b.full += dur; b.sessions.add(r.training_id); });
    });
    // temática principal de cada sesión (campo "Main objective" del Training builder: 1-3 temáticas separadas por "; ")
    const mainBy = {}; let mainUndef = 0;
    counted.forEach((t) => {
      const vals = String(t.main_objective || "").split(";").map((x) => x.trim()).filter(Boolean);
      if (!vals.length) { mainUndef++; return; }
      vals.forEach((v) => { (mainBy[v] = mainBy[v] || new Set()).add(t.id); });
    });
    // asistencia a entrenos (solo los ya celebrados)
    const pastIds = new Set(pastTr.map((t) => t.id));
    let attended = 0, denom = 0; const perPlayer = {}; const trWithAtt = new Set();
    att.forEach((a) => {
      if (!pastIds.has(a.training_id)) return;
      trWithAtt.add(a.training_id);
      const isAtt = a.status === "present" || a.status === "late" || a.status === "coach" || a.status === "ot", isMiss = a.status === "absent" || a.status === "excused";
      if (!isAtt && !isMiss) return;
      denom++; if (isAtt) attended++;
      const p = perPlayer[a.player_id] = perPlayer[a.player_id] || { a: 0, d: 0 };
      p.d++; if (isAtt) p.a++;
    });
    const attPct = denom ? (attended / denom) * 100 : null;
    const lowAtt = players.filter((p) => perPlayer[p.id] && perPlayer[p.id].d >= 3 && (perPlayer[p.id].a / perPlayer[p.id].d) < 0.6);
    // partidos
    const played = matches.filter((m) => m.date <= today);
    const decided = played.filter((m) => m.team_score != null && m.opponent_score != null);
    const wins = decided.filter((m) => m.team_score > m.opponent_score).length, losses = decided.filter((m) => m.team_score < m.opponent_score).length;
    const withStats = new Set(mps.map((r) => r.match_id));
    const matchesNoStats = decided.filter((m) => !withStats.has(m.id)).length;
    // periodos por jugador y partido
    const perPer = {};
    mps.forEach((r) => { if (r.periods_played == null) return; const p = perPer[r.player_id] = perPer[r.player_id] || { s: 0, n: 0 }; p.s += Number(r.periods_played) || 0; p.n++; });
    const perAvgs = Object.keys(perPer).map((id) => ({ id, avg: perPer[id].s / perPer[id].n }));
    const avgPeriods = perAvgs.length ? perAvgs.reduce((a, x) => a + x.avg, 0) / perAvgs.length : null;
    const byId = {}; players.forEach((p) => { byId[p.id] = p; });
    const lowPlay = avgPeriods === null ? [] : perAvgs.filter((x) => byId[x.id] && x.avg < avgPeriods * 0.5);
    // evaluaciones (últimos 60 días)
    const cut = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 60));
    const lastAs = {}; asm.forEach((a) => { if (!lastAs[a.player_id] || a.date > lastAs[a.player_id]) lastAs[a.player_id] = a.date; });
    const unassessed = players.filter((p) => !lastAs[p.id] || lastAs[p.id] < cut);
    return {
      today, sessions: counted.length, sessionsPast: pastTr.length, sessionsPlanned: trainings.length - pastTr.length,
      totalMin, noThemeMin, noThemeSessions: noThemeSess.size, undef, pauseMin, pauseSessions: pauseSess.size, byTheme, sumFull: Object.keys(byTheme).reduce((a, k) => a + byTheme[k].full, 0) + noThemeMin + pauseMin, themedMin: totalMin - noThemeMin, mainBy, mainUndef,
      attPct, lowAtt, trainingsNoAtt: pastTr.filter((t) => !trWithAtt.has(t.id)).length,
      trainingsNoPlan: counted.filter((t) => !withRows.has(t.id)).length,
      matchesPlayed: played.length, wins, losses, decided: decided.length, matchesNoStats,
      avgPeriods, lowPlay: lowPlay.map((x) => byId[x.id]), unassessed, players: players.length,
      assessedPct: players.length ? ((players.length - unassessed.length) / players.length) * 100 : null,
    };
  }

  // ============================================================================
  // 7. CHECKING AN OBJECTIVE
  // Compares target and reality: on track, close or off, with its text.
  // ============================================================================

  // "Partido" es una temática más (fila propia): sus minutos/sesiones salen de los bloques de partido.
  const MATCH_THEME = "Match";
  // Evalúa un objetivo con los indicadores: devuelve estado + textos.
  function evalObjective(o, m) {
    const t = Number(o.target);
    const nodata = { status: "nodata", actual: null, text: _t("No data yet") };
    switch (o.kind) {
      case "theme_time_pct": {
        if (!m.sumFull) return nodata;
        const A = ((m.byTheme[o.theme] && m.byTheme[o.theme].full) || 0), a = (A / m.sumFull) * 100, diff = a - t; // % minutos (relativo)
        if (diff < -2) {
          const x = t < 100 ? Math.max(0, Math.ceil(((t / 100) * m.sumFull - A) / (1 - t / 100))) : null;
          return { status: "missing", actual: a, ratio: t ? a / t : 0, text: x !== null ? _t("{n} points below target — about {min} more minutes of it", { n: f1(-diff), min: x }) : _t("{n} points below target", { n: f1(-diff) }) };
        }
        return diff > 2 ? { status: "above", actual: a, ratio: t ? a / t : 1, text: _t("{n} points above target", { n: f1(diff) }) } : { status: "ok", actual: a, ratio: 1, text: _t("On target") };
      }
      case "theme_sessions": {
        if (!m.sessions) return nodata;
        const a = (m.byTheme[o.theme] && m.byTheme[o.theme].sessions.size) || 0;
        return a >= t ? { status: "ok", actual: a, ratio: 1, text: _t("Reached") } : { status: "missing", actual: a, ratio: t ? a / t : 0, text: _t(t - a === 1 ? "{n} more session needed" : "{n} more sessions needed", { n: t - a }) };
      }
      case "attendance_pct": {
        if (m.attPct === null) return nodata;
        return m.attPct >= t ? { status: "ok", actual: m.attPct, ratio: 1, text: _t("On target") } : { status: "missing", actual: m.attPct, ratio: t ? m.attPct / t : 0, text: _t("{n} points below target", { n: f1(t - m.attPct) }) };
      }
      case "min_periods_per_match": {
        if (m.avgPeriods === null) return nodata;
        return m.avgPeriods >= t ? { status: "ok", actual: m.avgPeriods, ratio: 1, text: _t("On target") } : { status: "missing", actual: m.avgPeriods, ratio: t ? m.avgPeriods / t : 0, text: _t("{n} below target", { n: f1(t - m.avgPeriods) }) };
      }
      default:
        return o.done ? { status: "done", actual: null, ratio: 1, text: _t("Done") } : { status: "manual", actual: null, ratio: 0, text: _t("Not done yet") };
    }
  }
  function describeObjective(o) {
    switch (o.kind) {
      case "theme_time_pct": return _t("{theme}: {n}% of training time", { theme: _t(o.theme), n: f1(Number(o.target)) });
      case "theme_sessions": return _t("{theme} in at least {n} sessions", { theme: _t(o.theme), n: f1(Number(o.target)) });
      case "attendance_pct": return _t("Training attendance of at least {n}%", { n: f1(Number(o.target)) });
      case "min_periods_per_match": return _t("At least {n} periods per player per match (average)", { n: f1(Number(o.target)) });
      default: return o.title || "";
    }
  }
  const STATUS_LABEL = () => ({ ok: _t("On track"), missing: _t("Missing"), above: _t("Above target"), nodata: _t("No data"), done: _t("Done"), manual: _t("To do") });
  function actualTarget(o, ev) {
    if (o.kind === "custom") return "";
    const unit = (o.kind === "theme_time_pct" || o.kind === "attendance_pct") ? "%" : "";
    return `${ev.actual === null ? "—" : f1(ev.actual) + unit} / ${f1(Number(o.target))}${unit}`;
  }

  // ============================================================================
  // 8. SEASON AT A GLANCE
  // The coloured summary at the top.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Pintado
  // ---------------------------------------------------------------------
  function renderGlance() {
    const m = metrics;
    document.getElementById("sg-label").textContent = els.currentSelection.textContent + (period ? " · " + monthLabel(period, true) : "");
    const tog = document.getElementById("sg-planned-toggle");
    tog.innerHTML = [[false, _t("Worked so far")], [true, _t("Include planned sessions")]].map(([v, l]) => `<button type="button" class="pill-choice${includePlanned === v ? " active" : ""}" data-v="${v}">${escapeHtml(l)}</button>`).join("");
    tog.querySelectorAll(".pill-choice").forEach((b) => b.addEventListener("click", () => { includePlanned = b.dataset.v === "true"; renderAll(); }));
    const tile = (v, l) => `<div class="stat-tile"><div class="stat-tile-value">${v}</div><div class="stat-tile-label">${escapeHtml(l)}</div></div>`;
    document.getElementById("sg-tiles").innerHTML =
      tile(String(m.sessions), includePlanned ? _t("Training sessions (incl. planned)") : _t("Training sessions"))
      + tile(String(Math.round(m.totalMin)), _t("Training minutes"))
      + tile(pctTxt(m.attPct), _t("Training attendance"))
      + tile(String(m.matchesPlayed), _t("Matches played"))
      + tile(m.decided ? `${m.wins}–${m.losses}` : "—", _t("Wins – losses"))
      + tile(String(m.players), _t("Active players"))
      + tile(pctTxt(m.assessedPct), _t("Assessed in the last 60 days"))
      + tile(f1(m.avgPeriods), _t("Periods per player and match"));
    const notes = [];
    if (m.sessionsPlanned && !includePlanned) notes.push(_t(m.sessionsPlanned === 1 ? "{n} more session is planned and not counted yet." : "{n} more sessions are planned and not counted yet.", { n: m.sessionsPlanned }));
    document.getElementById("sg-note").textContent = notes.join(" ");
  }

  // Semáforo: verde = en el objetivo o por encima; ámbar = por debajo pero a menos de un 10 % del objetivo; rojo = más lejos.
  const TONE_NEAR = 0.9;
  const toneOf = (actual, target) => (actual === null || actual === undefined || !Number.isFinite(actual)) ? "nodata" : actual >= target ? "ok" : (target > 0 && actual >= target * TONE_NEAR) ? "near" : "missing";
  function shortObjective(o) {
    const n = f1(Number(o.target));
    switch (o.kind) {
      case "theme_time_pct": return _t("{theme} · {n}%", { theme: _t(o.theme), n });
      case "theme_sessions": return _t("{theme} · at least {n} sessions", { theme: _t(o.theme), n });
      case "attendance_pct": return _t("Attendance · {n}%", { n });
      case "min_periods_per_match": return _t("Periods per match · at least {n}", { n });
      default: return o.title || "";
    }
  }
  function objRow(o) {
    const ev = evalObjective(o, metrics), m = metrics;
    const isGlobal = o.scope === "global";
    const can = (o._override || o._monthOnly) ? canManageTeam() : (isGlobal ? isPlatformController : canManageTeam());
    const chip = (txt, tone) => `<span class="obj-pill obj-${tone}">${escapeHtml(txt)}</span>`;
    const th = o.theme && m.byTheme[o.theme] ? m.byTheme[o.theme] : null;
    const minPct = m.sumFull ? ((th ? th.full : 0) / m.sumFull) * 100 : null;
    const sess = th ? th.sessions.size : 0;
    const minTxt = minPct === null ? "—" : _t("{n}% minutes", { n: f1(minPct) });
    const sessTxt = m.sessions ? _t("{n} of {total} sessions ({p}%)", { n: sess, total: m.sessions, p: Math.round(sess / m.sessions * 100) }) : "—";
    let chips = "";
    if (o.kind === "theme_time_pct") chips = chip(minTxt, minPct === null ? "nodata" : toneOf(minPct, Number(o.target))) + chip(sessTxt, "nodata");
    else if (o.kind === "theme_sessions") chips = chip(minTxt, "nodata") + chip(sessTxt, m.sessions ? toneOf(sess, Number(o.target)) : "nodata");
    else if (o.kind === "attendance_pct") chips = chip(m.attPct === null ? "—" : f1(m.attPct) + "%", m.attPct === null ? "nodata" : toneOf(m.attPct, Number(o.target)));
    else if (o.kind === "min_periods_per_match") chips = chip(m.avgPeriods === null ? "—" : f1(m.avgPeriods), m.avgPeriods === null ? "nodata" : toneOf(m.avgPeriods, Number(o.target)));
    else chips = chip(STATUS_LABEL()[ev.status], ev.status === "done" ? "ok" : "nodata");
    const controls = o._inherited ? ((monthlyOk && canManageTeam() && o.kind !== "custom") ? `<span class="obj-actions"><button type="button" class="btn btn-secondary obj-btn" data-act="override" data-id="${escapeHtml(o.id)}">${escapeHtml(_t("Set for this month"))}</button></span>` : "") : can ? `<span class="obj-actions">
        ${o.kind === "custom" ? `<button type="button" class="btn btn-secondary obj-btn" data-act="toggle" data-id="${escapeHtml(o.id)}">${escapeHtml(o.done ? _t("Mark as not done") : _t("Mark as done"))}</button>` : ""}
        <button type="button" class="btn btn-secondary obj-btn" data-act="edit" data-id="${escapeHtml(o.id)}">${escapeHtml(_t("Edit"))}</button>
        <button type="button" class="btn btn-secondary obj-btn" data-act="pause" data-id="${escapeHtml(o.id)}">${escapeHtml(o.active === false ? _t("Resume") : _t("Pause"))}</button>
        <button type="button" class="btn btn-secondary obj-btn" data-act="delete" data-id="${escapeHtml(o.id)}">${escapeHtml(o._override ? _t("Use season value") : _t("Delete"))}</button></span>` : "";
    return `<div class="obj-row obj-simple${o.active === false ? " obj-paused" : ""}" title="${escapeHtml(o.kind === "custom" ? "" : ev.text)}">
      <div class="obj-title"><span${o.kind === "custom" ? " data-i18n-skip" : ""}>${escapeHtml(shortObjective(o))}</span>${o.active === false ? ` <span class="obj-tag">${escapeHtml(_t("Paused"))}</span>` : ""}${period && !o._inherited ? ` <span class="obj-tag">${escapeHtml(_t("This month"))}</span>` : ""}${o._inherited ? ` <span class="obj-tag obj-tag-soft">${escapeHtml(_t("Season"))}</span>` : ""}</div>
      <div class="obj-chips">${chips}</div>${controls}</div>`;
  }

  // ============================================================================
  // 9. TIME CALCULATOR
  // Turns percentages into minutes and warns if they add up to more than 100.
  // ============================================================================

  // ---- Calculadora de % (suma de objetivos de tiempo + conversor % <-> minutos) ----
  let calcLen = null;
  const timeObjs = (excludeId) => objectives.filter((o) => o.active !== false && o.kind === "theme_time_pct" && o.id !== excludeId);
  function timeSums(excludeId) {
    const list = timeObjs(excludeId);
    const g = list.filter((o) => o.scope === "global").reduce((a, o) => a + Number(o.target), 0);
    const t = list.filter((o) => o.scope === "team").reduce((a, o) => a + Number(o.target), 0);
    return { g, t, total: g + t, list };
  }
  const leftPill = (total) => {
    const d = Math.round((100 - total) * 10) / 10;
    if (Math.abs(d) < 0.05) return `<span class="obj-pill obj-ok">${escapeHtml(_t("Fully assigned: 100%"))}</span>`;
    return d > 0 ? `<span class="obj-pill obj-missing">${escapeHtml(_t("Left to assign: {n}%", { n: f1(d) }))}</span>` : `<span class="obj-pill obj-above">${escapeHtml(_t("Over by {n}%", { n: f1(-d) }))}</span>`;
  };
  function renderCalc() {
    const box = document.getElementById("obj-calc"), body = document.getElementById("obj-calc-body");
    box.style.display = objectivesOk ? "" : "none";
    if (!objectivesOk) return;
    const { g, t, total, list } = timeSums();
    if (calcLen === null) calcLen = (metrics && metrics.sessions && metrics.totalMin) ? Math.round(metrics.totalMin / metrics.sessions) : 90;
    const seen = {}, dup = [];
    list.forEach((o) => { if (seen[o.theme]) dup.push(_t(o.theme)); seen[o.theme] = true; });
    body.className = "obj-calc-body";
    body.innerHTML = `<p class="hint" style="margin:0 0 6px;">${escapeHtml(_t("Time objectives should add up to 100%. Global and team ones are added together."))}</p>
      <div class="calc-total"><strong>${escapeHtml(_t("Time objectives add up to {total}% (global {g}% + team {t}%).", { total: f1(total), g: f1(g), t: f1(t) }))}</strong> ${leftPill(total)}</div>
      ${dup.length ? `<p class="hint" style="margin:0 0 8px;">${escapeHtml(_t("Two time objectives on the same theme ({list}): the themes table shows only the last one, but both are added up here.", { list: [...new Set(dup)].join(", ") }))}</p>` : ""}
      <div class="calc-row"><label for="calc-len">${escapeHtml(_t("Session length (minutes)"))}</label><input type="number" id="calc-len" min="1" step="1" value="${calcLen}"></div>
      ${list.length ? `<div class="table-scroll"><table class="themes-table"><thead><tr><th>${escapeHtml(_t("Theme"))}</th><th class="num">%</th><th class="num">${escapeHtml(_t("Minutes per session"))}</th></tr></thead><tbody id="calc-rows">${list.map((o) => `<tr><td>${escapeHtml(_t(o.theme))}</td><td class="num">${f1(Number(o.target))}%</td><td class="num" data-pct="${Number(o.target)}">${f1(Number(o.target) * calcLen / 100)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="section-label" style="margin:14px 0 2px;">${escapeHtml(_t("Quick calculation"))}</p>
      <div class="calc-row"><input type="number" id="c1-p" step="any" value="10"> % ${escapeHtml(_t("of"))} <input type="number" id="c1-m" step="any" value="${calcLen}"> min = <b id="c1-r"></b> min</div>
      <div class="calc-row"><input type="number" id="c2-a" step="any" value="10"> min ${escapeHtml(_t("of"))} <input type="number" id="c2-b" step="any" value="${calcLen}"> min = <b id="c2-r"></b> %</div>`;
    const upd = () => {
      const num = (id) => { const v = parseFloat(document.getElementById(id).value); return Number.isFinite(v) ? v : null; };
      const p = num("c1-p"), m = num("c1-m"), a = num("c2-a"), b = num("c2-b");
      document.getElementById("c1-r").textContent = (p === null || m === null) ? "—" : f1(p * m / 100);
      document.getElementById("c2-r").textContent = (a === null || b === null || b === 0) ? "—" : f1(a / b * 100);
    };
    upd();
    ["c1-p", "c1-m", "c2-a", "c2-b"].forEach((id) => document.getElementById(id).addEventListener("input", upd));
    document.getElementById("calc-len").addEventListener("input", (e) => {
      const v = parseFloat(e.target.value); if (!Number.isFinite(v) || v <= 0) return;
      calcLen = v;
      body.querySelectorAll("#calc-rows td[data-pct]").forEach((td) => { td.textContent = f1(Number(td.dataset.pct) * v / 100); });
      document.getElementById("c1-m").value = v; document.getElementById("c2-b").value = v; upd();
    });
  }

  // ============================================================================
  // 10. LIST OF OBJECTIVES
  // Objectives of the period and their buttons.
  // ============================================================================

  function renderObjectives() {
    const addBtn = document.getElementById("obj-add-btn");
    addBtn.style.display = (objectivesOk && canManageTeam()) ? "" : "none";
    document.getElementById("obj-unavailable").style.display = objectivesOk ? "none" : "block";
    const g = objectives.filter((o) => o.scope === "global"), t = objectives.filter((o) => o.scope === "team");
    const gBlock = document.getElementById("obj-global-block"), tBlock = document.getElementById("obj-team-block");
    gBlock.style.display = objectivesOk ? "" : "none"; tBlock.style.display = objectivesOk ? "" : "none";
    const gHead = gBlock.querySelector(".section-label");
    gHead.innerHTML = `${escapeHtml(_t("Global objectives"))} <span class="obj-tag">PlayPivot</span>${isPlatformController && objectivesOk && !period ? ` <button type="button" class="btn btn-secondary obj-btn" id="obj-add-global">${escapeHtml(_t("+ Add global objective"))}</button>` : ""}`;
    const gb = document.getElementById("obj-add-global"); if (gb) gb.onclick = () => openForm("global", null);
    document.getElementById("obj-global-list").innerHTML = g.length ? g.map(objRow).join("") : `<p class="hint">${escapeHtml(_t("No global objectives set."))}</p>`;
    document.getElementById("obj-team-list").innerHTML = t.length ? t.map(objRow).join("") : `<p class="hint">${escapeHtml(canManageTeam() ? _t("No team objectives yet — add the first one. Two or three clear ones are enough.") : _t("No team objectives set yet. The team's admin can add them."))}</p>`;
    document.querySelectorAll(".obj-actions button").forEach((b) => b.addEventListener("click", () => objAction(b.dataset.act, b.dataset.id)));
    const ph = document.getElementById("obj-period-hint"), nMonthly = allObjectives.filter((o) => o.month).length;
    ph.textContent = !objectivesOk ? "" : period
      ? (monthlyOk ? _t("Showing {month}. Objectives without a value of their own for this month inherit the season one; “Set for this month” gives them one.", { month: monthLabel(period, true) }) : _t("Monthly objectives need one more database step (step96). Until then you can still look at the figures of a month."))
      : (nMonthly ? _t(nMonthly === 1 ? "{n} monthly objective is set. Pick a month above to see or change it." : "{n} monthly objectives are set. Pick a month above to see or change them.", { n: nMonthly }) : (monthlyOk && canManageTeam() ? _t("Tip: pick a month above to break a season objective down month by month.") : ""));
    const wasOpen = document.getElementById("obj-calc").open; renderCalc(); document.getElementById("obj-calc").open = wasOpen;
    addBtn.onclick = () => openForm("team", null);
    addBtn.textContent = period ? _t("+ Add objective for this month") : _t("+ Add objective");
  }

  // ============================================================================
  // 11. MAIN THEME AND THEMES WORKED
  // The theme of each session, and minutes per theme including matches, pauses and undefined time.
  // ============================================================================

  function undefinedBreakdown() {
    const u = metrics.undef || {}, out = [];
    if (u.freetext) out.push(_t("{min} min of free-text blocks", { min: Math.round(u.freetext.min) }));
    if (u.nocat) { const names = [...u.nocat.names]; out.push(_t("{min} min in exercises with no theme set: {names}", { min: Math.round(u.nocat.min), names: names.slice(0, 6).join(", ") + (names.length > 6 ? "…" : "") })); }
    if (u.missing) out.push(_t("{min} min in exercises that can't be read (deleted, or not visible to you)", { min: Math.round(u.missing.min) }));
    return out;
  }
  function mainRows() {
    const m = metrics, n = m.sessions;
    const rows = Object.keys(m.mainBy).map((th) => ({ th, sess: m.mainBy[th].size, pct: n ? (m.mainBy[th].size / n) * 100 : 0 })).sort((a, b) => b.sess - a.sess);
    if (m.mainUndef) rows.push({ th: null, sess: m.mainUndef, pct: n ? (m.mainUndef / n) * 100 : 0 });
    return rows;
  }
  function renderMain() {
    const m = metrics, area = document.getElementById("main-area"), n = m.sessions;
    document.getElementById("main-hint").textContent = n
      ? _t("The main theme chosen for each session in Training builder (usually one or two, sometimes three). A session with two main themes counts for both, so the percentages can add up to more than 100%. Based on {n} sessions.", { n })
      : _t("No training sessions counted yet. Plan them in Training builder and choose exercises from the Library: their themes are what appears here.");
    if (!n) { area.innerHTML = ""; return; }
    const rows = mainRows();
    area.innerHTML = `<div class="table-scroll"><table class="themes-table main-table"><thead><tr><th>${escapeHtml(_t("Theme"))}</th><th></th><th class="num">${escapeHtml(_t("% of sessions"))}</th><th class="num">${escapeHtml(_t("Sessions"))}</th></tr></thead><tbody>`
      + rows.map((r) => `<tr${r.th ? "" : ' class="themes-other"'}><td>${escapeHtml(r.th ? _t(r.th) : _t("Undefined"))}</td><td style="min-width:160px;"><div class="obj-bar" style="margin:0;"><span class="obj-fill ${r.th ? "obj-ok" : "obj-nodata"}" style="width:${Math.min(100, r.pct).toFixed(1)}%"></span></div></td><td class="num">${f1(r.pct)}%</td><td class="num">${r.sess}</td></tr>`).join("")
      + `</tbody></table></div>`;
  }

  // Filas de la tabla de temáticas: temáticas + Partido + Pausa + Sin definir. Todas suman 100 % de "minutos de temática".
  function themeEntries() {
    const m = metrics;
    const tgtTime = {}, tgtSess = {};
    objectives.forEach((o) => { if (o.active === false) return; if (o.kind === "theme_time_pct") tgtTime[o.theme] = Number(o.target); if (o.kind === "theme_sessions") tgtSess[o.theme] = Number(o.target); });
    const names = [...new Set([...THEMES, ...Object.keys(m.byTheme), MATCH_THEME])];
    const pctOf = (v) => (m.sumFull ? (v / m.sumFull) * 100 : 0);
    const all = names.map((th) => { const b = m.byTheme[th] || { full: 0, sessions: new Set() }; return { th, label: _t(th), full: b.full, pct: pctOf(b.full), sess: b.sessions.size, tt: tgtTime[th], ts: tgtSess[th], other: false }; });
    const entries = all.filter((r) => r.full > 0 || r.sess > 0 || r.tt !== undefined || r.ts !== undefined);
    const idle = all.filter((r) => !entries.includes(r) && r.th !== MATCH_THEME);
    if (m.pauseMin) entries.push({ th: "Pause", label: _t("Pause"), full: m.pauseMin, pct: pctOf(m.pauseMin), sess: m.pauseSessions, other: true });
    if (m.noThemeMin) entries.push({ th: "Undefined", label: _t("Undefined"), full: m.noThemeMin, pct: pctOf(m.noThemeMin), sess: m.noThemeSessions, other: true });
    return { entries, idle };
  }
  const sortEntries = (list, key, dir) => list.slice().sort((a, b) => {
    const c = key === "theme" ? a.label.localeCompare(b.label) : key === "sess" ? a.sess - b.sess : a.pct - b.pct;
    return (dir === "asc" ? c : -c) || a.label.localeCompare(b.label);
  });
  let themeSort = { key: "pct", dir: "desc" };
  function renderThemes() {
    const m = metrics, area = document.getElementById("themes-area");
    document.getElementById("themes-hint").textContent = m.sessions
      ? _t("Based on {n} sessions. “% minutes” counts the full time of each exercise for every theme it works (10 min with 3 themes = 10 min in each) and then scales everything so that all the rows add up to 100%. Matches, pauses, free-text blocks and exercises without a theme have their own rows (Match, Pause, Undefined). “Sessions” is how many of the {n} sessions include that theme. Click a column title to sort.", { n: m.sessions })
      : _t("No training sessions counted yet. Plan them in Training builder and choose exercises from the Library: their themes are what appears here.");
    if (!m.totalMin && !m.pauseMin && !Object.keys(m.byTheme).length) { area.innerHTML = ""; return; }
    const { entries, idle } = themeEntries();
    const rows = sortEntries(entries, themeSort.key, themeSort.dir);
    const maxPct = Math.max(20, ...rows.map((r) => r.pct), ...rows.map((r) => r.tt || 0));
    const line = (r) => {
      const gap = r.tt === undefined ? null : r.pct - r.tt, tone = r.tt === undefined ? null : toneOf(r.pct, r.tt);
      const gapTxt = gap === null ? "" : (tone === "ok" ? `<span class="obj-pill obj-ok">${escapeHtml(gap > 2 ? _t("{n} pts above", { n: f1(gap) }) : _t("On target"))}</span>` : `<span class="obj-pill obj-${tone}">${escapeHtml(_t("{n} pts missing", { n: f1(-gap) }))}</span>`);
      const sessPill = r.ts === undefined ? "" : (r.sess >= r.ts ? `<span class="obj-pill obj-ok">${escapeHtml(_t("Reached"))}</span>` : `<span class="obj-pill obj-${toneOf(r.sess, r.ts)}">${escapeHtml(_t(r.ts - r.sess === 1 ? "{n} more session needed" : "{n} more sessions needed", { n: f1(r.ts - r.sess) }))}</span>`);
      const sessTxt = escapeHtml(_t("{n} of {total}", { n: r.sess, total: m.sessions })) + (r.ts !== undefined ? ` <small class="hint sess-target">· ${escapeHtml(_t("target {t}", { t: f1(r.ts) }))}</small>` : "");
      return `<tr${r.other ? ' class="themes-other"' : ""}><td>${escapeHtml(r.label)}</td>
        <td style="min-width:160px;"><div class="obj-bar" style="margin:0;"><span class="obj-fill ${r.other ? "obj-nodata" : "obj-ok"}" style="width:${Math.min(100, r.pct / maxPct * 100).toFixed(1)}%"></span>${r.tt !== undefined ? `<i class="obj-mark" style="left:${Math.min(100, r.tt / maxPct * 100).toFixed(1)}%" title="${escapeHtml(_t("Target"))} ${f1(r.tt)}%"></i>` : ""}</div></td>
        <td class="num" title="${escapeHtml(_t("{n} theme-minutes", { n: Math.round(r.full) }))}">${f1(r.pct)}%${r.tt !== undefined ? ` <small class="hint">/ ${f1(r.tt)}%</small>` : ""}</td><td class="num">${sessTxt}</td><td>${gapTxt}${gapTxt && sessPill ? " " : ""}${sessPill}</td></tr>`;
    };
    const th = (key, txt, cls) => { const on = themeSort.key === key; return `<th class="sortable ${cls || ""}" data-sort="${key}" tabindex="0" role="button" aria-sort="${on ? (themeSort.dir === "asc" ? "ascending" : "descending") : "none"}" title="${escapeHtml(_t("Click to sort"))}">${escapeHtml(txt)}${on ? (themeSort.dir === "asc" ? " ▲" : " ▼") : ""}</th>`; };
    area.innerHTML = `<div class="table-scroll"><table class="themes-table"><thead><tr>${th("theme", _t("Theme"))}<th></th>${th("pct", _t("% minutes"), "num")}${th("sess", _t("Sessions"), "num")}<th></th></tr></thead><tbody>`
      + rows.map(line).join("")
      + `</tbody></table></div>`
      + (m.noThemeMin ? `<p class="hint" style="margin-top:10px;" data-i18n-skip><strong>${escapeHtml(_t("Undefined"))}:</strong> ${escapeHtml(undefinedBreakdown().join(" · "))}</p>` : "")
      + (idle.length ? `<p class="hint" style="margin-top:10px;"><strong>${escapeHtml(_t("Not worked yet"))}:</strong> <span>${idle.map((r) => escapeHtml(r.label)).join(", ")}</span></p>` : "");
    area.querySelectorAll("th.sortable").forEach((h) => {
      const go = () => { const k = h.dataset.sort; themeSort = themeSort.key === k ? { key: k, dir: themeSort.dir === "asc" ? "desc" : "asc" } : { key: k, dir: k === "theme" ? "asc" : "desc" }; renderThemes(); const nh = area.querySelector(`th[data-sort="${k}"]`); if (nh) nh.focus(); };
      h.addEventListener("click", go);
      h.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  // ============================================================================
  // 12. SESSION FEEDBACK
  // Summary of the answers given after each session in Training.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Feedback de las sesiones (Dani, 2026-12-07): las respuestas del cuestionario y la valoración por ejercicio que se
  // rellenan en Training builder → «Post-session feedback», agregadas para el equipo y el mes elegidos.
  // ---------------------------------------------------------------------
  const FBK_QUESTIONS = () => [
    { k: "times", label: _t("Did you keep to the planned times?"), opts: [["yes", _t("Yes"), "g"], ["mostly", _t("Mostly"), "a"], ["no", _t("No"), "r"]] },
    { k: "goal", label: _t("Did you reach the main objective of the session?"), opts: [["yes", _t("Yes"), "g"], ["partly", _t("In part"), "a"], ["no", _t("No"), "r"]] },
    { k: "understood", label: _t("Did they understand the explanations the first time?"), opts: [["yes", _t("Yes"), "g"], ["partly", _t("In part"), "a"], ["no", _t("No"), "r"]] },
    { k: "improvement", label: _t("Did you see improvement in what you were working on?"), opts: [["yes", _t("Yes"), "g"], ["little", _t("A little"), "a"], ["no", _t("No"), "r"], ["early", _t("Too early to say"), "n"]] },
    { k: "intensity", label: _t("Intensity"), opts: [["low", _t("Low"), "b"], ["right", _t("Right"), "g"], ["high", _t("High"), "r"]] },
  ];
  const FBK_INCIDENTS = () => ({ material: _t("Material"), court: _t("Court / space"), few_players: _t("Few players"), late_start: _t("Late start"), injuries: _t("Injuries"), weather: _t("Weather") });
  const FBK_REASONS = () => ({ too_easy: _t("Too easy"), too_hard: _t("Too hard"), long_explanation: _t("Long explanation"), too_little_time: _t("Too little time"), queues: _t("Long queues"), no_material: _t("Missing material"), not_engaged: _t("They weren't engaged"), group_level: _t("Group level") });
  const FBK_VERDICTS = () => ({ worked: _t("Worked"), adjust: _t("Adjust"), drop: _t("Drop") });
  let fbkFilter = "all", fbkOpenEx = new Set();

  function computeFeedback() {
    const today = todayStr();
    let trs = ctx.trainings;
    if (period) trs = trs.filter((t) => (t.date || "").slice(0, 7) === period);
    trs = trs.filter((t) => includePlanned || t.date <= today);
    const ids = new Set(trs.map((t) => t.id)), byId = {}; trs.forEach((t) => { byId[t.id] = t; });
    const ans = {}; ctx.fbq.forEach((r) => { if (ids.has(r.training_id) && r.answers && typeof r.answers === "object") ans[r.training_id] = r.answers; });
    const withAns = trs.filter((t) => ans[t.id] && Object.keys(ans[t.id]).some((k) => k !== "v"));
    const rated = trs.filter((t) => Number(t.rating) > 0);
    const dist = {};
    FBK_QUESTIONS().forEach((q) => { const d = {}; let n = 0; withAns.forEach((t) => { const v = ans[t.id][q.k]; if (v !== undefined && q.opts.some((o) => o[0] === v)) { d[v] = (d[v] || 0) + 1; n++; } }); dist[q.k] = { d, n }; });
    const energy = [0, 0, 0, 0, 0, 0]; let eN = 0, eSum = 0; withAns.forEach((t) => { const e = ans[t.id].energy; if (Number.isInteger(e) && e >= 1 && e <= 5) { energy[e]++; eN++; eSum += e; } });
    const plannedBy = {}; ctx.tex.forEach((r) => { if (ids.has(r.training_id)) plannedBy[r.training_id] = (plannedBy[r.training_id] || 0) + (Number(r.duration_minutes) || 0); });
    let mN = 0, mPlan = 0, mReal = 0; const minRows = {};
    withAns.forEach((t) => {
      const real = ans[t.id].minutes; if (!Number.isInteger(real)) return;
      const plan = t.planned_minutes != null ? Number(t.planned_minutes) : (plannedBy[t.id] || null);
      minRows[t.id] = { real, plan };
      if (plan) { mN++; mPlan += plan; mReal += real; }
    });
    const inc = {}; withAns.forEach((t) => (Array.isArray(ans[t.id].incidents) ? ans[t.id].incidents : []).forEach((k) => { inc[k] = (inc[k] || 0) + 1; }));
    // por ejercicio
    const usedBy = {}; ctx.tex.forEach((r) => { if (ids.has(r.training_id) && r.exercise_id && !r.is_pause && !r.is_match && !r.is_freetext) (usedBy[r.exercise_id] = usedBy[r.exercise_id] || new Set()).add(r.training_id); });
    const ex = {};
    ctx.fbx.forEach((r) => {
      if (!ids.has(r.training_id) || !r.exercise_id) return;
      const e = ex[r.exercise_id] = ex[r.exercise_id] || { id: r.exercise_id, worked: 0, adjust: 0, drop: 0, reasons: {}, notes: [] };
      if (e[r.verdict] !== undefined) e[r.verdict]++;
      (Array.isArray(r.reasons) ? r.reasons : []).forEach((k) => { e.reasons[k] = (e.reasons[k] || 0) + 1; });
      if (r.note && String(r.note).trim()) e.notes.push({ date: byId[r.training_id].date, title: byId[r.training_id].title, verdict: r.verdict, note: String(r.note).trim() });
    });
    const exRows = Object.values(ex).map((e) => ({ ...e, n: e.worked + e.adjust + e.drop, used: (usedBy[e.id] || new Set()).size, name: ctx.exNames[e.id] || "—" }))
      .filter((e) => e.n > 0);
    exRows.forEach((e) => { e.bad = (e.adjust + e.drop) / e.n; e.notes.sort((a, b) => String(b.date).localeCompare(String(a.date))); });
    const ideas = trs.filter((t) => String(t.next_training_notes || "").trim()).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const avgStars = rated.length ? rated.reduce((a, t) => a + Number(t.rating), 0) / rated.length : null;
    return { trs, ans, withAns, rated, avgStars, dist, energy, eN, eAvg: eN ? eSum / eN : null, mN, mPlan, mReal, minRows, inc, exRows, ideas };
  }

  function renderFeedback() {
    const hint = document.getElementById("fb-hint"), area = document.getElementById("fb-area");
    if (!ctx.fbOk) {
      hint.textContent = _t("Session feedback needs one more database step (step97). Until then the questions in Training builder can't be saved or shown here.");
      area.innerHTML = ""; return;
    }
    const f = computeFeedback();
    const any = f.withAns.length || f.rated.length || f.exRows.length || f.ideas.length;
    hint.textContent = any
      ? _t("What you answered after each session in Training builder (Post-session feedback), added up for this team. Only your club can see it. Based on {n} sessions.", { n: f.trs.length })
      : _t("No feedback yet. After a session, open it in Training builder → Post-session feedback and answer the quick questions; the numbers appear here.");
    if (!any) { area.innerHTML = `<p class="hint" style="margin:0;"><a href="../training/training.html">${escapeHtml(_t("Go to Training builder"))}</a></p>`; return; }
    const tile = (v, l) => `<div class="stat-tile"><div class="stat-tile-value">${v}</div><div class="stat-tile-label">${escapeHtml(l)}</div></div>`;
    const qd = f.dist;
    const share = (k, v) => (qd[k].n ? Math.round((qd[k].d[v] || 0) / qd[k].n * 100) + "%" : "—");
    let h = `<div class="stat-tile-grid">`
      + tile(`${f.withAns.length} / ${f.trs.length}`, _t("Sessions with answers"))
      + tile(f.avgStars === null ? "—" : f1(f.avgStars) + " ★", _t("Average rating"))
      + tile(share("times", "yes"), _t("Kept to the times"))
      + tile(share("goal", "yes"), _t("Reached the objective"))
      + tile(share("intensity", "right"), _t("Right intensity"))
      + tile(f.eAvg === null ? "—" : f1(f.eAvg) + " / 5", _t("Group energy"))
      + (f.mN ? tile((f.mReal - f.mPlan >= 0 ? "+" : "") + f1((f.mReal - f.mPlan) / f.mN) + " min", _t("Actual vs planned length")) : "")
      + `</div>`;
    // preguntas
    h += `<p class="fbk-sub">${escapeHtml(_t("Quick questions"))}</p>`;
    FBK_QUESTIONS().forEach((q) => {
      const { d, n } = qd[q.k];
      if (!n) { h += `<div class="fbk-q"><div>${escapeHtml(q.label)}</div><div class="hint">${escapeHtml(_t("No answers yet"))}</div><div></div></div>`; return; }
      h += `<div class="fbk-q"><div>${escapeHtml(q.label)}</div><div class="fbk-stack" role="img" aria-label="${escapeHtml(q.opts.map((o) => `${o[1]} ${d[o[0]] || 0}`).join(", "))}">`
        + q.opts.map((o) => (d[o[0]] ? `<span class="fbk-seg ${o[2]}" style="width:${(d[o[0]] / n * 100).toFixed(1)}%" title="${escapeHtml(o[1] + ": " + d[o[0]])}"></span>` : "")).join("")
        + `</div><div class="fbk-legend">${q.opts.filter((o) => d[o[0]]).map((o) => `<span class="fbk-dot ${o[2]}"></span>${escapeHtml(o[1])} <b>${d[o[0]]}</b>`).join(" · ")}</div></div>`;
    });
    // energía
    if (f.eN) {
      const mx = Math.max(...f.energy);
      h += `<div class="fbk-q"><div>${escapeHtml(_t("Energy and attitude of the group"))}</div><div style="display:flex; gap:4px; align-items:flex-end; height:34px;">`
        + [1, 2, 3, 4, 5].map((n) => `<div title="${n}: ${f.energy[n]}" style="flex:1; text-align:center; font-size:11px; color:var(--muted);"><div style="height:${Math.max(2, f.energy[n] / mx * 22)}px; background:${n >= 4 ? "#2e7d4f" : n === 3 ? "#c58a00" : "#c0522b"}; border-radius:3px 3px 0 0;"></div>${n}</div>`).join("")
        + `</div><div class="fbk-legend">${escapeHtml(_t("Average"))} <b>${f1(f.eAvg)}</b> / 5</div></div>`;
    }
    // minutos
    if (f.mN) h += `<div class="fbk-q"><div>${escapeHtml(_t("Actual length (minutes)"))}</div><div class="fbk-legend">${escapeHtml(_t("Planned {p} min · actual {r} min on average ({n} sessions)", { p: f1(f.mPlan / f.mN), r: f1(f.mReal / f.mN), n: f.mN }))}</div><div></div></div>`;
    // incidencias
    const incKeys = Object.keys(f.inc).sort((a, b) => f.inc[b] - f.inc[a]);
    if (incKeys.length) {
      const lab = FBK_INCIDENTS();
      h += `<div class="fbk-q"><div>${escapeHtml(_t("Incidents"))}</div><div class="fbk-chips" style="grid-column: span 2;">${incKeys.map((k) => `<span class="obj-pill obj-nodata">${escapeHtml(lab[k] || k)} × ${f.inc[k]}</span>`).join("")}</div></div>`;
    }
    // por ejercicio
    if (f.exRows.length) {
      const rows = f.exRows.filter((e) => fbkFilter === "all" || e.adjust + e.drop > 0)
        .sort((a, b) => (b.bad - a.bad) || (b.n - a.n) || a.name.localeCompare(b.name));
      const rl = FBK_REASONS(), vl = FBK_VERDICTS();
      h += `<p class="fbk-sub">${escapeHtml(_t("How each exercise went"))}</p>`
        + `<div class="pill-choice-row" id="fbk-filter" style="margin-bottom:8px;">${[["all", _t("All")], ["bad", _t("To adjust or drop")]].map(([v, l]) => `<button type="button" class="pill-choice${fbkFilter === v ? " active" : ""}" data-v="${v}">${escapeHtml(l)}</button>`).join("")}</div>`
        + `<div class="table-scroll"><table class="fbk-table"><thead><tr><th>${escapeHtml(_t("Exercise"))}</th><th class="num">${escapeHtml(_t("Used"))}</th><th style="min-width:140px;">${escapeHtml(_t("Ratings"))}</th><th>${escapeHtml(_t("Main reasons"))}</th><th></th></tr></thead><tbody>`
        + rows.map((e) => {
          const top = Object.keys(e.reasons).sort((a, b) => e.reasons[b] - e.reasons[a]).slice(0, 3).map((k) => `${rl[k] || k} × ${e.reasons[k]}`).join(", ");
          const open = fbkOpenEx.has(e.id);
          const seg = (c, v) => (v ? `<span class="fbk-seg ${c}" style="width:${(v / e.n * 100).toFixed(1)}%"></span>` : "");
          return `<tr><td data-i18n-skip>${escapeHtml(e.name)}</td><td class="num">${e.used}</td>`
            + `<td><div class="fbk-stack" title="${escapeHtml(`${vl.worked} ${e.worked} · ${vl.adjust} ${e.adjust} · ${vl.drop} ${e.drop}`)}">${seg("g", e.worked)}${seg("a", e.adjust)}${seg("r", e.drop)}</div>`
            + `<div class="fbk-legend"><span class="fbk-dot g"></span>${e.worked} <span class="fbk-dot a"></span>${e.adjust} <span class="fbk-dot r"></span>${e.drop}</div></td>`
            + `<td class="fbk-legend">${escapeHtml(top) || "—"}</td>`
            + `<td>${e.notes.length ? `<button type="button" class="fbk-ex-toggle" data-ex="${escapeHtml(e.id)}" aria-expanded="${open}">${escapeHtml(open ? "▾ " : "▸ ")}${escapeHtml(_t(e.notes.length === 1 ? "{n} note" : "{n} notes", { n: e.notes.length }))}</button>` : ""}</td></tr>`
            + (open ? `<tr class="fbk-notes"><td colspan="5" data-i18n-skip><ul>${e.notes.map((x) => `<li><strong>${escapeHtml(x.date || "")}</strong> · ${escapeHtml(vl[x.verdict] || "")} — ${escapeHtml(x.note)}</li>`).join("")}</ul></td></tr>` : "");
        }).join("")
        + `</tbody></table></div>`;
      if (!rows.length) h += `<p class="hint" style="margin-top:8px;">${escapeHtml(_t("Nothing to adjust or drop so far."))}</p>`;
    }
    // ideas para el siguiente entreno
    if (f.ideas.length) {
      h += `<p class="fbk-sub">${escapeHtml(_t("Ideas noted for the next sessions"))}</p>`
        + f.ideas.slice(0, 6).map((t) => `<div class="fbk-idea" data-i18n-skip><small>${escapeHtml(t.date || "")}${t.title ? " · " + escapeHtml(t.title) : ""}</small>${escapeHtml(String(t.next_training_notes).trim())}</div>`).join("")
        + (f.ideas.length > 6 ? `<p class="hint" style="margin-top:6px;">${escapeHtml(_t("{n} more in Training builder.", { n: f.ideas.length - 6 }))}</p>` : "");
    }
    // sesión por sesión
    if (f.withAns.length || f.rated.length) {
      const ql = FBK_QUESTIONS(), pick = (t, k) => { const o = ql.find((q) => q.k === k).opts.find((x) => x[0] === (f.ans[t.id] || {})[k]); return o ? `<span class="fbk-dot ${o[2]}"></span>${escapeHtml(o[1])}` : "—"; };
      const list = f.trs.filter((t) => f.ans[t.id] || Number(t.rating) > 0).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      h += `<details style="margin-top:14px;"><summary class="fbk-sub" style="cursor:pointer; display:list-item; margin:0;">${escapeHtml(_t("Session by session"))}</summary>`
        + `<div class="table-scroll" style="margin-top:8px;"><table class="fbk-table"><thead><tr><th>${escapeHtml(_t("Date"))}</th><th>${escapeHtml(_t("Session"))}</th><th>★</th><th>${escapeHtml(_t("Times"))}</th><th>${escapeHtml(_t("Objective"))}</th><th>${escapeHtml(_t("Intensity"))}</th><th class="num">${escapeHtml(_t("Energy"))}</th><th class="num">${escapeHtml(_t("Minutes"))}</th></tr></thead><tbody>`
        + list.map((t) => { const a = f.ans[t.id] || {}, m = f.minRows[t.id]; return `<tr><td>${escapeHtml(t.date || "")}</td><td data-i18n-skip>${escapeHtml(t.title || "—")}</td><td>${Number(t.rating) > 0 ? t.rating : "—"}</td><td>${pick(t, "times")}</td><td>${pick(t, "goal")}</td><td>${pick(t, "intensity")}</td><td class="num">${a.energy || "—"}</td><td class="num">${m ? m.real + (m.plan ? " / " + m.plan : "") : "—"}</td></tr>`; }).join("")
        + `</tbody></table></div></details>`;
    }
    area.innerHTML = h;
    const fl = area.querySelector("#fbk-filter");
    if (fl) fl.querySelectorAll(".pill-choice").forEach((b) => b.addEventListener("click", () => { fbkFilter = b.dataset.v; renderFeedback(); }));
    area.querySelectorAll(".fbk-ex-toggle").forEach((b) => b.addEventListener("click", () => { const id = b.dataset.ex; if (fbkOpenEx.has(id)) fbkOpenEx.delete(id); else fbkOpenEx.add(id); renderFeedback(); }));
  }

  // ============================================================================
  // 13. TIPS
  // Suggestions based on the time of the year and on what is missing.
  // ============================================================================

  function seasonalTip() {
    const mo = new Date().getMonth(); // 0 = enero
    if (mo === 8 || mo === 9) return _t("Early season: prioritise fundamentals and shared team rules, and assess each player once so you have a starting point.");
    if (mo === 10 || mo === 11) return _t("First half: compare with your starting assessments and choose one individual focus per player.");
    if (mo === 0) return _t("After the break: check attendance and fitness, and a quick re-assessment will show who has progressed.");
    if (mo === 1 || mo === 2) return _t("Second half: take the fundamentals into game situations and review which themes you have neglected.");
    if (mo >= 3 && mo <= 5) return _t("Closing stretch: protect rotations and playing time, and start preparing the season review.");
    return _t("Off-season: roll the roster over to the new season and set the objectives before the first practice.");
  }

  function buildTips() {
    const m = metrics, tips = [];
    objectives.filter((o) => o.active !== false && o.kind !== "custom").forEach((o) => {
      const ev = evalObjective(o, m);
      if (ev.status === "missing") tips.push({ text: `${describeObjective(o)} — ${ev.text}.`, source: _t("Objectives"), pri: 1 });
    });
    objectives.filter((o) => o.active !== false && o.kind === "custom" && !o.done).forEach((o) => tips.push({ text: _t("Pending objective: {t}", { t: o.title }), source: _t("Objectives"), pri: 3, raw: true }));
    if (m.sessionsPast >= 5) {
      const idle = THEMES.filter((c) => !(m.byTheme[c] && m.byTheme[c].sessions.size));
      if (idle.length) tips.push({ text: _t("Not worked yet in {n} sessions: {list}.", { n: m.sessions, list: idle.map((c) => _t(c)).join(", ") }), source: _t("Training themes"), pri: 2 });
    }
    if (m.themedMin > 0) {
      const hasTarget = new Set(objectives.filter((o) => o.kind === "theme_time_pct").map((o) => o.theme));
      Object.keys(m.byTheme).forEach((c) => { const p = (m.byTheme[c].full / m.sumFull) * 100; if (p > 40 && !hasTarget.has(c)) tips.push({ text: _t("{theme} takes {n}% of the training time and has no objective — is that what you want?", { theme: _t(c), n: f1(p) }), source: _t("Training themes"), pri: 2 }); });
    }
    if (m.lowAtt.length) tips.push({ text: _t(m.lowAtt.length === 1 ? "{n} player attends fewer than 60% of trainings." : "{n} players attend fewer than 60% of trainings.", { n: m.lowAtt.length }), source: _t("Attendance"), href: "../attendance/attendance.html", pri: 2 });
    if (m.unassessed.length) tips.push({ text: _t(m.unassessed.length === 1 ? "{n} player has no assessment in the last 60 days." : "{n} players have no assessment in the last 60 days.", { n: m.unassessed.length }), source: _t("Player assessment"), href: "../assessment/assessment.html", pri: 2 });
    if (m.lowPlay.length) tips.push({ text: _t(m.lowPlay.length === 1 ? "{n} player plays less than half the team's average periods." : "{n} players play less than half the team's average periods.", { n: m.lowPlay.length }), source: _t("Playing time"), href: "../stats/stats.html", pri: 2 });
    if (m.trainingsNoAtt) tips.push({ text: _t(m.trainingsNoAtt === 1 ? "{n} past training has no attendance recorded, so attendance figures may be incomplete." : "{n} past trainings have no attendance recorded, so attendance figures may be incomplete.", { n: m.trainingsNoAtt }), source: _t("Data completeness"), href: "../attendance/attendance.html", pri: 3 });
    if (m.sessions && m.mainUndef) tips.push({ text: _t(m.mainUndef === 1 ? "{n} session has no main theme set." : "{n} sessions have no main theme set.", { n: m.mainUndef }), source: _t("Data completeness"), href: "../training/training.html", pri: 3 });
    if (m.trainingsNoPlan) tips.push({ text: _t(m.trainingsNoPlan === 1 ? "{n} session has no exercises, so it doesn't add to the theme percentages." : "{n} sessions have no exercises, so they don't add to the theme percentages.", { n: m.trainingsNoPlan }), source: _t("Data completeness"), href: "../training/training.html", pri: 3 });
    if (m.matchesNoStats) tips.push({ text: _t(m.matchesNoStats === 1 ? "{n} played match has no player stats." : "{n} played matches have no player stats.", { n: m.matchesNoStats }), source: _t("Data completeness"), href: "../match/match.html", pri: 3 });
    if (!objectives.some((o) => o.scope === "team") && objectivesOk) tips.push({ text: _t("This team has no objectives yet: two or three clear ones turn this page into a tracker."), source: _t("Objectives"), pri: 3 });
    tips.sort((a, b) => a.pri - b.pri);
    tips.push({ text: seasonalTip(), source: _t("Season calendar"), pri: 9 });
    return tips;
  }
  function renderTips() {
    const tips = buildTips();
    document.getElementById("tips-list").innerHTML = tips.map((t) => `<div class="tip-row"><span class="tip-text"${t.raw ? " data-i18n-skip" : ""}>${t.href ? `<a href="${t.href}">${escapeHtml(t.text)}</a>` : escapeHtml(t.text)}</span><small class="hint tip-src">${escapeHtml(t.source)}</small></div>`).join("");
  }

  // ============================================================================
  // 14. MONTHLY PLAN
  // Table of targets per month. Saving a month creates its own objective; reset goes back to the
  // season's.
  // ============================================================================

  // ---- Plan por meses: matriz objetivo × mes (lo que vale cada mes + lo conseguido) ----
  let mxEdit = null, mxRows = [];
  const mxKey = (o) => o.kind + "|" + (o.theme || "");
  function mxRowLabel(r) {
    if (r.kind === "theme_time_pct") return `${_t(r.theme)} · ${_t("% minutes")}`;
    if (r.kind === "theme_sessions") return `${_t(r.theme)} · ${_t("Sessions")}`;
    return r.kind === "attendance_pct" ? _t("Training attendance (%)") : _t("Periods per player and match (average)");
  }
  const mxFmt = (kind, v) => (v === null || v === undefined) ? "—" : f1(Number(v)) + ((kind === "theme_time_pct" || kind === "attendance_pct") ? "%" : "");
  function mxActual(kind, theme, m) {
    if (kind === "theme_time_pct") { if (!m.sumFull) return null; return ((m.byTheme[theme] ? m.byTheme[theme].full : 0) / m.sumFull) * 100; }
    if (kind === "theme_sessions") return m.sessions ? (m.byTheme[theme] ? m.byTheme[theme].sessions.size : 0) : null;
    if (kind === "attendance_pct") return m.attPct;
    return m.avgPeriods;
  }
  function renderMatrix() {
    const card = document.getElementById("mx-card"), area = document.getElementById("mx-area");
    const rowsSrc = allObjectives.filter((o) => o.kind !== "custom" && (o.month || o.active !== false));
    if (!objectivesOk || !rowsSrc.length) { card.style.display = "none"; return; }
    card.style.display = "";
    const months = seasonMonths(), canEdit = monthlyOk && canManageTeam();
    // una fila por clase+temática: valor de temporada (el último si hay varios) y los de cada mes
    const rows = {}, order = [];
    rowsSrc.forEach((o) => {
      const k = mxKey(o); if (!rows[k]) { rows[k] = { k, kind: o.kind, theme: o.theme || null, base: null, scope: null, own: {} }; order.push(k); }
      if (o.month) rows[k].own[o.month] = o; else if (o.active !== false) { rows[k].base = o; rows[k].scope = o.scope; }
    });
    mxRows = order.map((k) => rows[k]);
    const metricsBy = {}; const dataMonths = new Set();
    if (ctx) { ctx.trainings.forEach((t) => t.date && dataMonths.add(t.date.slice(0, 7))); ctx.matches.forEach((x) => x.date && dataMonths.add(x.date.slice(0, 7))); }
    months.forEach((ym) => { if (dataMonths.has(ym)) metricsBy[ym] = computeMetrics(ym); });
    const nowYm = todayStr().slice(0, 7);
    document.getElementById("mx-hint").textContent = canEdit
      ? _t("Each row is a season objective; each column is a month. Bold figures are set for that month, grey ones are inherited from the season. Click a cell to set its value; the small figure underneath is what was achieved that month.")
      : (monthlyOk ? _t("Each row is a season objective; each column is a month. Bold figures are set for that month, grey ones are inherited from the season. The small figure underneath is what was achieved that month.") : _t("Monthly objectives need one more database step (step96). Until then you can still look at the figures of a month."));
    const cell = (r, ri, ym) => {
      const ov = r.own[ym], tgt = ov ? (ov.active === false ? null : Number(ov.target)) : (r.base ? Number(r.base.target) : null);
      const mm = metricsBy[ym], act = mm && tgt !== null ? mxActual(r.kind, r.theme, mm) : null;
      const tone = act === null || tgt === null ? "" : toneOf(act, tgt);
      if (mxEdit && mxEdit.ri === ri && mxEdit.m === ym) {
        return `<td class="mx-cell mx-editing"><input type="number" min="0" step="any" id="mx-input" aria-label="${escapeHtml(mxRowLabel(r) + " " + monthLabel(ym, true))}" value="${tgt === null ? "" : escapeHtml(String(tgt))}">
          <div class="mx-btns"><button type="button" class="btn btn-primary obj-btn" data-mx="save">✓</button><button type="button" class="btn btn-secondary obj-btn" data-mx="cancel">✕</button>${ov ? `<button type="button" class="btn btn-secondary obj-btn" data-mx="reset" title="${escapeHtml(_t("Use season value"))}">↺</button>` : ""}</div></td>`;
      }
      return `<td class="mx-cell${ov ? " mx-own" : ""}${canEdit ? " mx-edit" : ""}"${canEdit ? ` tabindex="0" role="button" data-ri="${ri}" data-m="${ym}" title="${escapeHtml(_t("Set for this month"))}"` : ""}><span class="mx-t">${ov && ov.active === false ? "⏸" : mxFmt(r.kind, tgt)}</span>${act !== null ? `<small class="mx-a mx-${tone}">${escapeHtml(mxFmt(r.kind, act))}</small>` : ""}</td>`;
    };
    // total de los objetivos de tiempo de cada mes (deben sumar 100 %)
    const timeRows = mxRows.filter((r) => r.kind === "theme_time_pct");
    const totalRow = timeRows.length ? `<tr class="mx-total"><td>${escapeHtml(_t("Time objectives add up to"))}</td>${months.map((ym) => {
      const tot = timeRows.reduce((a, r) => { const ov = r.own[ym]; const t = ov ? (ov.active === false ? 0 : Number(ov.target)) : (r.base ? Number(r.base.target) : 0); return a + t; }, 0);
      const d = Math.round((100 - tot) * 10) / 10;
      return `<td><span class="obj-pill obj-${Math.abs(d) < 0.05 ? "ok" : d > 0 ? "near" : "missing"}" title="${escapeHtml(Math.abs(d) < 0.05 ? _t("Fully assigned: 100%") : d > 0 ? _t("Left to assign: {n}%", { n: f1(d) }) : _t("Over by {n}%", { n: f1(-d) }))}">${f1(tot)}%</span></td>`; }).join("")}</tr>` : "";
    area.innerHTML = `<div class="table-scroll"><table class="mx-table"><thead><tr><th>${escapeHtml(_t("Objective"))}</th>${months.map((ym) => `<th class="${ym === nowYm ? "mx-now" : ""}" title="${escapeHtml(monthLabel(ym, true))}" data-i18n-skip>${escapeHtml(monthLabel(ym))}</th>`).join("")}</tr></thead><tbody>`
      + mxRows.map((r, ri) => `<tr><td>${escapeHtml(mxRowLabel(r))}${r.scope === "global" ? ` <span class="obj-tag">PlayPivot</span>` : (!r.base ? ` <span class="obj-tag obj-tag-soft">${escapeHtml(_t("Months only"))}</span>` : "")}</td>${months.map((ym) => cell(r, ri, ym)).join("")}</tr>`).join("")
      + totalRow + `</tbody></table></div>`;
    area.querySelectorAll("td.mx-edit").forEach((td) => {
      const go = () => { mxEdit = { ri: Number(td.dataset.ri), m: td.dataset.m }; mxMsg(""); renderMatrix(); const i = document.getElementById("mx-input"); if (i) { i.focus(); i.select(); } };
      td.addEventListener("click", go);
      td.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    const inp = document.getElementById("mx-input");
    if (inp) {
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); mxSave(); } else if (e.key === "Escape") { mxEdit = null; renderMatrix(); } });
      area.querySelectorAll("[data-mx]").forEach((b) => b.addEventListener("click", () => { const a = b.dataset.mx; if (a === "save") mxSave(); else if (a === "reset") mxReset(); else { mxEdit = null; renderMatrix(); } }));
    }
  }
  function mxMsg(text, type) { const el = document.getElementById("mx-msg"); el.textContent = text ? (type === "error" ? "⚠ " : "✓ ") + text : ""; el.className = "msg" + (text ? " " + type : ""); }
  // Guarda el valor de un mes: si ya hay uno propio lo actualiza, si no crea uno (que sustituye al de temporada ese mes).
  async function mxSave() {
    if (!mxEdit || !monthlyOk || !canManageTeam()) return;
    const r = mxRows[mxEdit.ri], ym = mxEdit.m, raw = document.getElementById("mx-input").value, v = Number(raw);
    if (!r) return;
    if (raw === "" || Number.isNaN(v) || v < 0) { mxMsg(_t("Enter a target number (0 or more)."), "error"); return; }
    if ((r.kind === "theme_time_pct" || r.kind === "attendance_pct") && v > 100) { mxMsg(_t("A percentage can't be more than 100."), "error"); return; }
    try {
      const ov = r.own[ym];
      if (ov) {
        const { data, error } = await supabaseClient.from("season_objectives").update({ target: v }).eq("id", ov.id).select();
        if (error) throw error;
        if (!data || !data.length) throw new Error(_t("You don't have permission to change this objective."));
      } else {
        const { error } = await supabaseClient.from("season_objectives").insert({ scope: "team", organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null, kind: r.kind, theme: r.theme, target: v, month: ym });
        if (error) throw error;
      }
      mxEdit = null; await loadObjectives(); renderAll(); mxMsg(_t("Objective saved."), "success");
    } catch (err) { mxMsg(err.message || _t("Couldn't save the objective."), "error"); }
  }
  async function mxReset() {
    if (!mxEdit || !monthlyOk || !canManageTeam()) return;
    const r = mxRows[mxEdit.ri], ov = r && r.own[mxEdit.m]; if (!ov) return;
    try {
      const res = await supabaseClient.from("season_objectives").delete().eq("id", ov.id).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error(_t("You don't have permission to change this objective."));
      mxEdit = null; await loadObjectives(); renderAll(); mxMsg(_t("Objective saved."), "success");
    } catch (err) { mxMsg(err.message || _t("Couldn't update the objective."), "error"); }
  }

  // ============================================================================
  // 15. PERIOD BUTTONS AND FULL REDRAW
  // Season or one month; renderAll() repaints every block.
  // ============================================================================
  function renderPeriodBar() {
    const bar = document.getElementById("period-bar");
    const months = seasonMonths(), withData = new Set();
    if (ctx) { ctx.trainings.forEach((t) => t.date && withData.add(t.date.slice(0, 7))); ctx.matches.forEach((x) => x.date && withData.add(x.date.slice(0, 7))); }
    allObjectives.forEach((o) => o.month && withData.add(o.month));
    bar.innerHTML = [[null, _t("Whole season")], ...months.map((ym) => [ym, monthLabel(ym)])].map(([v, l]) => `<button type="button" class="pill-choice${period === v ? " active" : ""}${v && !withData.has(v) ? " pill-dim" : ""}" data-m="${v || ""}"${v ? ` title="${escapeHtml(monthLabel(v, true))}" data-i18n-skip` : ""}>${escapeHtml(l)}</button>`).join("");
    bar.querySelectorAll(".pill-choice").forEach((b) => b.addEventListener("click", () => { period = b.dataset.m || null; closeForm(); objMsgClear(); renderAll(); }));
  }
  function renderAll() {
    if (period && !seasonMonths().includes(period)) period = null;
    objectives = effectiveObjectives(allObjectives, period);
    metrics = computeMetrics();
    renderPeriodBar(); renderGlance(); renderObjectives(); renderMatrix(); renderMain(); renderThemes(); renderFeedback(); renderTips();
    els.chipMatches.textContent = String(ctx.matches.length);
  }

  // ============================================================================
  // 16. OBJECTIVE FORM
  // Create, change, pause or delete an objective.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Formulario y acciones sobre objetivos
  // ---------------------------------------------------------------------
  const KINDS = () => [["theme_time_pct", _t("Theme: % of training time")], ["theme_sessions", _t("Theme: minimum number of sessions")], ["attendance_pct", _t("Training attendance (%)")], ["min_periods_per_match", _t("Periods per player and match (average)")], ["custom", _t("Free objective (tick it yourself)")]];
  function objMsg(text, type) { const el = document.getElementById("obj-msg"); el.textContent = (type === "error" ? "⚠ " : "✓ ") + text; el.className = "msg " + type; }
  function objMsgClear() { const el = document.getElementById("obj-msg"); el.className = "msg"; el.textContent = ""; }

  function openForm(scope, id, opts) {
    const base = opts && opts.base ? opts.base : null;
    const o = id ? objectives.find((x) => x.id === id) : base;           // al ajustar un objetivo de temporada para un mes, el formulario parte de él
    formState = { scope, id, month: period || null, base, excludeId: id || (base && base.id) || null };
    const form = document.getElementById("obj-form");
    const kind = o ? o.kind : "theme_time_pct";
    form.innerHTML = `<p class="section-label" style="margin-top:0;">${escapeHtml(period ? (o ? _t("Objective for {month}", { month: monthLabel(period, true) }) : _t("New objective for {month}", { month: monthLabel(period, true) })) : (o ? _t("Edit objective") : (scope === "global" ? _t("New global objective") : _t("New team objective"))))}</p>
      <div class="obj-form-grid">
        <label>${escapeHtml(_t("Type"))}<select id="of-kind" ${o ? "disabled" : ""}>${KINDS().map(([v, l]) => `<option value="${v}" ${v === kind ? "selected" : ""}>${escapeHtml(l)}</option>`).join("")}</select></label>
        <label id="of-theme-wrap">${escapeHtml(_t("Theme"))}<select id="of-theme" ${(base || (o && o.month)) ? "disabled" : ""}>${[...THEMES, MATCH_THEME].map((c) => `<option value="${escapeHtml(c)}" ${o && o.theme === c ? "selected" : ""}>${escapeHtml(_t(c))}</option>`).join("")}</select></label>
        <label id="of-target-wrap"><span id="of-target-label"></span><input type="number" id="of-target" min="0" step="any" value="${o && o.target != null ? escapeHtml(o.target) : ""}"></label>
        <label id="of-title-wrap">${escapeHtml(_t("Objective"))}<input type="text" id="of-title" maxlength="200" value="${o && o.title ? escapeHtml(o.title) : ""}"></label>
      </div>
      ${base && base.kind !== "custom" ? `<p class="hint" style="margin:8px 0 0;">${escapeHtml(_t("Season target: {n}", { n: f1(Number(base.target)) + ((base.kind === "theme_time_pct" || base.kind === "attendance_pct") ? "%" : "") }))}</p>` : ""}
      <p class="hint" id="of-calc" style="margin:8px 0 0;"></p>
      <div style="display:flex; gap:8px; margin-top:10px;"><button type="button" class="btn btn-primary" id="of-save">${escapeHtml(_t("Save"))}</button><button type="button" class="btn btn-secondary" id="of-cancel">${escapeHtml(_t("Cancel"))}</button></div>`;
    form.style.display = "block";
    const sync = () => {
      const k = document.getElementById("of-kind").value;
      document.getElementById("of-theme-wrap").style.display = (k === "theme_time_pct" || k === "theme_sessions") ? "" : "none";
      document.getElementById("of-target-wrap").style.display = k === "custom" ? "none" : "";
      document.getElementById("of-title-wrap").style.display = k === "custom" ? "" : "none";
      document.getElementById("of-target-label").textContent = ({ theme_time_pct: _t("Target (% of time)"), theme_sessions: _t("Minimum sessions"), attendance_pct: _t("Target (%)"), min_periods_per_match: _t("Minimum periods per match") })[k] || "";
    };
    const syncCalc = () => {
      const el = document.getElementById("of-calc"), k = document.getElementById("of-kind").value;
      if (k !== "theme_time_pct") { el.textContent = ""; return; }
      const th = document.getElementById("of-theme").value, same = period ? objectives.find((x) => x.kind === "theme_time_pct" && x.theme === th && (x._inherited || x._override)) : null;
      const a = timeSums(formState.excludeId || (same && same.id) || null).total, v = parseFloat(document.getElementById("of-target").value), w = Number.isFinite(v) ? v : 0, left = Math.round((100 - a - w) * 10) / 10;
      el.textContent = left >= 0 ? _t("Already assigned: {a}% · with this one: {b}% · left: {c}%", { a: f1(a), b: f1(a + w), c: f1(left) }) : _t("Already assigned: {a}% · with this one: {b}% · over by {c}%", { a: f1(a), b: f1(a + w), c: f1(-left) });
    };
    document.getElementById("of-kind").addEventListener("change", () => { sync(); syncCalc(); }); sync();
    document.getElementById("of-target").addEventListener("input", syncCalc); document.getElementById("of-theme").addEventListener("change", syncCalc); syncCalc();
    document.getElementById("of-cancel").addEventListener("click", closeForm);
    document.getElementById("of-save").addEventListener("click", saveObjective);
    form.scrollIntoView({ block: "nearest" });
  }
  function closeForm() { formState = null; const f = document.getElementById("obj-form"); f.style.display = "none"; f.innerHTML = ""; }

  async function saveObjective() {
    const btn = document.getElementById("of-save"); if (btn.disabled) return;
    objMsgClear();
    const kind = document.getElementById("of-kind").value;
    const row = { kind, theme: null, target: null, title: null };
    if (kind === "theme_time_pct" || kind === "theme_sessions") row.theme = document.getElementById("of-theme").value;
    if (kind === "custom") { row.title = document.getElementById("of-title").value.trim(); if (!row.title) { objMsg(_t("Write the objective first."), "error"); return; } }
    else {
      const raw = document.getElementById("of-target").value;
      const v = Number(raw);
      if (raw === "" || Number.isNaN(v) || v < 0) { objMsg(_t("Enter a target number (0 or more)."), "error"); return; }
      if ((kind === "theme_time_pct" || kind === "attendance_pct") && v > 100) { objMsg(_t("A percentage can't be more than 100."), "error"); return; }
      row.target = v;
    }
    // En un mes: si ya hay un objetivo propio de ese mes con la misma clase y temática, se actualiza en vez de duplicarlo (hay un índice único).
    let targetId = formState.id;
    if (!targetId && formState.month && kind !== "custom") {
      const ex = allObjectives.find((x) => x.month === formState.month && x.scope === "team" && x.kind === kind && (x.theme || null) === (row.theme || null));
      if (ex) targetId = ex.id;
    }
    btn.disabled = true;
    try {
      if (targetId) {
        const { data, error } = await supabaseClient.from("season_objectives").update({ theme: row.theme, target: row.target, title: row.title }).eq("id", targetId).select();
        if (error) throw error;
        if (!data || !data.length) throw new Error(_t("You don't have permission to change this objective."));
      } else {
        const payload = formState.scope === "global"
          ? { scope: "global", ...row }
          : { scope: "team", organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null, ...row };
        if (formState.month) payload.month = formState.month;
        const { error } = await supabaseClient.from("season_objectives").insert(payload);
        if (error) throw error;
      }
      closeForm(); await loadObjectives(); renderAll(); objMsg(_t("Objective saved."), "success");
    } catch (err) {
      btn.disabled = false; objMsg(err.message || _t("Couldn't save the objective."), "error");
    }
  }

  async function objAction(act, id) {
    objMsgClear();
    const o = objectives.find((x) => x.id === id); if (!o) return;
    if (act === "edit") { openForm(o.scope, id); return; }
    if (act === "override") { openForm("team", null, { base: o }); return; }
    try {
      let res;
      if (act === "delete") res = await supabaseClient.from("season_objectives").delete().eq("id", id).select();
      else if (act === "pause") res = await supabaseClient.from("season_objectives").update({ active: o.active === false }).eq("id", id).select();
      else if (act === "toggle") res = await supabaseClient.from("season_objectives").update({ done: !o.done }).eq("id", id).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error(_t("You don't have permission to change this objective."));
      await loadObjectives(); renderAll();
    } catch (err) { objMsg(err.message || _t("Couldn't update the objective."), "error"); }
  }

  // ============================================================================
  // 17. CHANGING TEAM AND LOG OUT
  // Loads another team; an answer that arrives late from the previous one is ignored.
  // ============================================================================

  // ---------------------------------------------------------------------
  // Selección equipo/temporada
  // ---------------------------------------------------------------------
  async function selectSeasonTeam(season, team, skipRerenderPickers) {
    currentSeason = season; currentTeam = team;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada */ }
    const label = currentTeamCategory ? `${team} (${currentTeamCategory}${currentTeamGender ? " " + currentTeamGender : ""}) — ${season}` : `${team} — ${season}`;
    els.currentSelection.textContent = label;
    els.selectedCard.style.display = "flex";
    els.selectedName.textContent = team;
    els.selectedSub.textContent = `Season ${season}`;
    els.chipCategory.textContent = currentTeamCategory || "—";
    els.chipGender.textContent = currentTeamGender || "—";
    const BALL_ICON_HTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/></svg>`;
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
    calcLen = null; period = null; mxEdit = null; closeForm(); objMsgClear(); mxMsg("");
    const token = ++loadToken;
    await loadSeasonData();
    if (token !== loadToken) return; // llegó tarde: ya se eligió otro equipo
    renderAll();
  }
  let loadToken = 0;

  els.logoutBtn.addEventListener("click", async () => { await supabaseClient.auth.signOut(); window.location.href = "../login/login.html"; });

  // ============================================================================
  // 18. SEASON REPORT
  // Excel and PDF with the same numbers as the screen.
  // ============================================================================

  // =========================================================================
  // Informe de temporada (PDF / Excel) -- en el idioma de la pantalla. Usa
  // exactamente lo que se ve en la página (metrics + objectives), nada nuevo.
  // =========================================================================
  function reportTeamLabel() { return currentTeam + (currentTeamCategory ? " (" + currentTeamCategory + (currentTeamGender ? " " + currentTeamGender : "") + ")" : ""); }
  function reportFileBase() { return [currentTeam, currentTeamCategory, currentTeamGender].filter(Boolean).join(" ") + "_" + currentSeason + (period ? "_" + period : "") + "_" + _t("season report||file name word"); }
  function reportData() {
    const m = metrics, st = STATUS_LABEL();
    const glance = [
      [_t("Training sessions"), String(m.sessions)], [_t("Training minutes"), String(Math.round(m.totalMin))], [_t("Training attendance"), pctTxt(m.attPct)],
      [_t("Matches played"), String(m.matchesPlayed)], [_t("Wins – losses"), m.decided ? `${m.wins}–${m.losses}` : "—"], [_t("Active players"), String(m.players)],
      [_t("Assessed in the last 60 days"), pctTxt(m.assessedPct)], [_t("Periods per player and match"), f1(m.avgPeriods)],
    ];
    const objRows = objectives.filter((o) => o.active !== false).map((o) => {
      const ev = evalObjective(o, m);
      return [o.scope === "global" ? _t("Global") : _t("Team"), describeObjective(o), o.kind === "custom" ? "" : actualTarget(o, ev), st[ev.status], ev.text];
    });
    const tgt = {}; objectives.forEach((o) => { if (o.active !== false && o.kind === "theme_time_pct") tgt[o.theme] = Number(o.target); });
    const tgtS = {}; objectives.forEach((o) => { if (o.active !== false && o.kind === "theme_sessions") tgtS[o.theme] = Number(o.target); });
    const te = themeEntries();
    const themeRows = sortEntries(te.entries, "pct", "desc").map((r) => [r.label, f1(r.pct) + "%", r.tt !== undefined ? f1(r.tt) + "%" : "", _t("{n} of {total}", { n: r.sess, total: m.sessions }), r.ts !== undefined ? f1(r.ts) : ""]);
    const idle = te.idle.map((r) => r.th);
    const mainRowsR = mainRows().map((r) => [r.th ? _t(r.th) : _t("Undefined"), f1(r.pct) + "%", String(r.sess)]);
    const tips = buildTips().map((t) => [t.text, t.source]);
    const undefLine = metrics.noThemeMin ? _t("Undefined") + ": " + undefinedBreakdown().join(" · ") : "";
    return { glance, objRows, themeRows, mainRowsR, undefLine, idle: idle.map((c) => _t(c)), tips };
  }
  const THEME_HEAD = () => [_t("Theme"), _t("% minutes"), _t("Target"), _t("Sessions"), _t("Target sessions")];
  const OBJ_HEAD = () => [_t("Scope"), _t("Objective"), _t("Actual / target"), _t("Status"), _t("Detail")];

  document.getElementById("report-xlsx-btn").addEventListener("click", async () => {
    if (!metrics) return;
    if (!(await pivotLoadLib("xlsx"))) return;
    const d = reportData(); const club = els.orgName.textContent || "PlayPivot";
    const top = [[club], [_t("Season report — {team} — {season}", { team: reportTeamLabel(), season: currentSeason + (period ? " · " + monthLabel(period, true) : "") })], [_t("Generated {date}", { date: pivotToday() })], [includePlanned ? _t("Includes planned sessions") : _t("Worked so far")], []];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([...top, [_t("Indicator"), _t("Value")], ...d.glance]), _t("Summary"));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([OBJ_HEAD(), ...d.objRows]), _t("Objectives"));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[_t("Theme"), _t("% of sessions"), _t("Sessions")], ...d.mainRowsR]), _t("Main theme"));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([THEME_HEAD(), ...d.themeRows, [], [_t("Not worked yet"), d.idle.join(", ")], [d.undefLine]]), _t("Training themes"));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[_t("What to look at"), _t("Source")], ...d.tips]), _t("What to look at"));
    XLSX.writeFile(wb, reportFileBase() + ".xlsx");
  });

  async function loadLogoDataUrlSimple() {
    try {
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png`);
      if (!res.ok) return null;
      const blob = await res.blob();
      const raw = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => resolve(null); r.readAsDataURL(blob); });
      if (!raw) return null;
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { try { const c = document.createElement("canvas"); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; c.getContext("2d").drawImage(img, 0, 0); resolve(window.pivotTrimLogo ? window.pivotTrimLogo(c) : c.toDataURL("image/png")); } catch (e2) { resolve(null); } };
        img.onerror = () => resolve(null); img.src = raw;
      });
    } catch (e) { return null; }
  }

  document.getElementById("report-pdf-btn").addEventListener("click", async () => {
    if (!metrics) return;
    const d = reportData(); const club = els.orgName.textContent || "PlayPivot";
    const logo = await loadLogoDataUrlSimple();
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const navy = PivotPdf.COLORS.navy, ink = PivotPdf.COLORS.ink, muted = PivotPdf.COLORS.muted;
    const W = 595, H = 842, mx = 40, cw = W - mx * 2; let y = 0;
    const subtitleText = _t("Season report — {team} — {season}", { team: reportTeamLabel(), season: currentSeason + (period ? " · " + monthLabel(period, true) : "") });
    // Fuente con alfabeto completo SOLO si algún texto lleva letras que Helvetica no tiene.
    const flat = (rows) => (rows || []).reduce((a, r) => a.concat(Array.isArray(r) ? r : [r]), []);
    await PivotPdf.prepare(doc, [club, subtitleText].concat(flat(d.glance), flat(d.objRows), flat(d.mainRowsR), flat(d.themeRows), d.idle || [], [d.undefLine || ""], flat(d.tips)));
    const top = () => { y = PivotPdf.header(doc, { club, subtitle: subtitleText, logo, pageW: W, marginX: mx }); };
    const need = (h) => { if (y + h > H - 40) { doc.addPage(); top(); } };
    // Párrafo de texto: se mide y se pasa de página ANTES de fijar fuente/color (la cabecera cambia ambos), y luego se pinta.
    const para = (txt, size, color, gap, dy) => {
      doc.setFont("helvetica", "normal"); doc.setFontSize(size);
      const ls = doc.splitTextToSize(txt, cw), lh = size + 1.8;
      need(ls.length * lh + 6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(size); doc.setTextColor(...color);
      doc.text(ls, mx, y + (dy || 0)); y += ls.length * lh + gap;
    };
    const h2 = (txt) => { need(80); doc.setFont("helvetica", "bold"); doc.setFontSize(12.5); doc.setTextColor(...navy); doc.text(txt, mx, y); y += 8; doc.setDrawColor(225, 225, 225); doc.setLineWidth(0.5); doc.line(mx, y, W - mx, y); y += 16; };
    const table = (head, rows, widths) => {
      // Columnas sin ningún valor (p. ej. «Sesiones objetivo» sin objetivos puestos) no se imprimen; los anchos se reparten de nuevo.
      const keep = head.map((h, i) => i).filter((i) => rows.some((r) => String(r[i] ?? "").trim() !== ""));
      if (keep.length && keep.length < head.length) { const tot = keep.reduce((a, i) => a + widths[i], 0); widths = keep.map((i) => widths[i] / tot); head = keep.map((i) => head[i]); rows = rows.map((r) => keep.map((i) => r[i])); }
      const xs = []; let acc = mx; widths.forEach((w) => { xs.push(acc); acc += w * cw; });
      const measure = (cells, bold) => {
        doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(8.8);
        const wrapped = cells.map((c, i) => doc.splitTextToSize(String(c || ""), widths[i] * cw - 8));
        return { wrapped, rh: Math.max(1, ...wrapped.map((w) => w.length)) * 11 + 6 };
      };
      const draw = (m, bold, fill) => {
        doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(8.8);
        if (fill) { doc.setFillColor(248, 248, 248); doc.rect(mx, y - 9, cw, m.rh, "F"); }
        doc.setTextColor(...(bold ? muted : ink));
        m.wrapped.forEach((w, i) => doc.text(w, xs[i] + 2, y));
        y += m.rh;
      };
      const hm = measure(head, true), ms = rows.map((r) => measure(r, false));
      // La cabecera nunca queda sola al final de una página: caben a la vez ella y las primeras filas.
      const firstN = Math.min(rows.length, 3);
      need(hm.rh + ms.slice(0, firstN).reduce((a, m) => a + m.rh, 0));
      draw(hm, true, false);
      rows.forEach((r, i) => {
        // Una fila suelta no se separa de su tabla: la penúltima y la última se mueven juntas.
        const h = i === rows.length - 2 ? ms[i].rh + ms[i + 1].rh : ms[i].rh;
        if (y + h > H - 40) { doc.addPage(); top(); draw(hm, true, false); } // tabla que continúa: se repite la cabecera
        draw(ms[i], false, i % 2 === 1);
      });
      y += 10;
    };
    top();
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted);
    doc.text(includePlanned ? _t("Includes planned sessions") : _t("Worked so far"), mx, y); y += 24;
    h2(_t("Season at a glance"));
    table([_t("Indicator"), _t("Value")], d.glance, [0.7, 0.3]);
    h2(_t("Objectives"));
    if (d.objRows.length) table(OBJ_HEAD(), d.objRows, [0.1, 0.3, 0.17, 0.13, 0.3]); else { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted); doc.text(_t("No objectives set."), mx, y); y += 18; }
    h2(_t("Dominant themes of the sessions"));
    if (d.mainRowsR.length) table([_t("Theme"), _t("% of sessions"), _t("Sessions")], d.mainRowsR, [0.5, 0.25, 0.25]); else { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted); doc.text(_t("No training sessions counted yet."), mx, y); y += 18; }
    if (d.mainRowsR.length) para(_t("A session can have several dominant themes, so these percentages add up to more than 100%. They count sessions, not minutes: the minutes really spent on each theme are in the next table."), 8.3, muted, 4, -4);
    h2(_t("Themes worked in the exercises"));
    if (d.themeRows.length) table(THEME_HEAD(), d.themeRows, [0.28, 0.17, 0.15, 0.2, 0.2]); else { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...muted); doc.text(_t("No training sessions counted yet."), mx, y); y += 18; }
    if (d.themeRows.length) para(_t("How % minutes is calculated: each exercise counts its full time in every theme it works (10 min with 3 themes = 10 min in each) and everything is then scaled to 100%. So it is a share of theme-minutes, not of the {total} training minutes. “About N more minutes” in the objectives means minutes of that theme added on top of that base.", { total: Math.round(metrics.totalMin) }), 8.3, muted, 8);
    if (d.idle.length) para(_t("Not worked yet") + ": " + d.idle.join(", "), 8.8, ink, 10);
    if (d.undefLine) para(d.undefLine, 8.8, ink, 10);
    // Los avisos de «Objetivos» ya están en la tabla de objetivos (misma cifra, mismo déficit): aquí solo lo que no se ha dicho ya.
    const tipsPdf = d.tips.filter((t) => t[1] !== _t("Objectives"));
    if (tipsPdf.length) { h2(_t("What to look at")); table([_t("Suggestion"), _t("Source")], tipsPdf, [0.76, 0.24]); }
    PivotPdf.finish(doc, { pageW: W, pageH: H, marginX: mx, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) });
    doc.save(reportFileBase() + ".pdf");
  });

  // ============================================================================
  // 19. PAGE START
  // Checks the session, loads the club and then the team.
  // ============================================================================

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) await loadTree();
  }
  init();
