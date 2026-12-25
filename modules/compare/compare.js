/*
 * modules/compare/compare.js
 *
 * Compare players: puts several players of one team side by side (assessments, match stats,
 * attendance) and shows the team overview. Read-only, except for the example teams.
 *
 * Contents of this file (search for the title):
 *   1. (Moved to shared/core/page-common.js)
 *   2. Colours of the players
 *   3. Page elements and state
 *   4. Club, team picker and example teams
 *   5. Choosing the players
 *   6. Team overview
 *   7. Development over time
 *   8. Selecting players and sector chart
 *   9. Match stats
 *  10. Training attendance
 *  11. One specific criterion
 *  12. Tabs, log out and page start
 */

  // ============================================================================
  // 2. COLOURS OF THE PLAYERS
  // The connection and the filters are in shared/core/page-common.js; the assessment criteria, in
  // shared/basketball/assessment-criteria.js.
  // ============================================================================

  const PLAYER_COLORS = ["#ec6718", "#1a1a1a", "#0f766e", "#a16207", "#4338ca", "#be185d"];

  // ============================================================================
  // 3. PAGE ELEMENTS AND STATE
  // Shortcuts to the page elements, the team and the players being compared.
  // ============================================================================

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    playerPicker: document.getElementById("player-picker"),
    sectorChart: document.getElementById("sector-chart"),
    sectorLegend: document.getElementById("sector-legend"),
    criterionSelect: document.getElementById("criterion-select"),
    criterionBody: document.getElementById("criterion-body"),
    criterionEmpty: document.getElementById("criterion-empty"),
    matchStatsHead: document.getElementById("match-stats-head"),
    matchStatsBody: document.getElementById("match-stats-body"),
    matchStatsEmpty: document.getElementById("match-stats-empty"),
    attendanceBody: document.getElementById("attendance-body"),
    attendanceEmpty: document.getElementById("attendance-empty"),
  };

  let currentOrgId = null;
  let currentUserId = null;
  let isPlatformController = false;
  let currentSeason = null, currentTeam = null, currentTeamCategory = "", currentTeamGender = "";
  let allPlayers = []; // { id, name, team, season } -- de l'équipe/saison choisie à gauche
  let selectedIds = [];
  let latestAssessments = {}; // player_id -> { date, ratings }

  // ============================================================================
  // 4. CLUB, TEAM PICKER AND EXAMPLE TEAMS
  // Finds the club, draws the season/team list and adds or removes the demo teams.
  // ============================================================================

  async function loadMyOrganization() { // lo hace shared/core/page-common.js; aquí solo se guarda lo que usa esta página
    const me = await pivotLoadMyClub(els.orgName, els.orgLogo);
    currentUserId = me.userId; isPlatformController = me.isPlatformController;
    if (!me.orgId) return null;
    currentOrgId = me.orgId;
    return currentOrgId;
  }

  // -----------------------------------------------------------------------
  // Elegir un equipo tiene sentido para comparar -- por eso ahora hay una
  // columna de equipos a la izquierda, igual que en el resto de módulos.
  // -----------------------------------------------------------------------
  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return; }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(data, teamRows);

    document.getElementById("tree").innerHTML = "";
    const newBtn = document.createElement("button");
    newBtn.className = "tree-new";
    newBtn.textContent = "+ New season/team";
    newBtn.addEventListener("click", async () => {
      const created = await promptNewTeam(supabaseClient, currentOrgId);
      if (!created) return;
      await selectSeasonTeam(created.season, created.team, created.team_category, created.team_gender);
    });
    document.getElementById("tree").appendChild(newBtn);

    if (rows.length === 0) {
      const hint = document.createElement("p");
      hint.className = "hint";
      hint.style.cssText = "margin:8px 0 0; font-size:12.5px; color:var(--muted);";
      hint.textContent = "No teams yet — add a player in Roster, or click \"+ New season/team\" above.";
      document.getElementById("tree").appendChild(hint);
      return;
    }
    // Dani, test funcional ronda 30 (hallazgo CRÍTICO nº1): antes solo se
    // pasaban season/team -- dos equipos con el mismo nombre pero
    // categoría/género distintos (p. ej. "Saint Sulpice" U8 y U10)
    // terminaban compartiendo la misma rama y, más abajo, el mismo
    // roster/estadísticas. Ahora currentTeamCategory/currentTeamGender
    // viajan también, y renderTeamTree (team-tree.js) ya agrupa por los
    // cuatro campos.
    renderTeamTree("tree", rows, currentSeason, currentTeam, currentTeamCategory, currentTeamGender,
      (season, team, category, gender) => selectSeasonTeam(season, team, category, gender));
  }

  // El equipo elegido, para el código común de equipos (shared/navigation/team-page.js)
  const teamState = {
    get: () => ({ season: currentSeason, team: currentTeam, category: currentTeamCategory, gender: currentTeamGender }),
    set: (t) => {
      if ("season" in t) currentSeason = t.season;
      if ("team" in t) currentTeam = t.team;
      currentTeamCategory = t.category; currentTeamGender = t.gender;
    },
  };
  const loadExampleTeam = (key) => pivotLoadExampleTeam({ orgId: currentOrgId, state: teamState, select: selectSeasonTeam, key });

  const removeExampleTeam = (key) => pivotRemoveExampleTeam({ orgId: currentOrgId, state: teamState, key, reload: loadTree });

  renderExampleDataCard("example-data-card", { onLoad: loadExampleTeam, onRemove: removeExampleTeam });

  // ============================================================================
  // 5. CHOOSING THE PLAYERS
  // Loads the players of the team and draws the tick-list.
  // ============================================================================

  async function selectSeasonTeam(season, team, category, gender) {
    currentSeason = season; currentTeam = team;
    currentTeamCategory = category || ""; currentTeamGender = gender || "";
    const label = [team, currentTeamCategory, currentTeamGender].filter(Boolean).join(" — ");
    document.getElementById("current-selection").textContent = `${label} — ${season}`;
    selectedIds = [];
    matchStatsCache = {}; attendanceCache = {};
    await loadTree();
    await loadTeamPlayers();
    await loadTeamOverview();
    await loadMatchFields();
    renderMatchStats(); renderAttendance(); renderDevelopmentTrend(); renderSectorChart(); renderCriterionTable();
  }

  async function loadTeamPlayers() {
    document.getElementById("picker-empty").style.display = currentTeam ? "none" : "block";
    if (!currentTeam) { allPlayers = []; renderPlayerPicker(); return; }
    const { data, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("id, first_name, last_name, team, season")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    if (error) { showMessage(error.message, "error"); console.error("loadTeamPlayers error:", error); return; }
    allPlayers = (data || []).map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`, team: p.team, season: p.season }));
    renderPlayerPicker();
  }

  function renderPlayerPicker() {
    els.playerPicker.innerHTML = "";
    allPlayers.forEach((p) => {
      const chip = document.createElement("div");
      chip.className = "player-chip" + (selectedIds.includes(p.id) ? " selected" : "");
      chip.setAttribute("data-i18n-skip", ""); // nombre/equipo = datos del usuario
      chip.textContent = `${p.name} — ${p.team} (${p.season})`;
      chip.addEventListener("click", () => toggleSelected(p.id));
      els.playerPicker.appendChild(chip);
    });
  }

  // ============================================================================
  // 6. TEAM OVERVIEW
  // Trainings per month, categories worked and general numbers of the team.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Team overview" -- calculé à la volée à partir de Training builder :
  // aucune valeur stockée à part, tout se recalcule à chaque chargement.
  // -----------------------------------------------------------------------
  async function loadTeamOverview() {
    if (!currentTeam) { renderTeamOverviewGrid({ sessionCount: 0, totalMinutes: 0, avgMinutes: 0, attendanceRate: null }); renderSessionsTrendChart([]); renderCategoriesBarChart([]); return; }
    const { data: trainings, error } = await filterByGender(filterByCategory(
      supabaseClient
        .from("trainings").select("id, date, planned_minutes, categories_summary")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam),
      currentTeamCategory
    ), currentTeamGender);
    if (error) { showMessage(error.message, "error"); console.error("loadTeamOverview error:", error); return; }
    const trainingIds = (trainings || []).map((t) => t.id);

    let totalMinutes = 0;
    const { data: exRows, error: exError } = trainingIds.length
      ? await supabaseClient.from("training_exercises").select("training_id, duration_minutes").in("training_id", trainingIds)
      : { data: [] };
    (exRows || []).forEach((r) => { totalMinutes += r.duration_minutes || 0; });

    // Auditoría de seguridad, ronda 28 (2026-09-16): esto leía de
    // "training_attendance", una tabla que dejó de escribirse desde la
    // ronda 18 (15/09) -- Training builder, Match day y Attendance
    // comparten desde entonces una sola tabla, "attendance" (status:
    // present/absent/excused/late, en vez de un booleano present/no).
    // Sin este cambio, esta cifra salía congelada o vacía para cualquier
    // entreno marcado después del 15/09. "late" no cuenta como presente
    // a propósito -- llegó tarde, no estuvo toda la sesión; si prefieres
    // que sí cuente, es una línea de cambiar (r.status === "present" ||
    // r.status === "late"). Coach / OT (presente con otro rol) SÍ cuentan como presente en entrenos.
    let presentCount = 0, totalAttRows = 0;
    const { data: attRows, error: attError } = trainingIds.length
      ? await supabaseClient.from("attendance").select("training_id, status").in("training_id", trainingIds)
      : { data: [] };
    if (exError || attError) showMessage((exError || attError).message, "error");
    (attRows || []).forEach((r) => { totalAttRows++; if (r.status === "present" || r.status === "coach" || r.status === "ot") presentCount++; });
    const attendanceRate = totalAttRows > 0 ? Math.round((presentCount / totalAttRows) * 100) : null;

    renderTeamOverviewGrid({
      sessionCount: (trainings || []).length,
      totalMinutes,
      avgMinutes: (trainings || []).length ? Math.round(totalMinutes / (trainings || []).length) : 0,
      attendanceRate,
    });
    renderSessionsTrendChart(trainings || []);
    renderCategoriesBarChart(trainings || []);
  }

  function renderTeamOverviewGrid({ sessionCount, totalMinutes, avgMinutes, attendanceRate }) {
    const cards = [
      { num: sessionCount, label: "Sessions logged" },
      { num: totalMinutes, label: "Total minutes trained" },
      { num: avgMinutes, label: "Avg minutes / session" },
      { num: attendanceRate !== null ? attendanceRate + "%" : "—", label: "Avg attendance rate" },
    ];
    document.getElementById("team-overview-grid").innerHTML = cards
      .map((c) => `<div class="stat-card"><div class="num">${c.num}</div><div class="label">${c.label}</div></div>`)
      .join("");
  }

  // Barre simple : combien de séances par mois, sur les 6 derniers mois
  // avec des données -- une manière rapide de voir si le rythme
  // d'entraînement est régulier ou irrégulier.
  function renderSessionsTrendChart(trainings) {
    const el = document.getElementById("sessions-trend-chart");
    if (trainings.length === 0) { el.innerHTML = '<p class="hint" style="margin:0;">No sessions logged yet.</p>'; return; }
    const byMonth = {};
    trainings.forEach((t) => {
      if (!t.date) return;
      const key = t.date.slice(0, 7); // "2026-08"
      byMonth[key] = (byMonth[key] || 0) + 1;
    });
    const months = Object.keys(byMonth).sort().slice(-6);
    const max = Math.max(...months.map((m) => byMonth[m]), 1);
    el.innerHTML = months.map((m) => {
      const [y, mo] = m.split("-");
      const label = new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
      const pct = (byMonth[m] / max) * 100;
      return `<div class="bar-row"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div><span class="bar-value">${byMonth[m]}</span></div>`;
    }).join("");
  }

  // Quelles catégories reviennent le plus dans les résumés auto des
  // séances -- utile pour voir si le travail est équilibré ou si un
  // thème (dribble, défense...) prend toute la place sans le vouloir.
  function renderCategoriesBarChart(trainings) {
    const el = document.getElementById("categories-bar-chart");
    const counts = {};
    trainings.forEach((t) => (t.categories_summary || []).forEach((c) => (counts[c] = (counts[c] || 0) + 1)));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (top.length === 0) { el.innerHTML = '<p class="hint" style="margin:0;">Nothing to show yet — add exercises to a session and it fills in on its own.</p>'; return; }
    const max = top[0][1];
    el.innerHTML = top.map(([cat, count]) => {
      const pct = (count / max) * 100;
      return `<div class="bar-row"><span class="bar-label">${escapeHtml(cat)}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div><span class="bar-value">${count}</span></div>`;
    }).join("");
  }

  // ============================================================================
  // 7. DEVELOPMENT OVER TIME
  // One line per player with the average of each assessment.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Development over time" -- pas juste la dernière évaluation : TOUT
  // l'historique de chaque joueur sélectionné, réduit à une moyenne
  // générale par évaluation, pour voir une vraie courbe de progression.
  // -----------------------------------------------------------------------
  const assessmentHistory = {};

  function overallAverage(ratings) {
    let sum = 0, count = 0;
    SECTOR_ORDER.forEach((sectKey) => {
      const groups = (ratings && ratings[sectKey]) || {};
      for (const grpKey in groups) (groups[grpKey] || []).forEach((v) => { if (v !== null && v !== undefined) { sum += v; count++; } });
    });
    return count > 0 ? sum / count : null;
  }

  async function loadAssessmentHistory() {
    for (const id of selectedIds) {
      if (assessmentHistory[id]) continue;
      const { data, error } = await supabaseClient
        .from("player_assessments").select("date, ratings").eq("player_id", id).order("date", { ascending: true });
      assessmentHistory[id] = !error && data ? data.map((a) => ({ date: a.date, avg: overallAverage(a.ratings) })).filter((a) => a.avg !== null) : [];
    }
  }

  function renderDevelopmentTrend() {
    const el = document.getElementById("development-trend-chart");
    const withData = selectedIds.filter((id) => (assessmentHistory[id] || []).length >= 2);
    document.getElementById("development-empty").style.display = withData.length === 0 ? "block" : "none";
    if (withData.length === 0) { el.innerHTML = ""; return; }

    const W = 640, H = 220, padL = 30, padR = 12, padT = 12, padB = 24;
    const allDates = Array.from(new Set(withData.flatMap((id) => assessmentHistory[id].map((a) => a.date)))).sort();
    const x = (date) => padL + (allDates.indexOf(date) / Math.max(1, allDates.length - 1)) * (W - padL - padR);
    const y = (val) => H - padB - ((val - 1) / 4) * (H - padT - padB); // échelle 1 à 5

    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; font-family:inherit;">`;
    // grille : lignes horizontales à 1,2,3,4,5
    for (let v = 1; v <= 5; v++) {
      svg += `<line x1="${padL}" y1="${y(v)}" x2="${W - padR}" y2="${y(v)}" stroke="var(--line)" stroke-width="1" />`;
      svg += `<text x="${padL - 6}" y="${y(v) + 3}" font-size="9" fill="var(--muted)" text-anchor="end">${v}</text>`;
    }
    withData.forEach((id, i) => {
      const color = PLAYER_COLORS[selectedIds.indexOf(id) % PLAYER_COLORS.length];
      const points = assessmentHistory[id];
      const pathD = points.map((p, j) => `${j === 0 ? "M" : "L"} ${x(p.date)} ${y(p.avg)}`).join(" ");
      svg += `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.5" />`;
      points.forEach((p) => { svg += `<circle cx="${x(p.date)}" cy="${y(p.avg)}" r="3.5" fill="${color}" />`; });
    });
    svg += "</svg>";
    el.innerHTML = svg;
  }

  // ============================================================================
  // 8. SELECTING PLAYERS AND SECTOR CHART
  // Every change of selection reloads the data. Bars compare the latest assessment sector by sector.
  // ============================================================================
  async function toggleSelected(id) {
    if (selectedIds.includes(id)) selectedIds = selectedIds.filter((x) => x !== id);
    else selectedIds.push(id);
    renderPlayerPicker();
    await loadLatestAssessments();
    renderSectorChart();
    renderCriterionTable();
    await loadAssessmentHistory();
    renderDevelopmentTrend();
    await loadMatchStats();
    await loadAttendance();
    renderMatchStats();
    renderAttendance();
  }

  // -----------------------------------------------------------------------
  // Dernière évaluation de chaque joueur sélectionné -- c'est ce qu'on
  // compare (pas tout l'historique, pour rester simple et lisible).
  // -----------------------------------------------------------------------
  async function loadLatestAssessments() {
    for (const id of selectedIds) {
      if (latestAssessments[id]) continue;
      const { data, error } = await supabaseClient
        .from("player_assessments").select("date, ratings").eq("player_id", id)
        .order("date", { ascending: false }).limit(1);
      if (!error && data && data.length > 0) latestAssessments[id] = data[0];
      else latestAssessments[id] = null;
    }
  }

  function renderSectorChart() {
    els.sectorChart.innerHTML = "";
    els.sectorLegend.innerHTML = "";
    if (selectedIds.length === 0) return;

    SECTOR_ORDER.forEach((sectKey) => {
      const group = document.createElement("div");
      group.className = "sector-group";
      const barsRow = document.createElement("div");
      barsRow.className = "bars-row";
      selectedIds.forEach((id, i) => {
        const assessment = latestAssessments[id];
        const avg = assessment ? sectorAverage(assessment.ratings, sectKey) : null;
        const bar = document.createElement("div");
        bar.className = "bar";
        bar.style.height = `${((avg || 0) / 5) * 100}px`;
        bar.style.background = PLAYER_COLORS[i % PLAYER_COLORS.length];
        const val = document.createElement("div");
        val.className = "val";
        val.textContent = avg !== null && avg !== undefined ? avg.toFixed(1) : "—";
        bar.appendChild(val);
        barsRow.appendChild(bar);
      });
      const label = document.createElement("div");
      label.className = "sector-label";
      label.textContent = CRITERIA[sectKey].label;
      group.appendChild(barsRow);
      group.appendChild(label);
      els.sectorChart.appendChild(group);
    });

    selectedIds.forEach((id, i) => {
      const p = allPlayers.find((pp) => pp.id === id);
      const item = document.createElement("div");
      item.className = "legend-item";
      item.innerHTML = `<span class="swatch" style="background:${PLAYER_COLORS[i % PLAYER_COLORS.length]}"></span> ${escapeHtml(p ? p.name : "?")}`;
      els.sectorLegend.appendChild(item);
    });
  }

  // ============================================================================
  // 9. MATCH STATS
  // Averages and totals per player, only for stats the club really records.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Moyennes de match (points/rebonds/passes par match, plus les
  // colonnes personnalisées de ce club) et taux de présence aux
  // entraînements -- même logique de cache que les évaluations : une
  // fois calculé pour un joueur, on ne le recalcule pas à chaque fois
  // qu'on ajoute/enlève quelqu'un d'autre. Changer la saison vide le
  // cache, puisque le résultat dépend de ce filtre.
  // -----------------------------------------------------------------------
  let matchStatsCache = {};
  let attendanceCache = {};
  let matchFields = [];

  async function loadMatchFields() {
    const { data } = await supabaseClient.from("match_stat_fields").select("*").eq("organization_id", currentOrgId).eq("enabled", true).order("position");
    matchFields = data || [];
    renderMatchStatsHead(null);
  }

  // Cabecera: solo las estadísticas que de verdad se midieron para alguno de los
  // jugadores elegidos (keys = Set de "ppg","rpg","apg","fpg","custom:<key>"; null = todas).
  function renderMatchStatsHead(keys) {
    const show = (k) => !keys || keys.has(k);
    els.matchStatsHead.innerHTML = `<th>Player</th><th>Games</th>${show("ppg") ? "<th>PPG</th>" : ""}${show("rpg") ? "<th>RPG</th>" : ""}${show("apg") ? "<th>APG</th>" : ""}${show("fpg") ? "<th>Fouls/g</th>" : ""}${matchFields.filter((f) => show("custom:" + f.key)).map((f) => `<th>${escapeHtml(f.label)}${escapeHtml(_t("/g||per game suffix"))}</th>`).join("")}`;
  }

  async function loadMatchStats() {
    for (const id of selectedIds) {
      if (matchStatsCache[id]) continue;
      const { data, error } = await filterByGender(filterByCategory(
        supabaseClient.from("match_player_stats")
          .select("match_id, started, minutes, periods_played, periods_sub, made_1, made_2, made_3, points, rebounds, assists, fouls, custom_stats, matches!inner(season, team, team_category, team_gender)")
          .eq("player_id", id).eq("matches.season", currentSeason).eq("matches.team", currentTeam),
        currentTeamCategory, "matches.team_category"
      ), currentTeamGender, "matches.team_gender");
      if (error) { matchStatsCache[id] = null; continue; }
      const all = data || [];
      // Solo partidos jugados de verdad (no solo convocado), y solo las
      // estadísticas que se midieron en cada partido (stat-measured.js): un 0
      // puesto por defecto en un partido donde no se anotaron rebotes no cuenta.
      const rows = all.filter((r) => r.started || r.minutes != null || r.periods_played != null || r.periods_sub != null
        || ["points", "rebounds", "assists", "fouls", "made_1", "made_2", "made_3"].some((f) => Number(r[f] || 0) !== 0)
        || (r.custom_stats && Object.keys(r.custom_stats).some((k) => Number(r.custom_stats[k] || 0) !== 0)));
      // Paquete F (alinear con Estadísticas): Presente/Tarde en un partido del equipo = partido jugado (0 real si no hay fila).
      let attIds = [];
      try {
        const { data: am } = await supabaseClient.from("attendance").select("match_id, status").eq("player_id", id).in("status", ["present", "late"]);
        const cand = (am || []).map((a) => a.match_id).filter(Boolean);
        if (cand.length) {
          const { data: tm } = await filterByGender(filterByCategory(
            supabaseClient.from("matches").select("id").eq("season", currentSeason).eq("team", currentTeam).in("id", cand),
            currentTeamCategory
          ), currentTeamGender);
          attIds = (tm || []).map((m) => m.id);
        }
      } catch (e) { attIds = []; }
      if (rows.length === 0 && attIds.length === 0) { matchStatsCache[id] = { games: 0 }; continue; }
      let allRows = [];
      const playedIds = new Set(rows.map((r) => r.match_id).concat(attIds));
      const rowByMatch = {};
      all.forEach((r) => { rowByMatch[r.match_id] = r; });
      const mids = [...playedIds];
      for (let i = 0; i < mids.length; i += 25) {
        const { data: chunk } = await supabaseClient.from("match_player_stats").select("match_id, points, rebounds, assists, fouls, made_1, made_2, made_3, custom_stats").in("match_id", mids.slice(i, i + 25));
        allRows = allRows.concat(chunk || []);
      }
      const measured = PPMeasured.measuredByMatch(allRows);
      const avgOf = (field) => {
        let sum = 0, n = 0;
        playedIds.forEach((mid) => {
          if (!(measured[mid] && measured[mid][field])) return;
          const r = rowByMatch[mid]; const v = r ? PPMeasured.value(measured, r, field) : null;
          sum += v === null ? 0 : v; n++;
        });
        return n ? sum / n : null;
      };
      const custom = {};
      matchFields.forEach((f) => { custom[f.key] = avgOf("custom:" + f.key); });
      matchStatsCache[id] = {
        games: playedIds.size,
        ppg: avgOf("points"),
        rpg: avgOf("rebounds"),
        apg: avgOf("assists"),
        fpg: avgOf("fouls"),
        custom,
      };
    }
  }

  function renderMatchStats() {
    els.matchStatsBody.innerHTML = "";
    if (selectedIds.length === 0) { els.matchStatsEmpty.style.display = "block"; renderMatchStatsHead(null); return; }
    els.matchStatsEmpty.style.display = "none";
    // qué columnas tienen algún dato medido entre los jugadores elegidos
    const keys = new Set();
    selectedIds.forEach((id) => {
      const s = matchStatsCache[id];
      if (!s || !s.games) return;
      ["ppg", "rpg", "apg", "fpg"].forEach((k) => { if (s[k] != null) keys.add(k); });
      matchFields.forEach((f) => { if (s.custom[f.key] != null) keys.add("custom:" + f.key); });
    });
    renderMatchStatsHead(keys);
    const cell = (v) => `<td>${v == null ? "—" : v.toFixed(1)}</td>`;
    selectedIds.forEach((id) => {
      const p = allPlayers.find((pp) => pp.id === id);
      const s = matchStatsCache[id];
      const tr = document.createElement("tr");
      if (!s || s.games === 0) {
        const teamLabel = [currentTeam, currentTeamCategory, currentTeamGender ? _t(currentTeamGender) : ""].filter(Boolean).join(" ");
        tr.innerHTML = `<td>${pivotPlayerName(p && p.id, p ? p.name : "?")}</td><td colspan="${1 + keys.size}">${escapeHtml(_t("No matches recorded for {team} ({season})", { team: teamLabel, season: currentSeason || "" }))}</td>`;
      } else {
        const customCells = matchFields.filter((f) => keys.has("custom:" + f.key)).map((f) => cell(s.custom[f.key])).join("");
        tr.innerHTML = `<td>${pivotPlayerName(p && p.id, p ? p.name : "?")}</td><td>${s.games}</td>${keys.has("ppg") ? cell(s.ppg) : ""}${keys.has("rpg") ? cell(s.rpg) : ""}${keys.has("apg") ? cell(s.apg) : ""}${keys.has("fpg") ? cell(s.fpg) : ""}${customCells}`;
      }
      els.matchStatsBody.appendChild(tr);
    });
  }

  // ============================================================================
  // 10. TRAINING ATTENDANCE
  // How often each selected player came.
  // ============================================================================

  async function loadAttendance() {
    // Auditoría de seguridad, ronda 28 (2026-09-16): mismo arreglo que
    // loadTeamOverview() más arriba -- "training_attendance" ya no se
    // escribe desde la ronda 18, ahora es "attendance" (status, no un
    // booleano). El "!inner" en trainings sigue haciendo su trabajo de
    // siempre: como solo las filas de un entreno tienen training_id
    // relleno (las de partido/evento lo llevan a null), ese join interno
    // ya descarta solo él las filas que no son de Training builder, sin
    // necesidad de un filtro aparte.
    for (const id of selectedIds) {
      if (attendanceCache[id]) continue;
      const { data, error } = await filterByGender(filterByCategory(
        supabaseClient.from("attendance")
          .select("status, trainings!inner(season, team, team_category, team_gender)")
          .eq("player_id", id).eq("trainings.season", currentSeason).eq("trainings.team", currentTeam),
        currentTeamCategory, "trainings.team_category"
      ), currentTeamGender, "trainings.team_gender");
      if (error) { attendanceCache[id] = null; continue; }
      const rows = data || [];
      const present = rows.filter((r) => r.status === "present" || r.status === "coach" || r.status === "ot").length;
      attendanceCache[id] = { sessions: rows.length, present };
    }
  }

  function renderAttendance() {
    els.attendanceBody.innerHTML = "";
    if (selectedIds.length === 0) { els.attendanceEmpty.style.display = "block"; return; }
    els.attendanceEmpty.style.display = "none";
    selectedIds.forEach((id) => {
      const p = allPlayers.find((pp) => pp.id === id);
      const a = attendanceCache[id];
      const tr = document.createElement("tr");
      if (!a || a.sessions === 0) {
        tr.innerHTML = `<td>${pivotPlayerName(p && p.id, p ? p.name : "?")}</td><td colspan="3">No training sessions recorded yet</td>`;
      } else {
        const rate = ((a.present / a.sessions) * 100).toFixed(0);
        tr.innerHTML = `<td>${pivotPlayerName(p && p.id, p ? p.name : "?")}</td><td>${a.sessions}</td><td>${a.present}</td><td>${rate}%</td>`;
      }
      els.attendanceBody.appendChild(tr);
    });
  }

  // ============================================================================
  // 11. ONE SPECIFIC CRITERION
  // Compares the selected players on a single criterion.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Sélecteur de critère précis (même liste que assessment.html)
  // -----------------------------------------------------------------------
  function buildCriterionSelect() {
    els.criterionSelect.innerHTML = "";
    SECTOR_ORDER.forEach((sectKey) => {
      const sect = CRITERIA[sectKey];
      Object.keys(sect.groups).forEach((grpKey) => {
        sect.groups[grpKey].items.forEach(({ text }, i) => {
          const opt = document.createElement("option");
          opt.value = `${sectKey}|${grpKey}|${i}`;
          opt.textContent = `${_t(sect.label)} — ${_t(text)}`;
          els.criterionSelect.appendChild(opt);
        });
      });
    });
  }

  function renderCriterionTable() {
    els.criterionBody.innerHTML = "";
    if (selectedIds.length === 0) { els.criterionEmpty.style.display = "block"; return; }
    els.criterionEmpty.style.display = "none";
    const [sectKey, grpKey, idx] = els.criterionSelect.value.split("|");
    selectedIds.forEach((id) => {
      const p = allPlayers.find((pp) => pp.id === id);
      const assessment = latestAssessments[id];
      const val = assessment && assessment.ratings[sectKey] && assessment.ratings[sectKey][grpKey]
        ? assessment.ratings[sectKey][grpKey][idx] : null;
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${pivotPlayerName(p && p.id, p ? p.name : "?")}</td><td>${val !== null && val !== undefined ? val : "—"}</td><td>${assessment ? formatDateDisplay(assessment.date) : "—"}</td>`;
      els.criterionBody.appendChild(tr);
    });
  }
  els.criterionSelect.addEventListener("change", renderCriterionTable);

  // ============================================================================
  // 12. TABS, LOG OUT AND PAGE START
  // Switches tabs and starts the page.
  // ============================================================================

  document.getElementById("stats-tab-bar").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll("[data-tab-panel]").forEach((panel) => {
      panel.style.display = panel.dataset.tabPanel === btn.dataset.tab ? "block" : "none";
    });
  });

els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    buildCriterionSelect();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) {
      await loadTree();
      document.getElementById("picker-empty").style.display = "block";
    }
  }
  init();
