/*
 * modules/library/library.js
 *
 * Library: every exercise the user may see. Search and filter, read one in full, mark favourites,
 * duplicate, translate or delete, group exercises into notebooks, and export one exercise or a whole
 * notebook to PDF.
 *
 * Contents of this file (search for the title):
 *   1. Connection, lists and state
 *   2. Filter controls
 *   3. Notebooks: list and state
 *   4. Notebooks: editor
 *   5. Notebooks: save and delete
 *   6. Club, language and permissions
 *   7. Loading the exercises
 *   8. Translations and thumbnails
 *   9. Exercise list
 *  10. Selecting several exercises
 *  11. Exercise detail window
 *  12. Export to PDF
 *  13. Actions on one exercise
 *  14. Quick chips, sorting and reset
 *  15. Log out and page start
 */

  // ============================================================================
  // 1. CONNECTION, LISTS AND STATE
  // Connects to the database, defines the fixed lists (material, ages) and keeps what is loaded and
  // selected.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // CATEGORIES/CATEGORY_ICONS vienen de exercise-categories.js (compartido).
  const MATERIALS = ["Balls","Cones","Marker cones","Rings","Coordination ladder","Bibs","Sticks","Chairs","Resistance bands","Benches","Mats","Ropes","Other"];
  const AGE_GROUPS = ["U6","U7","U8","U9","U10","U11","U12","U13","U14","U15","U16","U17","U18","U19","U20","Seniors","All ages"];
  const VISIBILITY_ICONS = { private: "🔒", team: "👥", association: "🤝", community: "🌐" }; // para los notebooks (ronda 22/23) -- las visibilidades de los ejercicios se muestran de otra forma en esta página

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    search: document.getElementById("search-input"),
    difficultyFilter: document.getElementById("difficulty-filter"),
    languageFilter: document.getElementById("language-filter"),
    sourceFilter: document.getElementById("source-filter"),
    categoryFilter: document.getElementById("category-filter"),
    ageFilter: document.getElementById("age-filter"),
    favoritesFilter: document.getElementById("favorites-filter"),
    unusedFilter: document.getElementById("unused-filter"),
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
  let allExercises = [];
  let usageCounts = {}; // exercise_id -> nombre de séances où il apparaît
  let myFavoriteIds = new Set(); // ids favoritos DE ESTE usuario (exercise_favorites), no la vieja columna compartida
  let selectedId = null;
  let bulkSelectMode = false; // "Select multiple…" activado
  let bulkSelected = new Set(); // ids marcados para borrar en lote
  let creatorNames = {}; // user_id -> full_name, para mostrar "by <nombre>" en cada fila (a petición de Dani, no solo como filtro Source)

  // ============================================================================
  // 2. FILTER CONTROLS
  // Builds the category and age tick-lists and keeps the text on their buttons up to date.
  // ============================================================================

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }

  function buildMultiselect(containerId, options) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    options.forEach((opt) => {
      const label = document.createElement("label");
      label.innerHTML = `<input type="checkbox" value="${opt}" /> ${opt}`;
      label.querySelector("input").addEventListener("change", refresh);
      el.appendChild(label);
    });
  }
  buildMultiselect("category-filter", CATEGORIES);
  buildMultiselect("age-filter", AGE_GROUPS);

  function checkedValues(containerId) {
    return Array.from(document.querySelectorAll(`#${containerId} input:checked`)).map((cb) => cb.value);
  }

  // Category/Age -- desplegables cerrados por defecto (mismo mecanismo que
  // "Columns ▾" en Roster/Match day), en vez de la caja siempre visible de
  // antes, para que la fila de filtros ocupe menos alto.
  function toggleFilterDropdown(panelId) {
    const panel = document.getElementById(panelId);
    const wasOpen = panel.classList.contains("open");
    document.querySelectorAll(".multiselect.open").forEach((p) => p.classList.remove("open"));
    if (!wasOpen) panel.classList.add("open");
  }
  document.getElementById("category-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleFilterDropdown("category-filter"); });
  document.getElementById("age-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleFilterDropdown("age-filter"); });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".filter-dropdown")) document.querySelectorAll(".multiselect.open").forEach((p) => p.classList.remove("open"));
  });

  function updateFilterDropdownLabels() {
    const catCount = checkedValues("category-filter").length;
    const ageCount = checkedValues("age-filter").length;
    document.getElementById("category-filter-btn").textContent = catCount ? `Category (${catCount}) ▾` : "Category ▾";
    document.getElementById("age-filter-btn").textContent = ageCount ? `Age (${ageCount}) ▾` : "Age ▾";
  }

  // ============================================================================
  // 3. NOTEBOOKS: LIST AND STATE
  // A notebook is a named collection of exercises. Reads the notebooks and draws the list in the
  // picker.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Notebooks -- movido aquí desde Training builder (ronda 22/23). Usa la
  // misma librería ya cargada por loadExercises() (allExercises,
  // myFavoriteIds, usageCounts, currentUserId) -- no se vuelve a pedir nada
  // aparte a Supabase para poblar el picker de ejercicios de un notebook.
  // -----------------------------------------------------------------------
  let allNotebooks = [];
  let notebookExerciseIds = {}; // notebook_id -> [exercise_id, ...]
  let currentNotebookId = null;
  let notebookContents = []; // [exercise_id, ...] en el orden del notebook
  let notebookOwned = true;

  async function loadNotebooks() {
    // 2026-09-30: mismo arreglo que loadExercises más arriba -- notebooks
    // tiene exactamente la misma política de 4 círculos + atajo de
    // platform controller (step34_notebooks_and_training_fields.sql).
    const { data, error } = await supabaseClient.rpc("visible_notebooks").select("*").order("name");
    if (error) { console.error("loadNotebooks error:", error); return; }
    allNotebooks = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    const { data: links } = await supabaseClient.from("notebook_exercises").select("notebook_id, exercise_id").order("position");
    notebookExerciseIds = {};
    (links || []).forEach((l) => { (notebookExerciseIds[l.notebook_id] = notebookExerciseIds[l.notebook_id] || []).push(l.exercise_id); });
    renderNotebooksList();
  }

  function renderNotebooksList() {
    const list = document.getElementById("notebooks-list");
    list.innerHTML = "";
    if (allNotebooks.length === 0) { list.innerHTML = '<p style="font-size:12px; color:var(--muted); margin:4px 0 0;">None yet.</p>'; return; }
    allNotebooks.forEach((n) => {
      const owned = n.organization_id === currentOrgId;
      const row = document.createElement("div");
      row.className = "item-row";
      row.textContent = `${VISIBILITY_ICONS[n.visibility || "team"] || ""} ${n.name} (${(notebookExerciseIds[n.id] || []).length})${!owned ? " 🌐" : ""}`;
      row.addEventListener("click", () => { document.getElementById("notebook-picker-panel").classList.remove("open"); openNotebook(n.id); });
      list.appendChild(row);
    });
  }

  // ============================================================================
  // 4. NOTEBOOKS: EDITOR
  // The side drawer where a notebook is created or changed: exercises to choose from on one side,
  // contents on the other, with its own filters.
  // ============================================================================

  function buildNotebookMultiselect(containerId, options) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    options.forEach((opt) => {
      const label = document.createElement("label");
      label.innerHTML = `<input type="checkbox" value="${opt}" /> ${opt}`;
      label.querySelector("input").addEventListener("change", () => { renderNotebookLibraryList(); updateNotebookFilterDropdownLabels(); });
      el.appendChild(label);
    });
  }
  buildNotebookMultiselect("notebook-category-filter", CATEGORIES);
  buildNotebookMultiselect("notebook-age-filter", AGE_GROUPS);
  document.getElementById("notebook-category-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleFilterDropdown("notebook-category-filter"); });
  document.getElementById("notebook-age-filter-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleFilterDropdown("notebook-age-filter"); });

  function updateNotebookFilterDropdownLabels() {
    const catCount = checkedValues("notebook-category-filter").length;
    const ageCount = checkedValues("notebook-age-filter").length;
    document.getElementById("notebook-category-filter-btn").textContent = catCount ? `Category (${catCount}) ▾` : "Category ▾";
    document.getElementById("notebook-age-filter-btn").textContent = ageCount ? `Age (${ageCount}) ▾` : "Age ▾";
  }

  // Abre/cierra el panel deslizante -- ya no oculta library-main detrás
  // (antes el editor reemplazaba toda la página).
  function openNotebookDrawer() {
    document.getElementById("notebook-editor").classList.add("open");
    document.getElementById("notebook-drawer-backdrop").classList.add("open");
  }
  function closeNotebookDrawer() {
    document.getElementById("notebook-editor").classList.remove("open");
    document.getElementById("notebook-drawer-backdrop").classList.remove("open");
  }

  function newNotebook() {
    currentNotebookId = null;
    notebookContents = []; notebookOwned = true;
    document.getElementById("notebook-editor-title").textContent = "New notebook";
    document.getElementById("notebook-name").value = "";
    document.getElementById("notebook-visibility").value = "team";
    resetNotebookFilters();
    document.getElementById("delete-notebook-btn").style.display = "none";
    document.getElementById("save-notebook-btn").style.display = "inline-block";
    document.getElementById("export-notebook-btn").style.display = "none";
    document.getElementById("notebook-name").disabled = false;
    document.getElementById("notebook-visibility").disabled = false;
    renderNotebookLibraryList(); renderNotebookContentsList();
    openNotebookDrawer();
  }

  function openNotebook(id) {
    const n = allNotebooks.find((x) => x.id === id);
    if (!n) return;
    currentNotebookId = id;
    notebookContents = [...(notebookExerciseIds[id] || [])];
    document.getElementById("notebook-editor-title").textContent = _t(n.organization_id === currentOrgId ? "Edit notebook: {name}" : "View notebook: {name}", { name: n.name });
    document.getElementById("notebook-name").value = n.name;
    document.getElementById("notebook-visibility").value = n.visibility || "team";
    resetNotebookFilters();
    notebookOwned = n.organization_id === currentOrgId;
    document.getElementById("delete-notebook-btn").style.display = (notebookOwned && canDelete()) ? "inline-block" : "none";
    document.getElementById("save-notebook-btn").style.display = notebookOwned ? "inline-block" : "none";
    document.getElementById("export-notebook-btn").style.display = "inline-block";
    document.getElementById("notebook-name").disabled = !notebookOwned;
    document.getElementById("notebook-visibility").disabled = !notebookOwned;
    if (!notebookOwned) showMessage("This notebook belongs to another club — you can look, but not edit it.", "success");
    renderNotebookLibraryList(); renderNotebookContentsList();
    openNotebookDrawer();
  }

  function renderNotebookLibraryList() {
    const search = (document.getElementById("notebook-exercise-search").value || "").toLowerCase().trim();
    const diff = document.getElementById("notebook-difficulty-filter").value;
    const lang = document.getElementById("notebook-language-filter").value;
    const source = document.getElementById("notebook-source-filter").value;
    const cats = checkedValues("notebook-category-filter");
    const ages = checkedValues("notebook-age-filter");
    const favOnly = document.getElementById("notebook-favorites-filter").checked;
    const unusedOnly = document.getElementById("notebook-unused-filter").checked;
    const inNotebook = new Set(notebookContents);
    const list = document.getElementById("notebook-library-list");
    list.innerHTML = "";
    allExercises
      .filter((e) => !search || e.name.toLowerCase().includes(search))
      .filter((e) => !diff || String(e.difficulty) === diff)
      .filter((e) => !lang || (e.language || "en") === lang)
      .filter((e) => !source || source !== "mine" || e.created_by === currentUserId)
      .filter((e) => !source || source !== "team" || (e.organization_id === currentOrgId && e.created_by !== currentUserId))
      .filter((e) => !source || source !== "community" || e.organization_id !== currentOrgId)
      .filter((e) => cats.length === 0 || cats.every((c) => (e.categories || []).includes(c)))
      .filter((e) => ages.length === 0 || ages.every((a) => (e.age || []).includes(a)))
      .filter((e) => !favOnly || myFavoriteIds.has(e.id))
      .filter((e) => !unusedOnly || !usageCounts[e.id])
      .forEach((e) => {
        const row = document.createElement("div");
        const already = inNotebook.has(e.id);
        row.style.cssText = `display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 8px; font-size:13px; border-radius:6px; border-bottom:1px solid var(--line); ${already ? "opacity:.45;" : "cursor:pointer;"}`;
        const catIcons = (e.categories || []).map((c) => CATEGORY_ICONS[c] || "").filter(Boolean).join(" ");
        row.innerHTML = `
          <div style="min-width:0;">
            <div>${myFavoriteIds.has(e.id) ? "★ " : ""}${catIcons ? `<span class="category-icon">${catIcons}</span> ` : ""}${escapeHtml(e.name)}</div>
          </div>
          ${already ? '<span style="font-size:11px; color:var(--muted); flex-shrink:0;">Added</span>' : '<span style="color:var(--accent); flex-shrink:0;">+ Add</span>'}
        `;
        if (!already && notebookOwned) {
          row.addEventListener("click", () => {
            notebookContents.push(e.id);
            renderNotebookLibraryList(); renderNotebookContentsList();
          });
          row.addEventListener("mouseenter", () => (row.style.background = "var(--paper)"));
          row.addEventListener("mouseleave", () => (row.style.background = ""));
        }
        list.appendChild(row);
      });
  }

  function renderNotebookContentsList() {
    const list = document.getElementById("notebook-contents-list");
    list.innerHTML = "";
    if (notebookContents.length === 0) { list.innerHTML = '<p style="margin:8px; font-size:12.5px; color:var(--muted);">Nothing added yet — click exercises above.</p>'; return; }
    const byId = {};
    allExercises.forEach((e) => (byId[e.id] = e));
    notebookContents.forEach((exId, i) => {
      const e = byId[exId];
      const row = document.createElement("div");
      row.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 8px; font-size:13px; border-bottom:1px solid var(--line);";
      row.innerHTML = `
        <div style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${i + 1}. ${escapeHtml(e ? e.name : _t("(deleted exercise)"))}</div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          ${notebookOwned ? `<button data-act="up" data-i="${i}" title="Move up" style="border:none; background:none; cursor:pointer; color:var(--muted);">↑</button>` : ""}
          ${notebookOwned ? `<button data-act="down" data-i="${i}" title="Move down" style="border:none; background:none; cursor:pointer; color:var(--muted);">↓</button>` : ""}
          ${notebookOwned ? `<button data-act="remove" data-i="${i}" title="Remove" style="border:none; background:none; cursor:pointer; color:#991b1b;">✕</button>` : ""}
        </div>`;
      row.querySelectorAll("button[data-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i2 = parseInt(btn.dataset.i, 10);
          if (btn.dataset.act === "remove") notebookContents.splice(i2, 1);
          else if (btn.dataset.act === "up" && i2 > 0) [notebookContents[i2 - 1], notebookContents[i2]] = [notebookContents[i2], notebookContents[i2 - 1]];
          else if (btn.dataset.act === "down" && i2 < notebookContents.length - 1) [notebookContents[i2 + 1], notebookContents[i2]] = [notebookContents[i2], notebookContents[i2 + 1]];
          renderNotebookLibraryList(); renderNotebookContentsList();
        });
      });
      list.appendChild(row);
    });
  }

  document.getElementById("notebook-exercise-search").addEventListener("input", renderNotebookLibraryList);
  document.getElementById("notebook-difficulty-filter").addEventListener("change", renderNotebookLibraryList);
  document.getElementById("notebook-language-filter").addEventListener("change", renderNotebookLibraryList);
  document.getElementById("notebook-source-filter").addEventListener("change", renderNotebookLibraryList);
  document.getElementById("notebook-favorites-filter").addEventListener("change", renderNotebookLibraryList);
  document.getElementById("notebook-unused-filter").addEventListener("change", renderNotebookLibraryList);
  function resetNotebookFilters() {
    document.getElementById("notebook-exercise-search").value = "";
    document.getElementById("notebook-difficulty-filter").value = "";
    document.getElementById("notebook-language-filter").value = "";
    document.getElementById("notebook-source-filter").value = "";
    document.getElementById("notebook-favorites-filter").checked = false;
    document.getElementById("notebook-unused-filter").checked = false;
    document.querySelectorAll("#notebook-category-filter input, #notebook-age-filter input").forEach((cb) => (cb.checked = false));
    updateNotebookFilterDropdownLabels();
  }
  document.getElementById("notebook-reset-filters-btn").addEventListener("click", () => {
    resetNotebookFilters();
    renderNotebookLibraryList();
  });

  document.getElementById("new-notebook-btn").addEventListener("click", newNotebook);
  document.getElementById("notebooks-picker-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("notebook-picker-panel").classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    const panel = document.getElementById("notebook-picker-panel");
    if (panel.classList.contains("open") && !panel.contains(e.target) && e.target.id !== "notebooks-picker-btn") panel.classList.remove("open");
  });
  document.getElementById("notebook-back-link").addEventListener("click", (e) => {
    e.preventDefault();
    closeNotebookDrawer();
    currentNotebookId = null;
    renderNotebooksList();
  });
  document.getElementById("notebook-drawer-backdrop").addEventListener("click", () => {
    closeNotebookDrawer();
    currentNotebookId = null;
    renderNotebooksList();
  });

  // ============================================================================
  // 5. NOTEBOOKS: SAVE AND DELETE
  // Saves the name, sharing level and exercise order of the notebook, or deletes it. The exercises
  // themselves are never deleted here.
  // ============================================================================

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4): dos clics rápidos
  // en "Save notebook" veían ambos `currentNotebookId` vacío y creaban
  // dos notebooks duplicados -- se deshabilita el botón de forma
  // síncrona mientras se guarda.
  document.getElementById("save-notebook-btn").addEventListener("click", async () => {
    const saveBtn = document.getElementById("save-notebook-btn");
    if (saveBtn.disabled) return;
    const name = document.getElementById("notebook-name").value.trim();
    if (!name) { showMessage("Give the notebook a name first.", "error"); return; }
    const visibility = document.getElementById("notebook-visibility").value;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true; saveBtn.textContent = "Saving…";
    try {
      let notebookId = currentNotebookId;
      if (notebookId) {
        const { error } = await supabaseClient.from("notebooks").update({ name, visibility }).eq("id", notebookId);
        if (error) throw error;
      } else {
        const { data, error } = await supabaseClient.from("notebooks").insert({ organization_id: currentOrgId, name, visibility }).select("id").single();
        if (error) throw error;
        notebookId = data.id; currentNotebookId = notebookId;
      }
      await supabaseClient.from("notebook_exercises").delete().eq("notebook_id", notebookId);
      if (notebookContents.length > 0) {
        const rows = notebookContents.map((exId, i) => ({ notebook_id: notebookId, exercise_id: exId, position: i }));
        const { error } = await supabaseClient.from("notebook_exercises").insert(rows);
        if (error) throw error;
      }
      showMessage("Notebook saved.", "success");
      await loadNotebooks();
      document.getElementById("export-notebook-btn").style.display = "inline-block";
    } catch (err) {
      showMessage(err.message || "Couldn't save that notebook.", "error");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = originalLabel;
    }
  });

  document.getElementById("delete-notebook-btn").addEventListener("click", async () => {
    if (!currentNotebookId || !await pivotConfirm("Delete this notebook? The exercises inside it are not deleted, just this list.")) return;
    const { error } = await supabaseClient.from("notebooks").delete().eq("id", currentNotebookId);
    if (error) { showMessage(error.message, "error"); return; }
    closeNotebookDrawer();
    currentNotebookId = null;
    await loadNotebooks();
  });

  // ============================================================================
  // 6. CLUB, LANGUAGE AND PERMISSIONS
  // Finds the active club and role, and starts the language filter in the user's own language.
  // ============================================================================

  async function loadMyOrganization() {
    const { data: userData } = await supabaseClient.auth.getUser();
    currentUserId = userData.user.id;
    const { data: profRow } = await supabaseClient.from("profiles").select("full_name, is_platform_controller").eq("id", userData.user.id).maybeSingle();
    isPlatformController = !!(profRow && profRow.is_platform_controller);
    pivotUpdateSidebarUser((profRow && profRow.full_name) || userData.user.email, isPlatformController ? "Platform admin" : null);
    // Dani, 2026-09-30 ("de nuevo salen los pinches carnales" / "aparecen en
    // otros clubes"): faltaba .eq("user_id", ...) aquí -- ver el mismo
    // comentario en assessment.html/loadMyOrganization. Sin este filtro, un
    // platform controller recibía aquí la fila de CUALQUIER club de la
    // plataforma, no solo los suyos.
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
  // Idioma por defecto del filtro (a petición de Dani: "debería de ser que
  // no haya más de dos... debería haber solo uno" -- ejercicios con el
  // mismo nombre creados por separado en varios idiomas se veían todos a
  // la vez porque el filtro empezaba en "All"). Ahora, la primera vez que
  // alguien de este club entra a la Library, el filtro arranca en el
  // idioma de exportación del club (Settings) en vez de "All" -- y a
  // partir de ahí se recuerda lo último que cada persona elija, por
  // navegador. "All" se puede seguir eligiendo a mano cuando haga falta.
  // -----------------------------------------------------------------------
  function libraryLangStorageKey() { return `pivot_library_lang_${currentOrgId || "x"}`; }

  async function applyDefaultLanguageFilter() {
    let stored = null;
    try { stored = localStorage.getItem(libraryLangStorageKey()); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
    if (stored !== null) { els.languageFilter.value = stored; syncChips(); return; }
    let def = "en";
    try {
      const { data } = await supabaseClient.from("organizations").select("export_language").eq("id", currentOrgId).maybeSingle();
      if (data && data.export_language) def = data.export_language;
    } catch (e) { /* nos quedamos con "en" si algo falla */ }
    els.languageFilter.value = def;
    syncChips();
  }

  // ============================================================================
  // 7. LOADING THE EXERCISES
  // Reads the exercises the user may see and how many sessions use each one (for "never used" and
  // the "Nx" badge).
  // ============================================================================

  // -----------------------------------------------------------------------
  // Charge les exercices et le nombre de séances où chacun a servi
  // (training_exercises), pour le filtre "jamais utilisé" et le badge
  // "Nx" dans la liste.
  //
  // 2026-09-30 (Dani, Training builder: "en mi otro equipo... no los tengo
  // compartidos... no deberían de verse"): le vieux commentaire ici disait
  // "RLS renvoie déjà les siens + les partagés" -- faux pour un compte
  // platform controller (reçoit TOUTE la table, cf. is_platform_controller()
  // dans la politique RLS), et même pour un compte normal membre de
  // plusieurs clubs (is_member_of() n'importe lequel de ses clubes, pas
  // seulement le club actif). visible_exercises() (base de données) +
  // pivotFilterVisibleRows (org-switcher.js) corrigent les deux.
  // -----------------------------------------------------------------------
  async function loadExercises() {
    // Las 3 consultas no dependen unas de otras -- se lanzan a la vez
    // (Promise.all) en vez de una detrás de otra, para no sumar round-trips
    // de red innecesarios cada vez que se abre o refresca la página.
    const [{ data, error }, { data: usageRows }, { data: favRows }] = await Promise.all([
      supabaseClient.rpc("visible_exercises").select("*").order("number"),
      supabaseClient.from("training_exercises").select("exercise_id"),
      // Favoritos personales -- propios de este usuario, no la vieja columna
      // "exercises.favorite" (que era la misma para todo el mundo que viera
      // esa fila, así que el favorito de otra persona se colaba en tu lista).
      supabaseClient.from("exercise_favorites").select("exercise_id").eq("user_id", currentUserId),
    ]);
    if (error) { console.error(error); return; }
    allExercises = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    buildTranslationGroups();

    // "Who made it" en cada fila (antes solo existía como filtro Source) --
    // misma consulta aparte que en exercises.html (no hay relación de
    // clave foránea garantizada de exercises.created_by hacia profiles).
    const creatorIds = Array.from(new Set(allExercises.map((e) => e.created_by).filter(Boolean)));
    creatorNames = {};
    if (creatorIds.length) {
      const { data: creators } = await supabaseClient.from("profiles").select("id, full_name").in("id", creatorIds);
      (creators || []).forEach((p) => { creatorNames[p.id] = p.full_name; });
    }

    usageCounts = {};
    (usageRows || []).forEach((r) => { if (r.exercise_id) usageCounts[r.exercise_id] = (usageCounts[r.exercise_id] || 0) + 1; });

    myFavoriteIds = new Set((favRows || []).map((r) => r.exercise_id));

    refresh();
  }

  // ============================================================================
  // 8. TRANSLATIONS AND THUMBNAILS
  // Links the same exercise in several languages, and draws the small court pictures only when a row
  // scrolls into view.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Regroupe les traductions d'un même exercice (même translation_group_id)
  // pour le petit bouton de langue dans la liste, et pour le sélecteur de
  // versions dans le détail.
  // -----------------------------------------------------------------------
  let translationGroups = {};
  function buildTranslationGroups() {
    translationGroups = {};
    const langOrder = { en: 0, fr: 1, es: 2 };
    allExercises.forEach((e) => {
      const gid = e.translation_group_id;
      if (!gid) return;
      (translationGroups[gid] = translationGroups[gid] || []).push(e);
    });
    Object.values(translationGroups).forEach((arr) => arr.sort((a, b) => (langOrder[a.language] ?? 9) - (langOrder[b.language] ?? 9)));
  }


  // Miniatura del diagrama en cada fila de la lista (primer paso dibujado).
  // Se dibuja solo cuando la fila entra en pantalla, para que una lista
  // larga no pinte cientos de canvas de golpe.
  let rowThumbObserver = null;
  function drawRowThumb(thumbEl, e) {
    if (thumbEl.dataset.done) return;
    thumbEl.dataset.done = "1";
    try {
      const stepId = thumbEl.dataset.step;
      const courtType = COURT_TYPES[stepId];
      const [origW, origH] = CANVAS_SIZES[courtType];
      const scale = Math.min(80 / origW, 56 / origH);
      const cssW = Math.round(origW * scale), cssH = Math.round(origH * scale);
      const canvas = thumbEl.querySelector("canvas");
      const ctx = setupHiDPICanvas(canvas, cssW, cssH);
      // Se dibuja a tamaño real de la pista y se reduce: así los jugadores,
      // conos y flechas conservan su proporción en la miniatura.
      const ratio = window.devicePixelRatio || 1;
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
      const toPx = (x, y) => [x * origW, y * origH];
      drawCourtBackground(ctx, canvas, courtType, origW, origH);
      ((e.diagram || {})[stepId] || []).forEach((el) => drawDiagramElement(ctx, toPx, canvas, el, 1));
    } catch (err) { thumbEl.classList.add("empty"); thumbEl.textContent = "🏀"; }
  }
  function queueRowThumb(thumbEl, e) {
    if (typeof IntersectionObserver === "undefined") { drawRowThumb(thumbEl, e); return; }
    if (!rowThumbObserver) {
      rowThumbObserver = new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) { rowThumbObserver.unobserve(en.target); en.target.__draw && en.target.__draw(); } });
      }, { rootMargin: "300px" });
    }
    thumbEl.__draw = () => drawRowThumb(thumbEl, e);
    rowThumbObserver.observe(thumbEl);
  }

  // ============================================================================
  // 9. EXERCISE LIST
  // Applies search, filters and sorting and redraws the list. Almost every control on the page ends
  // up here.
  // ============================================================================

  function refresh() {
    updateFilterDropdownLabels();
    syncChips();
    const text = els.search.value.toLowerCase().trim();
    const diff = els.difficultyFilter.value;
    const lang = els.languageFilter.value;
    const source = els.sourceFilter.value;
    const cats = checkedValues("category-filter");
    const ages = checkedValues("age-filter");
    const favOnly = els.favoritesFilter.checked;
    const unusedOnly = els.unusedFilter.checked;

    // Un ejercicio compartido que ya copiaste a tu club ("Copy to my
    // library") queda duplicado -- el original de la comunidad y tu
    // propia copia son, a efectos prácticos, el mismo ejercicio. En
    // cuanto tienes tu copia, el original deja de mostrarse.
    const copiedFromIds = new Set(
      allExercises.filter((e) => e.organization_id === currentOrgId && e.copied_from_id).map((e) => e.copied_from_id)
    );

    // `withLang` = false: el mismo filtro pero SIN el de idioma; sirve para que cada fila
    // agrupada enseñe los botones de TODOS los idiomas del ejercicio (EN/FR/ES) aunque el
    // filtro de idioma esté puesto en uno solo.
    const passes = (e, withLang) => {
      if (copiedFromIds.has(e.id)) return false;
      if (text) {
        const hay = [e.number, e.name, (e.categories || []).join(" "), (e.material || []).join(" "), (e.objectives || []).join(" "), e.description, e.variants, (e.tags || []).join(" ")].join(" ").toLowerCase();
        if (!hay.includes(text)) return false;
      }
      if (favOnly && !myFavoriteIds.has(e.id)) return false;
      if (diff && String(e.difficulty) !== diff) return false;
      if (withLang && lang && (e.language || "en") !== lang) return false;
      // "Source" -- de dónde viene el ejercicio: yo lo hice, alguien de mi
      // club lo hizo, o viene de otro club (compartido). Los tres son
      // excluyentes entre sí (cada ejercicio tiene exactamente un origen).
      // Nota: "Created by me" solo funciona bien para ejercicios creados a
      // partir del 8/9/2026 (ronda 4) -- created_by no se guardaba antes,
      // así que un ejercicio antiguo tuyo cae en "Whole club" en vez de "Created
      // by me" porque no hay forma de saber quién lo hizo.
      if (source === "mine" && e.created_by !== currentUserId) return false;
      if (source === "team" && (e.organization_id !== currentOrgId || e.created_by === currentUserId)) return false;
      if (source === "community" && e.organization_id === currentOrgId) return false;
      if (cats.length && !cats.every((c) => (e.categories || []).includes(c))) return false;
      if (ages.length && !ages.every((a) => (e.age || []).includes(a))) return false;
      if (unusedOnly && (usageCounts[e.id] || 0) > 0) return false;
      return true;
    };
    const filtered = allExercises.filter((e) => passes(e, true));
    const filteredAnyLang = lang ? allExercises.filter((e) => passes(e, false)) : filtered;

    els.listCard.innerHTML = "";

    // Une seule ligne par groupe de traduction -- avant, "Bonjour" et
    // "Hello" (même exercice, deux langues) apparaissaient comme deux
    // lignes séparées avec le même numéro. Maintenant, une seule ligne,
    // avec un petit bouton pour choisir quelle langue elle affiche.
    //
    // Además (a petición de Dani: "a veces hay dos veces en inglés, eso no
    // puede ser") -- dos ejercicios creados por SEPARADO en tu propio club,
    // con el mismo nombre y el mismo idioma, sin translation_group_id que
    // los conecte, ahora también se agrupan igual que una traducción real
    // (mismo mecanismo, misma fila, botones para alternar entre las
    // copias). Deliberadamente NO se hace esto entre clubes distintos --
    // dos clubes con un ejercicio del mismo nombre es pura coincidencia,
    // fusionarlos ahí sí sería un error.
    const seenGroups = new Set();
    const seenDupKeys = new Set();
    const displayList = [];
    filtered.forEach((e) => {
      const gid = e.translation_group_id;
      if (gid) {
        if (seenGroups.has(gid)) return;
        seenGroups.add(gid);
        // Botones de idioma: todos los idiomas del grupo (no solo el del filtro de idioma).
        const groupInFiltered = filteredAnyLang.filter((f) => f.translation_group_id === gid);
        const shown = groupInFiltered.find((g) => g.id === selectedId)
          || (lang && groupInFiltered.find((g) => (g.language || "en") === lang))
          || groupInFiltered.find((g) => g.language === "en") || groupInFiltered[0];
        displayList.push({ shown, groupInFiltered });
        return;
      }
      const dupKey = `${e.organization_id}|${(e.name || "").trim().toLowerCase()}|${e.language || "en"}`;
      const dupGroup = filtered.filter((f) => !f.translation_group_id && f.organization_id === e.organization_id && (f.name || "").trim().toLowerCase() === (e.name || "").trim().toLowerCase() && (f.language || "en") === (e.language || "en"));
      if (dupGroup.length > 1) {
        if (seenDupKeys.has(dupKey)) return;
        seenDupKeys.add(dupKey);
        const shown = dupGroup.find((g) => g.id === selectedId) || dupGroup[0];
        displayList.push({ shown, groupInFiltered: dupGroup });
        return;
      }
      displayList.push({ shown: e, groupInFiltered: [e] });
    });

    // Orden por defecto: alfabético, con TUS propios favoritos primero
    // (los de otras personas no cuentan aquí -- ver myFavoriteIds arriba).
    // Orden elegido con los chips "Sort by": A–Z (por defecto, favoritos primero),
    // Más usados (veces en sesiones) o Más nuevos (created_at).
    const usedOf = (x) => x.groupInFiltered.reduce((m, g) => Math.max(m, usageCounts[g.id] || 0), 0);
    const newestOf = (x) => x.groupInFiltered.reduce((m, g) => (g.created_at && g.created_at > m ? g.created_at : m), "");
    displayList.sort((a, b) => {
      if (librarySort === "used") { const d = usedOf(b) - usedOf(a); if (d) return d; }
      else if (librarySort === "recent") { const d = newestOf(b).localeCompare(newestOf(a)); if (d) return d; }
      else {
        const favA = myFavoriteIds.has(a.shown.id) ? 0 : 1;
        const favB = myFavoriteIds.has(b.shown.id) ? 0 : 1;
        if (favA !== favB) return favA - favB;
      }
      return (a.shown.name || "").localeCompare(b.shown.name || "");
    });

    els.resultCount.textContent = _t(displayList.length === 1 ? "{n} exercise found" : "{n} exercises found", { n: displayList.length });
    els.listEmpty.style.display = displayList.length === 0 ? "block" : "none";

    displayList.forEach(({ shown: e, groupInFiltered }) => {
      const row = document.createElement("div");
      row.className = "list-row" + (e.id === selectedId ? " active" : "");
      const deletable = e.organization_id === currentOrgId && canDelete();
      const used = usageCounts[e.id] || 0;
      const usedTxt = used === 0 ? "never used" : `${used}×`;
      const langCode = (e.language || "en").toUpperCase();
      // Si dos del grupo comparten idioma (el caso nuevo de "duplicados sin
      // conectar", ver refresh() arriba) el código de idioma solo no basta
      // para diferenciar los botones -- se numeran (EN 1 / EN 2) solo en
      // ese caso; una traducción real (idiomas distintos) se ve igual que
      // siempre.
      const langBadge = groupInFiltered.length > 1
        ? groupInFiltered.map((g) => {
            const gLang = (g.language || "en").toUpperCase();
            const sameLang = groupInFiltered.filter((x) => (x.language || "en").toUpperCase() === gLang);
            const label = sameLang.length > 1 ? `${gLang} ${sameLang.indexOf(g) + 1}` : gLang;
            return `<button class="lang-cycle-btn${g.id === e.id ? " active" : ""}" data-id="${g.id}">${label}</button>`;
          }).join("")
        : `<span class="lang-pill-single">${langCode}</span>`;
      const thumbStep = COURT_IDS.find((k) => ((e.diagram || {})[k] || []).length > 0) || null;
      const catIcons = (e.categories || []).map((c) => CATEGORY_ICONS[c] || "").filter(Boolean).join(" ");
      const ageText = (e.age || []).join(", ");
      const objText = (e.objectives || []).slice(0, 2).join(" · ");
      const creatorName = e.created_by ? creatorNames[e.created_by] : null;
      row.innerHTML = `
        ${bulkSelectMode ? (deletable ? `<input type="checkbox" class="row-select" data-id="${e.id}"${bulkSelected.has(e.id) ? " checked" : ""} />` : `<span class="row-select-spacer" title="Only exercises created by your own club can be selected/deleted here"></span>`) : ""}
        ${thumbStep ? `<span class="row-thumb" data-ex="${e.id}" data-step="${thumbStep}"><canvas width="1" height="1"></canvas></span>` : `<span class="row-thumb empty" title="${escapeHtml(_t("Nothing drawn yet."))}">🏀</span>`}
        <div>
          <div class="name">${myFavoriteIds.has(e.id) ? "★ " : ""}${escapeHtml(e.name)}</div>
          <div class="meta">${catIcons ? `<span class="category-icon">${catIcons}</span>` : ""}${escapeHtml((e.categories || []).join(", "))}${ageText ? ` · ${escapeHtml(ageText)}` : ""}</div>
          ${objText ? `<div class="meta" style="color:var(--muted); font-size:11.5px; margin-top:2px;">${escapeHtml(objText)}</div>` : ""}
          ${creatorName ? `<div class="meta" style="color:var(--muted); font-size:11px; margin-top:2px;">${escapeHtml(_t("by {name}", { name: creatorName }))}</div>` : ""}
        </div>
        <div class="lang-badge-slot"></div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          <span class="stars">${"★".repeat(e.difficulty || 1)}${"☆".repeat(3 - (e.difficulty || 1))}</span>
          <span class="usage">${usedTxt}</span>
        </div>
      `;
      row.querySelector(".lang-badge-slot").innerHTML = langBadge;
      const thumbEl = row.querySelector(".row-thumb[data-step]");
      if (thumbEl) queueRowThumb(thumbEl, e);
      if (bulkSelectMode) {
        // En modo selección, clicar la fila marca/desmarca en vez de abrir
        // el detalle -- salvo si no es tuya (no hay casilla, solo el hueco).
        row.addEventListener("click", (ev) => {
          if (ev.target.classList.contains("row-select")) return; // el propio checkbox ya lo gestiona su listener
          if (!deletable) return;
          toggleBulkSelected(e.id);
        });
        const cb = row.querySelector(".row-select");
        if (cb) cb.addEventListener("click", (ev) => { ev.stopPropagation(); toggleBulkSelected(e.id); });
      } else {
        row.addEventListener("click", () => selectExercise(e.id));
        row.querySelectorAll(".lang-cycle-btn").forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            selectExercise(btn.dataset.id);
          });
        });
      }
      els.listCard.appendChild(row);
    });
    updateBulkBar();
    return filtered;
  }

  // ============================================================================
  // 10. SELECTING SEVERAL EXERCISES
  // "Select" mode: tick several exercises and delete them together.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Borrado en lote -- "Select multiple…". Solo se pueden marcar ejercicios
  // que ya se podrían borrar uno a uno (tu club, tu rol de admin/coach);
  // el resto se ve con un hueco en vez de casilla, para que no parezca que
  // faltan por cargar. La selección persiste al cambiar de filtro (para
  // poder filtrar por idioma, marcar, cambiar de filtro y marcar más antes
  // de borrar todo junto), pero se limpia al salir del modo selección.
  // -----------------------------------------------------------------------
  function toggleBulkSelected(id) {
    if (bulkSelected.has(id)) bulkSelected.delete(id); else bulkSelected.add(id);
    refresh();
  }

  function updateBulkBar() {
    const bar = document.getElementById("bulk-bar");
    const selectBtn = document.getElementById("select-mode-btn");
    if (!bar) return;
    bar.style.display = bulkSelectMode ? "flex" : "none";
    selectBtn.textContent = bulkSelectMode ? "Exit select mode" : "Select multiple…";
    document.getElementById("bulk-count").textContent = _t("{n} selected", { n: bulkSelected.size });
    document.getElementById("bulk-delete-btn").disabled = bulkSelected.size === 0;
    const diagEl = document.getElementById("bulk-role-diag");
    if (diagEl) diagEl.textContent = `role: ${myRole || "— (old org-switcher.js cached?)"} · club: ${(els.orgName && els.orgName.textContent) || "—"}`;
    const visibleDeletableIds = Array.from(document.querySelectorAll(".row-select")).map((cb) => cb.dataset.id);
    const allVisibleChecked = visibleDeletableIds.length > 0 && visibleDeletableIds.every((id) => bulkSelected.has(id));
    const selectAllCb = document.getElementById("select-all-visible");
    if (selectAllCb) selectAllCb.checked = allVisibleChecked;
  }

  document.getElementById("select-mode-btn").addEventListener("click", () => {
    bulkSelectMode = !bulkSelectMode;
    if (!bulkSelectMode) bulkSelected.clear();
    refresh();
  });

  document.getElementById("bulk-cancel-btn").addEventListener("click", () => {
    bulkSelectMode = false;
    bulkSelected.clear();
    refresh();
  });

  document.getElementById("select-all-visible").addEventListener("change", (ev) => {
    const visibleDeletableIds = Array.from(document.querySelectorAll(".row-select")).map((cb) => cb.dataset.id);
    if (ev.target.checked) visibleDeletableIds.forEach((id) => bulkSelected.add(id));
    else visibleDeletableIds.forEach((id) => bulkSelected.delete(id));
    refresh();
  });

  document.getElementById("bulk-delete-btn").addEventListener("click", async () => {
    const ids = Array.from(bulkSelected);
    if (ids.length === 0) return;
    if (!await pivotConfirm(_t(ids.length === 1 ? "Delete {n} exercise? This can't be undone." : "Delete {n} exercises? This can't be undone.", { n: ids.length }))) return;
    const btn = document.getElementById("bulk-delete-btn");
    btn.disabled = true; btn.textContent = "Deleting…";
    const { error } = await supabaseClient.from("exercises").delete().in("id", ids);
    btn.textContent = "Delete selected";
    if (error) { showMessage(error.message, "error"); btn.disabled = bulkSelected.size === 0; return; }
    bulkSelected.clear();
    bulkSelectMode = false;
    selectedId = null;
    await loadExercises();
    renderDetail(null);
    showMessage(_t(ids.length === 1 ? "Deleted {n} exercise." : "Deleted {n} exercises.", { n: ids.length }), "success");
  });

  // ============================================================================
  // 11. EXERCISE DETAIL WINDOW
  // Opens one exercise in full, with its diagrams and its action buttons.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Un ejercicio compartido puede venir de OTRO club -- su nombre,
  // descripción, tags, etc. son texto que alguien más escribió. Sin
  // escapar, un club (malicioso, o simplemente descuidado) podría poner
  // código malicioso como nombre y que se ejecutara en el navegador de
  // cualquier otro club que lo mire. Toda cadena que venga de una fila
  // de la base de datos pasa por aquí antes de entrar en innerHTML.
  // -----------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function selectExercise(id) {
    selectedId = id;
    refresh();
    const e = allExercises.find((ex) => ex.id === id);
    renderDetail(e);
    document.getElementById("detail-overlay").classList.add("open");
  }

  function closeDetail() {
    document.getElementById("detail-overlay").classList.remove("open");
  }
  document.getElementById("detail-close-btn").addEventListener("click", closeDetail);
  document.getElementById("detail-overlay").addEventListener("click", (e) => {
    if (e.target.id === "detail-overlay") closeDetail();
  });

  const LANGUAGE_NAMES = { en: "English", fr: "Français", es: "Español" };

  const VISIBILITY_LABELS = { private: "🔒 Only me", team: "👥 Whole club", association: "🤝 Club association", community: "🌐 PlayPivot Community" };

  function renderDetail(e) {
    if (!e) { els.detailCard.innerHTML = '<p class="sub" style="margin:0;">Pick an exercise from the list.</p>'; return; }
    const owned = e.organization_id === currentOrgId;
    const used = usageCounts[e.id] || 0;
    const langName = LANGUAGE_NAMES[e.language || "en"] || e.language;
    const visLabel = VISIBILITY_LABELS[e.visibility || "team"] || e.visibility;
    const group = (e.translation_group_id && translationGroups[e.translation_group_id]) || [];
    const versionSwitcher = group.length > 1 ? `
      <div class="section">
        <div class="section-label">Language versions</div>
        <p>${group.map((g) => `<button class="version-pill${g.id === e.id ? " active" : ""}" data-id="${g.id}">${LANGUAGE_NAMES[g.language || "en"] || g.language}</button>`).join("")}</p>
      </div>` : "";
    const drawnSteps = COURT_IDS.filter((k) => ((e.diagram || {})[k] || []).length > 0);
    const diagramLine = drawnSteps.length
      ? `<div class="section"><div class="section-label">Court diagram</div><div class="diagram-thumbs">${drawnSteps.map((k) => `<div class="diagram-thumb"><canvas data-step="${k}" width="1" height="1"></canvas><span>${_t("Diagram {n}", { n: COURT_IDS.indexOf(k) + 1 })}</span></div>`).join("")}</div></div>`
      : `<div class="section"><div class="section-label">Court diagram</div><p style="color:var(--muted); font-size:12.5px;">Nothing drawn yet.</p></div>`;
    els.detailCard.innerHTML = `
      <h3>${myFavoriteIds.has(e.id) ? "★ " : ""}${escapeHtml(e.name)}</h3>
      <div class="meta-row">#${e.number || "—"} · ${"★".repeat(e.difficulty || 1)}${"☆".repeat(3 - (e.difficulty || 1))} · ${used === 0 ? _t("never used") : _t("{n}× used", { n: used })} · ${langName} · ${_t(visLabel)}${!owned ? " · " + _t("shared by another club") : ""}</div>
      ${versionSwitcher}
      <div class="section"><div class="section-label">Age</div><p>${(e.age || []).map((a) => `<span class="tag-chip">${escapeHtml(a)}</span>`).join("") || "—"}</p></div>
      <div class="section"><div class="section-label">Categories</div><p>${(e.categories || []).map((c) => `<span class="tag-chip">${CATEGORY_ICONS[c] ? `<span class="category-icon">${CATEGORY_ICONS[c]}</span>` : ""}${escapeHtml(c)}</span>`).join("") || "—"}</p></div>
      <div class="section"><div class="section-label">Material</div><p>${(e.material || []).map((m) => `<span class="tag-chip">${escapeHtml(m)}</span>`).join("") || "—"}</p></div>
      <div class="section"><div class="section-label">Tags</div><p>${(e.tags || []).map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join("") || "—"}</p></div>
      <div class="section"><div class="section-label">Objectives</div><p>${escapeHtml((e.objectives || []).join("\n")) || "—"}</p></div>
      ${e.summary ? `<div class="section"><div class="section-label">Mini summary</div><p>${escapeHtml(e.summary)}</p></div>` : ""}
      <div class="section"><div class="section-label">Description</div><p>${escapeHtml(e.description) || "—"}</p></div>
      <div class="section"><div class="section-label">Variants</div><p>${escapeHtml(e.variants) || "—"}</p></div>
      ${diagramLine}
      <div class="toolbar" style="margin-top:14px;">
        <a class="btn btn-primary" href="../exercises/exercises.html?id=${e.id}" style="text-decoration:none;">${owned ? "Edit" : "View"}</a>
        <button class="btn btn-secondary" id="fav-toggle-btn">${myFavoriteIds.has(e.id) ? "Unfavorite" : "★ Favorite"}</button>
        <button class="btn btn-secondary" id="pdf-export-btn">Export PDF</button>
        ${owned ? '<button class="btn btn-secondary" id="duplicate-btn">Duplicate</button>' : ""}
        ${owned ? '<button class="btn btn-secondary" id="translate-btn">Duplicate as translation…</button>' : ""}
        ${!owned ? '<button class="btn btn-secondary" id="copy-to-mine-btn">Copy to my library</button>' : ""}
        ${(owned && canDelete()) ? '<button class="btn btn-secondary" id="delete-btn" style="color:#991b1b;">Delete</button>' : ""}
      </div>
      <p class="hint" style="margin:6px 0 0; font-size:12px; color:var(--muted);">Print tip: A4 landscape, double-sided, flip on the short edge.</p>
    `;
    document.getElementById("fav-toggle-btn").addEventListener("click", () => toggleFavorite(e));
    document.getElementById("pdf-export-btn").addEventListener("click", async () => {
      const btn = document.getElementById("pdf-export-btn");
      const original = btn.textContent;
      btn.textContent = "Generating…"; btn.disabled = true;
      try {
        await exportExercisePdfFromData(e);
      } catch (err) {
        console.error("Export PDF error:", err);
        showMessage("Couldn't generate that PDF: " + (err.message || "unknown error"), "error");
      } finally {
        btn.textContent = original; btn.disabled = false;
      }
    });
    document.querySelectorAll(".diagram-thumb canvas").forEach((canvas) => {
      const stepId = canvas.dataset.step;
      const courtType = COURT_TYPES[stepId];
      const [origW, origH] = CANVAS_SIZES[courtType];
      // Miniatura pequeña -- la misma proporción real de la pista, solo
      // que a un tamaño que quepa varias en el panel de detalle.
      const scale = 130 / origW;
      const cssW = origW * scale, cssH = origH * scale;
      const ctx = setupHiDPICanvas(canvas, cssW, cssH);
      const toPx = (x, y) => [x * cssW, y * cssH];
      drawCourtBackground(ctx, canvas, courtType, cssW, cssH);
      ((e.diagram || {})[stepId] || []).forEach((el) => drawDiagramElement(ctx, toPx, canvas, el, 1));
    });
    document.querySelectorAll(".version-pill").forEach((btn) => btn.addEventListener("click", () => selectExercise(btn.dataset.id)));
    if (owned) {
      document.getElementById("duplicate-btn").addEventListener("click", () => duplicateExercise(e));
      document.getElementById("translate-btn").addEventListener("click", () => duplicateAsTranslation(e));
      const deleteBtn = document.getElementById("delete-btn");
      if (deleteBtn) deleteBtn.addEventListener("click", () => deleteExercise(e));
    } else {
      document.getElementById("copy-to-mine-btn").addEventListener("click", () => copyToMyLibrary(e));
    }
  }

  // ============================================================================
  // 12. EXPORT TO PDF
  // One exercise, or a whole notebook with cover and index. The page design lives in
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
    } catch (err) { return null; }
  }

  async function loadPdfSections(orgId) {
    try {
      const { data } = await supabaseClient.from("organizations").select("pdf_sections").eq("id", orgId).single();
      return (data && data.pdf_sections) || {};
    } catch (err) { return {}; }
  }

  // -----------------------------------------------------------------------
  // Même PDF que dans Create exercise, mais à partir des données déjà
  // enregistrées (pas d'un formulaire à l'écran) -- pour pouvoir
  // exporter directement depuis la Library, dans la langue de la
  // version actuellement affichée.
  // -----------------------------------------------------------------------
  // Fichas A4 apaisado a doble cara (recto: datos y texto · verso: diagramas y notas). El diseño vive en pdf-sheets.js,
  // el mismo que usan Ejercicios y Entrenamiento.
  async function exportExercisePdfFromData(e) {
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon")) || !(await pivotLoadLib("pdfsheets"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const clubName = (els.orgName.textContent || "").trim();
    await PivotPdf.prepare(doc, PivotPdf.collectStrings(e).concat([clubName]));
    const [logoDataUrl, sections] = await Promise.all([loadLogoDataUrl(e.organization_id), loadPdfSections(e.organization_id)]);
    PivotSheets.exercise(doc, e, { reuseFirstPage: true, club: clubName, logo: logoDataUrl, sections, t: window._t });
    PivotPdf.finish(doc, PivotSheets.footer);
    doc.save(`${(e.name || _t("exercise||file name word")).replace(/\s+/g, "_")}.pdf`);
    showMessage("Print tip: A4 landscape, double-sided, flip on the short edge.", "success");
  }

  // -----------------------------------------------------------------------
  // "Export whole notebook" -- portada (logo, club, nombre del cuaderno) con el índice de ejercicios en su
  // reverso, y después una ficha completa de dos páginas por ejercicio (recto/verso), diagramas incluidos --
  // exactamente las mismas fichas que "Export PDF" de un ejercicio suelto. Todo en A4 apaisado para imprimir a doble cara.
  // -----------------------------------------------------------------------
  async function exportNotebookPdf() {
    if (!currentNotebookId) { showMessage("Save the notebook first.", "error"); return; }
    if (notebookContents.length === 0) { showMessage("Nothing in this notebook yet.", "error"); return; }

    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon")) || !(await pivotLoadLib("pdfsheets"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    const sections = await loadPdfSections(currentOrgId);
    const clubName = (els.orgName.textContent || "").trim();
    const notebookName = document.getElementById("notebook-name").value || _t("Notebook");

    // Los ejercicios se leen ANTES de dibujar nada: así se sabe si algún texto necesita la fuente con alfabeto completo.
    // 2026-09-30: visible_exercises() en vez de la tabla directa, mismo
    // motivo que loadExercises() más arriba -- por si acaso.
    const { data: fullExercises } = await supabaseClient
      .rpc("visible_exercises").select("*").in("id", notebookContents);
    const byId = {};
    (fullExercises || []).forEach((ex) => (byId[ex.id] = ex));
    await PivotPdf.prepare(doc, PivotPdf.collectStrings(fullExercises).concat([clubName, notebookName]));

    const ordered = notebookContents.map((id) => byId[id]).filter(Boolean);
    PivotSheets.cover(doc, {
      title: notebookName, detail: _t(notebookContents.length === 1 ? "{n} exercise" : "{n} exercises", { n: notebookContents.length }),
      items: ordered.map((ex) => ({ n: ex.number, label: ex.name || "" })), itemsTitle: "Contents",
    }, { reuseFirstPage: true, club: clubName, logo: logoDataUrl, t: window._t });
    // ---------- Una ficha completa (recto + verso) por ejercicio, diagramas incluidos ----------
    ordered.forEach((ex) => PivotSheets.exercise(doc, ex, { club: clubName, logo: logoDataUrl, sections, t: window._t }));
    // "Página n de N" en todas las páginas menos la portada (que cuenta como página 1).
    PivotPdf.finish(doc, Object.assign({ from: 2 }, PivotSheets.footer));

    doc.save(`${notebookName.replace(/\s+/g, "_")}_${_t("notebook||file name word")}.pdf`);
    showMessage("Print tip: A4 landscape, double-sided, flip on the short edge.", "success");
  }

  document.getElementById("export-notebook-btn").addEventListener("click", async () => {
    const btn = document.getElementById("export-notebook-btn");
    const original = btn.textContent;
    btn.disabled = true; btn.textContent = "Generating…";
    try {
      await exportNotebookPdf();
    } catch (err) {
      console.error("Export notebook error:", err);
      showMessage("Couldn't generate the notebook PDF: " + (err.message || "unknown error"), "error");
    } finally {
      btn.disabled = false; btn.textContent = original;
    }
  });

  // ============================================================================
  // 13. ACTIONS ON ONE EXERCISE
  // Favourite, duplicate, copy into my library, duplicate as a translation, delete, and "surprise
  // me" (random).
  // ============================================================================

  async function toggleFavorite(e) {
    // Favorito personal (tabla exercise_favorites) -- no toca la fila del
    // ejercicio en sí, así que marcar/desmarcar un ejercicio compartido
    // nunca afecta a cómo lo ven los demás.
    const isFav = myFavoriteIds.has(e.id);
    const { error } = isFav
      ? await supabaseClient.from("exercise_favorites").delete().eq("user_id", currentUserId).eq("exercise_id", e.id)
      : await supabaseClient.from("exercise_favorites").insert({ user_id: currentUserId, exercise_id: e.id });
    if (error) { showMessage(error.message, "error"); return; }
    await loadExercises();
    selectExercise(e.id);
  }

  function nextNumberForMyClub() {
    return allExercises
      .filter((ex) => ex.organization_id === currentOrgId)
      .reduce((max, ex) => Math.max(max, ex.number || 0), 0) + 1;
  }

  // Dani, test funcional ronda 30 (hallazgo MEDIO nº9): esto copiaba
  // `translation_group_id` tal cual del original -- "Duplicate" (a
  // diferencia de "Duplicate as translation", un poco más abajo, que SÍ
  // debe compartir el grupo a propósito) crea un ejercicio
  // independiente, no otro idioma del mismo -- con el mismo
  // translation_group_id, el editor lo fusionaba visualmente con el
  // original en una sola entrada con selector de idioma ambiguo ("EN
  // 1"/"EN 2") en vez de aparecer como algo aparte. Se deja que la base
  // de datos le asigne uno nuevo de verdad (translation_group_id tiene
  // `default uuid_generate_v4()`, igual que un ejercicio creado desde
  // cero), simplemente no mandando ese campo. De paso, si el original
  // era "🌐 Community", la copia ya no hereda esa visibilidad de forma
  // automática -- empieza en "team" (mismo criterio ya usado en
  // copyToMyLibrary(), un poco más abajo); quien duplica puede
  // reabrirla y ponerla en Community otra vez si de verdad quería eso.
  async function duplicateExercise(e) {
    const copy = { ...e, name: e.name, number: nextNumberForMyClub(), favorite: false, visibility: "team" };
    delete copy.id; delete copy.created_by; delete copy.translation_group_id;
    const { error } = await supabaseClient.from("exercises").insert(copy);
    if (error) { showMessage(error.message, "error"); return; }
    showMessage("Exercise duplicated.", "success");
    await loadExercises();
  }

  // -----------------------------------------------------------------------
  // "Copiar a mi biblioteca" -- para un ejercicio compartido por OTRO
  // club. Crea una copia propia (editable, visible a todo tu club por
  // defecto) en tu organización, conservando el translation_group_id:
  // sigue siendo reconocido como el mismo ejercicio a efectos de idioma,
  // aunque ahora tengas tu propia copia para editar libremente.
  //
  // copied_from_id apunta al original -- en cuanto existe esta copia, el
  // original de la comunidad deja de mostrarse en la lista (ver
  // copiedFromIds en refresh()), para no tener el mismo ejercicio dos veces.
  // -----------------------------------------------------------------------
  async function copyToMyLibrary(e) {
    const copy = { ...e, organization_id: currentOrgId, number: nextNumberForMyClub(), favorite: false, visibility: "team", copied_from_id: e.id };
    delete copy.id; delete copy.created_by;
    const { error } = await supabaseClient.from("exercises").insert(copy);
    if (error) { showMessage(error.message, "error"); return; }
    showMessage("Copied to your library — it's now yours to edit.", "success");
    await loadExercises();
  }

  // -----------------------------------------------------------------------
  // "Duplicate as translation" -- crea una copia con el MISMO
  // translation_group_id que el original, pero en otro idioma. Así se
  // reconocen entre sí como distintas traducciones del mismo ejercicio,
  // en vez de como dos ejercicios distintos sin relación.
  // -----------------------------------------------------------------------
  async function duplicateAsTranslation(e) {
    // Dani, test funcional ronda 30 (hallazgo BAJO): esto solo excluía el
    // idioma del ejercicio actualmente abierto, no el de TODO el grupo de
    // traducción -- si el grupo ya tenía EN y FR y estabas mirando el EN,
    // seguía ofreciendo FR como opción, creando un segundo miembro en el
    // mismo idioma (y dejando el otro invisible/ambiguo en el selector).
    const groupLanguages = new Set(
      e.translation_group_id
        ? allExercises.filter((x) => x.translation_group_id === e.translation_group_id).map((x) => x.language || "en")
        : []
    );
    groupLanguages.add(e.language || "en");
    const options = Object.keys(LANGUAGE_NAMES).filter((l) => !groupLanguages.has(l));
    if (options.length === 0) { showMessage("This exercise already has a copy in every supported language.", "error"); return; }
    const choice = await pivotPrompt(_t("Translate to which language? ({codes})", { codes: options.join(" / ") }), options[0]);
    if (!choice || !LANGUAGE_NAMES[choice]) { if (choice) showMessage("Unknown language code.", "error"); return; }
    const copy = { ...e, number: nextNumberForMyClub(), favorite: false, language: choice, translation_group_id: e.translation_group_id };
    delete copy.id; delete copy.created_by;
    const { error } = await supabaseClient.from("exercises").insert(copy);
    if (error) { showMessage(error.message, "error"); return; }
    showMessage(_t("Created a {language} copy — translate its text in the editor.", { language: LANGUAGE_NAMES[choice] }), "success");
    await loadExercises();
  }

  async function deleteExercise(e) {
    if (!await pivotConfirm(_t('Delete "{name}"?', { name: e.name }))) return;
    const { error } = await supabaseClient.from("exercises").delete().eq("id", e.id);
    if (error) { showMessage(error.message, "error"); return; }
    selectedId = null;
    await loadExercises();
    renderDetail(null);
  }

  document.getElementById("random-btn").addEventListener("click", () => {
    const filtered = refresh();
    if (filtered.length === 0) { showMessage("No exercise matches the current filters.", "error"); return; }
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    selectExercise(pick.id);
  });

  // ============================================================================
  // 14. QUICK CHIPS, SORTING AND RESET
  // The one-tap filters above the list, the sort order and the reset buttons.
  // ============================================================================

  // ---- Chips rápidos (Favoritos / Origen / Sin usar) y orden. Mandan sobre los mismos
  // controles de siempre (checkboxes y select "Source"), así que todo lo demás sigue igual.
  let librarySort = "az";
  function syncChips() {
    const src = els.sourceFilter.value;
    const on = { fav: els.favoritesFilter.checked, unused: els.unusedFilter.checked, mine: src === "mine", team: src === "team", community: src === "community" };
    document.querySelectorAll("#quick-chips .chip").forEach((c) => { const v = !!on[c.dataset.chip]; c.classList.toggle("on", v); c.setAttribute("aria-pressed", v ? "true" : "false"); });
    document.querySelectorAll("#lang-chips .chip-lang").forEach((c) => { const v = c.dataset.lang === (els.languageFilter.value || ""); c.classList.toggle("on", v); c.setAttribute("aria-pressed", v ? "true" : "false"); });
    document.querySelectorAll("#sort-chips .chip-sort").forEach((c) => { const v = c.dataset.sort === librarySort; c.classList.toggle("on", v); c.setAttribute("aria-pressed", v ? "true" : "false"); });
    const n = (els.difficultyFilter.value ? 1 : 0) + (els.languageFilter.value ? 1 : 0)
      + (document.querySelectorAll("#category-filter input:checked").length ? 1 : 0) + (document.querySelectorAll("#age-filter input:checked").length ? 1 : 0);
    document.getElementById("more-filters-summary").textContent = n ? _t("More filters ({n})", { n }) : _t("More filters");
  }
  document.getElementById("quick-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip"); if (!b) return;
    const k = b.dataset.chip;
    if (k === "fav") els.favoritesFilter.checked = !els.favoritesFilter.checked;
    else if (k === "unused") els.unusedFilter.checked = !els.unusedFilter.checked;
    else els.sourceFilter.value = els.sourceFilter.value === k ? "" : k;
    refresh();
  });
  // Selector de idioma arriba de la biblioteca: es el mismo filtro "Language" de «More filters»
  // (se recuerda por navegador), pero a la vista, para no ver los idiomas mezclados.
  document.getElementById("lang-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip-lang"); if (!b) return;
    els.languageFilter.value = b.dataset.lang;
    els.languageFilter.dispatchEvent(new Event("change"));
  });
  document.getElementById("sort-chips").addEventListener("click", (ev) => {
    const b = ev.target.closest(".chip-sort"); if (!b) return;
    librarySort = b.dataset.sort; refresh();
  });
  document.getElementById("more-filters").addEventListener("change", syncChips);
  document.getElementById("more-filters").addEventListener("click", () => setTimeout(syncChips, 0));
  document.getElementById("reset-filters-btn2").addEventListener("click", () => document.getElementById("reset-filters-btn").click());

  document.getElementById("reset-filters-btn").addEventListener("click", () => {
    // "Language" queda fuera del reset a propósito -- si lo borráramos a
    // "All" cada vez, volveríamos al mismo lío de duplicados que Dani pidió
    // arreglar. Quien quiera ver todos los idiomas a la vez lo elige a mano.
    els.search.value = ""; els.difficultyFilter.value = ""; els.sourceFilter.value = "";
    els.favoritesFilter.checked = false; els.unusedFilter.checked = false;
    document.querySelectorAll("#category-filter input, #age-filter input").forEach((cb) => (cb.checked = false));
    refresh();
  });

  els.languageFilter.addEventListener("change", () => {
    try { localStorage.setItem(libraryLangStorageKey(), els.languageFilter.value); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
    // Si hay un ejercicio abierto en otro idioma, se abre su versión en el idioma elegido
    // (si existe) para que el detalle no se quede mezclado con el resto de la lista.
    const lang = els.languageFilter.value;
    const cur = lang && selectedId ? allExercises.find((x) => x.id === selectedId) : null;
    if (cur && (cur.language || "en") !== lang && cur.translation_group_id) {
      const twin = allExercises.find((x) => x.translation_group_id === cur.translation_group_id && (x.language || "en") === lang);
      const open = document.getElementById("detail-overlay").classList.contains("open");
      if (twin && open) selectExercise(twin.id);
      else if (!open) selectedId = null;
    }
  });

  [els.search, els.difficultyFilter, els.languageFilter, els.sourceFilter, els.favoritesFilter, els.unusedFilter].forEach((el) => {
    el.addEventListener("input", refresh);
    el.addEventListener("change", refresh);
  });

  // ============================================================================
  // 15. LOG OUT AND PAGE START
  // Log-out button and start of the page.
  // ============================================================================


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
      await applyDefaultLanguageFilter();
      await loadExercises();
      await loadNotebooks();
    }
  }
  init();
