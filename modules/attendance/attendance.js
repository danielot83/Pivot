/*
 * modules/attendance/attendance.js
 *
 * Attendance: a table of players against dates. Every training, match and event of the team is a
 * column; a click changes the status. Includes a phone-friendly way to take attendance, filters, Excel
 * import and Excel/PDF export.
 *
 * Contents of this file (search for the title):
 *   1. Connection, helpers and state
 *   2. Club, team picker and team card
 *   3. Edit, change or delete a team
 *   4. Loading the table
 *   5. Attendance table
 *   6. "Take attendance" window
 *   7. Marking one cell
 *   8. Columns, views and compact mode
 *   9. Moving along the table
 *  10. Add a player
 *  11. Import players from Excel
 *  12. Export to Excel and PDF
 *  13. Add a match, training or event
 *  14. Page start
 */

  // ============================================================================
  // 1. CONNECTION, HELPERS AND STATE
  // Database connection, team filters for queries, and the selected club and team.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function showMessage(text, type) {
    const el = document.getElementById("msg");
    el.textContent = (type === "error" ? "⚠ " : "✓ ") + text;
    el.className = "msg " + type;
  }
  function filterByCategory(query, category) {
    return category ? query.eq("team_category", category) : query.is("team_category", null);
  }
  function filterByGender(query, gender) {
    return gender ? query.eq("team_gender", gender) : query.is("team_gender", null);
  }

  let currentOrgId = null;
  let currentUserId = null;
  let canValidateAssociations = false;
  let isPlatformController = false;
  let filterSeason = null, filterTeam = null, filterTeamCategory = "", filterTeamGender = "";
  let logoRequestToken = 0; // se incrementa cada vez que se pide un logo -- para descartar respuestas viejas que llegan tarde
  let lastTreeRows = [];

  // A petición de Dani: dos equipos del mismo club pueden llamarse igual
  // (p.ej. "DEL basket Saint Sulpice" en U8 y en U10) -- los nombres de los
  // ficheros exportados (PDF/Excel) usaban solo el nombre del equipo y
  // pisaban un fichero con el otro. Esta función arma un nombre que incluye
  // también categoría y género cuando existen.
  function teamFileLabel() {
    return [filterTeam, filterTeamCategory, filterTeamGender].filter(Boolean).join(" ");
  }

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
  };

  // ============================================================================
  // 2. CLUB, TEAM PICKER AND TEAM CARD
  // Finds the club, draws the season/team bar and fills the card of the selected team.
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
    if ((error || !data || data.length === 0) && !isPlatformController) {
      showMessage("You're not an active member of any club yet.", "error");
      return null;
    }
    const chosen = await pivotResolveActiveOrg(data, { isPlatformController, supabaseClient });
    if (!chosen) { showMessage("You're not an active member of any club yet.", "error"); await pivotRenderOrgSwitcher("org-switcher", data, null, { isPlatformController, supabaseClient }); return null; }
    await pivotRenderOrgSwitcher("org-switcher", data, chosen.organization_id, { isPlatformController, supabaseClient });
    currentOrgId = chosen.organization_id;
    if (!isPlatformController) pivotUpdateSidebarUser(null, chosen.role === "admin" ? "Club admin" : "Coach");
    els.orgName.textContent = (chosen.organizations && chosen.organizations.name) || "";
    els.orgLogo.onload = () => { els.orgLogo.style.display = "inline-block"; };
    els.orgLogo.onerror = () => { els.orgLogo.style.display = "none"; };
    els.orgLogo.src = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png?t=${Date.now()}`;
    return currentOrgId;
  }

  async function loadTree() {
    const { data: playerRows, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) { showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error"); console.error("loadTree error:", error); return; }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(playerRows, teamRows);
    lastTreeRows = rows;

    // Mismo "recordar el último equipo" que Roster, y con la MISMA
    // llave de localStorage -- así que si elegiste un equipo en Roster,
    // Attendance ya lo tiene listo al entrar, y viceversa.
    if (!filterSeason && !filterTeam && rows.length > 0) {
      let restored = null;
      try {
        const saved = JSON.parse(localStorage.getItem(`pivot-roster-last-${currentOrgId}`) || "null");
        if (saved && rows.some((r) => r.season === saved.season && r.team === saved.team && (r.team_category || "") === (saved.category || "") && (r.team_gender || "") === (saved.gender || ""))) restored = { season: saved.season, team: saved.team, team_category: saved.category || "", team_gender: saved.gender || "" };
      } catch (e) { /* stockage illisible -- pas grave */ }
      const fallback = restored || (await pivotPinnedTeamRow(supabaseClient, currentOrgId, rows)) || [...rows].sort((a, b) => a.team.localeCompare(b.team) || b.season.localeCompare(a.season) || (a.team_category || "").localeCompare(b.team_category || ""))[0];
      filterSeason = fallback.season;
      filterTeam = fallback.team;
      filterTeamCategory = fallback.team_category || "";
      filterTeamGender = fallback.team_gender || "";
    }

    document.getElementById("new-team-btn").onclick = async () => {
      const created = await promptNewTeam(supabaseClient, currentOrgId, els.orgName.textContent);
      if (!created) return;
      filterTeamCategory = created.team_category || "";
      filterTeamGender = created.team_gender || "";
      selectSeasonTeam(created.season, created.team);
    };

    renderTeamGenderCategoryDropdown("team-gender-category-select", rows, { team: filterTeam, team_category: filterTeamCategory, team_gender: filterTeamGender }, (team, category, gender) => {
      filterTeam = team; filterTeamCategory = category || ""; filterTeamGender = gender || "";
      const seasonsForThis = [...new Set(rows.filter((r) => r.team === team && (r.team_category || "") === (category || "") && (r.team_gender || "") === (gender || "")).map((r) => r.season))].sort().reverse();
      selectSeasonTeam(seasonsForThis.includes(filterSeason) ? filterSeason : seasonsForThis[0], team);
    });

    const seasonsForCurrent = filterTeam
      ? [...new Set(rows.filter((r) => r.team === filterTeam && (r.team_category || "") === (filterTeamCategory || "") && (r.team_gender || "") === (filterTeamGender || "")).map((r) => r.season))].sort().reverse()
      : [];
    renderSeasonPicker("season-picker", seasonsForCurrent, filterSeason, (season) => selectSeasonTeam(season, filterTeam), filterTeam ? async () => {
      const created = await promptNewTeam(supabaseClient, currentOrgId, filterTeam);
      if (!created) return;
      filterTeamCategory = created.team_category || "";
      filterTeamGender = created.team_gender || "";
      selectSeasonTeam(created.season, created.team);
    } : null);

    updateSelectedSummaryCard();
  }

  function updateSelectedSummaryCard() {
    const card = document.getElementById("tsc-selected-card");
    const chips = document.getElementById("tsc-chips");
    const wrap = document.getElementById("tsc-step3-wrap");
    if (!filterTeam) { wrap.style.display = "none"; card.style.display = "none"; chips.style.display = "none"; return; }
    wrap.style.display = "block"; card.style.display = "flex"; chips.style.display = "flex";
    document.getElementById("tsc-selected-name").textContent = filterTeam;
    document.getElementById("tsc-selected-sub").textContent = `Season ${filterSeason}`;
    document.getElementById("tsc-chip-category").textContent = filterTeamCategory || "—";
    document.getElementById("tsc-chip-gender").textContent = filterTeamGender || "—";

    const iconEl = document.getElementById("tsc-selected-icon");
    iconEl.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" stroke="var(--accent)" fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6c2 2 3 4 3 6.4s-1 4.4-3 6.4M18.4 5.6c-2 2-3 4-3 6.4s1 4.4 3 6.4"/></svg>`;
    // Ficha de "esta llamada es la más reciente" -- si cambiás de
    // equipo rápido, una respuesta vieja que llega tarde ya no puede
    // pisar lo que se ve ahora.
    logoRequestToken++;
    const myLogoToken = logoRequestToken;
    const teamLogoUrl = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/teams/${encodeURIComponent(filterTeam)}.png?t=${Date.now()}`;
    const teamImg = new Image();
    teamImg.onload = () => { if (myLogoToken === logoRequestToken) iconEl.innerHTML = `<img src="${teamLogoUrl}" alt="" />`; };
    teamImg.src = teamLogoUrl;
  }

  // ============================================================================
  // 3. EDIT, CHANGE OR DELETE A TEAM
  // Opens the shared edit dialog, switches team, or deletes it after a confirmation.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Un solo botón "✎ Edit" -- nombre, categoría, género y logo, todo en
  // el mismo cuadro (igual que Roster).
  // -----------------------------------------------------------------------
  function openEditTeamDialog() { // el diálogo y el guardado, comunes a todos los módulos: shared/navigation/edit-team.js
    pivotOpenEditTeamDialog({
      client: supabaseClient, orgId: currentOrgId, team: { season: filterSeason, team: filterTeam, category: filterTeamCategory, gender: filterTeamGender },
      onSaved: async (t) => {
        filterTeam = t.team; filterTeamCategory = t.category; filterTeamGender = t.gender;
        await loadTree(); await loadAttendanceGrid();
        showMessage("Team updated.", "success");
      },
    });
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeam(filterSeason, filterTeam, filterTeamCategory));

  function selectSeasonTeam(season, team) {
    filterSeason = season; filterTeam = team;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: filterTeamCategory || "", gender: filterTeamGender || "" })); } catch (e) { /* pas grave */ }
    loadTree();
    loadAttendanceGrid();
  }

  async function deleteTeam(season, team, category) {
    const gender = filterTeamGender;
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

    if (season === filterSeason && team === filterTeam && (category || "") === (filterTeamCategory || "")) { filterSeason = null; filterTeam = null; filterTeamCategory = ""; filterTeamGender = ""; }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
    await loadAttendanceGrid();
  }

  // ============================================================================
  // 4. LOADING THE TABLE
  // Builds the columns from the team's matches, trainings and events. Nothing has to be copied by
  // hand: a new match appears by itself.
  // ============================================================================



  // -----------------------------------------------------------------------
  // La grilla: filas = jugadores del equipo elegido, columnas = fechas de
  // partidos + entrenos + eventos de ESE equipo (calculadas al vuelo,
  // igual que hace el Calendario -- no hay que "crear" nada aparte).
  // -----------------------------------------------------------------------
  async function loadAttendanceGrid() {
    const taOpen = document.getElementById("ta-overlay"); if (taOpen) taOpen.remove(); // "Pasar lista" abierto: sus datos quedan viejos
    document.getElementById("attendance-empty").style.display = filterTeam ? "none" : "block";
    document.getElementById("attendance-wrap").style.display = filterTeam ? "block" : "none";
    if (!filterTeam) return;

    const [{ data: players }, { data: matches }, { data: trainings }, { data: events }] = await Promise.all([
      filterByGender(filterByCategory(supabaseClient.from("players").select("id, first_name, last_name").eq("organization_id", currentOrgId).eq("season", filterSeason).eq("team", filterTeam).eq("active", true), filterTeamCategory), filterTeamGender).order("last_name"),
      filterByGender(filterByCategory(supabaseClient.from("matches").select("id, date, opponent").eq("organization_id", currentOrgId).eq("season", filterSeason).eq("team", filterTeam), filterTeamCategory), filterTeamGender),
      filterByGender(filterByCategory(supabaseClient.from("trainings").select("id, date, title").eq("organization_id", currentOrgId).eq("season", filterSeason).eq("team", filterTeam), filterTeamCategory), filterTeamGender),
      filterByGender(filterByCategory(supabaseClient.from("events").select("id, date, title").eq("organization_id", currentOrgId).eq("season", filterSeason).eq("team", filterTeam), filterTeamCategory), filterTeamGender),
    ]);

    // Siempre se traen los 3 tipos (aunque el filtro esté en "solo
    // entrenos"), así cambiar de filtro es instantáneo y los contadores
    // de los botones son siempre correctos.
    const allCols = [
      ...(matches || []).map((m) => ({ type: "match", id: m.id, date: m.date, label: m.opponent ? _t("vs {team}", { team: m.opponent }) : _t("Match"), icon: "🏀" })),
      ...(trainings || []).map((t) => ({ type: "training", id: t.id, date: t.date, label: t.title || _t("Training"), icon: "⏱" })),
      ...(events || []).map((e) => ({ type: "event", id: e.id, date: e.date, label: e.title || _t("Event"), icon: "📌" })),
    ].sort((a, b) => String(a.date).localeCompare(String(b.date)) || (TYPE_ORDER[a.type] - TYPE_ORDER[b.type]));

    // Dani 2026-10-27: con muchas fechas y jugadores, la consulta de
    // asistencia se podía quedar corta (Supabase devuelve como mucho 1000
    // filas por consulta y una lista larga de ids en la URL puede fallar
    // sin avisar) y las celdas salían vacías. Se pide por trozos y paginado.
    const idsOf = (t) => allCols.filter((c) => c.type === t).map((c) => c.id);
    const [mRows, tRows, eRows] = await Promise.all([
      fetchAttendanceChunked("match_id", idsOf("match")),
      fetchAttendanceChunked("training_id", idsOf("training")),
      fetchAttendanceChunked("event_id", idsOf("event")),
    ]);
    const attendanceByKey = {};
    [...mRows, ...tRows, ...eRows].forEach((a) => {
      const key = `${a.match_id || a.training_id || a.event_id}|${a.player_id}`;
      attendanceByKey[key] = a;
    });

    lastGridData = { players: players || [], allCols, cols: [], attendanceByKey };
    applyColumnFilter();
  }
  const TYPE_ORDER = { match: 0, training: 1, event: 2 };

  async function fetchAttendanceChunked(column, ids) {
    const out = [];
    const CHUNK = 40, PAGE = 1000;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      let from = 0;
      for (;;) {
        const { data, error } = await supabaseClient.from("attendance").select("*").in(column, slice).order("id").range(from, from + PAGE - 1);
        if (error) { showMessage("Couldn't load part of the attendance: " + (error.message || "try again."), "error"); break; }
        out.push(...(data || []));
        if (!data || data.length < PAGE) break;
        from += PAGE;
      }
    }
    return out;
  }

  // Aplica el filtro de tipos (Todo / Partidos / Entrenos / Eventos) sobre
  // lo ya cargado -- sin volver a pedir nada a la base de datos.
  function applyColumnFilter() {
    if (!lastGridData) return;
    const { players, allCols, attendanceByKey } = lastGridData;
    const cols = allCols.filter((c) => visibleEventTypes[c.type]);
    lastGridData.cols = cols;
    renderViewBar();
    renderAttendanceTable(players, cols, attendanceByKey);
    updateScrollButtons();
  }
  let lastGridData = null;

  // ============================================================================
  // 5. ATTENDANCE TABLE
  // Meaning, label and colour of each status (present, late, excused, absent...) and drawing of the
  // table.
  // ============================================================================

  const STATUS_CYCLE = [null, "present", "absent", "excused", "late", "coach", "ot"];
  // Letras de las celdas según el idioma (EN P/A/E/L · FR P/A/E/R · ES P/A/J/T)
  const STATUS_LABEL = { present: _t("P||status letter: present"), absent: _t("A||status letter: absent"), excused: _t("E||status letter: excused"), late: _t("L||status letter: late"), coach: _t("C||status letter: coach"), ot: _t("OT||status letter: table official") };
  const STATUS_CLASS = { present: "att-status-present", absent: "att-status-absent", excused: "att-status-excused", late: "att-status-late", coach: "att-status-coach", ot: "att-status-ot" };
  const TYPE_CLASS = { match: "att-type-match", training: "att-type-training", event: "att-type-event" };

  function renderAttendanceTable(players, cols, attendanceByKey) {
    const table = document.getElementById("attendance-table");
    if (players.length === 0) {
      table.innerHTML = `<tr><td style="padding:20px; color:var(--muted);">No active players for this team yet — add them above, or in Roster.</td></tr>`;
      return;
    }

    let thead = `<thead><tr><th class="att-player-col">Player</th>`;
    cols.forEach((c) => {
      const d = new Date(c.date + "T00:00:00");
      const dateLabel = d.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
      thead += `<th class="att-date-head ${TYPE_CLASS[c.type]}" title="${escapeHtml(c.label)} — ${c.date}">
        <span class="att-type-icon">${c.icon}</span>
        <span class="att-date-label">${dateLabel}</span>
        <span class="att-sub-label">${escapeHtml(c.label)}</span>
      </th>`;
    });
    thead += `</tr></thead>`;

    let tbody = "<tbody>";
    players.forEach((p) => {
      tbody += `<tr><td class="att-player-col">${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}</td>`;
      cols.forEach((c) => {
        const key = `${c.id}|${p.id}`;
        const record = attendanceByKey[key];
        const status = record ? record.status : null;
        tbody += `<td class="att-cell">
          <button type="button" class="att-status-btn ${status ? STATUS_CLASS[status] : ""}" data-event-type="${c.type}" data-event-id="${c.id}" data-player-id="${p.id}" data-record-id="${record ? record.id : ""}" data-status="${status || ""}">${status ? STATUS_LABEL[status] : "—"}</button>
        </td>`;
      });
      tbody += `</tr>`;
    });
    tbody += "</tbody>";

    table.innerHTML = thead + tbody;
    table.classList.toggle("att-compact", isCompactNow(cols.length));

    const hint = document.getElementById("attendance-cols-hint");
    if (hint) hint.style.display = cols.length === 0 ? "block" : "none";

    table.querySelectorAll(".att-status-btn").forEach((btn) => {
      btn.addEventListener("click", () => cycleAttendance(btn));
    });
  }

  // ============================================================================
  // 6. "TAKE ATTENDANCE" WINDOW
  // Marks a whole session with one row per player. Changes are kept aside and saved together.
  // ============================================================================


  // -----------------------------------------------------------------------
  // Modo "Pasar lista": pensado para el pabellón y el móvil. Una sola
  // sesión, un jugador por fila y botones grandes. Cada toque se guarda al
  // momento (igual que la matriz); al cerrar se redibuja la matriz.
  // -----------------------------------------------------------------------
  const TA_STATUSES = ["present", "absent", "excused", "late"];
  const taPending = {}; // key -> promesa, para guardar en orden si tocan rápido
  let taSessionId = null;

  function taColFor(id) { return ((lastGridData && lastGridData.allCols) || []).find((c) => c.id === id) || null; }

  function taDefaultSession() {
    const cols = (lastGridData && lastGridData.allCols) || [];
    if (!cols.length) return null;
    const d = new Date(); const pad = (n) => String(n).padStart(2, "0");
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const past = cols.filter((c) => c.date <= today);
    if (!past.length) return cols[0].id;
    const lastDate = past[past.length - 1].date;
    const sameDay = past.filter((c) => c.date === lastDate);
    return (sameDay.find((c) => c.type === "training") || sameDay[0]).id;
  }

  async function taSave(col, playerId, nextStatus) {
    const key = `${col.id}|${playerId}`;
    const run = async () => {
      const store = lastGridData.attendanceByKey;
      const rec = store[key];
      const eventCol = col.type === "match" ? "match_id" : col.type === "training" ? "training_id" : "event_id";
      if (nextStatus === null) {
        if (rec && rec.id) {
          const { error } = await supabaseClient.from("attendance").delete().eq("id", rec.id);
          if (error) throw error;
        }
        delete store[key];
        return;
      }
      let id = rec && rec.id;
      if (id) {
        const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;
      } else {
        const { data: existing } = await supabaseClient.from("attendance").select("id").eq(eventCol, col.id).eq("player_id", playerId).maybeSingle();
        if (existing) {
          const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", existing.id);
          if (error) throw error;
          id = existing.id;
        } else {
          const payload = { organization_id: currentOrgId, player_id: playerId, status: nextStatus, created_by: currentUserId, [eventCol]: col.id };
          const { data, error } = await supabaseClient.from("attendance").insert(payload).select("id").single();
          if (error) throw error;
          id = data.id;
        }
      }
      store[key] = { id, player_id: playerId, status: nextStatus };
    };
    const prev = taPending[key] || Promise.resolve();
    const p = prev.catch(() => {}).then(run);
    taPending[key] = p;
    return p;
  }

  function renderTakeAttendance() {
    const ov = document.getElementById("ta-overlay");
    if (!ov) return;
    const col = taColFor(taSessionId);
    if (!col) { ov.remove(); return; } // la matriz se recargó (otro equipo/temporada): se cierra
    const players = (lastGridData && lastGridData.players) || [];
    const store = (lastGridData && lastGridData.attendanceByKey) || {};
    const statusOf = (p) => { const r = store[`${col.id}|${p.id}`]; return r ? r.status : null; };
    const counts = { present: 0, absent: 0, excused: 0, late: 0, other: 0, none: 0 };
    players.forEach((p) => { const st = statusOf(p); if (!st) counts.none++; else if (counts[st] !== undefined) counts[st]++; else counts.other++; });
    const names = { present: _t("Present"), absent: _t("Absent"), excused: _t("Excused"), late: _t("Late") };
    ov.querySelector(".ta-summary").innerHTML = TA_STATUSES.map((st) => `<span class="ta-chip ${STATUS_CLASS[st]}">${escapeHtml(names[st])} ${counts[st]}</span>`).join("")
      + (counts.other ? `<span class="ta-chip">${escapeHtml(_t("Coach"))} / ${escapeHtml(STATUS_LABEL.ot)} ${counts.other}</span>` : "")
      + `<span class="ta-chip">${escapeHtml(_t("Unmarked"))} ${counts.none}</span>`;
    ov.querySelector(".ta-body").innerHTML = players.map((p) => {
      const st = statusOf(p);
      const other = st === "coach" || st === "ot" ? `<span class="ta-other ${STATUS_CLASS[st]}">${escapeHtml(STATUS_LABEL[st])}</span>` : "";
      return `<div class="ta-row" data-player-id="${p.id}">
        <div class="ta-name" data-i18n-skip>${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}</div>${other}
        ${TA_STATUSES.map((s) => `<button type="button" class="ta-btn${st === s ? " " + STATUS_CLASS[s] : ""}" data-status="${s}" title="${escapeHtml(names[s])}" aria-label="${escapeHtml(names[s])}" aria-pressed="${st === s}">${escapeHtml(STATUS_LABEL[s])}</button>`).join("")}
      </div>`;
    }).join("") || `<div class="hint" style="padding:16px 0;">${escapeHtml(_t("No active players for this team yet — add them above, or in Roster."))}</div>`;
    ov.querySelectorAll(".ta-row .ta-btn").forEach((b) => b.addEventListener("click", async () => {
      const row = b.closest(".ta-row"); const pid = row.dataset.playerId;
      const current = (store[`${col.id}|${pid}`] || {}).status || null;
      const next = current === b.dataset.status ? null : b.dataset.status;
      row.querySelectorAll(".ta-btn").forEach((x) => { x.disabled = true; });
      try { await taSave(col, pid, next); } catch (err) { showMessage(err.message || _t("Couldn't save that — try again."), "error"); }
      renderTakeAttendance();
    }));
  }

  function openTakeAttendance() {
    if (!lastGridData || !lastGridData.allCols.length) {
      showMessage(_t("No matches, trainings, or events for this team yet — add one with the button above and it'll show up as a column here."), "error");
      return;
    }
    if (document.getElementById("ta-overlay")) return;
    taSessionId = taDefaultSession();
    const ov = document.createElement("div");
    ov.className = "ta-overlay"; ov.id = "ta-overlay";
    const opts = lastGridData.allCols.map((c) => {
      const d = new Date(c.date + "T00:00:00");
      return `<option value="${c.id}"${c.id === taSessionId ? " selected" : ""}>${escapeHtml(d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }))} · ${c.icon} ${escapeHtml(c.label)}</option>`;
    }).join("");
    ov.innerHTML = `<div class="ta-modal" role="dialog" aria-modal="true">
      <div class="ta-head"><h2>Take attendance</h2><select id="ta-session" data-i18n-skip>${opts}</select><div class="ta-summary"></div></div>
      <div class="ta-hint">Tap a status for each player. Tap it again to clear it. Coach and table official stay in the grid.</div>
      <div class="ta-body"></div>
      <div class="ta-foot"><button type="button" class="btn btn-secondary" id="ta-all-present">Mark unmarked as present</button><button type="button" class="btn btn-primary" id="ta-done" style="margin-left:auto;">Done</button></div>
    </div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); applyColumnFilter(); };
    const onKey = (e) => { if (!document.getElementById("ta-overlay")) { document.removeEventListener("keydown", onKey); return; } if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector("#ta-done").addEventListener("click", close);
    ov.querySelector("#ta-session").addEventListener("change", (e) => { taSessionId = e.target.value; renderTakeAttendance(); });
    ov.querySelector("#ta-all-present").addEventListener("click", async (e) => {
      const col = taColFor(taSessionId); if (!col) return; const store = lastGridData.attendanceByKey;
      const todo = lastGridData.players.filter((p) => !store[`${col.id}|${p.id}`]);
      if (!todo.length) return;
      e.target.disabled = true;
      const results = await Promise.allSettled(todo.map((p) => taSave(col, p.id, "present")));
      const failed = results.filter((r) => r.status === "rejected");
      if (failed.length) showMessage((failed[0].reason && failed[0].reason.message) || _t("Couldn't save that — try again."), "error");
      e.target.disabled = false;
      renderTakeAttendance();
    });
    renderTakeAttendance();
  }
  document.getElementById("take-att-btn").addEventListener("click", openTakeAttendance);

  // ============================================================================
  // 7. MARKING ONE CELL
  // Each click moves one player to the next status and saves it. The same data is used by Match day
  // and Training.
  // ============================================================================

  async function cycleAttendance(btn) {
    const eventType = btn.dataset.eventType;
    const eventId = btn.dataset.eventId;
    const playerId = btn.dataset.playerId;
    const currentStatus = btn.dataset.status || null;
    const nextIndex = (STATUS_CYCLE.indexOf(currentStatus) + 1) % STATUS_CYCLE.length;
    const nextStatus = STATUS_CYCLE[nextIndex];

    btn.disabled = true;
    try {
      if (nextStatus === null) {
        if (btn.dataset.recordId) {
          const { error } = await supabaseClient.from("attendance").delete().eq("id", btn.dataset.recordId);
          if (error) throw error;
        }
        btn.dataset.recordId = "";
      } else {
        const eventCol = eventType === "match" ? "match_id" : eventType === "training" ? "training_id" : "event_id";
        // Los índices únicos de "attendance" son parciales (uno por
        // tipo de evento), y el upsert de Supabase no sabe combinar
        // bien con ese tipo de índice ("no unique or exclusion
        // constraint..."). En vez de upsert, primero preguntamos si ya
        // existe la fila, y según eso actualizamos o creamos.
        let recordId = btn.dataset.recordId || null;
        if (recordId) {
          const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", recordId);
          if (error) throw error;
        } else {
          const { data: existing } = await supabaseClient.from("attendance").select("id").eq(eventCol, eventId).eq("player_id", playerId).maybeSingle();
          if (existing) {
            const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", existing.id);
            if (error) throw error;
            recordId = existing.id;
          } else {
            const payload = { organization_id: currentOrgId, player_id: playerId, status: nextStatus, created_by: currentUserId, [eventCol]: eventId };
            const { data, error } = await supabaseClient.from("attendance").insert(payload).select("id").single();
            if (error) throw error;
            recordId = data.id;
          }
        }
        btn.dataset.recordId = recordId;
      }
      btn.dataset.status = nextStatus || "";
      btn.className = "att-status-btn" + (nextStatus ? " " + STATUS_CLASS[nextStatus] : "");
      btn.textContent = nextStatus ? STATUS_LABEL[nextStatus] : "—";
      // Dani 2026-09-17 (ronda30): esto solo tocaba el botón en pantalla y
      // la base de datos -- `lastGridData.attendanceByKey`, que es de donde
      // leen los exports a Excel/PDF, se rellena una sola vez en
      // loadAttendanceGrid() y nunca se actualizaba aquí. Resultado: el
      // export usaba el estado de ANTES del último clic. Se mantiene
      // sincronizado el mismo objeto que leen los exports.
      if (lastGridData && lastGridData.attendanceByKey) {
        const key = `${eventId}|${playerId}`;
        if (nextStatus === null) {
          delete lastGridData.attendanceByKey[key];
        } else {
          lastGridData.attendanceByKey[key] = { id: btn.dataset.recordId, player_id: playerId, status: nextStatus };
        }
      }
    } catch (err) {
      showMessage(err.message || "Couldn't save that — try again.", "error");
    } finally {
      btn.disabled = false;
    }
  }


