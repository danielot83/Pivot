/*
 * modules/play-library/play_library.js
 *
 * Playbook: the plays the user may see. Search, filter, read a play and open it in Play design. Plays
 * are drawn and edited in modules/play-design, not here.
 *
 * Contents of this file (search for the title):
 *   1. Connection, labels and state
 *   2. Club and permissions
 *   3. Loading the plays
 *   4. Filters and list
 *   5. Play detail window
 *   6. Actions, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION, LABELS AND STATE
  // Connects to the database and keeps the loaded plays and the current selection.
  // ============================================================================

  const VISIBILITY_ICONS = { private: "🔒", team: "👥", association: "🤝", community: "🌐" };
  const VISIBILITY_LABELS = { private: "🔒 Only me", team: "👥 Whole club", association: "🤝 Club association", community: "🌐 PlayPivot Community" };
  const LANGUAGE_NAMES = { en: "English", fr: "Français", es: "Español" };

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    search: document.getElementById("search-input"),
    teamFilter: document.getElementById("team-filter"),
    playbookFilter: document.getElementById("playbook-filter"),
    languageFilter: document.getElementById("language-filter"),
    sourceFilter: document.getElementById("source-filter"),
    resultCount: document.getElementById("result-count"),
    listCard: document.getElementById("list-card"),
    listEmpty: document.getElementById("list-empty"),
    detailCard: document.getElementById("detail-card"),
  };

  let currentOrgId = null;
  let myOrgIds = new Set(); // 2026-09-30: todos mis clubes activos, ver pivotFilterVisibleRows en org-switcher.js
  let currentUserId = null;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let allPlays = [];
  let selectedId = null;
  let creatorNames = {}; // user_id -> full_name, para mostrar "by <nombre>" en cada fila (mismo patrón que library.html)

  // ============================================================================
  // 2. CLUB AND PERMISSIONS
  // Finds the active club and the user's role.
  // ============================================================================

  async function loadMyOrganization() { // lo hace shared/core/page-common.js; aquí solo se guarda lo que usa esta página
    const me = await pivotLoadMyClub(els.orgName, els.orgLogo);
    currentUserId = me.userId; isPlatformController = me.isPlatformController; myOrgIds = me.orgIds; myRole = me.role;
    if (!me.orgId) return null;
    currentOrgId = me.orgId;
    return currentOrgId;
  }

  // ============================================================================
  // 3. LOADING THE PLAYS
  // Reads the plays and keeps only the ones this user should see (own club, or shared with them).
  // ============================================================================

  // -----------------------------------------------------------------------
  // 2026-09-30 (Dani, Training builder: "en mi otro equipo... no los tengo
  // compartidos... no deberían de verse"): este comentario decía "RLS ya
  // devuelve solo lo que puedes ver" -- falso para un platform controller
  // (recibe TODA la tabla, is_platform_controller() en la política RLS) y
  // también para cualquiera con varias membresías activas (is_member_of()
  // vale para CUALQUIERA de sus clubes, no solo el activo ahora mismo).
  // visible_plays() (base de datos) + pivotFilterVisibleRows
  // (org-switcher.js) corrigen los dos casos.
  // -----------------------------------------------------------------------
  async function loadPlays() {
    const { data, error } = await supabaseClient.rpc("visible_plays").select("*").order("name");
    if (error) { showMessage(error.message, "error"); console.error("loadPlays error:", error); return; }
    allPlays = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);

    // "Who made it" en cada fila -- mismo patrón que exercises.html /
    // library.html: consulta aparte a profiles (no hay relación de clave
    // foránea garantizada de plays.created_by hacia profiles).
    const creatorIds = Array.from(new Set(allPlays.map((p) => p.created_by).filter(Boolean)));
    creatorNames = {};
    if (creatorIds.length) {
      const { data: creators } = await supabaseClient.from("profiles").select("id, full_name").in("id", creatorIds);
      (creators || []).forEach((p) => { creatorNames[p.id] = p.full_name; });
    }

    buildDynamicFilterOptions();
    refresh();
  }

  // ============================================================================
  // 4. FILTERS AND LIST
  // Team and category options come from the plays that really exist. refresh() applies them and
  // redraws the list.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Team" y "Category" (llamado "Playbook" hasta 2026-09-18 -- renombrado
  // para que "Playbook" solo signifique esta página, ver play_design.html)
  // no son una lista fija (como Category en Exercise library) -- team es lo
  // que sea que exista en Roster, y esta categoría es texto libre que cada
  // club escribe a su manera. Así que, en vez de una
  // lista fija, se reconstruyen a partir de lo que hay realmente cargado
  // cada vez, conservando la opción elegida si sigue existiendo.
  // -----------------------------------------------------------------------
  function buildDynamicFilterOptions() {
    const prevTeam = els.teamFilter.value;
    const prevPlaybook = els.playbookFilter.value;

    const teams = Array.from(new Set(allPlays.map((p) => p.team).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    const hasNoTeam = allPlays.some((p) => !p.team);
    els.teamFilter.innerHTML = '<option value="">All</option>' +
      teams.map((t) => `<option value="${escapeHtml(t)}" data-i18n-skip>${escapeHtml(t)}</option>`).join("") +
      (hasNoTeam ? '<option value="__none__">(No team)</option>' : "");
    if (Array.from(els.teamFilter.options).some((o) => o.value === prevTeam)) els.teamFilter.value = prevTeam;

    const playbooks = Array.from(new Set(allPlays.map((p) => p.category).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    const hasNoPlaybook = allPlays.some((p) => !p.category);
    els.playbookFilter.innerHTML = '<option value="">All</option>' +
      playbooks.map((c) => `<option value="${escapeHtml(c)}" data-i18n-skip>${escapeHtml(c)}</option>`).join("") +
      (hasNoPlaybook ? '<option value="__none__">(Uncategorized)</option>' : "");
    if (Array.from(els.playbookFilter.options).some((o) => o.value === prevPlaybook)) els.playbookFilter.value = prevPlaybook;
  }

  function refresh() {
    const text = els.search.value.toLowerCase().trim();
    const team = els.teamFilter.value;
    const playbook = els.playbookFilter.value;
    const lang = els.languageFilter.value;
    const source = els.sourceFilter.value;

    const filtered = allPlays.filter((p) => {
      if (text) {
        const hay = [p.name, p.team, p.category].join(" ").toLowerCase();
        if (!hay.includes(text)) return false;
      }
      if (team === "__none__" && p.team) return false;
      if (team && team !== "__none__" && p.team !== team) return false;
      if (playbook === "__none__" && p.category) return false;
      if (playbook && playbook !== "__none__" && p.category !== playbook) return false;
      if (lang && (p.language || "en") !== lang) return false;
      // "Source" -- igual que en Exercise library (ronda 8): de dónde viene
      // el play. Nota: "Created by me" solo funciona bien para plays
      // creados a partir de que se subiera esta ronda -- created_by no se
      // guardaba antes (ver step69_plays_created_by.sql), así que un play
      // antiguo tuyo cae en "Whole club" en vez de "Created by me".
      if (source === "mine" && p.created_by !== currentUserId) return false;
      if (source === "team" && (p.organization_id !== currentOrgId || p.created_by === currentUserId)) return false;
      if (source === "community" && p.organization_id === currentOrgId) return false;
      return true;
    });

    els.resultCount.textContent = _t(filtered.length === 1 ? "{n} play found" : "{n} plays found", { n: filtered.length });
    els.listEmpty.style.display = filtered.length === 0 ? "block" : "none";
    els.listCard.innerHTML = "";

    filtered.forEach((p) => {
      const row = document.createElement("div");
      row.className = "list-row" + (p.id === selectedId ? " active" : "");
      const langCode = (p.language || "en").toUpperCase();
      const creatorName = p.created_by ? creatorNames[p.created_by] : null;
      row.innerHTML = `
        <div>
          <div class="name" data-i18n-skip>${VISIBILITY_ICONS[p.visibility || "team"] || ""} ${escapeHtml(p.name)}</div>
          <div class="meta" data-i18n-skip>${escapeHtml(p.team || _t("No team"))}${p.category ? " · " + escapeHtml(p.category) : ""}</div>
          ${creatorName ? `<div class="meta" data-i18n-skip style="font-size:11px; margin-top:1px;">${escapeHtml(_t("by {name}", { name: creatorName }))}</div>` : ""}
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <span class="vis-pill">${langCode}</span>
        </div>
      `;
      row.addEventListener("click", () => selectPlay(p.id));
      els.listCard.appendChild(row);
    });

    return filtered;
  }

  // ============================================================================
  // 5. PLAY DETAIL WINDOW
  // Shows one play with a picture of its first step, drawn by the same court engine as the editor,
  // and its actions.
  // ============================================================================

  function selectPlay(id) {
    selectedId = id;
    refresh();
    const p = allPlays.find((x) => x.id === id);
    renderDetail(p);
    document.getElementById("detail-overlay").classList.add("open");
  }

  function closeDetail() {
    document.getElementById("detail-overlay").classList.remove("open");
  }
  document.getElementById("detail-close-btn").addEventListener("click", closeDetail);
  document.getElementById("detail-overlay").addEventListener("click", (e) => {
    if (e.target.id === "detail-overlay") closeDetail();
  });

  function renderDetail(p) {
    if (!p) { els.detailCard.innerHTML = '<p class="sub" style="margin:0;">Pick a play from the list.</p>'; return; }
    const owned = p.organization_id === currentOrgId;
    const langName = LANGUAGE_NAMES[p.language || "en"] || p.language;
    const visLabel = VISIBILITY_LABELS[p.visibility || "team"] || p.visibility;
    els.detailCard.innerHTML = `
      <h3 data-i18n-skip>${escapeHtml(p.name)}</h3>
      <div class="meta-row" data-i18n-skip>${escapeHtml(p.team || _t("No team"))}${p.category ? " · " + escapeHtml(p.category) : ""} · ${langName} · ${_t(visLabel)}${!owned ? " · " + _t("shared by another club") : ""}</div>
      <div class="preview-wrap" id="preview-wrap"></div>
      <div class="toolbar" style="margin-top:14px;">
        <a class="btn btn-primary" href="../play-design/play_design.html?openPlay=${p.id}" style="text-decoration:none;">Open in Play design →</a>
        ${(owned && canDelete()) ? '<button class="btn btn-secondary" id="delete-btn" style="color:#991b1b;">Delete</button>' : ""}
      </div>
    `;
    renderPreviewThumb(p);
    if (owned && canDelete()) {
      document.getElementById("delete-btn").addEventListener("click", () => deletePlay(p));
    }
  }

  // -----------------------------------------------------------------------
  // Miniatura estática del paso 1 del play, con el mismo motor de dibujo
  // (court-diagram.js) y la misma receta exacta que usa play_design.html en
  // su propio render() -- drawDiagramElement() para las acciones (flechas,
  // pantallas...) y drawPointElement() para los puntos (jugadores, balón...).
  // -----------------------------------------------------------------------
  function renderPreviewThumb(p) {
    const wrap = document.getElementById("preview-wrap");
    if (!wrap) return;
    wrap.innerHTML = "";
    const steps = (p.diagram && Array.isArray(p.diagram.steps)) ? p.diagram.steps : [];
    const step = steps[0];
    if (!step) { wrap.innerHTML = '<p style="color:var(--muted); font-size:12.5px; margin:0;">Nothing drawn yet.</p>'; return; }
    const canvas = document.createElement("canvas");
    wrap.appendChild(canvas);
    const courtType = step.courtType || "half";
    const [origW, origH] = CANVAS_SIZES[courtType];
    const maxW = 260;
    const scale = Math.min(1, maxW / origW);
    const cssW = origW * scale, cssH = origH * scale;
    const ctx = setupHiDPICanvas(canvas, cssW, cssH);
    const toPx = (x, y) => [x * cssW, y * cssH];
    drawCourtBackground(ctx, canvas, courtType, cssW, cssH);
    (step.actions || []).forEach((a) => drawDiagramElement(ctx, toPx, canvas, a));
    (step.points || []).forEach((pt) => drawPointElement(ctx, toPx, pt));
  }

  // ============================================================================
  // 6. ACTIONS, LOG OUT AND PAGE START
  // Delete, random play, reset filters, log out and start of the page.
  // ============================================================================

  async function deletePlay(p) {
    if (!await pivotConfirm(_t('Delete "{name}"?', { name: p.name }))) return;
    const { error } = await supabaseClient.from("plays").delete().eq("id", p.id);
    if (error) { showMessage(error.message, "error"); return; }
    selectedId = null;
    await loadPlays();
    closeDetail();
    showMessage("Play deleted.", "success");
  }

  document.getElementById("random-btn").addEventListener("click", () => {
    const filtered = refresh();
    if (filtered.length === 0) { showMessage("No play matches the current filters.", "error"); return; }
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    selectPlay(pick.id);
  });

  document.getElementById("reset-filters-btn").addEventListener("click", () => {
    els.search.value = ""; els.teamFilter.value = ""; els.playbookFilter.value = "";
    els.languageFilter.value = ""; els.sourceFilter.value = "";
    refresh();
  });

  [els.search, els.teamFilter, els.playbookFilter, els.languageFilter, els.sourceFilter].forEach((el) => {
    el.addEventListener("input", refresh);
    el.addEventListener("change", refresh);
  });


  els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    if (orgId) {
      pivotInitTopbarWidgets();
      await loadPlays();
    }
  }
  init();
