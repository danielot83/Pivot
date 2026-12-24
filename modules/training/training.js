/*
 * modules/training/training.js
 *
 * Training builder: plan a session from library exercises, pauses and free text, take attendance, use
 * court mode in the gym, record how it went, and export one session or the whole book to PDF.
 *
 * Contents of this file (search for the title):
 *   1. Connection, helpers and page elements
 *   2. Lists and state
 *   3. Session objective and rating
 *   4. Post-session feedback
 *   5. Club and permissions
 *   6. Session ideas
 *   7. Add from library: loading and filters
 *   8. Add from library: notebooks and tick-lists
 *   9. Team and season picker
 *  10. Example teams
 *  11. Changing team
 *  12. List of sessions
 *  13. New session and opening a session
 *  14. Session summary
 *  15. Session plan table
 *  16. Adding pauses, matches and text
 *  17. Attendance of the session
 *  18. Planned and real duration
 *  19. Exercise preview and adding it
 *  20. Duplicate a session
 *  21. Court mode
 *  22. Save and delete
 *  23. Export to PDF
 *  24. Buttons and log out
 *  25. Starting language and page start
 */

  // ============================================================================
  // 1. CONNECTION, HELPERS AND PAGE ELEMENTS
  // Database connection, date format, icons and shortcuts to the page elements.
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
  const VISIBILITY_ICONS = { private: "🔒", team: "👥", association: "🤝", community: "🌐" };
  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // Mismo arreglo que en Match day (misma ronda, misma queja de fondo): la
  // BD guarda la fecha en ISO (YYYY-MM-DD), pero en una lista de solo
  // lectura se lee mejor como DD.MM.YYYY. El <input type="date"> de arriba
  // no se toca -- esto es solo para la tabla de sesiones.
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
    trainingsList: document.getElementById("trainings-list"),
    trainingsTable: document.getElementById("trainings-table"),
    trainingsEmpty: document.getElementById("trainings-empty"),
    currentSelection: document.getElementById("current-selection"),
    trainingArea: document.getElementById("training-area"),
    title: document.getElementById("tr-title"),
    date: document.getElementById("tr-date"),
    number: document.getElementById("tr-number"),
    category: document.getElementById("tr-category"),
    mainObjectiveBtn: document.getElementById("tr-main-objective-btn"),
    planned: document.getElementById("tr-planned"),
    players: document.getElementById("tr-players"),
    coach1: document.getElementById("tr-coach1"),
    coach2: document.getElementById("tr-coach2"),
    coach3: document.getElementById("tr-coach3"),
    visibility: document.getElementById("tr-visibility"),
    language: document.getElementById("tr-language"),
    durationBanner: document.getElementById("duration-banner"),
    notebookFilter: document.getElementById("notebook-filter"),
    createdByFilter: document.getElementById("add-exercise-createdby-filter"),
    addExerciseListCard: document.getElementById("add-exercise-list-card"),
    addExerciseListEmpty: document.getElementById("add-exercise-list-empty"),
    sessionBody: document.getElementById("session-exercises-body"),
    sessionEmpty: document.getElementById("session-empty"),
    catSummary: document.getElementById("tr-cat-summary"),
    matSummary: document.getElementById("tr-mat-summary"),
    objSummary: document.getElementById("tr-obj-summary"),
    attendanceBody: document.getElementById("attendance-body"),
    ratingStars: document.getElementById("rating-stars"),
    comments: document.getElementById("tr-comments"),
    nextNotes: document.getElementById("tr-next"),
    msg: document.getElementById("msg"),
  };

  // ============================================================================
  // 2. LISTS AND STATE
  // Fixed lists, the selected club and team, and the session being edited.
  // ============================================================================

  const SESSION_CATEGORIES = ["U6", "U8", "U10", "U12", "U14", "U16", "U18", "U20", "Seniors", "Adults"];
  // CATEGORIES/CATEGORY_ICONS vienen de exercise-categories.js (compartido).
  const MATERIALS = ["Balls","Cones","Marker cones","Rings","Coordination ladder","Bibs","Sticks","Chairs","Resistance bands","Benches","Mats","Ropes","Other"];
  const AGE_GROUPS = ["U6","U7","U8","U9","U10","U11","U12","U13","U14","U15","U16","U17","U18","U19","U20","Seniors","All ages"];

  let currentOrgId = null;
  let myOrgIds = new Set(); // 2026-09-30: todos mis clubes activos, ver pivotFilterVisibleRows en org-switcher.js
  let currentUserId = null;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let currentSeason = null, currentTeam = null, currentTeamCategory = "", currentTeamGender = "";
  let logoRequestToken = 0;

  // A petición de Dani: dos equipos del mismo club pueden llamarse igual
  // (p.ej. "DEL basket Saint Sulpice" en U8 y en U10) -- el PDF del
  // "notebook" completo de temporada usaba solo el nombre del equipo y
  // podía pisarse entre categorías. Esta función arma un nombre que incluye
  // también categoría y género cuando existen.
  function teamFileLabel() {
    return [currentTeam, currentTeamCategory, currentTeamGender ? _t(currentTeamGender) : ""].filter(Boolean).join(" ");
  }
  let currentTrainingId = null;
  let currentTrainingOwned = true; // false para una sesión compartida de otro club (solo lectura)
  let currentTranslationGroupId = null;
  let teamPlayers = [];
  let allExercises = [];
  let creatorNames = {}; // user_id -> full_name, para el filtro "Created by" y el "by <nombre>" de cada fila (mismo patrón que library.html/exercises.html)
  let sessionExercises = []; // { exercise_id, name, duration_minutes, key_points, session_variants }
  // player_id -> { id, status } | undefined -- misma tabla "attendance" que Match day y Attendance
  // (antes era player_id -> boolean, tabla aparte "training_attendance"; ver ronda 18).
  let attendance = {};
  let allNotebooks = [];
  let usageCounts = {};
  let sessionRating = 0;
  let expandedRowIdx = null; // quelle ligne du plan a son éditeur time/points/variants ouvert

  // ============================================================================
  // 3. SESSION OBJECTIVE AND RATING
  // Message bar, main-objective list and the 0-5 stars of the session.
  // ============================================================================

  // A petición de Dani (2026-09): añadir un ejercicio desde "Add from
  // library" no debería saltar arriba del todo a enseñar el mensaje --
  // ya se ve al momento en la propia tabla "Exercises in this session",
  // justo debajo. Ese fix de entonces solo cubría ESE caso (`{ scroll:
  // false }`), dejando "el resto de mensajes (guardar, errores...)" con
  // el salto de siempre -- justo lo que Dani volvió a pedir arreglar
  // ahora (2026-10-04, voz): "cuando des a salvar, que te vuelve para
  // arriba". Con .msg ya flotando fijo (ver su CSS más arriba), ningún
  // mensaje necesita scrollIntoView nunca más -- se deja `opts` en la
  // firma (y se sigue aceptando `{ scroll: false }` sin romper nada) por
  // si algún día hace falta, pero ya no hace nada por sí solo.
  function showMessage(text, type, opts) {
    els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type;
  }

  SESSION_CATEGORIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c; opt.textContent = c;
    els.category.appendChild(opt);
  });

  // "Main objective" reutiliza CATEGORIES (Warm-up, Shooting, Defense...),
  // ya cargado desde exercise-categories.js -- mismo enfoque que usan los
  // ejercicios, para no tener dos vocabularios distintos en la misma app.
  // A petición de Dani, 2026-09-29 (tercera vuelta): ahora es un
  // .filter-dropdown/.multiselect (checkboxes), no un <select> de una sola
  // opción -- mismas buildMultiselect/toggleAddExerciseFilterDropdown/
  // outside-click-closer que ya usan los filtros de Categoría/Edad más
  // abajo (definidas más adelante en este mismo script, pero las funciones
  // declaradas con "function" quedan disponibles en todo el bloque).
  buildMultiselect("tr-main-objective-options", CATEGORIES, updateMainObjectiveLabel);
  function updateMainObjectiveLabel() {
    const count = checkedValues("tr-main-objective-options").length;
    els.mainObjectiveBtn.textContent = count ? `${count} selected ▾` : "All ▾";
  }
  document.getElementById("tr-main-objective-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    toggleAddExerciseFilterDropdown("tr-main-objective-options");
  });

  // -----------------------------------------------------------------------
  // Étoiles cliquables pour "comment ça s'est passé" -- 0 à 5, uniquement
  // dans "Post-session feedback", jamais mélangé avec la préparation.
  // -----------------------------------------------------------------------
  function renderRatingStars() {
    els.ratingStars.innerHTML = "";
    for (let i = 1; i <= 5; i++) {
      const star = document.createElement("span");
      star.textContent = i <= sessionRating ? "★" : "☆";
      star.style.color = i <= sessionRating ? "var(--accent)" : "var(--line)";
      star.addEventListener("click", () => { sessionRating = (sessionRating === i) ? 0 : i; renderRatingStars(); });
      els.ratingStars.appendChild(star);
    }
  }
  renderRatingStars();

  document.getElementById("feedback-toggle-link").addEventListener("click", (e) => {
    e.preventDefault();
    const section = document.getElementById("feedback-section");
    const open = section.style.display === "block";
    section.style.display = open ? "none" : "block";
    e.target.textContent = open ? "▸ Post-session feedback (fill in after it happened)" : "▾ Post-session feedback (fill in after it happened)";
  });

  // ============================================================================
  // 4. POST-SESSION FEEDBACK
  // Short questions and a verdict per exercise. If the database does not have these tables yet, the
  // block stays hidden.
  // ============================================================================

  // =======================================================================
  // Feedback cuantificable (step97): cuestionario de sesión (respuestas de un
  // toque) + valoración por ejercicio (funcionó / ajustar / descartar + motivos
  // + nota corta). Las estrellas, comentarios e ideas de siempre no cambian.
  // Todo opcional: nada de lo nuevo se guarda si no se toca.
  // =======================================================================
  let feedbackOk = true, feedbackProbe = null;
  let sessionAnswers = {};   // { times, goal, understood, improvement, intensity, energy (1-5), minutes, incidents: [] }
  const FB_YES = () => [["yes", _t("Yes")], ["partly", _t("In part")], ["no", _t("No")]];
  const FB_QUESTIONS = () => [
    { k: "times", label: _t("Did you keep to the planned times?"), opts: [["yes", _t("Yes")], ["mostly", _t("Mostly")], ["no", _t("No")]] },
    { k: "goal", label: _t("Did you reach the main objective of the session?"), opts: FB_YES() },
    { k: "understood", label: _t("Did they understand the explanations the first time?"), opts: FB_YES() },
    { k: "improvement", label: _t("Did you see improvement in what you were working on?"), opts: [["yes", _t("Yes")], ["little", _t("A little")], ["no", _t("No")], ["early", _t("Too early to say")]] },
    { k: "intensity", label: _t("Intensity"), opts: [["low", _t("Low")], ["right", _t("Right")], ["high", _t("High")]] },
  ];
  const FB_INCIDENTS = () => [["material", _t("Material")], ["court", _t("Court / space")], ["few_players", _t("Few players")], ["late_start", _t("Late start")], ["injuries", _t("Injuries")], ["weather", _t("Weather")]];
  const FB_VERDICTS = () => [["worked", "✓ " + _t("Worked")], ["adjust", "~ " + _t("Adjust")], ["drop", "✕ " + _t("Drop")]];
  const FB_REASONS = () => [["too_easy", _t("Too easy")], ["too_hard", _t("Too hard")], ["long_explanation", _t("Long explanation")], ["too_little_time", _t("Too little time")], ["queues", _t("Long queues")], ["no_material", _t("Missing material")], ["not_engaging", _t("Didn't engage them")], ["group_level", _t("Group level")]];

  function fbEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  // Botones de elección: uno activo a la vez (un segundo clic lo quita) o varios (multi).
  function fbPills(options, isActive, onToggle, extraCls) {
    const wrap = fbEl("div", "fb-pills");
    options.forEach(([v, label]) => {
      const b = fbEl("button", "fb-pill" + (extraCls ? " " + extraCls(v) : "") + (isActive(v) ? " active" : ""), label);
      b.type = "button"; b.dataset.v = v; b.disabled = !currentTrainingOwned; b.setAttribute("aria-pressed", isActive(v) ? "true" : "false");
      b.addEventListener("click", () => onToggle(v));
      wrap.appendChild(b);
    });
    return wrap;
  }
  function renderFeedbackQuestions() {
    const box = document.getElementById("fb-questions"); if (!box) return;
    box.innerHTML = "";
    FB_QUESTIONS().forEach((q) => {
      const row = fbEl("div", "fb-row"); row.appendChild(fbEl("div", "fb-q", q.label));
      row.appendChild(fbPills(q.opts, (v) => sessionAnswers[q.k] === v, (v) => { if (sessionAnswers[q.k] === v) delete sessionAnswers[q.k]; else sessionAnswers[q.k] = v; renderFeedbackQuestions(); }));
      box.appendChild(row);
    });
    const en = fbEl("div", "fb-row"); en.appendChild(fbEl("div", "fb-q", _t("Energy and attitude of the group")));
    en.appendChild(fbPills([1, 2, 3, 4, 5].map((n) => [String(n), String(n)]), (v) => String(sessionAnswers.energy) === v, (v) => { if (String(sessionAnswers.energy) === v) delete sessionAnswers.energy; else sessionAnswers.energy = Number(v); renderFeedbackQuestions(); }));
    box.appendChild(en);
    const mn = fbEl("div", "fb-row"); mn.appendChild(fbEl("div", "fb-q", _t("Actual length (minutes)")));
    const inp = fbEl("input", "fb-min"); inp.type = "number"; inp.min = "0"; inp.max = "300"; inp.step = "1"; inp.id = "fb-minutes"; inp.disabled = !currentTrainingOwned;
    inp.value = sessionAnswers.minutes != null ? sessionAnswers.minutes : "";
    inp.addEventListener("input", () => { const v = parseInt(inp.value, 10); if (Number.isFinite(v) && v >= 0 && v <= 300) sessionAnswers.minutes = v; else delete sessionAnswers.minutes; });
    mn.appendChild(inp); box.appendChild(mn);
    const inc = fbEl("div", "fb-row"); inc.appendChild(fbEl("div", "fb-q", _t("Incidents")));
    inc.appendChild(fbPills(FB_INCIDENTS(), (v) => (sessionAnswers.incidents || []).includes(v), (v) => {
      const cur = new Set(sessionAnswers.incidents || []); if (cur.has(v)) cur.delete(v); else cur.add(v);
      if (cur.size) sessionAnswers.incidents = [...cur]; else delete sessionAnswers.incidents; renderFeedbackQuestions();
    }));
    box.appendChild(inc);
  }
  function renderFeedbackExercises() {
    const box = document.getElementById("fb-exercises"); if (!box) return;
    box.innerHTML = "";
    const rated = sessionExercises.map((se, i) => ({ se, i })).filter((x) => x.se.exercise_id && !x.se.is_pause && !x.se.is_match && !x.se.is_freetext);
    if (!rated.length) { const p = fbEl("p", "hint", _t("Add exercises from the library to rate them here.")); p.style.cssText = "font-size:12.5px; color:var(--muted); margin:0;"; box.appendChild(p); return; }
    rated.forEach(({ se }) => {
      const fb = se.fb || {};
      const wrap = fbEl("div", "fb-ex"), head = fbEl("div", "fb-ex-head");
      const nm = fbEl("div", "fb-ex-name", se.name || ""); nm.setAttribute("data-i18n-skip", ""); head.appendChild(nm);
      head.appendChild(fbPills(FB_VERDICTS(), (v) => fb.verdict === v, (v) => {
        if (fb.verdict === v) se.fb = null;
        else se.fb = { verdict: v, reasons: v === "worked" ? [] : (fb.reasons || []).slice(), note: fb.note || "" };
        renderFeedbackExercises();
      }, (v) => "v-" + v));
      wrap.appendChild(head);
      if (fb.verdict) {
        const more = fbEl("div", "fb-ex-more");
        if (fb.verdict !== "worked") {
          more.appendChild(fbPills(FB_REASONS(), (v) => (fb.reasons || []).includes(v), (v) => {
            const cur = new Set(se.fb.reasons || []); if (cur.has(v)) cur.delete(v); else cur.add(v); se.fb.reasons = [...cur]; renderFeedbackExercises();
          }));
        }
        const note = fbEl("input"); note.type = "text"; note.maxLength = 300; note.value = fb.note || ""; note.placeholder = _t("Short note (optional)"); note.disabled = !currentTrainingOwned;
        note.addEventListener("input", () => { if (se.fb) se.fb.note = note.value; });
        more.appendChild(note); wrap.appendChild(more);
      }
      box.appendChild(wrap);
    });
  }
  // Lo que se envía al guardar: respuestas (solo las contestadas) + una fila por ejercicio con veredicto.
  function collectFeedback() {
    const answers = {};
    Object.keys(sessionAnswers).forEach((k) => { const v = sessionAnswers[k]; if (v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)) answers[k] = v; });
    if (Object.keys(answers).length) answers.v = 1;
    const rows = [];
    sessionExercises.forEach((se, i) => {
      if (!se.fb || !se.fb.verdict || !se.exercise_id || se.is_pause || se.is_match || se.is_freetext) return;
      rows.push({ exercise_id: se.exercise_id, position: i, verdict: se.fb.verdict, reasons: se.fb.verdict === "worked" ? [] : (se.fb.reasons || []), note: (se.fb.note || "").trim().slice(0, 300) });
    });
    return { answers, rows };
  }
  function hasNewFeedback() { const f = collectFeedback(); return Object.keys(f.answers).length > 0 || f.rows.length > 0; }
  function syncFeedbackAvailability() {
    const miss = document.getElementById("fb-missing"); if (miss) miss.style.display = feedbackOk ? "none" : "block";
    ["fb-q-wrap", "fb-ex-wrap"].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = feedbackOk ? "" : "none"; });
  }
  // ¿existen ya las tablas de step97? Sin ellas se esconde lo nuevo y todo lo demás funciona igual.
  async function probeFeedback() {
    if (!feedbackProbe) feedbackProbe = (async () => { const r = await supabaseClient.from("training_feedback").select("training_id").limit(1); feedbackOk = !r.error; syncFeedbackAvailability(); return feedbackOk; })();
    return feedbackProbe;
  }
  function setFeedbackOpen(open) {
    document.getElementById("feedback-section").style.display = open ? "block" : "none";
    document.getElementById("feedback-toggle-link").textContent = open ? "▾ Post-session feedback (fill in after it happened)" : "▸ Post-session feedback (fill in after it happened)";
  }
  // Carga cuestionario y valoraciones de un entreno y las reparte sobre los ejercicios del plan: por ejercicio de la
  // biblioteca (la fila del plan cambia de id en cada guardado), prefiriendo la misma posición si el ejercicio se repite.
  async function loadFeedbackFor(trainingId) {
    sessionAnswers = {}; sessionExercises.forEach((se) => { se.fb = null; });
    await probeFeedback();
    if (feedbackOk) {
      const [qr, er] = await Promise.all([
        supabaseClient.from("training_feedback").select("answers").eq("training_id", trainingId).maybeSingle(),
        supabaseClient.from("training_exercise_feedback").select("exercise_id, position, verdict, reasons, note").eq("training_id", trainingId).order("position"),
      ]);
      if (qr && qr.data && qr.data.answers && typeof qr.data.answers === "object") {
        const a = qr.data.answers;
        FB_QUESTIONS().forEach((q) => { if (q.opts.some((o) => o[0] === a[q.k])) sessionAnswers[q.k] = a[q.k]; });
        if (Number.isInteger(a.energy) && a.energy >= 1 && a.energy <= 5) sessionAnswers.energy = a.energy;
        if (Number.isInteger(a.minutes) && a.minutes >= 0 && a.minutes <= 300) sessionAnswers.minutes = a.minutes;
        const inc = Array.isArray(a.incidents) ? a.incidents.filter((x) => FB_INCIDENTS().some((o) => o[0] === x)) : [];
        if (inc.length) sessionAnswers.incidents = inc;
      }
      const taken = new Set();
      ((er && er.data) || []).forEach((r) => {
        if (!r.exercise_id) return;
        let idx = -1;
        if (sessionExercises[r.position] && sessionExercises[r.position].exercise_id === r.exercise_id && !taken.has(r.position)) idx = r.position;
        else idx = sessionExercises.findIndex((se, i) => se.exercise_id === r.exercise_id && !taken.has(i));
        if (idx < 0) return;
        taken.add(idx);
        sessionExercises[idx].fb = { verdict: r.verdict, reasons: Array.isArray(r.reasons) ? r.reasons.slice() : [], note: r.note || "" };
      });
    }
    renderFeedbackQuestions(); renderFeedbackExercises();
    if (hasNewFeedback()) setFeedbackOpen(true);
  }

  // ============================================================================
  // 5. CLUB AND PERMISSIONS
  // Finds the club and the user's role.
  // ============================================================================

  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller").eq("id", userData.user.id).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    // Dani, 2026-09-30 ("de nuevo salen los pinches carnales" / "aparecen en
    // otros clubes" / "es un problema de seguridad"): faltaba
    // .eq("user_id", ...) aquí -- ver el mismo comentario en
    // settings.html/loadOrgAndLogo. Sin este filtro, un platform controller
    // recibía aquí la fila de CUALQUIER club de la plataforma, no solo los
    // suyos, y este selector los trataba todos como "mis clubes".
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

  // ============================================================================
  // 6. SESSION IDEAS
  // Adds a ready-made idea or activity to the plan.
  // ============================================================================

  // ---------------------------------------------------------------------------
  // «Ideas para el siguiente entreno» con un pequeño menú (Dani, 2026-12-07): en vez de escribirlo todo, un pop-up
  // pregunta qué quieres trabajar, con qué ejercicio y qué harías con él, y lo añade como una línea al cuadro de ideas
  // (el texto se guarda igual que siempre, sin cambios en la base de datos).
  // ---------------------------------------------------------------------------
  const IDEA_ACTIONS = ["Repeat it", "Make it easier", "Make it harder", "Adjust it", "Spend more time on it", "Spend less time on it", "Try a new one", "Drop it"];
  function openIdeaDialog() {
    if (document.getElementById("idea-overlay")) return;
    const T = (k, v) => (typeof _t === "function" ? _t(k, v) : k);
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const overlay = mk("div", "idea-overlay"); overlay.id = "idea-overlay";
    const box = mk("div", "idea-box"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.appendChild(mk("h3", null, T("Add an idea for next time")));
    box.appendChild(mk("p", "idea-sub", T("Pick what you want to work on — everything is optional, but add at least one thing.")));

    // 1. Qué trabajar
    box.appendChild(mk("span", "idea-q", T("What would you like to work on?")));
    const themes = new Set();
    const chipsT = mk("div", "idea-chips");
    CATEGORIES.forEach((c) => {
      const b = mk("button", "idea-chip", (CATEGORY_ICONS[c] ? CATEGORY_ICONS[c] + " " : "") + T(c)); b.type = "button"; b.setAttribute("data-i18n-skip", "");
      b.addEventListener("click", () => { if (themes.has(c)) themes.delete(c); else themes.add(c); b.classList.toggle("on", themes.has(c)); fillExercises(); });
      chipsT.appendChild(b);
    });
    box.appendChild(chipsT);

    // 2. Qué ejercicio (filtrado por lo elegido arriba; los de esta sesión primero)
    box.appendChild(mk("span", "idea-q", T("Which exercise?")));
    const search = mk("input"); search.type = "text"; search.placeholder = T("Search an exercise…"); search.setAttribute("autocomplete", "off");
    const sel = mk("select"); sel.size = 6; sel.setAttribute("data-i18n-skip", "");
    box.appendChild(search); box.appendChild(sel);
    const inSession = () => sessionExercises.filter((se) => se.exercise_id && !se.is_pause && !se.is_match && !se.is_freetext);
    function fillExercises() {
      const q = search.value.trim().toLowerCase();
      const prev = sel.value;
      sel.innerHTML = "";
      const add = (parent, id, name) => { const o = document.createElement("option"); o.value = id; o.textContent = name; parent.appendChild(o); };
      add(sel, "", "— " + T("No specific exercise") + " —");
      const matches = (name, cats) => (!q || String(name).toLowerCase().includes(q)) && (!themes.size || (cats || []).some((c) => themes.has(c)));
      const seen = new Set();
      const g1 = document.createElement("optgroup"); g1.label = T("In this session");
      inSession().forEach((se) => {
        const ex = allExercises.find((e) => e.id === se.exercise_id);
        if (seen.has(se.exercise_id) || !matches(se.name || (ex && ex.name) || "", ex && ex.categories)) return;
        seen.add(se.exercise_id); add(g1, se.exercise_id, se.name || (ex && ex.name) || "");
      });
      if (g1.children.length) sel.appendChild(g1);
      const g2 = document.createElement("optgroup"); g2.label = T("From the library");
      allExercises.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))).forEach((e) => {
        if (seen.has(e.id) || !matches(e.name || "", e.categories)) return;
        add(g2, e.id, e.name || "");
      });
      if (g2.children.length) sel.appendChild(g2);
      if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
    }
    search.addEventListener("input", fillExercises);
    fillExercises();

    // 3. Qué harías
    box.appendChild(mk("span", "idea-q", T("What would you do?")));
    let action = "";
    const chipsA = mk("div", "idea-chips");
    IDEA_ACTIONS.forEach((a) => {
      const b = mk("button", "idea-chip", T(a)); b.type = "button";
      b.addEventListener("click", () => { action = action === a ? "" : a; [...chipsA.children].forEach((c, i) => c.classList.toggle("on", IDEA_ACTIONS[i] === action)); });
      chipsA.appendChild(b);
    });
    box.appendChild(chipsA);

    // 4. Nota
    box.appendChild(mk("span", "idea-q", T("A note (optional)")));
    const note = mk("input"); note.type = "text"; note.maxLength = 200; note.placeholder = T("e.g. shorter lines, more passes, add a defender");
    box.appendChild(note);
    const err = mk("p", "idea-err", T("Pick something to work on or an exercise, or write a note.")); box.appendChild(err);

    const actions = mk("div", "idea-actions");
    const cancel = mk("button", "btn btn-secondary", T("Cancel")); cancel.type = "button";
    const addBtn = mk("button", "btn btn-primary", T("Add idea")); addBtn.type = "button"; addBtn.id = "idea-add-confirm";
    actions.appendChild(cancel); actions.appendChild(addBtn); box.appendChild(actions);
    overlay.appendChild(box); document.body.appendChild(overlay);

    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); const b = document.getElementById("add-idea-btn"); if (b) b.focus(); };
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    cancel.addEventListener("click", close);
    addBtn.addEventListener("click", () => {
      const exId = sel.value, exName = exId ? (sel.options[sel.selectedIndex].textContent || "") : "";
      const n = note.value.replace(/\s+/g, " ").trim();
      if (!themes.size && !exId && !n) { err.style.display = "block"; return; }
      const parts = [];
      if (themes.size) parts.push(T("Work on") + ": " + CATEGORIES.filter((c) => themes.has(c)).map((c) => T(c)).join(", "));
      if (exId) parts.push(T("Exercise") + ": " + exName);
      if (action) parts.push(T(action));
      if (n) parts.push(n);
      const line = "• " + parts.join(" · ");
      const cur = els.nextNotes.value.replace(/\s+$/, "");
      els.nextNotes.value = (cur ? cur + "\n" : "") + line;
      els.nextNotes.dispatchEvent(new Event("input", { bubbles: true }));
      close();
      els.nextNotes.scrollIntoView({ block: "nearest" });
    });
    (chipsT.firstChild || search).focus();
  }
  document.getElementById("add-idea-btn").addEventListener("click", openIdeaDialog);

  // ============================================================================
  // 7. ADD FROM LIBRARY: LOADING AND FILTERS
  // Reads the exercises the user may see and filters them by text, category, age, language, author
  // or notebook.
  // ============================================================================

  async function loadExerciseOptions() {
    // 2026-09-30: mismo arreglo que exercises.html/library.html -- visible_exercises()
    // + pivotFilterVisibleRows, en vez de pedir la tabla entera y confiar en
    // que RLS ya la filtre bien (no lo hace para un platform controller, ni
    // para alguien con varios clubes -- ver org-switcher.js).
    // BUG arreglado (Dani, 2026-10-05, captura: "Add from library (8 of
    // 8)" en Training vs. "64 exercises found" en Library, mismo club):
    // esta lista de columnas (a diferencia de exercises.html/library.html,
    // que piden "*") se olvidaba `visibility` -- y pivotFilterVisibleRows
    // (org-switcher.js) decide si un ejercicio de OTRO club (como los 56
    // "Pivot Templates" compartidos, o cualquier ejercicio Community de
    // otro club) se enseña mirando justo ese campo
    // (`r.visibility === "community"`). Sin pedirlo, llegaba undefined,
    // nunca === "community", así que CUALQUIER ejercicio que no fuera
    // literalmente del club activo se descartaba en silencio -- sin
    // romper nada visualmente, solo enseñando muchos menos de los que
    // debería (8 propios, en vez de 8 propios + 56 plantillas
    // compartidas = 64, como sí mostraba Library con "*").
    const { data } = await supabaseClient
      .rpc("visible_exercises")
      .select("*") // "*" (como Library): así llega también court_types (tipo de pista de cada diagrama) sin romper si la columna aún no existe
      .order("name");
    allExercises = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    const { data: usageRows } = await supabaseClient.from("training_exercises").select("exercise_id");
    usageCounts = {};
    (usageRows || []).forEach((r) => { if (r.exercise_id) usageCounts[r.exercise_id] = (usageCounts[r.exercise_id] || 0) + 1; });

    // "Created by" (ronda 42, Dani por voz: "el filtro de creado por... y
    // añadir los que están disponibles para todo el mundo... y gente en
    // concreto") -- mismo patrón que library.html/exercises.html: una
    // consulta aparte a profiles (no hay relación de clave foránea
    // garantizada desde exercises.created_by). Para alguien de OTRO club
    // (un ejercicio de mi asociación o de la Community), la política de
    // profiles solo deja ver el perfil si es compañero de club, admin de
    // plataforma o validador -- esos casos simplemente no añaden nombre
    // aquí (creatorNames[id] queda sin definir) y el filtro/etiqueta los
    // omite sin romper nada, igual que ya hacen esas otras páginas.
    const creatorIds = Array.from(new Set(allExercises.map((e) => e.created_by).filter(Boolean)));
    creatorNames = {};
    if (creatorIds.length) {
      const { data: creators } = await supabaseClient.from("profiles").select("id, full_name").in("id", creatorIds);
      (creators || []).forEach((p) => { creatorNames[p.id] = p.full_name; });
    }
    populateCreatedByFilterOptions();
    populateExerciseSelect();
  }

  // Opciones del desplegable "Created by": los 4 ámbitos de siempre (Me /
  // Whole club / My association / Everyone) -- solo los que de verdad
  // tienen algún ejercicio detrás, para no enseñar un hueco vacío -- más,
  // debajo de una línea separadora, una entrada por cada persona concreta
  // de la que se ve el nombre (creatorNames), pedido explícito de Dani
  // ("la persona... en concreto").
  function populateCreatedByFilterOptions() {
    const sel = els.createdByFilter;
    const prevValue = sel.value;
    const hasMine = allExercises.some((e) => e.created_by === currentUserId);
    const hasClub = allExercises.some((e) => e.organization_id === currentOrgId && e.created_by !== currentUserId);
    const hasAssociation = allExercises.some((e) => e.organization_id !== currentOrgId && e.visibility === "association");
    const hasCommunity = allExercises.some((e) => e.visibility === "community");
    let html = `<option value="">Everyone</option>`;
    if (hasMine) html += `<option value="mine">👤 Me</option>`;
    if (hasClub) html += `<option value="club">👥 My club</option>`;
    if (hasAssociation) html += `<option value="association">🤝 My association</option>`;
    if (hasCommunity) html += `<option value="community">🌐 Everyone (Community)</option>`;
    const people = Array.from(new Set(allExercises.map((e) => e.created_by).filter((id) => id && creatorNames[id])))
      .sort((a, b) => creatorNames[a].localeCompare(creatorNames[b]));
    if (people.length) {
      html += `<optgroup label="Specific person">` + people.map((id) => `<option value="person:${id}">${escapeHtml(creatorNames[id])}</option>`).join("") + `</optgroup>`;
    }
    sel.innerHTML = html;
    // Si lo elegido sigue existiendo entre las opciones nuevas, se
    // mantiene (p.ej. al cambiar de notebook) -- si no, vuelve a "Everyone"
    // en vez de quedarse en un valor que ya no está en la lista.
    sel.value = Array.from(sel.options).some((o) => o.value === prevValue) ? prevValue : "";
  }

  // Remplit "Add from library" -- filtré par notebook si un est choisi dans
  // "Filter by notebook", et maintenant aussi par difficulté/langue/
  // catégorie/âge/favoris (a petición de Dani: "es imposible de encontrar
  // nada" -- mismo patrón de filtros que ya usaban Library y el editor de
  // Notebooks, ver buildMultiselect/checkedValues más abajo).
  function addExerciseFilterCheckedValues(containerId) {
    return Array.from(document.querySelectorAll(`#${containerId} input:checked`)).map((cb) => cb.value);
  }
  function populateExerciseSelect() {
    updateAddExerciseFilterDropdownLabels();
    const notebookId = els.notebookFilter.value;
    const allowedIds = notebookId ? new Set((notebookExerciseIds[notebookId] || [])) : null;
    const text = document.getElementById("add-exercise-search").value.toLowerCase().trim();
    const diff = document.getElementById("add-exercise-difficulty-filter").value;
    const lang = document.getElementById("add-exercise-language-filter").value;
    const cats = addExerciseFilterCheckedValues("add-exercise-category-filter");
    const ages = addExerciseFilterCheckedValues("add-exercise-age-filter");
    const favOnly = document.getElementById("add-exercise-favorites-filter").checked;
    // "Created by" (ronda 42) -- "mine"/"club"/"association"/"community"
    // son los mismos 4 ámbitos que ya usa pivotFilterVisibleRows, más
    // "person:<id>" para una persona concreta (ver populateCreatedByFilterOptions).
    const createdBy = els.createdByFilter.value;
    const shown = allExercises
      .filter((e) => !allowedIds || allowedIds.has(e.id))
      .filter((e) => {
        if (!text) return true;
        const hay = [e.number, e.name, (e.categories || []).join(" "), (e.material || []).join(" "), (e.objectives || []).join(" "), e.description, e.variants].join(" ").toLowerCase();
        return hay.includes(text);
      })
      .filter((e) => !diff || String(e.difficulty) === diff)
      .filter((e) => !lang || (e.language || "en") === lang)
      .filter((e) => cats.length === 0 || cats.every((c) => (e.categories || []).includes(c)))
      .filter((e) => ages.length === 0 || ages.every((a) => (e.age || []).includes(a)))
      .filter((e) => !favOnly || e.favorite)
      .filter((e) => !createdBy || createdBy !== "mine" || e.created_by === currentUserId)
      .filter((e) => !createdBy || createdBy !== "club" || (e.organization_id === currentOrgId && e.created_by !== currentUserId))
      .filter((e) => !createdBy || createdBy !== "association" || (e.organization_id !== currentOrgId && e.visibility === "association"))
      .filter((e) => !createdBy || createdBy !== "community" || e.visibility === "community")
      .filter((e) => !createdBy || !createdBy.startsWith("person:") || e.created_by === createdBy.slice("person:".length));

    els.addExerciseListCard.innerHTML = "";
    els.addExerciseListEmpty.style.display = shown.length === 0 ? "block" : "none";
    shown.forEach((e) => {
      const row = document.createElement("div");
      row.className = "list-row";
      const catIcons = (e.categories || []).map((c) => CATEGORY_ICONS[c] || "").filter(Boolean).join(" ");
      const ageText = (e.age || []).join(", ");
      const langCode = (e.language || "en").toUpperCase();
      const used = usageCounts[e.id] || 0;
      const creatorName = e.created_by ? creatorNames[e.created_by] : null;
      row.innerHTML = `
        <div style="min-width:0;">
          <div class="name">${escapeHtml(e.name)}</div>
          <div class="meta">${catIcons ? `<span class="category-icon">${catIcons}</span>` : ""}${escapeHtml((e.categories || []).join(", "))}${ageText ? ` · ${escapeHtml(ageText)}` : ""}</div>
          ${creatorName ? `<div class="meta" style="color:var(--muted); font-size:11px; margin-top:2px;">by ${escapeHtml(creatorName)}</div>` : ""}
        </div>
        <div class="lang-badge-slot"><span class="lang-pill-single">${langCode}</span></div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          <span class="stars">${"★".repeat(e.difficulty || 1)}${"☆".repeat(3 - (e.difficulty || 1))}</span>
          <span class="usage">${used === 0 ? "never used" : `${used}×`}</span>
        </div>
        <span class="add-plus" title="Add to this session">+</span>
      `;
      // A petición de Dani: clicar la fila abre una vista previa del
      // ejercicio en vez de añadirlo directamente; el botón "+" conserva
      // el añadido instantáneo de un solo clic (stopPropagation para que
      // no abra también el popup).
      row.addEventListener("click", () => openExercisePreview(e.id));
      row.querySelector(".add-plus").addEventListener("click", (ev) => {
        ev.stopPropagation();
        addExerciseToSession(e.id);
      });
      els.addExerciseListCard.appendChild(row);
    });
    const countLabel = document.getElementById("add-exercise-count");
    if (countLabel) countLabel.textContent = allExercises.length ? `(${shown.length} of ${allExercises.length})` : "";
  }
  els.notebookFilter.addEventListener("change", populateExerciseSelect);
  buildMultiselect("add-exercise-category-filter", CATEGORIES, populateExerciseSelect);
  buildMultiselect("add-exercise-age-filter", AGE_GROUPS, populateExerciseSelect);
  ["add-exercise-difficulty-filter", "add-exercise-language-filter", "add-exercise-favorites-filter", "add-exercise-createdby-filter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", populateExerciseSelect);
  });
  document.getElementById("add-exercise-search").addEventListener("input", populateExerciseSelect);
  document.getElementById("add-exercise-reset-filters-btn").addEventListener("click", () => {
    document.getElementById("add-exercise-search").value = "";
    document.getElementById("add-exercise-difficulty-filter").value = "";
    // El idioma NO se resetea aquí a propósito -- mismo criterio que en la
    // Library, para no volver a mezclar los idiomas de golpe.
    document.querySelectorAll("#add-exercise-category-filter input, #add-exercise-age-filter input").forEach((cb) => (cb.checked = false));
    document.getElementById("add-exercise-favorites-filter").checked = false;
    els.createdByFilter.value = "";
    populateExerciseSelect();
  });

  // Category/Age -- desplegables cerrados por defecto, mismo mecanismo que
  // Library (a petición de Dani: "exactamente el mismo módulo de filtro
  // que en library").
  function toggleAddExerciseFilterDropdown(panelId) {
    const panel = document.getElementById(panelId);
    const wasOpen = panel.classList.contains("open");
    document.querySelectorAll(".multiselect.open").forEach((p) => p.classList.remove("open"));
    if (!wasOpen) panel.classList.add("open");
  }
  document.getElementById("add-exercise-category-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleAddExerciseFilterDropdown("add-exercise-category-filter"); });
  document.getElementById("add-exercise-age-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleAddExerciseFilterDropdown("add-exercise-age-filter"); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".filter-dropdown")) document.querySelectorAll(".multiselect.open").forEach((p) => p.classList.remove("open"));
  });
  function updateAddExerciseFilterDropdownLabels() {
    const catCount = addExerciseFilterCheckedValues("add-exercise-category-filter").length;
    const ageCount = addExerciseFilterCheckedValues("add-exercise-age-filter").length;
    document.getElementById("add-exercise-category-filter-btn").textContent = catCount ? `Category (${catCount}) ▾` : "Category ▾";
    document.getElementById("add-exercise-age-filter-btn").textContent = ageCount ? `Age (${ageCount}) ▾` : "Age ▾";
  }

  // ============================================================================
  // 8. ADD FROM LIBRARY: NOTEBOOKS AND TICK-LISTS
  // Limits the list to one notebook, and builds the shared tick-lists.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Notebooks -- des listes toutes prêtes d'exercices, groupées par thème
  // (pas par saison/équipe). La gestión (crear/editar/borrar/exportar) vive
  // ahora en Library (ronda 22/23, a petición de Dani) -- aquí solo se leen,
  // para poder FILTRAR "Add from library" por un notebook ya creado.
  // -----------------------------------------------------------------------
  let notebookExerciseIds = {}; // notebook_id -> [exercise_id, ...]

  async function loadNotebooks() {
    // 2026-09-30: mismo arreglo que library.html -- visible_notebooks() +
    // pivotFilterVisibleRows.
    const { data, error } = await supabaseClient.rpc("visible_notebooks").select("*").order("name");
    if (error) { console.error("loadNotebooks error:", error); return; }
    allNotebooks = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    const { data: links } = await supabaseClient.from("notebook_exercises").select("notebook_id, exercise_id").order("position");
    notebookExerciseIds = {};
    (links || []).forEach((l) => { (notebookExerciseIds[l.notebook_id] = notebookExerciseIds[l.notebook_id] || []).push(l.exercise_id); });
    renderNotebookFilterOptions();
  }

  function renderNotebookFilterOptions() {
    const current = els.notebookFilter.value;
    els.notebookFilter.innerHTML = '<option value="">All exercises</option>';
    allNotebooks.forEach((n) => {
      const opt = document.createElement("option");
      opt.value = n.id; opt.textContent = n.name;
      els.notebookFilter.appendChild(opt);
    });
    els.notebookFilter.value = current;
    populateExerciseSelect();
  }

  // "Add from library" (más abajo, al construir una sesión) sigue usando
  // su propio multiselect de Category/Age -- función genérica, no
  // específica de notebooks (la gestión de notebooks en sí vive en Library
  // desde la ronda 22/23).
  function buildMultiselect(containerId, options, onChange) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    options.forEach((opt) => {
      const label = document.createElement("label");
      label.innerHTML = `<input type="checkbox" value="${opt}" /> ${opt}`;
      label.querySelector("input").addEventListener("change", onChange);
      el.appendChild(label);
    });
  }
  function checkedValues(containerId) {
    return Array.from(document.querySelectorAll(`#${containerId} input:checked`)).map((cb) => cb.value);
  }

  // ============================================================================
  // 9. TEAM AND SEASON PICKER
  // Selector bar, team card, and edit or delete the team.
  // ============================================================================

  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) {
      showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error");
      console.error("loadTree error:", error);
      return;
    }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(data, teamRows);

    // Igual que en Roster: si todavía no hay nada elegido, se recupera el
    // último equipo usado en este club (compartido entre Roster/Attendance/
    // Match day/etc. via la misma key de localStorage), o si no hay nada
    // guardado, el primero disponible.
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
        await loadTree(); await loadTeamPlayers(); await loadTrainingsList();
        showMessage("Team updated.", "success");
      },
    });
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeamSeason(currentSeason, currentTeam, currentTeamCategory));

  async function deleteTeamSeason(season, team, category) {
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

    const { data: stillExists } = await supabaseClient.from("players").select("id").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    const { data: stillExistsTeams } = await supabaseClient.from("teams").select("season").eq("organization_id", currentOrgId).eq("team", team).limit(1);
    if ((!stillExists || stillExists.length === 0) && (!stillExistsTeams || stillExistsTeams.length === 0)) {
      try { await resetTeamLogoToBall(supabaseClient, currentOrgId, team); } catch (e) { /* no bloquea el borrado del equipo */ }
    }

    if (season === currentSeason && team === currentTeam && (category || "") === (currentTeamCategory || "")) {
      currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = "";
      els.trainingArea.style.display = "none";
      els.currentSelection.textContent = "Pick a season/team above.";
    }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
  }

  // ============================================================================
  // 10. EXAMPLE TEAMS
  // Adds or removes demo teams.
  // ============================================================================

  async function loadExampleTeam(key) {
    const ex = EXAMPLE_TEAMS[key];
    if (!currentOrgId) { showMessage("Pick a season/team above first.", "error"); return; }
    if (!await pivotConfirm(`Add ${ex.players.length} example players (${ex.team}, ${ex.season}) to your club?`)) return;
    try {
      await supabaseClient.from("players").delete()
        .eq("organization_id", currentOrgId).eq("season", ex.season).eq("team", ex.team);
      const rows = ex.players.map((p) => ({ ...p, organization_id: currentOrgId, season: ex.season, team: ex.team }));
      const { error } = await supabaseClient.from("players").insert(rows);
      if (error) throw error;
      showMessage(_t(`{n} example players loaded — pick "{team}" under "{season}" above to start.`, { n: ex.players.length, team: ex.team, season: ex.season }), "success");
      await loadTree();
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
      currentSeason = null; currentTeam = null; currentTeamCategory = ""; currentTeamGender = "";
      els.trainingArea.style.display = "none";
      els.currentSelection.textContent = "Pick a season/team above.";
    }
    showMessage("Example data removed.", "success");
    await loadTree();
  }

  renderExampleDataCard("example-data-card", { onLoad: loadExampleTeam, onRemove: removeExampleTeam });

  // ============================================================================
  // 11. CHANGING TEAM
  // Loads the players and the sessions of another team.
  // ============================================================================

  async function selectSeasonTeam(season, team) {
    currentSeason = season; currentTeam = team;
    els.currentSelection.textContent = `${team} — ${season}`;
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada si el storage está lleno/bloqueado */ }
    els.trainingArea.style.display = "none";
    currentTrainingId = null;
    await loadTree();
    await loadTeamPlayers();
    await loadTrainingsList();
  }

  async function loadTeamPlayers() {
    const { data } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("id, first_name, last_name")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam)
        .eq("active", true),
      currentTeamCategory
    ), currentTeamGender).order("last_name");
    teamPlayers = data || [];
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = teamPlayers.length;
  }

  // ============================================================================
  // 12. LIST OF SESSIONS
  // Draws the sessions and suggests the next number.
  // ============================================================================

  let allTrainingsCache = [];

  async function loadTrainingsList() {
    // Dani, 2026-09-30 ("en mi otro equipo, en Dell... esos son los
    // entrenamientos de Dell, no los tengo compartidos... no deberían de
    // verse"): antes se pedía la tabla "trainings" entera (sin filtrar por
    // círculo de partage) y se enseñaba como "Shared by other clubs"
    // CUALQUIER fila de otro club -- incluidas las de Dani mismo en SU
    // OTRO club, con visibility='team' (nunca pensadas para salir de ahí).
    // visible_trainings() (función nueva en la base de datos) ya filtra
    // por los 4 círculos reales SIN el atajo de platform controller;
    // pivotFilterVisibleRows (org-switcher.js) quita además cualquier fila
    // de mi PROPIO otro club -- no es "compartida por otro club", es mi
    // propio club en otro sitio, no debe aparecer aquí en absoluto.
    const { data, error } = await supabaseClient
      .rpc("visible_trainings")
      .select("id, date, title, visibility, organization_id, season, team, number, team_category, team_gender")
      .order("date", { ascending: false });
    els.trainingsList.innerHTML = "";
    if (error) { console.error(error); return; }
    const visible = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    allTrainingsCache = visible;
    const mine = visible.filter((t) => t.organization_id === currentOrgId && t.season === currentSeason && t.team === currentTeam && (t.team_category || "") === (currentTeamCategory || "") && (t.team_gender || "") === (currentTeamGender || ""));
    const shared = visible.filter((t) => t.organization_id !== currentOrgId);

    const isEmpty = mine.length === 0 && shared.length === 0;
    els.trainingsEmpty.style.display = isEmpty ? "block" : "none";
    els.trainingsTable.style.display = isEmpty ? "none" : "table";
    if (isEmpty) return;

    function buildRow(t, isShared) {
      const row = document.createElement("tr");
      row.className = t.id === currentTrainingId ? "row-selected" : "";
      row.dataset.trainingId = t.id;
      row.innerHTML = `
        <td>${formatDateDisplay(t.date)}</td>
        <td>${t.title ? escapeHtml(t.title) : "—"}${isShared ? ' <span class="hint" style="font-size:11px;">· shared by another club</span>' : ""}</td>
        <td>${t.number || "—"}</td>
      `;
      row.addEventListener("click", () => openTraining(t.id));
      return row;
    }

    mine.forEach((t) => els.trainingsList.appendChild(buildRow(t, false)));

    // Même logique que pour les matchs : le season/team d'un
    // entrenamiento partagé appartient au roster d'un autre club, on ne
    // le mélange pas dans TA sélection.
    if (shared.length > 0) {
      const header = document.createElement("tr");
      header.className = "row-group-header";
      header.innerHTML = `<td colspan="3">🌐 Shared by other clubs</td>`;
      els.trainingsList.appendChild(header);
      shared.forEach((t) => els.trainingsList.appendChild(buildRow(t, true)));
    }
  }

  function nextSessionNumber() {
    // Dani 2026-09-17 (ronda30): el número de sesión se calculaba contando
    // TODOS los entrenamientos del club, sin filtrar por equipo/temporada
    // -- con varios equipos en el mismo club, la numeración salía mal
    // (mezclaba sesiones de equipos distintos). Se filtra igual que ya
    // hacen loadTrainingsList/exportWholeBook (season + team + team_category
    // + team_gender).
    const mine = allTrainingsCache.filter((t) => t.organization_id === currentOrgId && t.season === currentSeason && t.team === currentTeam && (t.team_category || "") === (currentTeamCategory || "") && (t.team_gender || "") === (currentTeamGender || ""));
    return mine.reduce((max, t) => Math.max(max, t.number || 0), 0) + 1;
  }

  // ============================================================================
  // 13. NEW SESSION AND OPENING A SESSION
  // Empties the form, or loads a session with its plan, attendance and feedback.
  // ============================================================================

  // Paquete F: «¿Quién lo ve?» recuerda lo último que elegiste (solo 🔒 Solo yo o 👥 Todo el club; una opción más amplia nunca se vuelve el valor por defecto).
  const trainingVisKey = () => `pivot_training_last_vis_${currentOrgId || ""}`;
  function lastTrainingVis() { try { const v = localStorage.getItem(trainingVisKey()); if (v === "private" || v === "team") return v; } catch (e) {} return "team"; }
  els.visibility.addEventListener("change", () => { try { if (els.visibility.value === "private" || els.visibility.value === "team") localStorage.setItem(trainingVisKey(), els.visibility.value); else localStorage.removeItem(trainingVisKey()); } catch (e) {} });
  function newTraining() {
    if (!currentTeam) { showMessage("Pick a season/team above first.", "error"); return; }
    currentTrainingId = null;
    currentTrainingOwned = true;
    els.title.value = ""; els.date.value = pivotToday(); els.planned.value = "90";
    els.number.value = nextSessionNumber();
    els.category.value = ""; els.players.value = "";
    document.querySelectorAll("#tr-main-objective-options input").forEach((cb) => (cb.checked = false));
    updateMainObjectiveLabel();
    els.coach1.value = ""; els.coach2.value = ""; els.coach3.value = "";
    els.visibility.value = lastTrainingVis();
    els.language.value = "en"; currentTranslationGroupId = null;
    els.catSummary.value = ""; els.matSummary.value = ""; els.objSummary.value = "";
    sessionRating = 0; els.comments.value = ""; els.nextNotes.value = "";
    renderRatingStars();
    sessionAnswers = {}; renderFeedbackQuestions();
    document.getElementById("feedback-section").style.display = "none";
    document.getElementById("feedback-toggle-link").textContent = "▸ Post-session feedback (fill in after it happened)";
    sessionExercises = [];
    // A petición de Dani: una sesión nueva empieza con la asistencia vacía
    // (sin marcar), igual que Match day y que el propio módulo Attendance --
    // antes se marcaba "presente" a todo el equipo por defecto.
    attendance = {};
    resetSummarySeenPool();
    renderSessionTable(); renderAttendanceTable(); updateDurationBanner(); syncSummaryChecklists();
    els.trainingArea.style.display = "block";
    document.getElementById("delete-training-btn").style.display = "none";
    document.getElementById("save-training-btn").style.display = "inline-block";
    [els.title, els.date, els.number, els.category, els.mainObjectiveBtn, els.planned, els.players, els.coach1, els.coach2, els.coach3, els.visibility, els.language]
      .forEach((el) => (el.disabled = false));
    document.querySelectorAll("#tr-main-objective-options input").forEach((cb) => (cb.disabled = false));
  }

  async function openTraining(id) {
    const { data: training, error } = await supabaseClient.from("trainings").select("*").eq("id", id).single();
    if (error) { showMessage(error.message, "error"); return; }
    currentTrainingId = id;
    currentTrainingOwned = training.organization_id === currentOrgId;
    // Dani 2026-09-17 (ronda30): `training.planned_minutes || 90` trataba un
    // 0 explícito (partido/sesión de 0 min planificados) como "no
    // guardado" y lo pisaba con el default de 90 al reabrir. Se distingue
    // null/undefined (sin valor) de 0 (valor real).
    els.title.value = training.title || ""; els.date.value = training.date;
    els.planned.value = (training.planned_minutes === null || training.planned_minutes === undefined) ? 90 : training.planned_minutes;
    els.number.value = training.number || "";
    els.category.value = training.category || "";
    // A petición de Dani, 2026-09-29 (tercera vuelta): main_objective ahora
    // guarda varios valores en el mismo texto, separados por "; " (sin
    // cambiar la columna de la base de datos, que sigue siendo un simple
    // texto) -- se reparte de vuelta en checkboxes marcados al abrir.
    const savedObjectives = (training.main_objective || "").split("; ").map((s) => s.trim()).filter(Boolean);
    document.querySelectorAll("#tr-main-objective-options input").forEach((cb) => (cb.checked = savedObjectives.includes(cb.value)));
    updateMainObjectiveLabel();
    els.players.value = training.players_count || "";
    const coaches = training.coaches || [];
    els.coach1.value = coaches[0] || ""; els.coach2.value = coaches[1] || ""; els.coach3.value = coaches[2] || "";
    els.visibility.value = training.visibility || "team";
    els.language.value = training.language || "en"; currentTranslationGroupId = training.translation_group_id || null;
    els.catSummary.value = (training.categories_summary || []).join("\n");
    els.matSummary.value = (training.material_summary || []).join("\n");
    els.objSummary.value = (training.objectives_summary || []).join("\n");
    sessionRating = training.rating || 0; renderRatingStars();
    els.comments.value = training.comments || ""; els.nextNotes.value = training.next_training_notes || "";
    const hasFeedback = sessionRating > 0 || (training.comments || "").trim() || (training.next_training_notes || "").trim();
    document.getElementById("feedback-section").style.display = hasFeedback ? "block" : "none";
    document.getElementById("feedback-toggle-link").textContent = hasFeedback ? "▾ Post-session feedback (fill in after it happened)" : "▸ Post-session feedback (fill in after it happened)";

    const { data: exRows } = await supabaseClient
      .from("training_exercises").select("id, exercise_id, order_index, duration_minutes, key_points, session_variants, is_pause, is_match, match_format, is_freetext, notes, exercises(name)")
      .eq("training_id", id).order("order_index");
    sessionExercises = (exRows || []).map((r) => ({
      id: r.id, exercise_id: r.exercise_id, is_pause: !!r.is_pause, is_match: !!r.is_match, match_format: r.match_format || "5v5",
      is_freetext: !!r.is_freetext,
      name: r.is_pause ? "Pause" : r.is_match ? "Match" : r.is_freetext ? (r.notes || "") : ((r.exercises && r.exercises.name) || "(deleted exercise)"),
      duration_minutes: r.duration_minutes, key_points: r.key_points || [], session_variants: r.session_variants || "",
    }));

    // Misma tabla "attendance" que usa Match day y el módulo Attendance --
    // sin relleno por defecto (una sesión sin marcar se queda sin marcar).
    const { data: attRows } = await supabaseClient.from("attendance").select("id, player_id, status").eq("training_id", id);
    attendance = {};
    (attRows || []).forEach((r) => (attendance[r.player_id] = { id: r.id, status: r.status }));

    expandedRowIdx = null;
    resetSummarySeenPool();
    await loadFeedbackFor(id);
    renderSessionTable(); renderAttendanceTable(); updateDurationBanner(); syncSummaryChecklists();
    els.trainingArea.style.display = "block";
    const owned = currentTrainingOwned;
    document.getElementById("delete-training-btn").style.display = (owned && canDelete()) ? "inline-block" : "none";
    document.getElementById("save-training-btn").style.display = owned ? "inline-block" : "none";
    [els.title, els.date, els.number, els.category, els.mainObjectiveBtn, els.planned, els.players, els.coach1, els.coach2, els.coach3, els.visibility, els.language]
      .forEach((el) => (el.disabled = !owned));
    document.querySelectorAll("#tr-main-objective-options input").forEach((cb) => (cb.disabled = !owned));
    if (!owned) showMessage("This session belongs to another club — you can look, but not edit or save changes.", "success");
    await loadTrainingsList();
  }

  // ============================================================================
  // 14. SESSION SUMMARY
  // Categories, material and objectives are collected from the chosen exercises; the coach can
  // untick or add some.
  // ============================================================================

  // Dani 2026-09-29: "en vez de hacerlo automáticamente, que el entrenador
  // decida qué se puede hacer y qué no" -- Categories worked/Material/
  // Objectives dejaban de regenerarse enteras (perdiendo cualquier edición)
  // cada vez que se añadía o quitaba un ejercicio de la sesión. Ahora:
  // - `detectSummaryPool(type)` sigue calculando lo mismo que antes
  //   (categorías/material/objetivos únicos de los ejercicios añadidos).
  // - `summarySeenPool` recuerda, para la sesión abierta ahora mismo, qué
  //   elementos ya se han "ofrecido" al menos una vez, para no volver a
  //   marcar solo algo que el entrenador desmarcó a propósito.
  // - Los textarea (tr-cat-summary y compañía) se quedan ocultos como
  //   fuente de verdad -- lo que ya leían/escribían save/openTraining/
  //   exportToPdf/exportWholeBook no cambia, solo la forma de editarlos.
  const SUMMARY_TYPES = {
    categories: { exerciseField: "categories", els: () => els.catSummary, checklistId: "tr-cat-checklist", addInputId: "tr-cat-add-input", panelId: "tr-cat-panel", toggleBtnId: "tr-cat-toggle-btn", previewId: "tr-cat-preview" },
    material: { exerciseField: "material", els: () => els.matSummary, checklistId: "tr-mat-checklist", addInputId: "tr-mat-add-input", panelId: "tr-mat-panel", toggleBtnId: "tr-mat-toggle-btn", previewId: "tr-mat-preview" },
    objectives: { exerciseField: "objectives", els: () => els.objSummary, checklistId: "tr-obj-checklist", addInputId: "tr-obj-add-input", panelId: "tr-obj-panel", toggleBtnId: "tr-obj-toggle-btn", previewId: "tr-obj-preview" },
  };
  let summarySeenPool = { categories: new Set(), material: new Set(), objectives: new Set() };

  function resetSummarySeenPool() {
    summarySeenPool = { categories: new Set(), material: new Set(), objectives: new Set() };
  }

  function detectSummaryPool(type) {
    const items = [];
    sessionExercises.forEach((se) => {
      const ex = allExercises.find((e) => e.id === se.exercise_id);
      if (!ex) return;
      items.push(...(ex[SUMMARY_TYPES[type].exerciseField] || []));
    });
    return Array.from(new Set(items));
  }

  function getSummaryIncluded(type) {
    return SUMMARY_TYPES[type].els().value.split("\n").map((s) => s.trim()).filter(Boolean);
  }

  function setSummaryIncluded(type, arr) {
    SUMMARY_TYPES[type].els().value = arr.join("\n");
  }

  function syncSummaryChecklists() {
    Object.keys(SUMMARY_TYPES).forEach((type) => {
      const pool = detectSummaryPool(type);
      const included = getSummaryIncluded(type);
      const seen = summarySeenPool[type];
      let changed = false;
      pool.forEach((label) => {
        if (!seen.has(label)) {
          seen.add(label);
          if (!included.includes(label)) { included.push(label); changed = true; }
        }
      });
      if (changed) setSummaryIncluded(type, included);
      renderSummaryChecklist(type, pool, getSummaryIncluded(type));
    });
  }

  function renderSummaryChecklist(type, pool, included) {
    const container = document.getElementById(SUMMARY_TYPES[type].checklistId);
    if (!container) return;
    // Se enseña lo detectado en los ejercicios + lo ya incluido aunque ya
    // no venga de ningún ejercicio (un "+ Add" manual, o el ejercicio que
    // lo traía se ha quitado mientras tanto de la sesión).
    const labels = Array.from(new Set([...pool, ...included]));
    if (labels.length === 0) {
      container.innerHTML = `<span class="summary-empty-hint">Nothing detected yet — add exercises above, or type one below.</span>`;
    } else {
      container.innerHTML = "";
      labels.forEach((label) => {
        const checked = included.includes(label);
        const chip = document.createElement("label");
        chip.className = "summary-chip" + (checked ? "" : " unchecked");
        const cb = document.createElement("input");
        cb.type = "checkbox"; cb.checked = checked;
        cb.addEventListener("change", (e) => toggleSummaryItem(type, label, e.target.checked));
        const span = document.createElement("span");
        span.textContent = label;
        chip.appendChild(cb); chip.appendChild(span);
        container.appendChild(chip);
      });
    }
    updateSummaryDropdownUI(type, included);
  }

  // Dani 2026-09-29 ("eso debería de ser un desplegable, ocupa mucho"): la
  // lista de chips vive ahora dentro de un desplegable colapsado por
  // defecto (mismo patrón que Category/Age de "Add from library") -- el
  // botón dice cuántos hay marcados, y debajo queda una vista previa en
  // texto para poder ver de un vistazo qué hay sin tener que abrirlo.
  function updateSummaryDropdownUI(type, included) {
    const btn = document.getElementById(SUMMARY_TYPES[type].toggleBtnId);
    if (btn) btn.textContent = included.length ? `${included.length} selected ▾` : "None selected ▾";
    const preview = document.getElementById(SUMMARY_TYPES[type].previewId);
    if (preview) preview.textContent = included.length ? included.join(", ") : "Nothing selected yet.";
  }

  function toggleSummaryDropdown(type) {
    const panel = document.getElementById(SUMMARY_TYPES[type].panelId);
    if (!panel) return;
    const wasOpen = panel.classList.contains("open");
    document.querySelectorAll(".summary-dropdown-panel.open").forEach((p) => p.classList.remove("open"));
    if (!wasOpen) panel.classList.add("open");
  }
  Object.keys(SUMMARY_TYPES).forEach((type) => {
    const btn = document.getElementById(SUMMARY_TYPES[type].toggleBtnId);
    if (btn) btn.addEventListener("click", (e) => { e.stopPropagation(); toggleSummaryDropdown(type); });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".summary-dropdown")) document.querySelectorAll(".summary-dropdown-panel.open").forEach((p) => p.classList.remove("open"));
  });

  function toggleSummaryItem(type, label, on) {
    let included = getSummaryIncluded(type);
    if (on && !included.includes(label)) included.push(label);
    if (!on) included = included.filter((x) => x !== label);
    setSummaryIncluded(type, included);
    renderSummaryChecklist(type, detectSummaryPool(type), included);
  }

  function addManualSummaryItem(type) {
    const input = document.getElementById(SUMMARY_TYPES[type].addInputId);
    if (!input) return;
    const text = (input.value || "").trim();
    if (!text) return;
    const included = getSummaryIncluded(type);
    if (!included.includes(text)) included.push(text);
    setSummaryIncluded(type, included);
    summarySeenPool[type].add(text); // ya "ofrecido" -- si luego un ejercicio trae lo mismo no lo vuelve a forzar
    input.value = "";
    renderSummaryChecklist(type, detectSummaryPool(type), included);
  }

  Object.keys(SUMMARY_TYPES).forEach((type) => {
    const inputId = SUMMARY_TYPES[type].addInputId;
    const btn = document.getElementById(inputId.replace("-input", "-btn"));
    const input = document.getElementById(inputId);
    if (btn) btn.addEventListener("click", () => addManualSummaryItem(type));
    if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addManualSummaryItem(type); } });
  });

  // ============================================================================
  // 15. SESSION PLAN TABLE
  // The ordered plan: exercises, pauses, matches and free text, with minutes and drag to reorder.
  // ============================================================================

  // Suma los "N min" que haya escritos en un texto libre. Reconoce min, mins,
  // minute(s), minuto(s), mn y el apóstrofo (10'). Devuelve null si no hay ninguno.
  function minutesInText(text) {
    const re = /(\d+(?:[.,]\d+)?)\s*(?:minutes?|minutos?|mins?|mn|['\u2019\u2032])(?![a-z\u00e0-\u00ff])/gi;
    let m, total = 0, found = false;
    while ((m = re.exec(String(text || "")))) { total += parseFloat(m[1].replace(",", ".")); found = true; }
    return found ? Math.round(total) : null;
  }

  function renderSessionTable() {
    els.sessionBody.innerHTML = "";
    els.sessionEmpty.style.display = sessionExercises.length === 0 ? "block" : "none";
    sessionExercises.forEach((se, i) => {
      const tr = document.createElement("tr");
      const isPause = !!se.is_pause;
      const isMatch = !!se.is_match;
      const isFreetext = !!se.is_freetext;
      const moveButtons = `
        <button data-action="up" data-idx="${i}" title="Move up" ${i === 0 ? "disabled" : ""} style="border:none; background:none; cursor:pointer; color:var(--muted);">↑</button>
        <button data-action="down" data-idx="${i}" title="Move down" ${i === sessionExercises.length - 1 ? "disabled" : ""} style="border:none; background:none; cursor:pointer; color:var(--muted);">↓</button>
      `;
      if (isPause) {
        tr.style.background = "var(--paper)";
        tr.innerHTML = `
          <td>${moveButtons}</td>
          <td>${i + 1}</td><td>⏸ <em>Pause</em></td>
          <td><input type="number" value="${se.duration_minutes}" data-idx="${i}"></td>
          <td></td>
          <td><button data-action="remove" data-idx="${i}">Remove</button></td>
        `;
      } else if (isMatch) {
        // A petición de Dani: bloque de partido/scrimmage, formato (5v5/3v3)
        // elegible directamente en la fila -- igual de simple que la pausa,
        // sin panel de edición aparte.
        tr.style.background = "var(--paper)";
        tr.innerHTML = `
          <td>${moveButtons}</td>
          <td>${i + 1}</td>
          <td><em>Match</em>
            <select class="match-format-select" data-idx="${i}" style="margin-left:6px; font-size:12.5px; padding:2px 4px; border:1px solid var(--line); border-radius:4px;">
              <option value="5v5" ${(se.match_format || "5v5") === "5v5" ? "selected" : ""}>5v5</option>
              <option value="4v4" ${se.match_format === "4v4" ? "selected" : ""}>4v4</option>
              <option value="3v3" ${se.match_format === "3v3" ? "selected" : ""}>3v3</option>
            </select>
          </td>
          <td><input type="number" value="${se.duration_minutes}" data-idx="${i}"></td>
          <td></td>
          <td><button data-action="remove" data-idx="${i}">Remove</button></td>
        `;
      } else if (isFreetext) {
        // A petición de Dani, ronda 42: igual de simple que pausa/partido --
        // el texto se escribe directamente en la fila, sin panel de edición
        // aparte. Se guarda en training_exercises.notes (columna ya
        // existente, sin uso hasta ahora -- ver step91).
        tr.style.background = "var(--paper)";
        tr.innerHTML = `
          <td>${moveButtons}</td>
          <td>${i + 1}</td>
          <td><input type="text" class="freetext-label-input" data-idx="${i}" placeholder="e.g. Team talk, video analysis, water break…" value="${escapeHtml(se.name || "")}" style="width:100%; font-size:13px; padding:3px 6px; border:1px solid var(--line); border-radius:4px;"></td>
          <td><input type="number" value="${se.duration_minutes}" data-idx="${i}"></td>
          <td></td>
          <td><button data-action="remove" data-idx="${i}">Remove</button></td>
        `;
      } else {
        tr.innerHTML = `
          <td>${moveButtons}</td>
          <td>${i + 1}</td><td>${escapeHtml(se.name)}</td>
          <td><input type="number" value="${se.duration_minutes}" data-idx="${i}"></td>
          <td><button data-action="edit" data-idx="${i}">${expandedRowIdx === i ? "Close" : "Edit"}</button></td>
          <td><button data-action="remove" data-idx="${i}">Remove</button></td>
        `;
        // A petición de Dani: clic en cualquier parte de la fila (el
        // nombre, el número...) abre/cierra el mismo panel que el botón
        // "Edit", no solo el botón. Se ignoran los clics que ya tienen su
        // propio manejador (los botones ↑/↓/Edit/Remove y el campo de
        // minutos) para no aplicar el toggle dos veces seguidas (abre y
        // se vuelve a cerrar en el mismo clic).
        tr.style.cursor = "pointer";
        tr.addEventListener("click", (ev) => {
          if (ev.target.closest("button") || ev.target.closest("input")) return;
          expandedRowIdx = expandedRowIdx === i ? null : i;
          renderSessionTable();
        });
      }
      // Dani (2026-10-26): "cuando se añaden X minutos en el texto libre,
      // luego eso no lo tiene en cuenta". Causa: aquí se usaba
      // tr.querySelector("input") = el PRIMER <input> de la fila -- en una
      // fila de texto libre ese es el campo de TEXTO (no el de minutos), así
      // que (1) cambiar los minutos no actualizaba nada (se quedaba en los 5
      // por defecto) y (2) escribir el texto ejecutaba parseInt("Team talk")
      // -> NaN -> 0, ¡poniendo los minutos de esa fila a 0! Ahora se engancha
      // explícitamente el campo numérico, y con "input" (no solo "change")
      // para que el total se actualice al teclear, sin tener que salir del
      // campo.
      const minutesInput = tr.querySelector('input[type="number"]');
      const syncMinutes = (e) => {
        sessionExercises[i].duration_minutes = parseInt(e.target.value, 10) || 0;
        // Si la persona toca la casilla de minutos a mano, mandan sus minutos
        // (ya no se recalculan desde el texto).
        if (e.isTrusted !== false) sessionExercises[i].minutes_manual = true;
        updateDurationBanner();
      };
      minutesInput.addEventListener("input", syncMinutes);
      minutesInput.addEventListener("change", syncMinutes);
      const formatSelect = tr.querySelector(".match-format-select");
      if (formatSelect) formatSelect.addEventListener("change", (e) => {
        sessionExercises[i].match_format = e.target.value;
      });
      const freetextInput = tr.querySelector(".freetext-label-input");
      if (freetextInput) {
        freetextInput.addEventListener("change", (e) => {
          sessionExercises[i].name = e.target.value.trim();
        });
        // Minutos escritos en el propio texto ("Team talk 10 min", "5' + 5 min"):
        // se suman y pasan a la casilla de minutos (y por tanto al total), salvo
        // que la persona ya haya puesto los minutos a mano en esa fila.
        freetextInput.addEventListener("input", (e) => {
          const mins = minutesInText(e.target.value);
          if (mins == null || sessionExercises[i].minutes_manual) return;
          sessionExercises[i].duration_minutes = mins;
          minutesInput.value = mins;
          updateDurationBanner();
        });
      }
      const editBtn = tr.querySelector('[data-action="edit"]');
      if (editBtn) editBtn.addEventListener("click", () => {
        expandedRowIdx = expandedRowIdx === i ? null : i;
        renderSessionTable();
      });
      tr.querySelector('[data-action="remove"]').addEventListener("click", () => {
        sessionExercises.splice(i, 1);
        if (expandedRowIdx === i) expandedRowIdx = null;
        renderSessionTable(); updateDurationBanner(); syncSummaryChecklists();
      });
      const upBtn = tr.querySelector('[data-action="up"]');
      if (upBtn) upBtn.addEventListener("click", () => {
        if (i === 0) return;
        [sessionExercises[i - 1], sessionExercises[i]] = [sessionExercises[i], sessionExercises[i - 1]];
        if (expandedRowIdx === i) expandedRowIdx = i - 1; else if (expandedRowIdx === i - 1) expandedRowIdx = i;
        renderSessionTable();
      });
      const downBtn = tr.querySelector('[data-action="down"]');
      if (downBtn) downBtn.addEventListener("click", () => {
        if (i === sessionExercises.length - 1) return;
        [sessionExercises[i + 1], sessionExercises[i]] = [sessionExercises[i], sessionExercises[i + 1]];
        if (expandedRowIdx === i) expandedRowIdx = i + 1; else if (expandedRowIdx === i + 1) expandedRowIdx = i;
        renderSessionTable();
      });
      els.sessionBody.appendChild(tr);

      if (!isPause && !isMatch && !isFreetext && expandedRowIdx === i) {
        const detailTr = document.createElement("tr");
        const detailTd = document.createElement("td");
        detailTd.colSpan = 6;
        detailTd.style.cssText = "background:var(--paper); padding:12px;";
        detailTd.innerHTML = `
          <p class="hint" style="margin:0 0 8px; font-size:12px; color:var(--muted);">Just for this session — the original exercise in the library isn't touched.</p>
          <div class="field" style="margin-bottom:8px;">
            <label style="font-size:13px; font-weight:600; color:var(--muted);">Key points for this session (one per line)</label>
            <textarea rows="2" style="width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:13px; font-family:inherit;">${escapeHtml((se.key_points || []).join("\n"))}</textarea>
          </div>
          <div class="field">
            <label style="font-size:13px; font-weight:600; color:var(--muted);">Variant used today</label>
            <textarea rows="2" style="width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; font-size:13px; font-family:inherit;">${escapeHtml(se.session_variants || "")}</textarea>
          </div>
        `;
        const textareas = detailTd.querySelectorAll("textarea");
        textareas[0].addEventListener("change", (e) => { sessionExercises[i].key_points = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean); });
        textareas[1].addEventListener("change", (e) => { sessionExercises[i].session_variants = e.target.value; });
        detailTr.appendChild(detailTd);
        els.sessionBody.appendChild(detailTr);
      }
    });
    renderFeedbackExercises();
  }

  // ============================================================================
  // 16. ADDING PAUSES, MATCHES AND TEXT
  // Rows that do not come from the library.
  // ============================================================================

  document.getElementById("add-pause-btn").addEventListener("click", () => {
    sessionExercises.push({ is_pause: true, name: "Pause", duration_minutes: 5 });
    renderSessionTable(); updateDurationBanner();
  });

  document.getElementById("add-match-btn").addEventListener("click", () => {
    sessionExercises.push({ is_match: true, name: "Match", match_format: "5v5", duration_minutes: 10 });
    renderSessionTable(); updateDurationBanner();
  });

  document.getElementById("add-freetext-btn").addEventListener("click", () => {
    sessionExercises.push({ is_freetext: true, name: "", duration_minutes: 5 });
    renderSessionTable(); updateDurationBanner();
    // Foco directo en el campo recién creado, para no tener que buscarlo.
    const inputs = document.querySelectorAll(".freetext-label-input");
    const last = inputs[inputs.length - 1];
    if (last) last.focus();
  });

  // ============================================================================
  // 17. ATTENDANCE OF THE SESSION
  // Saved straight away, in the same data as the Attendance module.
  // ============================================================================

  const ATTENDANCE_BADGE = {
    present: { label: _t("P||status letter: present"), cls: "present-yes" },
    absent: { label: _t("A||status letter: absent"), cls: "present-no" },
    excused: { label: _t("E||status letter: excused"), cls: "present-other" },
    late: { label: _t("L||status letter: late"), cls: "present-other" },
    coach: { label: _t("C||status letter: coach"), cls: "present-coach" },
    ot: { label: _t("OT||status letter: table official"), cls: "present-ot" },
  };

  // Mismo ciclo que Match day y Attendance: sin marcar -> present -> absent -> excused -> late -> sin marcar.
  const PRESENT_STATUS_CYCLE = [null, "present", "absent", "excused", "late", "coach", "ot"];

  function renderAttendanceTable() {
    els.attendanceBody.innerHTML = "";
    const canEdit = currentTrainingId && currentTrainingOwned;
    teamPlayers.forEach((p) => {
      const rec = attendance[p.id];
      const badge = rec && rec.status ? ATTENDANCE_BADGE[rec.status] : null;
      const cls = badge ? badge.cls : "present-unknown";
      const label = badge ? badge.label : "—";
      const title = canEdit ? "Click to cycle: — → Present → Absent → Excused → Late → Coach → Table official (OT) → — (same as Attendance)" : "Save the session first to mark attendance";
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><button type="button" class="present-badge ${cls}" style="border:none;${canEdit ? " cursor:pointer;" : ""}" data-player="${p.id}" data-record-id="${rec ? rec.id : ""}" data-status="${(rec && rec.status) || ""}" ${canEdit ? "" : "disabled"} title="${title}">${label}</button></td><td>${escapeHtml(p.first_name)} ${escapeHtml(p.last_name)}</td>`;
      els.attendanceBody.appendChild(tr);
    });
    els.attendanceBody.querySelectorAll("button.present-badge").forEach((btn) => {
      btn.addEventListener("click", () => cycleAttendanceStatus(btn));
    });
  }

  // -----------------------------------------------------------------------
  // A petición de Dani (ronda 18): marcar asistencia aquí escribe
  // directamente en la misma tabla "attendance" que usa Match day y el
  // propio módulo Attendance -- mismo ciclo de estados, mismo patrón de
  // "buscar antes de insertar" (el índice único es parcial, upsert no lo
  // entiende bien). Se guarda al momento, clic a clic -- ya no depende de
  // pulsar "Save session".
  // -----------------------------------------------------------------------
  async function cycleAttendanceStatus(btn) {
    if (!currentTrainingId) return;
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
        attendance[playerId] = null;
      } else {
        let recordId = btn.dataset.recordId || null;
        if (recordId) {
          const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", recordId);
          if (error) throw error;
        } else {
          const { data: existing } = await supabaseClient.from("attendance").select("id").eq("training_id", currentTrainingId).eq("player_id", playerId).maybeSingle();
          if (existing) {
            const { error } = await supabaseClient.from("attendance").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", existing.id);
            if (error) throw error;
            recordId = existing.id;
          } else {
            const payload = { organization_id: currentOrgId, player_id: playerId, status: nextStatus, created_by: currentUserId, training_id: currentTrainingId };
            const { data, error } = await supabaseClient.from("attendance").insert(payload).select("id").single();
            if (error) throw error;
            recordId = data.id;
          }
        }
        btn.dataset.recordId = recordId;
        attendance[playerId] = { id: recordId, status: nextStatus };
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
  // 18. PLANNED AND REAL DURATION
  // Compares the sum of the minutes with the planned time.
  // ============================================================================

  function updateDurationBanner() {
    const total = sessionExercises.reduce((sum, se) => sum + (se.duration_minutes || 0), 0);
    const planned = parseInt(els.planned.value, 10) || 0;
    const over = total > planned;
    els.durationBanner.className = "duration-banner" + (over ? " over" : "");
    els.durationBanner.innerHTML = `<strong>${total} min</strong> ${_t("planned so far, out of")} <strong>${planned} min</strong> ${_t("total")}${over ? " " + _t("— over the planned length") : ""}.`;
  }
  els.planned.addEventListener("input", updateDurationBanner);

  // ============================================================================
  // 19. EXERCISE PREVIEW AND ADDING IT
  // Shows an exercise before adding it to the plan.
  // ============================================================================

  // A petición de Dani: clic en la fila de "Add from library" abre un
  // popup con el detalle del ejercicio (nombre, categorías, objetivos,
  // descripción, variantes y miniaturas del diagrama de cancha si tiene)
  // en vez de añadirlo directamente -- mismo patrón visual que el popup
  // de detalle de library.html, reutilizando las funciones de dibujo de
  // court-diagram.js (ya cargado en esta página pero sin usar hasta ahora).
  const EXERCISE_PREVIEW_LANGUAGE_NAMES = { en: "English", fr: "Français", es: "Español" };
  function openExercisePreview(id) {
    const e = allExercises.find((ex) => ex.id === id);
    if (!e) return;
    const langName = EXERCISE_PREVIEW_LANGUAGE_NAMES[e.language || "en"] || e.language;
    const used = usageCounts[id] || 0;
    const drawnSteps = COURT_IDS.filter((k) => ((e.diagram || {})[k] || []).length > 0);
    const diagramSection = drawnSteps.length
      ? `<div class="section"><div class="section-label">Court diagram</div><div class="diagram-thumbs">${drawnSteps.map((k) => `<div class="diagram-thumb"><canvas data-step="${k}" width="1" height="1"></canvas><span>${COURT_LABELS[COURT_IDS.indexOf(k)]}</span></div>`).join("")}</div></div>`
      : "";
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div id="exercise-preview-card" style="background:var(--card); border-radius:12px; max-width:520px; width:100%; padding:22px 24px; max-height:88vh; overflow-y:auto; position:relative;">
        <button id="exercise-preview-close-btn" style="position:absolute; top:12px; right:12px; width:28px; height:28px; border-radius:50%; border:1px solid var(--line); background:var(--paper); color:var(--muted); font-size:15px; cursor:pointer; line-height:1;">✕</button>
        <h3 style="margin:0 0 4px; font-size:16px; padding-right:30px;">${e.favorite ? "★ " : ""}${escapeHtml(e.name)}</h3>
        <div class="meta-row">#${e.number || "—"} · ${"★".repeat(e.difficulty || 1)}${"☆".repeat(3 - (e.difficulty || 1))} · ${used === 0 ? "never used" : used + "× used"} · ${langName}</div>
        <div class="section"><div class="section-label">Age</div><p>${(e.age || []).map((a) => `<span class="tag-chip">${escapeHtml(a)}</span>`).join("") || "—"}</p></div>
        <div class="section"><div class="section-label">Categories</div><p>${(e.categories || []).map((c) => `<span class="tag-chip">${CATEGORY_ICONS[c] ? `<span class="category-icon">${CATEGORY_ICONS[c]}</span>` : ""}${escapeHtml(c)}</span>`).join("") || "—"}</p></div>
        <div class="section"><div class="section-label">Material</div><p>${(e.material || []).map((m) => `<span class="tag-chip">${escapeHtml(m)}</span>`).join("") || "—"}</p></div>
        <div class="section"><div class="section-label">Objectives</div><p>${escapeHtml((e.objectives || []).join("\n")) || "—"}</p></div>
        <div class="section"><div class="section-label">Description</div><p>${escapeHtml(e.description) || "—"}</p></div>
        <div class="section"><div class="section-label">Variants</div><p>${escapeHtml(e.variants) || "—"}</p></div>
        ${diagramSection}
        <div class="toolbar" style="margin-top:16px; margin-bottom:0;">
          <button class="btn btn-primary" id="exercise-preview-add-btn">+ Add to this session</button>
          <a class="btn btn-secondary" href="../exercises/exercises.html?id=${e.id}" target="_blank" rel="noopener" style="text-decoration:none;">Open in Exercise creator ↗</a>
          <button class="btn btn-secondary" id="exercise-preview-cancel-btn">Close</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#exercise-preview-close-btn").addEventListener("click", close);
    overlay.querySelector("#exercise-preview-cancel-btn").addEventListener("click", close);
    overlay.addEventListener("click", (ev) => { if (ev.target === overlay) close(); });
    overlay.querySelector("#exercise-preview-add-btn").addEventListener("click", () => { addExerciseToSession(id); close(); });
    overlay.querySelectorAll(".diagram-thumb canvas").forEach((canvas) => {
      const stepId = canvas.dataset.step;
      const courtType = COURT_TYPES[stepId];
      const [origW, origH] = CANVAS_SIZES[courtType];
      const scale = 130 / origW;
      const cssW = origW * scale, cssH = origH * scale;
      const ctx = setupHiDPICanvas(canvas, cssW, cssH);
      const toPx = (x, y) => [x * cssW, y * cssH];
      drawCourtBackground(ctx, canvas, courtType, cssW, cssH);
      ((e.diagram || {})[stepId] || []).forEach((el) => drawDiagramElement(ctx, toPx, canvas, el, 1));
    });
  }

  // A petición de Dani: clic en la fila de la tabla "Add from library" en
  // vez de elegir en un desplegable y pulsar un botón "+ Add" aparte.
  function addExerciseToSession(id) {
    const ex = allExercises.find((e) => e.id === id);
    if (!ex) return;
    sessionExercises.push({ exercise_id: id, name: ex.name, duration_minutes: 10, key_points: [], session_variants: "" });
    renderSessionTable(); updateDurationBanner(); syncSummaryChecklists();
    showMessage(`Added "${ex.name}" to the session.`, "success", { scroll: false });
  }

  // ============================================================================
  // 20. DUPLICATE A SESSION
  // Copies the session on screen as a new one.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgos ALTO nº4 y nº5):
  // -- nº4: dos clics rápidos en "Save" veían ambos `currentTrainingId`
  //    vacío (solo se rellena DESPUÉS del insert) y creaban dos sesiones
  //    duplicadas -- se deshabilita el botón de forma síncrona mientras
  //    se guarda, mismo patrón que en roster.html/assessment.html.
  // -- nº5: borrar-y-reinsertar el plan de ejercicios en dos llamadas
  //    sueltas dejaba el plan vacío de verdad si la segunda fallaba --
  //    ver database/step82_atomic_training_exercises_replace.sql, que
  //    junta las dos en una sola función atómica.
  // -----------------------------------------------------------------------
  // Duplicar sesión (2026-11-07): copia lo que hay en pantalla a una sesión
  // NUEVA sin guardar (fecha de hoy, "(copy)" en el título, sin asistencia ni
  // comentarios post-sesión). Se guarda con "Save session" como cualquier otra.
  // -----------------------------------------------------------------------
  function duplicateTraining() {
    if (!currentTeam) { showMessage("Pick a season/team above first.", "error"); return; }
    if (!sessionExercises.length && !els.title.value.trim()) { showMessage("There is nothing to duplicate yet.", "error"); return; }
    const copy = sessionExercises.map((r) => { const c = Object.assign({}, r); delete c.id; delete c.fb; c.key_points = (r.key_points || []).slice(); return c; });
    currentTrainingId = null;
    currentTrainingOwned = true;
    currentTranslationGroupId = null;
    const t = els.title.value.trim();
    els.title.value = t ? t + " " + _t("(copy)") : "";
    els.date.value = pivotToday();
    els.number.value = nextSessionNumber();
    sessionRating = 0; renderRatingStars(); els.comments.value = ""; els.nextNotes.value = "";
    sessionAnswers = {}; renderFeedbackQuestions();
    document.getElementById("feedback-section").style.display = "none";
    sessionExercises = copy;
    attendance = {};
    expandedRowIdx = null;
    renderSessionTable(); renderAttendanceTable(); updateDurationBanner(); syncSummaryChecklists();
    document.getElementById("delete-training-btn").style.display = "none";
    document.getElementById("save-training-btn").style.display = "inline-block";
    [els.title, els.date, els.number, els.category, els.mainObjectiveBtn, els.planned, els.players, els.coach1, els.coach2, els.coach3, els.visibility, els.language].forEach((el) => (el.disabled = false));
    document.querySelectorAll("#tr-main-objective-options input").forEach((cb) => (cb.disabled = false));
    document.querySelectorAll(".session-row.active, #session-list .active").forEach((r) => r.classList.remove("active"));
    showMessage(_t("Session duplicated. Adjust the date and details, then press “Save session”."), "success");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.getElementById("duplicate-training-btn").addEventListener("click", duplicateTraining);

  // ============================================================================
  // 21. COURT MODE
  // Large screen for the gym: current exercise, diagram and timer. Read-only.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Modo pista (2026-11-07): pantalla grande para el pabellón. Ejercicio
  // actual (nombre, puntos clave, variantes, diagrama) y un temporizador
  // con la duración prevista; anterior / siguiente. Solo lee la sesión
  // que está en pantalla.
  // -----------------------------------------------------------------------
  async function openCourtMode() {
    if (document.getElementById("cm-overlay")) return;
    const items = sessionExercises.filter((r) => r);
    if (!items.length) { showMessage("Add some exercises to the session first.", "error"); return; }
    const exIds = [...new Set(items.filter((r) => r.exercise_id && !r.is_pause && !r.is_match && !r.is_freetext).map((r) => r.exercise_id))];
    const exById = {};
    if (exIds.length) {
      const { data } = await supabaseClient.from("exercises").select("id, name, diagram, description").in("id", exIds);
      (data || []).forEach((e) => { exById[e.id] = e; });
    }
    const ov = document.createElement("div");
    ov.className = "cm-overlay"; ov.id = "cm-overlay";
    ov.innerHTML = `<div class="cm-top"><div class="cm-prog" id="cm-prog"></div><div class="cm-prog" id="cm-total"></div><button type="button" class="btn" id="cm-exit">✕ Exit</button></div>
      <div class="cm-main"><div><div class="cm-name" id="cm-name" data-i18n-skip></div><div class="cm-timer" id="cm-timer">00:00</div>
        <div class="cm-controls"><button type="button" class="btn" id="cm-start">▶ Start</button><button type="button" class="btn" id="cm-reset">↺ Reset</button></div>
        <ul class="cm-points" id="cm-points" data-i18n-skip></ul><div class="cm-variants" id="cm-variants" data-i18n-skip></div></div>
        <div class="cm-diagram" id="cm-diagram"></div></div>
      <div class="cm-bottom"><button type="button" class="btn" id="cm-prev">◀ Previous</button><button type="button" class="btn primary" id="cm-next">Next ▶</button></div>`;
    document.body.appendChild(ov);
    let idx = 0, remaining = 0, running = false, timerId = null, wake = null, startedAt = null;
    const mmss = (sec) => { const a = Math.abs(sec); return (sec < 0 ? "-" : "") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0"); };
    const totalMin = items.reduce((a, r) => a + (Number(r.duration_minutes) || 0), 0);
    const q = (id) => ov.querySelector("#" + id);
    function paintTimer() { const t = q("cm-timer"); t.textContent = mmss(remaining); t.classList.toggle("over", remaining < 0); }
    function stop() { running = false; clearInterval(timerId); timerId = null; q("cm-start").textContent = "▶ " + _t("Start"); }
    function show(i) {
      stop(); idx = Math.max(0, Math.min(items.length - 1, i));
      const r = items[idx], ex = exById[r.exercise_id];
      remaining = Math.round((Number(r.duration_minutes) || 0) * 60);
      q("cm-prog").textContent = _t("Exercise {n} of {total}", { n: idx + 1, total: items.length });
      q("cm-total").textContent = _t("Planned total: {n} min", { n: totalMin });
      q("cm-name").textContent = r.is_pause ? _t("Pause") : r.is_match ? _t("Match") + (r.match_format ? " " + r.match_format : "") : (r.name || (ex && ex.name) || "");
      q("cm-points").innerHTML = (r.key_points || []).filter(Boolean).map((p) => `<li>${ppEscape(p)}</li>`).join("");
      q("cm-variants").textContent = r.session_variants || "";
      const dia = q("cm-diagram"); dia.innerHTML = ""; dia.style.display = "none";
      const step = ex && ex.diagram ? COURT_IDS.find((k) => (ex.diagram[k] || []).length > 0) : null;
      if (step) {
        dia.style.display = "flex";
        const courtType = COURT_TYPES[step], [origW, origH] = CANVAS_SIZES[courtType];
        const maxW = Math.min(560, Math.max(260, window.innerWidth - 80)); const scale = maxW / origW;
        const canvas = document.createElement("canvas"); dia.appendChild(canvas);
        const ctx = setupHiDPICanvas(canvas, origW * scale, origH * scale);
        const ratio = window.devicePixelRatio || 1; ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
        const toPx = (x, y) => [x * origW, y * origH];
        drawCourtBackground(ctx, canvas, courtType, origW, origH);
        ex.diagram[step].forEach((el) => drawDiagramElement(ctx, toPx, canvas, el, 1));
      }
      q("cm-prev").disabled = idx === 0; q("cm-next").textContent = idx === items.length - 1 ? _t("Finish") : _t("Next") + " ▶";
      paintTimer();
    }
    function start() {
      if (running) { stop(); return; }
      running = true; q("cm-start").textContent = "⏸ " + _t("Pause");
      timerId = setInterval(() => { remaining -= 1; paintTimer(); if (remaining === 0) { try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} } }, 1000);
      try { if (navigator.wakeLock && !wake) navigator.wakeLock.request("screen").then((w) => { wake = w; }, () => {}); } catch (e) {}
    }
    function exit() { stop(); try { wake && wake.release(); } catch (e) {} ov.remove(); document.removeEventListener("keydown", onKey); }
    const onKey = (e) => { if (e.key === "Escape") exit(); else if (e.key === "ArrowRight") q("cm-next").click(); else if (e.key === "ArrowLeft") q("cm-prev").click(); else if (e.key === " ") { e.preventDefault(); start(); } };
    document.addEventListener("keydown", onKey);
    q("cm-exit").addEventListener("click", exit);
    q("cm-start").addEventListener("click", start);
    q("cm-reset").addEventListener("click", () => show(idx));
    q("cm-prev").addEventListener("click", () => show(idx - 1));
    q("cm-next").addEventListener("click", () => { if (idx === items.length - 1) exit(); else show(idx + 1); });
    show(0);
  }
  function ppEscape(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  document.getElementById("court-mode-btn").addEventListener("click", openCourtMode);

  // ============================================================================
  // 22. SAVE AND DELETE
  // Saves the session and its plan. The Save button is locked while saving.
  // ============================================================================

  async function saveTraining() {
    const saveBtn = document.getElementById("save-training-btn");
    if (saveBtn.disabled) return;
    if (!currentTeam) { showMessage("Pick a season/team first.", "error"); return; }
    const payload = {
      organization_id: currentOrgId, season: currentSeason, team: currentTeam, team_category: currentTeamCategory || null, team_gender: currentTeamGender || null,
      date: els.date.value, title: els.title.value.trim() || null,
      number: els.number.value ? parseInt(els.number.value, 10) : nextSessionNumber(),
      category: els.category.value || null,
      // A petición de Dani, 2026-09-29 (tercera vuelta): varios objetivos
      // marcados se guardan en el mismo texto de siempre, unidos por "; "
      // (openTraining los separa de vuelta al reabrir) -- sin tocar la
      // columna de la base de datos.
      main_objective: checkedValues("tr-main-objective-options").join("; ") || null,
      // Dani 2026-09-17 (ronda30): `parseInt(...) || null` convertía un 0
      // explícito (input vacío tras parseInt de "" es NaN, pero "0" da 0)
      // en null, así que se perdía y volvía a mostrar el default de 90 al
      // reabrir la sesión. Se guarda null solo cuando el campo está
      // realmente vacío.
      planned_minutes: (els.planned.value !== "" && !Number.isNaN(parseInt(els.planned.value, 10))) ? parseInt(els.planned.value, 10) : null,
      players_count: els.players.value ? parseInt(els.players.value, 10) : null,
      coaches: [els.coach1.value.trim(), els.coach2.value.trim(), els.coach3.value.trim()].filter(Boolean),
      visibility: els.visibility.value,
      language: els.language.value,
      categories_summary: els.catSummary.value.split("\n").map((s) => s.trim()).filter(Boolean),
      material_summary: els.matSummary.value.split("\n").map((s) => s.trim()).filter(Boolean),
      objectives_summary: els.objSummary.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 4),
      rating: sessionRating || null,
      comments: els.comments.value.trim() || null,
      next_training_notes: els.nextNotes.value.trim() || null,
    };
    if (currentTranslationGroupId) payload.translation_group_id = currentTranslationGroupId;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true; saveBtn.textContent = "Saving…";
    try {
      let trainingId = currentTrainingId;
      if (trainingId) { const { error } = await supabaseClient.from("trainings").update(payload).eq("id", trainingId); if (error) throw error; }
      else {
        const { data, error } = await supabaseClient.from("trainings").insert(payload).select("id, translation_group_id").single();
        if (error) throw error;
        trainingId = data.id; currentTrainingId = trainingId; currentTranslationGroupId = data.translation_group_id;
        renderAttendanceTable(); // ya se puede marcar asistencia -- antes tenía que reabrirse la sesión para eso
      }

      const exerciseRows = sessionExercises.map((se, i) => ({
        exercise_id: (se.is_pause || se.is_match || se.is_freetext) ? null : se.exercise_id, order_index: i, duration_minutes: se.duration_minutes,
        key_points: se.key_points || [], session_variants: se.session_variants || null, is_pause: !!se.is_pause,
        is_match: !!se.is_match, match_format: se.is_match ? (se.match_format || "5v5") : null,
        is_freetext: !!se.is_freetext, notes: se.is_freetext ? (se.name || "").trim() : null,
      }));
      const { error: rpcError } = await supabaseClient.rpc("replace_training_exercises", { p_training_id: trainingId, p_rows: exerciseRows });
      if (rpcError) throw rpcError;

      // Cuestionario + valoración por ejercicio (step97). Si falla, la sesión ya está guardada: se avisa aparte.
      let feedbackWarn = null;
      if (feedbackOk) {
        const fbData = collectFeedback();
        const { error: fbError } = await supabaseClient.rpc("replace_training_feedback", { p_training_id: trainingId, p_answers: fbData.answers, p_rows: fbData.rows });
        if (fbError) feedbackWarn = fbError.message || String(fbError);
      }

      // La asistencia ya no se guarda aquí -- cada clic en la casilla P/A/E/L
      // escribe al momento en la tabla "attendance" (ver cycleAttendanceStatus).

      if (feedbackWarn) showMessage(_t("Session saved, but the feedback couldn't be saved: {msg}", { msg: feedbackWarn }), "error");
      else showMessage("Session saved.", "success");
      await loadTrainingsList();
    } catch (err) {
      showMessage(err.message || "Couldn't save that session.", "error");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = originalLabel;
    }
  }

  async function deleteTraining() {
    if (!currentTrainingId || !await pivotConfirm("Delete this session?")) return;
    const { error } = await supabaseClient.from("trainings").delete().eq("id", currentTrainingId);
    if (error) { showMessage(error.message, "error"); return; }
    els.trainingArea.style.display = "none"; currentTrainingId = null;
    await loadTrainingsList();
  }

  // ============================================================================
  // 23. EXPORT TO PDF
  // One session, or the whole book with cover and index. The page design lives in
  // shared/pdf/pdf-sheets.js.
  // ============================================================================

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

  // El PDF (PivotSheets.session) espera un mapa sencillo player_id ->
  // boolean, como antes -- aquí se convierte desde el nuevo formato
  // player_id -> {id, status} de la tabla "attendance" compartida.
  function presentBoolMap(attMap) {
    const out = {};
    Object.keys(attMap || {}).forEach((pid) => { out[pid] = !!(attMap[pid] && (attMap[pid].status === "present" || attMap[pid].status === "coach" || attMap[pid].status === "ot")); });
    return out;
  }

  // Ficha de sesión en A4 apaisado, DOS páginas (recto: programa · verso: objetivos, asistencia, comentarios e ideas) para una sola
  // hoja a doble cara. El diseño vive en pdf-sheets.js (el mismo que usan Ejercicios y Biblioteca para las fichas de ejercicio).
  // A petición de Dani: casilla "Include exercise sheets" -- si se marca, se añade al final una ficha de ejercicio (también recto/verso)
  // por cada ejercicio de la sesión, la misma que "Export PDF" de un ejercicio suelto.
  const PRINT_TIP = "Print tip: A4 landscape, double-sided, flip on the short edge.";
  // Formulario «después de la sesión» del PDF: las mismas preguntas y opciones que "Post-session feedback" de la pantalla
  // (FB_QUESTIONS, energía, minutos, incidencias, veredictos y motivos por ejercicio), ya traducidas, con lo contestado marcado.
  function pdfFeedbackForm(answers) {
    return {
      answers: answers || {},
      questions: FB_QUESTIONS().map((q) => ({ k: q.k, label: q.label, opts: q.opts })),
      energyLabel: _t("Energy and attitude of the group"), minutesLabel: _t("Actual length (minutes)"),
      incidentsLabel: _t("Incidents"), incidents: FB_INCIDENTS(),
      exercisesLabel: _t("How did each exercise go?"),
      verdicts: FB_VERDICTS().map((v) => [v[0], v[1].replace(/^\S+\s/, "")]),   // sin el símbolo (✓ ~ ✕): Helvetica no lo tiene
      reasons: FB_REASONS(),
    };
  }
  // Mini resumen y descripción del ejercicio (para el programa del PDF) a partir de la librería ya cargada.
  // El PDF imprime el mini resumen; si el ejercicio es anterior a ese campo (step102), el principio de su descripción.
  function textsOf(se) { const full = se.exercise_id ? allExercises.find((ex) => ex.id === se.exercise_id) : null; return { summary: (full && full.summary) || "", description: (full && full.description) || "" }; }
  async function loadPdfSections(orgId) {
    try {
      const { data } = await supabaseClient.from("organizations").select("pdf_sections").eq("id", orgId).single();
      return (data && data.pdf_sections) || {};
    } catch (err) { return {}; }
  }

  async function exportToPdf() {
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon")) || !(await pivotLoadLib("pdfsheets"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const [logoDataUrl, sections] = await Promise.all([loadLogoDataUrl(currentOrgId), loadPdfSections(currentOrgId)]);
    const clubName = (els.orgName.textContent || "").trim();
    const sess = {
      date: els.date.value, number: els.number.value, category: els.category.value,
      planned_minutes: els.planned.value, players_count: els.players.value,
      coaches: [els.coach1.value, els.coach2.value, els.coach3.value],
      categories_summary: els.catSummary.value.split("\n").map((s) => s.trim()).filter(Boolean),
      material_summary: els.matSummary.value.split("\n").map((s) => s.trim()).filter(Boolean),
      objectives_summary: els.objSummary.value.split("\n").map((s) => s.trim()).filter(Boolean),
      exercises: sessionExercises.map((se) => Object.assign({}, se, textsOf(se))), teamPlayersList: teamPlayers, attendance: presentBoolMap(attendance),
      form: pdfFeedbackForm(sessionAnswers),
      rating: sessionRating, comments: els.comments.value, next_training_notes: els.nextNotes.value,
      team: currentTeam, team_category: currentTeamCategory, team_gender: currentTeamGender, season: currentSeason,
    };
    const includeSheetsCheckbox = document.getElementById("export-pdf-include-sheets");
    const sheetExercises = [];
    if (includeSheetsCheckbox && includeSheetsCheckbox.checked) {
      sessionExercises.filter((se) => !se.is_pause && !se.is_match && !se.is_freetext && se.exercise_id).forEach((se) => {
        const full = allExercises.find((ex) => ex.id === se.exercise_id);
        // Ejercicio borrado de la librería desde que se añadió a la sesión:
        // no hay datos que pintar, se omite su ficha sin romper el resto.
        if (full) sheetExercises.push(full);
      });
    }
    // Fuente con alfabeto completo SOLO si algún texto (ejercicios, notas, nombres…) lleva letras que Helvetica no tiene.
    await PivotPdf.prepare(doc, PivotPdf.collectStrings(sess).concat(PivotPdf.collectStrings(sheetExercises), [clubName]));
    const opts = { club: clubName, logo: logoDataUrl, sections, t: window._t, formatDate: formatDateDisplay };
    PivotSheets.session(doc, sess, Object.assign({ reuseFirstPage: true }, opts));
    sheetExercises.forEach((full) => PivotSheets.exercise(doc, full, opts));
    PivotPdf.finish(doc, PivotSheets.footer); // "Página n de N" en todas las páginas

    // BUG arreglado (Dani, captura: dos PDFs llamados "Week 6_2026-10-05.pdf"
    // -- el navegador le añadió "(1)" al segundo para no pisar el primero):
    // dos equipos distintos, el mismo día, con el mismo título de sesión
    // (algo frecuente -- "Week 6" es un título normal que cualquier coach
    // pondría igual en cualquier equipo) daban el MISMO nombre de archivo,
    // porque antes solo se usaba title O team, nunca los dos -- si había
    // título, el equipo se descartaba del todo. Ahora el equipo (con
    // categoría/género si los tiene, vía teamFileLabel() -- misma función
    // que ya usa "Export whole notebook" para esto mismo) va siempre
    // delante, y el título detrás si lo hay -- "U10 Boys_Week 6_2026-10-05.pdf"
    // nunca choca con "U12 Girls_Week 6_2026-10-05.pdf".
    const fileLabel = [teamFileLabel(), els.title.value.trim()].filter(Boolean).join("_") || _t("session||file name word");
    doc.save(`${fileLabel}_${els.date.value}.pdf`);
    showMessage(PRINT_TIP, "success");
  }

  // -----------------------------------------------------------------------
  // "Exporter tout le cahier" -- portada (logo, temporada, equipo) con el índice de sesiones en su reverso, y después
  // una ficha de dos páginas (recto/verso) por sesión del cuaderno actual, todo en un solo PDF A4 apaisado.
  // -----------------------------------------------------------------------
  async function exportWholeBook() {
    if (!currentTeam) { showMessage("Pick a season/team above first.", "error"); return; }
    const mine = allTrainingsCache.filter((t) => t.organization_id === currentOrgId && t.season === currentSeason && t.team === currentTeam && (t.team_category || "") === (currentTeamCategory || "") && (t.team_gender || "") === (currentTeamGender || ""));
    if (mine.length === 0) { showMessage("No sessions to export for this team yet.", "error"); return; }

    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon")) || !(await pivotLoadLib("pdfsheets"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    const clubName = (els.orgName.textContent || "").trim();

    // ---------- Una ficha por sesión, ordenada por número ----------
    const sorted = [...mine].sort((a, b) => (a.number || 0) - (b.number || 0) || new Date(a.date) - new Date(b.date));
    const sessionsData = [];
    for (const t of sorted) {
      const { data: training } = await supabaseClient.from("trainings").select("*").eq("id", t.id).single();
      if (!training) continue;
      const { data: exRows } = await supabaseClient
        .from("training_exercises").select("exercise_id, order_index, duration_minutes, key_points, session_variants, is_pause, is_match, match_format, is_freetext, notes, exercises(name, description, summary)")
        .eq("training_id", t.id).order("order_index");
      const exercises = (exRows || []).map((r) => ({
        description: (r.exercises && r.exercises.description) || "", summary: (r.exercises && r.exercises.summary) || "",
        exercise_id: r.exercise_id, is_pause: !!r.is_pause, is_match: !!r.is_match, match_format: r.match_format || "5v5",
        is_freetext: !!r.is_freetext,
        name: r.is_pause ? "Pause" : r.is_match ? "Match" : r.is_freetext ? (r.notes || "") : ((r.exercises && r.exercises.name) || "(deleted exercise)"),
        duration_minutes: r.duration_minutes, key_points: r.key_points || [], session_variants: r.session_variants || "",
      }));
      const { data: attRows } = await supabaseClient.from("attendance").select("player_id, status").eq("training_id", t.id);
      const sessAttendance = {};
      (attRows || []).forEach((r) => (sessAttendance[r.player_id] = r.status === "present" || r.status === "coach" || r.status === "ot"));

      // Respuestas de «después de la sesión» (si la base de datos las tiene): se imprimen marcadas en el formulario del verso.
      let bookAnswers = {};
      if (await probeFeedback()) {
        const [qr, er] = await Promise.all([
          supabaseClient.from("training_feedback").select("answers").eq("training_id", t.id).maybeSingle(),
          supabaseClient.from("training_exercise_feedback").select("exercise_id, position, verdict, reasons, note").eq("training_id", t.id).order("position"),
        ]);
        if (qr && qr.data && qr.data.answers && typeof qr.data.answers === "object") bookAnswers = qr.data.answers;
        const taken = new Set();
        ((er && er.data) || []).forEach((r) => {
          if (!r.exercise_id) return;
          let idx = (exercises[r.position] && exercises[r.position].exercise_id === r.exercise_id && !taken.has(r.position)) ? r.position : exercises.findIndex((se, i) => se.exercise_id === r.exercise_id && !taken.has(i));
          if (idx < 0) return;
          taken.add(idx); exercises[idx].fb = { verdict: r.verdict, reasons: Array.isArray(r.reasons) ? r.reasons.slice() : [], note: r.note || "" };
        });
      }
      sessionsData.push({
        form: pdfFeedbackForm(bookAnswers),
        date: training.date, number: training.number, title: training.title, category: training.category,
        planned_minutes: training.planned_minutes, players_count: training.players_count,
        coaches: training.coaches || [], categories_summary: training.categories_summary || [],
        material_summary: training.material_summary || [], objectives_summary: training.objectives_summary || [],
        exercises, teamPlayersList: teamPlayers, attendance: sessAttendance,
        rating: training.rating, comments: training.comments, next_training_notes: training.next_training_notes,
        team: currentTeam, team_category: currentTeamCategory, team_gender: currentTeamGender, season: currentSeason,
      });
    }

    // Fuente con alfabeto completo SOLO si algún texto (ejercicios, notas, nombres…) lleva letras que Helvetica no tiene.
    await PivotPdf.prepare(doc, PivotPdf.collectStrings(sessionsData).concat([clubName, currentTeam, currentSeason]));
    const opts = { club: clubName, logo: logoDataUrl, t: window._t, formatDate: formatDateDisplay };

    // ---------- Portada (+ índice en su reverso) ----------
    PivotSheets.cover(doc, {
      title: _t("Training notebook"), subtitle: `${currentTeam} — ${currentSeason}`,
      detail: _t(mine.length === 1 ? "{n} session" : "{n} sessions", { n: mine.length }),
      items: sessionsData.map((sd) => ({ n: sd.number, label: [sd.date ? formatDateDisplay(sd.date) : "", sd.title || ""].filter(Boolean).join(" — ") })), itemsTitle: "Contents",
    }, Object.assign({ reuseFirstPage: true, subtitle: currentSeason }, opts));
    sessionsData.forEach((sessData) => PivotSheets.session(doc, sessData, opts));
    // "Página n de N" (la portada no lleva número, pero cuenta como página 1).
    PivotPdf.finish(doc, Object.assign({ from: 2 }, PivotSheets.footer));

    doc.save(`${teamFileLabel()}_${currentSeason}_${_t("notebook||file name word")}.pdf`);
    showMessage(PRINT_TIP, "success");
  }

  // ============================================================================
  // 24. BUTTONS AND LOG OUT
  // Connects the main buttons.
  // ============================================================================

  // -----------------------------------------------------------------------
  // El editor de Notebooks (y su exportación "Export whole notebook") se
  // movió a Library, ronda 24 -- ver el comentario junto a
  // "Filter by notebook" más arriba. drawExercisePageOnNewPage,
  // exportNotebookPdf y PDF_LABELS/loadPdfLabels vivían aquí solo para esa
  // exportación y se borraron con ella; Library tiene su propia copia.
  // -----------------------------------------------------------------------

  document.getElementById("new-training-btn").addEventListener("click", newTraining);
  document.getElementById("save-training-btn").addEventListener("click", saveTraining);
  document.getElementById("delete-training-btn").addEventListener("click", deleteTraining);
  document.getElementById("export-pdf-btn").addEventListener("click", async () => {
    const btn = document.getElementById("export-pdf-btn"), tog = document.getElementById("export-menu-btn");
    const original = btn.textContent, togOriginal = tog.textContent;
    btn.textContent = _t("Generating…"); btn.disabled = true; tog.textContent = _t("Generating…"); tog.disabled = true;
    try {
      await exportToPdf();
    } catch (err) {
      console.error("Export PDF error:", err);
      showMessage("Couldn't generate that PDF: " + (err.message || "unknown error"), "error");
    } finally {
      btn.textContent = original; btn.disabled = false; tog.textContent = togOriginal; tog.disabled = false;
    }
  });

  document.getElementById("export-book-btn").addEventListener("click", async () => {
    const btn = document.getElementById("export-book-btn");
    const original = btn.textContent;
    btn.textContent = "Generating…"; btn.disabled = true;
    try {
      await exportWholeBook();
    } catch (err) {
      console.error("Export whole book error:", err);
      showMessage("Couldn't generate the notebook PDF: " + (err.message || "unknown error"), "error");
    } finally {
      btn.textContent = original; btn.disabled = false;
    }
  });


  // El "Help" del menú lateral todavía no tiene su propia sección aquí --
  // de momento manda al Dashboard, que sí sabe abrir "Contact us" directamente.

  els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // ============================================================================
  // 25. STARTING LANGUAGE AND PAGE START
  // Starts the exercise filter in the user's language and starts the page.
  // ============================================================================

  // Igual que en Library (mismo problema: ejercicios con el mismo nombre en
  // varios idiomas, creados por separado, se ven todos a la vez si el
  // filtro empieza en "All") -- el filtro de idioma de "Add from library"
  // arranca en el idioma de exportación del club, y a partir de ahí se
  // recuerda lo último elegido, por navegador.
  async function applyDefaultAddExerciseLanguageFilter() {
    const key = `pivot_training_addex_lang_${currentOrgId || "x"}`;
    let stored = null;
    try { stored = localStorage.getItem(key); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
    const sel = document.getElementById("add-exercise-language-filter");
    if (stored !== null) { sel.value = stored; return; }
    let def = "en";
    try {
      const { data } = await supabaseClient.from("organizations").select("export_language").eq("id", currentOrgId).maybeSingle();
      if (data && data.export_language) def = data.export_language;
    } catch (e) { /* nos quedamos con "en" si algo falla */ }
    sel.value = def;
  }
  document.getElementById("add-exercise-language-filter").addEventListener("change", () => {
    try { localStorage.setItem(`pivot_training_addex_lang_${currentOrgId || "x"}`, document.getElementById("add-exercise-language-filter").value); } catch (e) { /* no pasa nada */ }
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    renderFeedbackQuestions(); renderFeedbackExercises(); probeFeedback();
    if (orgId) {
      await applyDefaultAddExerciseLanguageFilter();
      await loadExerciseOptions(); await loadNotebooks(); await loadTree();
      // A petición de Dani: al entrar ya con un equipo recordado (restaurado
      // dentro de loadTree() desde localStorage), la tabla de "Sessions" se
      // quedaba vacía hasta volver a elegir el equipo a mano -- porque este
      // camino (carga inicial de la página) nunca llamaba a
      // loadTeamPlayers()/loadTrainingsList(), a diferencia de
      // selectSeasonTeam() (que sí lo hace cuando se cambia de equipo a
      // mano). Con el equipo ya fijado por loadTree(), aquí se completa lo
      // que faltaba para que las sesiones aparezcan sin tener que reentrar.
      if (currentTeam) { await loadTeamPlayers(); await loadTrainingsList(); }
    }
  }
  init();