document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // ============================================================================
  // 8. COLUMNS, VIEWS AND COMPACT MODE
  // Chooses which kinds of dates are shown and how wide the table is.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Columns ▾ -- acá no hay atributos de jugador que mostrar/ocultar (eso
  // es cosa de Roster), así que sirve para elegir qué TIPOS de fecha
  // aparecen como columnas -- partidos / entrenos / eventos.
  // -----------------------------------------------------------------------
  function loadVisibleEventTypes() {
    try { return Object.assign({ match: true, training: true, event: true }, JSON.parse(localStorage.getItem("pivot_attendance_types") || "null") || {}); }
    catch (e) { return { match: true, training: true, event: true }; }
  }
  let visibleEventTypes = loadVisibleEventTypes();

  function renderColumnsPanel() {
    const panel = document.getElementById("columns-panel");
    panel.innerHTML = "";
    [["match", "🏀 Matches"], ["training", "⏱ Trainings"], ["event", "📌 Events"]].forEach(([key, label]) => {
      const row = document.createElement("label");
      row.style.cssText = "display:flex; align-items:center; gap:8px; font-size:14px; padding:4px 0; cursor:pointer;";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = visibleEventTypes[key];
      cb.addEventListener("change", () => {
        visibleEventTypes[key] = cb.checked;
        try { localStorage.setItem("pivot_attendance_types", JSON.stringify(visibleEventTypes)); } catch (e) {}
        applyColumnFilter();
      });
      row.appendChild(cb);
      row.appendChild(document.createTextNode(label));
      panel.appendChild(row);
    });
  }
  renderColumnsPanel();

  // -----------------------------------------------------------------------
  // Barra de vista (Dani 2026-10-27): filtro Todo / Partidos / Entrenos /
  // Eventos con contadores, modo compacto y flechas para desplazarse por
  // las fechas cuando hay muchas columnas.
  // -----------------------------------------------------------------------
  function saveVisibleEventTypes() {
    try { localStorage.setItem("pivot_attendance_types", JSON.stringify(visibleEventTypes)); } catch (e) {}
  }
  function currentFilterKey() {
    const v = visibleEventTypes;
    if (v.match && v.training && v.event) return "all";
    if (v.match && !v.training && !v.event) return "match";
    if (!v.match && v.training && !v.event) return "training";
    if (!v.match && !v.training && v.event) return "event";
    return "custom";
  }
  function renderViewBar() {
    const seg = document.getElementById("att-seg");
    const all = (lastGridData && lastGridData.allCols) || [];
    const n = (t) => all.filter((c) => c.type === t).length;
    const key = currentFilterKey();
    const items = [["all", "All", all.length], ["match", "🏀 Matches", n("match")], ["training", "⏱ Trainings", n("training")], ["event", "📌 Events", n("event")]];
    seg.innerHTML = items.map(([k, label, count]) => `<button type="button" data-filter="${k}" class="${key === k ? "active" : ""}">${label}<span class="n">${count}</span></button>`).join("");
    seg.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.filter;
      visibleEventTypes = { match: k === "all" || k === "match", training: k === "all" || k === "training", event: k === "all" || k === "event" };
      saveVisibleEventTypes();
      renderColumnsPanel();
      applyColumnFilter();
    }));
    const cb = document.getElementById("att-compact-btn");
    cb.classList.toggle("on", isCompactNow(lastGridData ? lastGridData.cols.length : 0));
    document.getElementById("att-viewbar").style.display = all.length ? "flex" : "none";
  }

  // Compacto: si la persona lo eligió, se respeta; si no, se activa solo
  // cuando hay más de 10 fechas.
  const COMPACT_AUTO_THRESHOLD = 10;
  function getCompactPref() {
    try { const v = localStorage.getItem("pivot_attendance_compact"); return v === "1" ? true : v === "0" ? false : null; } catch (e) { return null; }
  }
  function isCompactNow(colCount) {
    const pref = getCompactPref();
    return pref === null ? colCount > COMPACT_AUTO_THRESHOLD : pref;
  }
  document.getElementById("att-compact-btn").addEventListener("click", () => {
    const now = isCompactNow(lastGridData ? lastGridData.cols.length : 0);
    try { localStorage.setItem("pivot_attendance_compact", now ? "0" : "1"); } catch (e) {}
    applyColumnFilter();
  });

  // ============================================================================
  // 9. MOVING ALONG THE TABLE
  // Scroll arrows, jump to the start, to the end or to today.
  // ============================================================================

  // Flechas: se desplazan ~ 5 columnas; ⇤/⇥ van al principio/final; "Today"
  // centra la fecha más cercana a hoy.
  function attCard() { return document.getElementById("attendance-card"); }
  function scrollStep() { const card = attCard(); return Math.max(120, Math.round(card.clientWidth * 0.6)); }
  function updateScrollButtons() {
    const card = attCard();
    if (!card) return;
    const max = card.scrollWidth - card.clientWidth;
    const atStart = card.scrollLeft <= 1, atEnd = card.scrollLeft >= max - 1;
    const noScroll = max <= 1;
    document.getElementById("att-scroll-left").disabled = noScroll || atStart;
    document.getElementById("att-scroll-start").disabled = noScroll || atStart;
    document.getElementById("att-scroll-right").disabled = noScroll || atEnd;
    document.getElementById("att-scroll-end").disabled = noScroll || atEnd;
    document.getElementById("att-scroll-today").disabled = noScroll;
  }
  function scrollCardTo(x) { attCard().scrollTo({ left: x, behavior: "smooth" }); }
  document.getElementById("att-scroll-left").addEventListener("click", () => scrollCardTo(attCard().scrollLeft - scrollStep()));
  document.getElementById("att-scroll-right").addEventListener("click", () => scrollCardTo(attCard().scrollLeft + scrollStep()));
  document.getElementById("att-scroll-start").addEventListener("click", () => scrollCardTo(0));
  document.getElementById("att-scroll-end").addEventListener("click", () => scrollCardTo(attCard().scrollWidth));
  document.getElementById("att-scroll-today").addEventListener("click", () => {
    if (!lastGridData || !lastGridData.cols.length) return;
    const today = pivotToday();
    const cols = lastGridData.cols;
    let idx = 0, best = Infinity;
    cols.forEach((c, i) => { const d = Math.abs(new Date(c.date) - new Date(today)); if (d < best) { best = d; idx = i; } });
    const th = attCard().querySelectorAll("thead .att-date-head")[idx];
    if (!th) return;
    const card = attCard();
    const playerW = card.querySelector("th.att-player-col").offsetWidth;
    scrollCardTo(th.offsetLeft - playerW - (card.clientWidth - playerW - th.offsetWidth) / 2);
  });
  attCard().addEventListener("scroll", updateScrollButtons, { passive: true });
  window.addEventListener("resize", updateScrollButtons);

  document.getElementById("columns-btn").addEventListener("click", () => {
    const panel = document.getElementById("columns-panel");
    panel.style.display = panel.style.display === "none" ? "block" : "none";
  });
  document.addEventListener("click", (e) => {
    if (!e.composedPath().includes(document.querySelector(".columns-menu"))) document.getElementById("columns-panel").style.display = "none";
  });

  // ============================================================================
  // 10. ADD A PLAYER
  // Quick form with first and last name only; the rest is completed in Roster.
  // ============================================================================

  // -----------------------------------------------------------------------
  // + Add player -- igual que Roster (mismo jugador, misma tabla), pero
  // acá solo pedimos nombre y apellido, que es todo lo que Attendance
  // necesita mostrar. El jugador queda idéntico en Roster también.
  // -----------------------------------------------------------------------
  document.getElementById("add-player-btn").addEventListener("click", () => {
    if (!filterTeam) return;
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:360px; width:100%; padding:24px 26px;">
        <h3 style="margin:0 0 14px; font-size:17px;">Add a player to ${escapeHtml(filterTeam)}</h3>
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">First name</label>
        <input id="new-player-first" type="text" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:14px; font-size:14px; box-sizing:border-box;" />
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">Last name</label>
        <input id="new-player-last" type="text" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:18px; font-size:14px; box-sizing:border-box;" />
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button id="new-player-cancel" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
          <button id="new-player-save" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:none; background:var(--accent); color:#fff; cursor:pointer;">Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    document.getElementById("new-player-first").focus();
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    document.getElementById("new-player-cancel").addEventListener("click", close);
    document.getElementById("new-player-save").addEventListener("click", async () => {
      const first = document.getElementById("new-player-first").value.trim();
      const last = document.getElementById("new-player-last").value.trim();
      if (!first || !last) { showMessage("First and last name are both needed.", "error"); return; }
      if (!(await pivotEnsureDataNotice(supabaseClient))) return;
      const { error } = await supabaseClient.from("players").insert({
        organization_id: currentOrgId, season: filterSeason, team: filterTeam, team_category: filterTeamCategory || null, team_gender: filterTeamGender || null,
        first_name: first, last_name: last,
      });
      if (error) { showMessage(error.message, "error"); return; }
      close();
      showMessage(`${first} ${last} added — they're in Roster too now.`, "success");
      await loadAttendanceGrid();
    });
  });

  // ============================================================================
  // 11. IMPORT PLAYERS FROM EXCEL
  // Recognises name columns in several languages and adds the missing players to the team.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Import from Excel -- mismo lector flexible de columnas que Roster
  // (reconoce inglés, francés, columna combinada "Apellido, Nombre"...),
  // pero acá solo nos quedamos con nombre y apellido -- lo demás del
  // archivo (dorsal, categoría, etc.) se ignora a propósito.
  // -----------------------------------------------------------------------
  const HEADER_ALIASES = {
    first_name: ["first_name", "prenom", "prénom", "firstname", "first name", "given name", "nombre", "nombres", "primer nombre"],
    last_name: ["last_name", "nom", "lastname", "last name", "surname", "family name", "nom de famille", "apellido", "apellidos"],
    combined_name: ["contacts", "nom complet", "name", "joueur", "joueuse", "player", "full name", "jugador", "jugadora", "nombre completo", "nombre y apellido", "nombre y apellidos", "apellidos y nombre"],
  };
  function normalizeHeader(h) {
    return String(h || "").toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function buildFieldMap(headers) {
    const map = {};
    headers.forEach((h) => {
      const norm = normalizeHeader(h);
      for (const field in HEADER_ALIASES) {
        if (HEADER_ALIASES[field].some((alias) => normalizeHeader(alias) === norm)) { map[h] = field; break; }
      }
    });
    return map;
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
        for (const header in raw) { const field = fieldMap[header]; if (field) r[field] = raw[header]; }
        let first_name = r.first_name ? String(r.first_name).trim() : "";
        let last_name = r.last_name ? String(r.last_name).trim() : "";
        if ((!first_name || !last_name) && r.combined_name) {
          const combined = String(r.combined_name).trim();
          if (combined.includes(",")) {
            const [ln, fn] = combined.split(",");
            last_name = last_name || (ln || "").trim();
            first_name = first_name || (fn || "").trim();
          } else {
            const parts = combined.split(" ").filter(Boolean);
            first_name = first_name || parts.shift() || "";   // igual que Roster: la primera palabra es el nombre
            last_name = last_name || parts.join(" ");
          }
        }
        // Un solo campo con nombre y apellido (p. ej. columna "Nombre" con "Ana Pérez")
        if (first_name && !last_name && !r.combined_name && first_name.includes(" ")) {
          const parts = first_name.split(" ");
          first_name = parts.shift() || "";      // "Ana Pérez García" -> nombre "Ana", apellidos "Pérez García"
          last_name = parts.join(" ");
        }
        if (!first_name || !last_name) return;
        payloadBase.push({ first_name, last_name });
      });

      if (payloadBase.length === 0) { showMessage("Couldn't find any usable name column.", "error"); return; }
    } catch (err) {
      showMessage(err.message || "Couldn't read that Excel file.", "error");
      return;
    }

    const target = await promptImportTarget(lastTreeRows, { season: filterSeason, team: filterTeam, team_category: filterTeamCategory, team_gender: filterTeamGender }, payloadBase.length);
    if (!target) return;

    const payload = payloadBase.map((p) => ({
      organization_id: currentOrgId, season: target.season, team: target.team, team_category: target.team_category || null, team_gender: target.team_gender || null, ...p,
    }));

    if (!(await pivotEnsureDataNotice(supabaseClient))) return;
    try {
      const { error } = await supabaseClient.from("players").insert(payload);
      if (error) throw error;
      showMessage(`${payload.length} players imported.`, "success");
      filterSeason = target.season; filterTeam = target.team; filterTeamCategory = target.team_category || ""; filterTeamGender = target.team_gender || "";
      await loadTree();
      await loadAttendanceGrid();
    } catch (err) {
      showMessage(err.message || "Couldn't save those players.", "error");
    }
  }
  document.getElementById("import-btn").addEventListener("click", () => document.getElementById("import-file-input").click());
  document.getElementById("import-file-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) importFromExcel(file);
  });

  // ============================================================================
  // 12. EXPORT TO EXCEL AND PDF
  // Saves the visible table, with club information on top.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Export -- misma idea que Roster (info del club arriba, columnas
  // legibles), adaptado a lo que Attendance realmente muestra: nombre +
  // una columna por fecha con el estado.
  // -----------------------------------------------------------------------
  document.getElementById("export-excel-btn").addEventListener("click", async () => {
    if (!lastGridData) return;
    const { players, cols, attendanceByKey } = lastGridData;
    const STATUS_TEXT = { present: _t("Present"), absent: _t("Absent"), excused: _t("Excused"), late: _t("Late"), coach: _t("Coach"), ot: _t("Table official (OT)") };
    const infoRows = [
      [els.orgName.textContent || "PlayPivot"],
      [_t("Team: {team} — Season: {season}", { team: filterTeam + (filterTeamCategory ? " (" + filterTeamCategory + ")" : ""), season: filterSeason })],
      [_t("Generated {date}", { date: pivotToday() })],
      [],
    ];
    const headerRow = [_t("Player"), ...cols.map((c) => `${c.icon} ${c.date} — ${c.label}`)];
    const dataRows = players.map((p) => [
      `${p.first_name} ${p.last_name}`,
      ...cols.map((c) => { const r = attendanceByKey[`${c.id}|${p.id}`]; return r ? STATUS_TEXT[r.status] : ""; }),
    ]);
    if (!(await pivotLoadLib("xlsx"))) return;
    const ws = XLSX.utils.aoa_to_sheet([...infoRows, headerRow, ...dataRows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, _t("Attendance"));
    XLSX.writeFile(wb, `${teamFileLabel()}_${filterSeason}_${_t("attendance||file name word")}.xlsx`);
  });

  document.getElementById("export-pdf-btn").addEventListener("click", async () => {
    if (!lastGridData) return;
    const { players, cols, attendanceByKey } = lastGridData;
    const STATUS_LETTER = STATUS_LABEL;
    const logoDataUrl = await loadLogoDataUrlSimple();
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const accent = PivotPdf.COLORS.accent, navy = PivotPdf.COLORS.navy, ink = PivotPdf.COLORS.ink, muted = PivotPdf.COLORS.muted;
    const pageW = 842, pageH = 595, marginX = 36, contentW = pageW - marginX * 2;
    const clubName = els.orgName.textContent || "PlayPivot";
    const subtitleText = _t("Attendance — {team} — {season}", { team: filterTeam + (filterTeamCategory ? " (" + filterTeamCategory + ")" : ""), season: filterSeason });
    const legendText = ["present", "absent", "excused", "late"].map((k) => STATUS_LABEL[k] + " " + _t(k.charAt(0).toUpperCase() + k.slice(1)).toLowerCase()).concat([STATUS_LABEL.coach + " " + _t("Coach").toLowerCase(), STATUS_LABEL.ot + " " + _t("Table official (OT)").toLowerCase()]).join(" · ") + "    |    " + ["match", "training", "event"].map((k) => ({ match: _t("M||type letter: match"), training: _t("T||type letter: training"), event: _t("E||type letter: event") })[k] + " " + _t(k.charAt(0).toUpperCase() + k.slice(1)).toLowerCase()).join(" · ");
    // Fuente con alfabeto completo SOLO si algún nombre/texto lleva letras que Helvetica no tiene.
    await PivotPdf.prepare(doc, [clubName, subtitleText, legendText].concat(players.map((p) => `${p.first_name} ${p.last_name}`)));
    // Dani 2026-10-27: antes todas las fechas se metían en UNA página
    // (columnas apretadas y encimadas con muchas fechas, y con muchos
    // jugadores las filas se salían de la hoja). Ahora se reparte en
    // páginas: máx. ~20 fechas por página y las filas que quepan, y cada
    // fecha lleva su tipo (M partido / T entreno / E evento).
    const nameColW = 130, minDateColW = 28, rowH = 16, headerH = 30, bottomPad = 34, statColW = 36, statsW = statColW * 3; // + 3 columnas de totales por jugador (presente / ausente / %)
    const TYPE_LETTER = { match: _t("M||type letter: match"), training: _t("T||type letter: training"), event: _t("E||type letter: event") };
    const TYPE_RGB = { match: accent, training: navy, event: [22, 163, 74] };
    const colsPerPage = Math.max(1, Math.min(20, Math.floor((contentW - nameColW - statsW) / minDateColW)));
    // Totales por jugador sobre TODAS las fechas (no solo las de la página): presente = presente o tarde; ausente = ausente o excusado; entrenador/OT no cuentan.
    const PRES = new Set(["present", "late"]), ABS = new Set(["absent", "excused"]);
    const tally = (p) => { let a = 0, b = 0; cols.forEach((c) => { const r = attendanceByKey[`${c.id}|${p.id}`]; if (!r) return; if (PRES.has(r.status)) a++; else if (ABS.has(r.status)) b++; }); return { a, b, pct: a + b ? (a / (a + b)) * 100 : null }; };
    const colPresent = (c) => players.reduce((n, p) => { const r = attendanceByKey[`${c.id}|${p.id}`]; return n + (r && PRES.has(r.status) ? 1 : 0); }, 0);
    const colChunks = [];
    for (let i = 0; i < Math.max(cols.length, 1); i += colsPerPage) colChunks.push(cols.slice(i, i + colsPerPage));
    let firstPage = true;
    const drawPageTop = () => PivotPdf.header(doc, { club: clubName, subtitle: subtitleText, logo: logoDataUrl, pageW, marginX });
    colChunks.forEach((chunk, ci) => {
      let rowStart = 0;
      do {
        if (!firstPage) doc.addPage();
        firstPage = false;
        let y = drawPageTop();
        // Leyenda justo debajo de la cabecera (antes iba al pie, lejos de la tabla).
        doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...muted);
        doc.text(PivotPdf.fit(doc, legendText, contentW), marginX, y);
        y += 20;
        const rowsFit = Math.max(1, Math.floor((pageH - y - headerH - bottomPad) / rowH) - 1); // -1: fila de totales por fecha
        const dateColW = chunk.length ? Math.min(60, (contentW - nameColW - statsW) / chunk.length) : 60;
        const statX = marginX + nameColW + dateColW * chunk.length + 14;
        // cabecera: tipo + fecha
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.5);
        let x = marginX + nameColW;
        chunk.forEach((c) => {
          doc.setTextColor(...TYPE_RGB[c.type]);
          doc.text(TYPE_LETTER[c.type], x, y - 8);
          doc.setTextColor(...muted);
          doc.text(String(c.date).slice(8, 10) + "." + String(c.date).slice(5, 7), x, y + 2); // 25.08 (formato suizo)
          x += dateColW;
        });
        if (colChunks.length > 1) { doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...muted); doc.text(_t("Dates {from}–{to} of {total}", { from: ci * colsPerPage + 1, to: ci * colsPerPage + chunk.length, total: cols.length }), marginX, y + 2); }
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...muted);
        [_t("Present"), _t("Absent"), "%"].forEach((h, k) => doc.text(PivotPdf.fit(doc, h, statColW - 4), statX + k * statColW, y + 2));
        y += 6;
        doc.setDrawColor(225, 225, 225); doc.setLineWidth(0.5); doc.line(marginX, y, pageW - marginX, y);
        y += rowH * 0.8;
        doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
        players.slice(rowStart, rowStart + rowsFit).forEach((p, i) => {
          if ((rowStart + i) % 2 === 1) { doc.setFillColor(250, 250, 250); doc.rect(marginX, y - rowH * 0.7, contentW, rowH, "F"); }
          doc.setTextColor(...ink);
          doc.text(`${p.first_name} ${p.last_name}`, marginX, y);
          let x2 = marginX + nameColW;
          chunk.forEach((c) => {
            const r = attendanceByKey[`${c.id}|${p.id}`];
            doc.text(r ? STATUS_LETTER[r.status] : "—", x2, y);
            x2 += dateColW;
          });
          const tt = tally(p);
          doc.text(String(tt.a), statX, y); doc.text(String(tt.b), statX + statColW, y); doc.text(tt.pct === null ? "—" : Math.round(tt.pct) + " %", statX + statColW * 2, y);
          y += rowH;
        });
        // Última página de filas: total de presentes por fecha (de un vistazo, qué entrenos tuvieron poca gente).
        if (rowStart + rowsFit >= players.length) {
          doc.setDrawColor(225, 225, 225); doc.setLineWidth(0.5); doc.line(marginX, y - rowH * 0.7, pageW - marginX, y - rowH * 0.7);
          doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...ink);
          doc.text(PivotPdf.fit(doc, _t("Present"), nameColW - 6), marginX, y);
          let x3 = marginX + nameColW;
          chunk.forEach((c) => { doc.text(String(colPresent(c)), x3, y); x3 += dateColW; });
        }
        rowStart += rowsFit;
      } while (rowStart < players.length);
    });
    PivotPdf.finish(doc, { pageW, pageH, marginX, left: [_t("Generated by PlayPivot on {date}", { date: pivotToday() })] });
    doc.save(`${teamFileLabel()}_${filterSeason}_${_t("attendance||file name word")}.pdf`);
  });

  async function loadLogoDataUrlSimple() {
    try {
      const url = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      const rawDataUrl = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => resolve(null); r.readAsDataURL(blob); });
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

  // ============================================================================
  // 13. ADD A MATCH, TRAINING OR EVENT
  // Same form as the Dashboard calendar, with the team already filled in.
  // ============================================================================

  // -----------------------------------------------------------------------
  // + Add match / training / event -- mismo formulario que el popup del
  // Calendario en el Dashboard, con el equipo ya fijo (el que tenés
  // elegido acá arriba). Crea la fila real en matches/trainings/events,
  // así que aparece en el Calendario y en Match day/Training builder
  // también, sin nada más que hacer.
  // -----------------------------------------------------------------------
  document.getElementById("add-event-btn").addEventListener("click", () => {
    if (!filterTeam) return;
    let selectedType = null;
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:400px; width:100%; padding:24px 26px;">
        <h3 style="margin:0 0 4px; font-size:17px;">Add for ${escapeHtml(filterTeam)}${filterTeamCategory ? " (" + escapeHtml(filterTeamCategory) + ")" : ""}</h3>
        <p style="margin:0 0 14px; font-size:12.5px; color:var(--muted);">This creates the real thing — shows up in the Calendar and its own module too.</p>
        <label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">Date</label>
        <input id="ev-date" type="date" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:14px; font-size:14px; box-sizing:border-box;" />
        <div style="display:flex; gap:8px; margin-bottom:14px;">
          <button type="button" class="ev-type-btn" data-type="match" style="flex:1; padding:9px; border-radius:6px; border:1px solid var(--line); background:none; cursor:pointer; font-size:13.5px;">🏀 Match</button>
          <button type="button" class="ev-type-btn" data-type="training" style="flex:1; padding:9px; border-radius:6px; border:1px solid var(--line); background:none; cursor:pointer; font-size:13.5px;">⏱ Training</button>
          <button type="button" class="ev-type-btn" data-type="event" style="flex:1; padding:9px; border-radius:6px; border:1px solid var(--line); background:none; cursor:pointer; font-size:13.5px;">📌 Event</button>
        </div>
        <div id="ev-fields"></div>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:14px;">
          <button id="ev-cancel" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:1px solid var(--line); background:none; color:var(--ink); cursor:pointer;">Cancel</button>
          <button id="ev-save" style="padding:9px 16px; border-radius:6px; font-size:13.5px; font-weight:600; border:none; background:var(--accent); color:#fff; cursor:pointer;" disabled>Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    document.getElementById("ev-cancel").addEventListener("click", close);

    const FIELDS = {
      match: `<label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">Opponent</label>
        <input id="ev-opponent" type="text" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:6px; font-size:14px; box-sizing:border-box;" />`,
      training: `<label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">Title</label>
        <input id="ev-title" type="text" placeholder="e.g. Shooting drills" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:6px; font-size:14px; box-sizing:border-box;" />`,
      event: `<label style="display:block; font-size:13px; font-weight:600; color:var(--muted); margin-bottom:4px;">Comment / title</label>
        <input id="ev-title" type="text" placeholder="e.g. Team photo day" style="width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:6px; margin-bottom:6px; font-size:14px; box-sizing:border-box;" />`,
    };
    overlay.querySelectorAll(".ev-type-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedType = btn.dataset.type;
        overlay.querySelectorAll(".ev-type-btn").forEach((b) => { b.style.background = b === btn ? "var(--accent-tint)" : "none"; b.style.borderColor = b === btn ? "var(--accent)" : "var(--line)"; });
        document.getElementById("ev-fields").innerHTML = FIELDS[selectedType];
        document.getElementById("ev-save").disabled = false;
      });
    });

    document.getElementById("ev-save").addEventListener("click", async () => {
      const dateVal = document.getElementById("ev-date").value;
      if (!dateVal) { showMessage("Pick a date.", "error"); return; }
      const saveBtn = document.getElementById("ev-save");
      saveBtn.disabled = true; saveBtn.textContent = "Saving…";
      try {
        if (selectedType === "match") {
          const opponent = document.getElementById("ev-opponent").value.trim();
          if (!opponent) throw new Error("Opponent is required.");
          const { error } = await supabaseClient.from("matches").insert({ organization_id: currentOrgId, date: dateVal, opponent, team: filterTeam, season: filterSeason, team_category: filterTeamCategory || null, team_gender: filterTeamGender || null });
          if (error) throw error;
        } else {
          const title = document.getElementById("ev-title").value.trim();
          if (!title) throw new Error(selectedType === "training" ? "Title is required." : "Please write a comment/title.");
          const table = selectedType === "training" ? "trainings" : "events";
          const { error } = await supabaseClient.from(table).insert({ organization_id: currentOrgId, date: dateVal, title, team: filterTeam, season: filterSeason, team_category: filterTeamCategory || null, team_gender: filterTeamGender || null });
          if (error) throw error;
        }
        close();
        showMessage("Added — it'll show up in the Calendar and its module too.", "success");
        await loadAttendanceGrid();
      } catch (err) {
        saveBtn.disabled = false; saveBtn.textContent = "Save";
        showMessage(err.message || "Couldn't save that.", "error");
      }
    });
  });

  // ============================================================================
  // 14. PAGE START
  // Checks the session, loads the club and then the team.
  // ============================================================================

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) { await loadTree(); await loadAttendanceGrid(); }
  }
  init();
