/*
 * modules/exercises/exercises.js
 *
 * Exercise creator: write an exercise, draw up to five court diagrams, fill the form from an AI
 * answer, a photo or an existing exercise, save it to the library and export it to PDF.
 *
 * Contents of this file (search for the title):
 *   1. Connection, lists and page elements
 *   2. State of the editor
 *   3. "Fill in with AI": understanding the text
 *   4. "Fill in with AI": filling the form
 *   5. Opening the helper cards
 *   6. Fill in from a photo
 *  6b. Create with AI directly, and dictating the idea
 *   7. Start from an existing exercise
 *   8. Tick-lists
 *   9. Drawing tools and diagram tabs
 *  10. Drawing on screen
 *  11. Mouse and touch
 *  12. Undo, clear and copy a diagram
 *  13. Club and exercise list
 *  14. Form: defaults, reset and numbering
 *  15. Automatic draft
 *  16. Open, save and delete
 *  17. Export to PDF and preview
 *  18. Noticing changes and connecting buttons
 *  19. Page start and folding sections
 */

  // ============================================================================
  // 1. CONNECTION, LISTS AND PAGE ELEMENTS
  // Database connection, fixed lists (ages, material) and shortcuts to the page elements.
  // ============================================================================

  // Mêmes listes exactes que PlayPivot.py (CATEGORIES / AGE_GROUPS / MATERIALS)
  // CATEGORIES/CATEGORY_ICONS vienen de exercise-categories.js (compartido).
  const AGE_GROUPS = ["U6","U7","U8","U9","U10","U11","U12","U13","U14","U15","U16","U17","U18","U19","U20","Seniors","All ages"];
  const MATERIALS = ["Balls","Cones","Marker cones","Rings","Coordination ladder","Bibs","Sticks","Chairs","Resistance bands","Benches","Mats","Ropes","Other"];
  // COURT_IDS, COURT_LABELS, COURT_TYPES, CANVAS_SIZES, LINE_KINDS,
  // TOOLS_ROW1/2/3 now come from the shared court-diagram.js.

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    editorArea: document.getElementById("editor-area"),
    number: document.getElementById("ex-number"),
    numberHint: document.getElementById("ex-number-hint"),
    name: document.getElementById("ex-name"),
    difficulty: document.getElementById("ex-difficulty"),
    favorite: document.getElementById("ex-favorite"),
    tags: document.getElementById("ex-tags"),
    objectives: document.getElementById("ex-objectives"),
    description: document.getElementById("ex-description"),
    variants: document.getElementById("ex-variants"),
    summary: document.getElementById("ex-summary"),
    visibility: document.getElementById("ex-visibility"),
    language: document.getElementById("ex-language"),
    canvas: document.getElementById("court-canvas"),
    colorSelect: document.getElementById("color-select"),
    stepCourtType: document.getElementById("step-court-type"),
    copyStepBtn: document.getElementById("copy-step-btn"),
  };

  // ============================================================================
  // 2. STATE OF THE EDITOR
  // The exercise being edited, the drawing tool in use, and the five diagrams.
  // ============================================================================
  let ctx = els.canvas.getContext("2d");
  let cssW = 300, cssH = 280;
  // Dani (voz, 2026-10-04): antes el tipo de cada uno de los 5 diagramas
  // era fijo (COURT_TYPES, court-diagram.js) -- ahora es de verdad por
  // ejercicio, elegible con el desplegable "This diagram's court". Se
  // inicializa SIEMPRE con una copia de COURT_TYPES (el mismo reparto de
  // siempre: 3 media pista, 1 vertical, 1 completa) para que un ejercicio
  // guardado ANTES de este cambio (sin su propio court_types guardado)
  // se siga viendo exactamente igual que antes.
  function defaultDiagramCourtTypes() { return Object.assign({}, COURT_TYPES); }
  let diagramCourtTypes = defaultDiagramCourtTypes();

  let currentOrgId = null;
  let myOrgIds = new Set(); // 2026-09-30: todos mis clubes activos, ver pivotFilterVisibleRows en org-switcher.js
  let currentUserId = null;
  let myRole = null;
  let isPlatformController = false;
  let myFavoriteIds = new Set(); // ids favoritos DE ESTE usuario (exercise_favorites), no la vieja columna compartida
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let exerciseDirty = false; // hay cambios sin guardar en el formulario (para el botón "New exercise")
  let currentExId = null;
  let currentTranslationGroupId = null;
  let allExercises = [];
  let activeTool = "select";
  const pointCounters = { nextPlayerNum: 1, nextDefenderNum: 1 };
  let currentStep = "court_1";
  let diagram = {}; // { court_1: [...elements], court_2: [...], ... }
  let dragging = null, drawingFrom = null;
  // Desfase entre el punto donde se hizo clic y la esquina guardada de la
  // zone (el.x/el.y) -- sin esto, arrastrar una zone agarrándola por el
  // CENTRO (ahora posible, ver elementAt) haría que su esquina saltara de
  // golpe al cursor en vez de moverse con él. Para los demás elementos
  // (jugador, cono...) queda en {0,0}: ahí el.x/el.y YA ES el punto que
  // se agarra, así que no hace falta ningún desfase -- mismo comportamiento
  // de siempre.
  let dragOffset = { dx: 0, dy: 0 };
  // Dani, test funcional ronda 30 (hallazgo MEDIO nº7): el hint-text dice
  // "Del/Backspace clears the selection", pero no existía ningún
  // listener de teclado en este archivo -- esa combinación no hacía
  // nada, y la única forma de quitar una flecha/pase/pantalla ya
  // dibujada era deshacer sucesivo (perdiendo todo lo de después) o
  // borrar el diagrama entero. `selectedElement` guarda el elemento
  // elegido con la herramienta "Move/Select" (ahora también reconoce
  // flechas/pases/pantallas, no solo jugadores/conos/zonas) -- Delete o
  // Backspace lo quita de verdad.
  let selectedElement = null;


  // ============================================================================
  // 3. "FILL IN WITH AI": UNDERSTANDING THE TEXT
  // The user copies a prompt, asks any AI, and pastes the answer (asking the AI directly is in section 6b); this
  // part reads the labels (English, French, Spanish) and turns them into form values.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Bloque IA -- même format que l'app de bureau : un prompt fixe à
  // copier (pas une conversation), les mêmes étiquettes (avec quelques
  // synonymes FR/ES acceptés en plus, au cas où l'IA répond dans une
  // autre langue), et "Copier mon dernier exercice" pour donner à l'IA
  // un exemple réel de style + le bon numéro suivant.
  // -----------------------------------------------------------------------
  const AI_BLOCK_TEMPLATE = [
    "You're helping a basketball coach prepare a complete exercise sheet, ready to go into their training notebook.",
    "",
    "I'll describe an exercise idea at the very bottom. If that description is too vague to fill in every field below with real confidence (for example: no age group, no clear skill focus, no idea how many players), ask me clarifying questions FIRST, in this same conversation, before writing anything — don't guess wildly just to fill a field. Once you genuinely have enough, reply with a complete sheet, following EXACTLY this format (one label per line, no bold, no markdown, nothing before or after). Don't worry about assigning a number to the exercise — that's handled automatically on the app's side.",
    "",
    "NAME: [invent a short, clear name for this exercise]",
    `CATEGORY: [one or more, separated by semicolons; choose only from: ${CATEGORIES.join(", ")}]`,
    `MATERIAL: [one or more, separated by semicolons; choose only from: ${MATERIALS.join(", ")}]`,
    "DIFFICULTY: [1, 2, or 3, based on how hard the exercise really is]",
    `AGE: [age groups this fits, separated by semicolons; choose only from: ${AGE_GROUPS.join(", ")}]`,
    "TAGS: [a few free keywords separated by semicolons, to find this exercise again later]",
    "OBJECTIVES:",
    "[2 to 4 concrete coaching objectives, one per line]",
    "SUMMARY:",
    "[a mini summary: ONE or TWO short sentences, 200 characters at most, saying what the exercise is at a glance — it is printed next to the exercise on the session sheet]",
    "DESCRIPTION:",
    "[describe exactly how the exercise runs on the court: who does what, in what order, with what rules]",
    "VARIANTS:",
    "[1 to 3 possible variants of the exercise]",
    "",
    "Important: don't worry about the court diagram (player positions, arrows, ball...) — the coach draws that themselves, directly in the app, afterwards. Focus only on the text above. Once you give the final sheet, give ONLY that — no extra commentary before or after it.",
    "",
    "The exercise is about: [DESCRIBE YOUR EXERCISE IDEA HERE]",
  ].join("\n");

  const LABEL_ALIASES = {
    number: ["NUMBER", "NUMERO", "NÚMERO", "N", "N°", "Nº"],
    name: ["NAME", "NOM", "NOM DE L'EXERCICE", "NOMBRE", "TITLE", "TITRE", "TITULO"],
    difficulty: ["DIFFICULTY", "DIFFICULTE", "DIFFICULTÉ", "DIFICULTAD"],
    categories: ["CATEGORY", "CATEGORIES", "CATÉGORIE", "CATEGORIE", "CATEGORIA", "CATEGORÍAS", "CATEGORIAS"],
    material: ["MATERIAL", "MATERIEL", "MATÉRIEL"],
    age: ["AGE", "ÂGE", "EDAD"],
    tags: ["TAGS", "ETIQUETTES", "ÉTIQUETTES", "ETIQUETAS", "MOTS CLES", "MOTS-CLES"],
    objectives: ["OBJECTIVES", "OBJECTIF", "OBJECTIFS", "OBJETIVO", "OBJETIVOS"],
    summary: ["SUMMARY", "MINI SUMMARY", "MINI-SUMMARY", "RESUME", "RÉSUMÉ", "MINI RESUME", "MINI RÉSUMÉ", "RESUMEN", "MINI RESUMEN", "MINIRESUMEN"],
    description: ["DESCRIPTION", "DESCRIPCION", "DESCRIPCIÓN"],
    variants: ["VARIANTS", "VARIANTE", "VARIANTES"],
  };
  const LABEL_LOOKUP = {};
  Object.keys(LABEL_ALIASES).forEach((key) => LABEL_ALIASES[key].forEach((alias) => (LABEL_LOOKUP[normalizeLabel(alias)] = key)));

  function normalizeLabel(s) {
    return s.trim().toUpperCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim();
  }

  // Reconnaît le bloc préparé par n'importe quelle IA, que l'étiquette
  // soit suivie du contenu sur la même ligne ou sur les lignes d'après.
  function parseFreeBlock(text) {
    const sections = {};
    Object.keys(LABEL_ALIASES).forEach((k) => (sections[k] = []));
    let current = null;
    text.replace(/\r\n/g, "\n").split("\n").forEach((rawLine) => {
      const line = rawLine.replace(/\s+$/, "");
      const stripped = line.trim();
      let candidate = stripped, inlineValue = null;
      if (stripped.includes(":")) {
        const idx = stripped.indexOf(":");
        candidate = stripped.slice(0, idx);
        inlineValue = stripped.slice(idx + 1).trim();
      }
      const key = candidate.length <= 40 ? LABEL_LOOKUP[normalizeLabel(candidate)] : null;
      if (key) {
        current = key;
        if (inlineValue) sections[current].push(inlineValue);
        return;
      }
      if (current) sections[current].push(line);
    });
    const out = {};
    Object.keys(sections).forEach((k) => (out[k] = sections[k].join("\n").trim()));
    return out;
  }

  function parseBlock(text) {
    const sections = parseFreeBlock(text);
    const digits = (sections.number || "").replace(/\D/g, "");
    const nameLines = (sections.name || "").split("\n").map((l) => l.trim()).filter(Boolean);
    if (!nameLines.length) throw new Error("Couldn't find the exercise's NAME in that text. Use the template above so the AI replies in the right format.");
    const diffDigits = (sections.difficulty || "").replace(/\D/g, "");
    const objectives = (sections.objectives || "").split("\n").map((l) => l.replace(/^[\s\-]+/, "").trim()).filter(Boolean).slice(0, 4);
    return {
      number: digits ? parseInt(digits, 10) : null,
      name: nameLines[0],
      difficulty: diffDigits ? Math.max(1, Math.min(3, parseInt(diffDigits, 10))) : 1,
      age: matchOptions(sections.age || "", AGE_GROUPS, ";"),
      categories: matchOptions(sections.categories || "", CATEGORIES, ";"),
      material: matchOptions(sections.material || "", MATERIALS, ";"),
      tags: (sections.tags || "").split(";").map((t) => t.trim()).filter(Boolean).join("; "),
      objectives,
      summary: (sections.summary || "").replace(/\s+/g, " ").trim().slice(0, 240),
      description: sections.description || "",
      variants: sections.variants || "Adapt the instructions to the group's level.",
    };
  }

  function matchOptions(text, options, sep) {
    const parts = text.split(sep || ",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    return options.filter((opt) => parts.includes(opt.toLowerCase()));
  }

  // L'inverse de parseBlock -- pour "Copier mon dernier exercice" : donne
  // à l'IA un exemple réel de style et le prochain numéro à utiliser.
  function formatExerciseAsBlock(e) {
    return [
      `NUMBER: ${e.number || 0}`,
      `NAME: ${e.name || ""}`,
      `CATEGORY: ${(e.categories || []).join("; ")}`,
      `MATERIAL: ${(e.material || []).join("; ")}`,
      `DIFFICULTY: ${e.difficulty || 1}`,
      `AGE: ${(e.age || []).join("; ")}`,
      `TAGS: ${(e.tags || []).join("; ")}`,
      "OBJECTIVES:",
      (e.objectives || []).join("\n"),
      "SUMMARY:",
      e.summary || "",
      "DESCRIPTION:",
      e.description || "",
      "VARIANTS:",
      e.variants || "",
    ].join("\n");
  }

  // Ce que voit le schéma (cônes, plots, ballons) s'ajoute automatiquement
  // au matériel -- même correspondance que l'app de bureau.
  const DIAGRAM_MATERIAL_MAP = { cone: "Cones", post: "Marker cones", ball: "Balls" };
  function materialFromDiagram(diagramObj) {
    const found = [];
    Object.values(diagramObj || {}).forEach((elements) => {
      (elements || []).forEach((el) => {
        const mat = DIAGRAM_MATERIAL_MAP[el && el.type];
        if (mat && !found.includes(mat)) found.push(mat);
      });
    });
    return found;
  }

  // ============================================================================
  // 4. "FILL IN WITH AI": FILLING THE FORM
  // Writes the values that were understood into the form and explains how to use this option.
  // ============================================================================

  function applyParsedData(data) {
    // El número de ejercicio (campo "Number") NUNCA se toca aquí -- se
    // asigna solo, automáticamente, al entrar en la página (nextNumber(),
    // ver más abajo) y ese es siempre el correcto. Antes una IA/foto que
    // adivinaba mal el número podía pisar ese valor bueno; a petición de
    // Dani ("no me ha quedado claro cómo hacer lo de los números"), ahora
    // el número en pantalla manda siempre y no hay nada más que explicar.
    els.name.value = data.name || "";
    els.difficulty.value = String(data.difficulty || 1);
    setCheckedValues("age", data.age || []);
    setCheckedValues("categories", data.categories || []);
    setCheckedValues("material", data.material || []);
    els.tags.value = data.tags || "";
    els.objectives.value = (data.objectives || []).join("\n");
    els.summary.value = data.summary || "";
    els.description.value = data.description || "";
    els.variants.value = data.variants || "";
  }

  function getLastExercise() {
    const mine = allExercises.filter((e) => e.organization_id === currentOrgId);
    if (mine.length === 0) return null;
    return mine.reduce((latest, e) => (!latest || (e.number || 0) > (latest.number || 0) ? e : latest), null);
  }

  // -----------------------------------------------------------------------
  // "Fill in with AI" -- repliable dans la même page, comme dans Player
  // assessment. Le format du bloc (étiquettes, "copier mon dernier
  // exercice") reste celui de l'app de bureau, mais l'écran ne change
  // plus -- on reste sur le même formulaire du début à la fin.
  //
  // Guía paso a paso (a petición de Dani -- este flujo de copiar/pegar con
  // una IA externa no se entendía a la primera). Aparece sola la primera
  // vez que alguien abre "Fill in with AI" en este club (localStorage por
  // club, no por persona -- así el segundo coach del mismo club tampoco se
  // pierde), y siempre se puede volver a abrir con el enlace "❔ Step-by-
  // step guide", al lado del desplegable.
  // -----------------------------------------------------------------------
  function openAiGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;">
        <h3 style="margin:0 0 6px; font-size:17px;">Fill in with AI — step by step</h3>
        <p class="hint" style="margin:0 0 14px;">This uses an AI chat you already have (ChatGPT, Claude…) — PlayPivot doesn't send anything anywhere by itself, you copy and paste between the two tabs.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 14px;"><strong>It never draws the court diagram</strong> — only the text fields (Name, Category, Objectives, Description…). You draw the diagram yourself, by hand, in the "Court diagram" section below, every time.</p>
        <ol style="margin:0 0 16px; padding-left:20px; line-height:1.8; font-size:14.5px;">
          <li>Click <strong>"📋 Copy this template"</strong> — it's copied to your clipboard.</li>
          <li>Also click <strong>"📎 Copy my last exercise"</strong> and paste it in the chat first, before your idea — it shows the AI a real example of your style. (Skip this if it's your first exercise.)</li>
          <li>Open any AI chat in another tab, paste what you copied, and replace the last line ("The exercise is about: …") with your own idea.</li>
          <li>Send it. If your idea was too vague, the AI will ask you questions first — just answer in that same chat.</li>
          <li>Once it gives you the finished sheet, copy its whole reply.</li>
          <li>Come back to this tab, paste it into the box below "Fill in with AI", and click <strong>"Fill from AI reply"</strong> — the form fills in. Review everything, draw the diagram yourself (the AI never touches that), then Save.</li>
        </ol>
        <p class="hint" style="margin:0 0 16px;">You can reopen this guide anytime with "❔ Step-by-step guide", next to "Fill in with AI".</p>
        <button class="btn btn-primary" id="ai-guide-close-btn" style="width:100%;">Got it</button>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#ai-guide-close-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_ai_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
  }

  // ============================================================================
  // 5. OPENING THE HELPER CARDS
  // Only one of the three helper cards (AI, photo, existing exercise) is open at a time.
  // ============================================================================

  // Los tres botones de arriba (IA / foto / existente) funcionan como un
  // acordeón: abrir uno cierra los otros dos, para que el formulario no se
  // llene de paneles abiertos a la vez. `toggleCreatorCard` centraliza esto.
  const CREATOR_CARD_IDS = ["ai-card", "photo-fill-card", "start-from-card"];
  function toggleCreatorCard(cardId, onOpen) {
    const card = document.getElementById(cardId);
    const wasOpen = card.style.display === "block";
    CREATOR_CARD_IDS.forEach((id) => { document.getElementById(id).style.display = "none"; });
    if (!wasOpen) {
      card.style.display = "block";
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (onOpen) onOpen();
    }
  }

  document.getElementById("ai-toggle-btn").addEventListener("click", () => {
    toggleCreatorCard("ai-card", () => {
      document.getElementById("ai-block-template").value = AI_BLOCK_TEMPLATE;
      let seen = true;
      try { seen = localStorage.getItem(`pivot_ai_guide_seen_${currentOrgId || "x"}`) === "1"; } catch (e) { /* no pasa nada */ }
      if (!seen && !isPlatformController) openAiGuideModal();   // the guide explains copy and paste
    });
  });

  document.getElementById("ai-guide-link").addEventListener("click", (e) => {
    e.preventDefault();
    openAiGuideModal();
  });

  // ============================================================================
  // 6. FILL IN FROM A PHOTO
  // Reads the text of a photo inside the browser (Tesseract). The photo is not sent to PlayPivot,
  // and this is text recognition, not AI.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Fill in from a photo" -- lectura de texto (OCR) enteramente en el
  // navegador, con Tesseract.js (WebAssembly) -- a petición de Dani, sin IA
  // y sin servidor propio: nada que él tenga que pagar, ni límite que
  // dependa de su cuenta, ni riesgo de que otro club de la plataforma le
  // dispare la factura. La librería (varios MB) se carga sola, y solo, la
  // primera vez que alguien abre esta sección -- no en cada visita a la
  // página. El texto reconocido cae en "Description"; el resto de campos
  // (Name, Category...) se rellenan a mano, igual que si se copiara de un
  // papel -- un OCR lee letras, no entiende una ficha de ejercicio.
  // -----------------------------------------------------------------------
  let tesseractLoadPromise = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!tesseractLoadPromise) {
      tesseractLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
        // The browser refuses the file if it is not exactly this one.
        script.integrity = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F"; script.crossOrigin = "anonymous";
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Couldn't load the text-reading library — check your internet connection and try again."));
        document.head.appendChild(script);
      });
    }
    return tesseractLoadPromise;
  }

  // Explicación aparte (a petición de Dani: "tendremos que explicarlo") --
  // esto NO es IA, así que hay que dejar claro qué hace y qué no hace, para
  // que nadie espere que le rellene Category/Material solo. Igual que la
  // guía de "Fill in with AI": popup solo la primera vez por club, y un
  // enlace "❔" siempre a mano para volver a verlo.
  function openPhotoGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;">
        <h3 style="margin:0 0 6px; font-size:17px;">Fill in from a photo — what it actually does</h3>
        <p class="hint" style="margin:0 0 14px;">This is NOT AI — it's plain text recognition (OCR), running on your own device. No account, no setup, no internet service reading your exercises.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;"><strong>What it does:</strong> reads the letters it can see in the photo and drops that text into "Description" — saves you typing it out by hand.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 14px;"><strong>What it doesn't do:</strong> it doesn't understand what an exercise is. It can't tell what order things should go in, so everything lands in "Description" as one unsorted block, exactly as it read it off the photo — it won't separate "objectives" from "description", won't pick Category, Material, Age group or Difficulty for you, and it never touches the court diagram. All of that you still do by hand, using the photo and the recognized text as reference.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 16px;"><strong>Tips for a better read:</strong> good light, the sheet held flat and filling the frame, and fairly neat handwriting (or printed text) all make a real difference. Very messy handwriting may come out garbled — that's the technology's limit, not a bug.</p>
        <p class="hint" style="margin:0 0 16px;">You can reopen this anytime with "❔ What this does", next to "Fill in from a photo".</p>
        <button class="btn btn-primary" id="photo-guide-close-btn" style="width:100%;">Got it</button>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#photo-guide-close-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_photo_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
  }

  document.getElementById("photo-toggle-btn").addEventListener("click", () => {
    toggleCreatorCard("photo-fill-card", () => {
      loadTesseract().catch(() => {}); // precarga en segundo plano; si falla, ya avisará el botón "Read this photo"
      let seen = true;
      try { seen = localStorage.getItem(`pivot_photo_guide_seen_${currentOrgId || "x"}`) === "1"; } catch (e) { /* no pasa nada */ }
      if (!seen) openPhotoGuideModal();
    });
  });

  document.getElementById("photo-guide-link").addEventListener("click", (e) => {
    e.preventDefault();
    openPhotoGuideModal();
  });

  let selectedPhotoFile = null;
  document.getElementById("photo-file-input").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    selectedPhotoFile = file || null;
    const preview = document.getElementById("photo-preview");
    const readBtn = document.getElementById("read-photo-btn");
    document.getElementById("photo-status").textContent = "";
    if (!file) { preview.style.display = "none"; readBtn.disabled = true; return; }
    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";
    readBtn.disabled = false;
  });

  document.getElementById("read-photo-btn").addEventListener("click", async () => {
    if (!selectedPhotoFile) return;
    const btn = document.getElementById("read-photo-btn");
    const status = document.getElementById("photo-status");
    const lang = document.getElementById("photo-lang-select").value;
    btn.disabled = true;
    status.textContent = "Loading the text reader…";
    try {
      await loadTesseract();
      status.textContent = "Reading the photo… this can take 10–30 seconds the first time.";
      const worker = await window.Tesseract.createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            status.textContent = `Reading the photo… ${Math.round(m.progress * 100)}%`;
          }
        },
      });
      let result;
      try {
        result = await worker.recognize(selectedPhotoFile);
      } finally {
        await worker.terminate();
      }
      const text = ((result && result.data && result.data.text) || "").trim();
      if (!text) throw new Error("Couldn't find any readable text in that photo.");
      const descEl = document.getElementById("ex-description");
      descEl.value = descEl.value ? descEl.value + "\n\n" + text : text;
      status.textContent = "Photo read — check \"Description\" below, then fill in Name, Category, Material, etc. by hand from what you see.";
      descEl.scrollIntoView({ behavior: "smooth", block: "center" });
      descEl.focus();
    } catch (err) {
      console.error("Photo read error:", err);
      status.textContent = "Couldn't read that photo: " + (err && err.message ? err.message : "unknown error") + ". A clearer, better-lit photo usually helps.";
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("copy-ai-template-btn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(AI_BLOCK_TEMPLATE); showMessage("Template copied — paste it into any AI chat and finish the last line.", "success"); }
    catch (e) { showMessage("Couldn't copy automatically — select and copy the text manually.", "error"); }
  });

  document.getElementById("copy-last-ex-btn").addEventListener("click", async () => {
    const last = getLastExercise();
    if (!last) { showMessage("Your library is still empty — nothing to copy yet.", "error"); return; }
    try {
      await navigator.clipboard.writeText(formatExerciseAsBlock(last));
      showMessage(`Copied exercise #${last.number} ("${last.name}") — paste it in the chat before your new idea, so the AI keeps the same style.`, "success");
    } catch (e) { showMessage("Couldn't copy automatically.", "error"); }
  });

  document.getElementById("fill-from-ai-btn").addEventListener("click", () => {
    const text = document.getElementById("ai-block-input").value;
    if (!text.trim()) { showMessage("Paste the AI's reply first.", "error"); return; }
    try {
      const data = parseBlock(text);
      applyParsedData(data);
      showMessage("Filled in from the AI reply — review everything below, draw the diagram if you want one, then save.", "success");
    } catch (err) {
      showMessage(err.message || "Couldn't read that reply.", "error");
    }
  });

  // ============================================================================
  // 6b. CREATE WITH AI DIRECTLY
  // Sends the idea to the function exercise-ai of Supabase (database/functions/), which holds the key and accepts
  // only this. Shown to the platform account alone; the function checks it again.
  // ============================================================================
  // The exercise is written in the language of the page, and the field "Language" of the form follows it.
  const AI_ERRORS = {
    not_allowed: "Your account can't use this AI button.", key: "The OpenAI key is missing or not right — check it in Supabase.", credit: "There is no credit left in the OpenAI account.",
    busy: "The AI is busy — wait a minute and try again.", model: "The AI model isn't available for this key.", topic: "That doesn't look like an exercise — describe what the players do.", idea: "Describe the exercise in a few words first.",
  };
  document.getElementById("ai-create-btn").addEventListener("click", async () => {
    const btn = document.getElementById("ai-create-btn"), status = document.getElementById("ai-status"), idea = document.getElementById("ai-idea").value.trim();
    if (btn.disabled) return;
    if (idea.length < 5) { showMessage(AI_ERRORS.idea, "error"); return; }
    if ((els.name.value.trim() || els.description.value.trim()) && !(await pivotConfirm(_t("Replace what is written in the form with the AI's exercise?")))) return;
    const lang = hasSelectOption(els.language, document.documentElement.lang) ? document.documentElement.lang : els.language.value;
    aiStopMic(); btn.disabled = true; status.textContent = "Writing the exercise… it can take up to a minute.";
    try {
      const { data, error } = await supabaseClient.functions.invoke("exercise-ai", { body: { idea, lang } });
      if (error || !data || !data.exercise) {
        let why = ""; try { why = (await error.context.json()).error; } catch (e) { /* no answer from the function: general message */ }
        showMessage(AI_ERRORS[why] || "The AI couldn't write the exercise — try again in a moment.", "error"); return;
      }
      const x = data.exercise;
      applyParsedData({ ...x, tags: (x.tags || []).join("; "), summary: (x.summary || "").slice(0, 240), objectives: (x.objectives || []).slice(0, 4) });
      els.language.value = lang;
      showMessage("The AI has filled in the form. Check it, draw the diagram if you want one, and save.", "success");
    } catch (e) { showMessage("The AI couldn't write the exercise — try again in a moment.", "error"); }
    finally { btn.disabled = false; status.textContent = ""; }
  });

  // Dictating: the browser itself turns the voice into text (some send the sound to their maker, so it says so).
  // PlayPivot keeps no sound. Browsers that cannot do it do not show the button. The words are added to the text.
  // Browsers stop by themselves after a pause, so it starts again until "Stop", a minute of silence or a hidden page.
  const AiSpeech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const AI_SILENCE = 60000;
  let aiMic = null, aiMicTimer = null;
  function aiStopMic() {
    clearTimeout(aiMicTimer);
    if (aiMic) { const m = aiMic; aiMic = null; m.onresult = m.onend = m.onerror = null; try { m.abort(); } catch (e) { /* already stopped */ } aiMicLook(false); }
  }
  function aiMicLook(on) {
    const b = document.getElementById("ai-mic-btn");
    b.textContent = on ? "⏹ Stop" : "🎤 Dictate"; b.setAttribute("aria-pressed", String(on)); document.getElementById("ai-mic-lang").disabled = on;
    document.getElementById("ai-status").textContent = on ? "Listening… speak now. Your browser turns the voice into text." : "";
  }
  if (AiSpeech) {
    const langEl = document.getElementById("ai-mic-lang"), KEY = "pivot_mic_lang", options = [...langEl.options].map((o) => o.value);
    document.getElementById("ai-voice").style.display = "inline-flex";
    let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) { /* blocked: the language of the page */ }
    langEl.value = options.includes(saved) ? saved : options.find((o) => o.startsWith(document.documentElement.lang)) || options[0];
    langEl.addEventListener("change", () => { try { localStorage.setItem(KEY, langEl.value); } catch (e) { /* only for this time */ } });
    let wanted = false, lastWords = 0;
    const listen = () => {
      const box = document.getElementById("ai-idea"), before = box.value.trim(), mic = new AiSpeech();
      mic.lang = langEl.value; mic.continuous = true; mic.interimResults = true;
      mic.onresult = (e) => { lastWords = Date.now(); box.value = [before, [...e.results].map((r) => r[0].transcript.trim()).join(" ")].filter(Boolean).join(" ").slice(0, box.maxLength); };
      mic.onend = () => {
        if (wanted && !document.hidden && Date.now() - lastWords < AI_SILENCE) { aiMicTimer = setTimeout(listen, 300); return; }
        aiMic = null; aiMicLook(false);
      };
      mic.onerror = (e) => {
        if (e.error === "aborted" || e.error === "no-speech") return;   // a pause: onend decides if it goes on
        wanted = false;
        showMessage(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The browser doesn't let PlayPivot use the microphone — allow it next to the page address." : e.error === "audio-capture" ? "No microphone was found." : "The browser couldn't turn the voice into text — try again, or type it.", "error");
      };
      try { mic.start(); aiMic = mic; aiMicLook(true); }
      catch (e) { aiMic = null; aiMicLook(false); showMessage("The browser couldn't turn the voice into text — try again, or type it.", "error"); }
    };
    document.getElementById("ai-mic-btn").addEventListener("click", () => {
      if (aiMic) {   // the last words still arrive before onend; between two starts there is nothing to wait for
        wanted = false; clearTimeout(aiMicTimer);
        const m = aiMic; try { m.stop(); } catch (e) { /* already stopped */ }
        setTimeout(() => { if (aiMic === m) aiStopMic(); }, 1500);
        return;
      }
      wanted = true; lastWords = Date.now(); listen();
    });
  }

  // ============================================================================
  // 7. START FROM AN EXISTING EXERCISE
  // Copies an exercise, diagrams included, as a new one.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Start from an existing exercise" -- une liste déroulante juste en
  // dessous du bloc IA, pas un renvoi vers la Library. Copie tout, y
  // compris le diagramme (contrairement au bloc IA, qui ne touche jamais
  // au dessin) -- l'original reste intact, ça crée une fiche à part.
  // -----------------------------------------------------------------------
  // Igual que con "Fill in with AI" y "Fill in from a photo": la primera vez
  // que alguien del club abre este botón le sale una ventana corta
  // explicando qué hace, y el enlace "❔" la vuelve a abrir cuando quieras.
  function openStartGuideModal() {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed; inset:0; background:rgba(20,20,22,0.55); display:flex; align-items:center; justify-content:center; z-index:999; padding:16px;";
    overlay.innerHTML = `
      <div style="background:var(--card); border-radius:12px; max-width:460px; width:100%; padding:24px 26px; max-height:85vh; overflow-y:auto;">
        <h3 style="margin:0 0 6px; font-size:17px;">Start from an existing exercise — how it works</h3>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 10px;">Pick any exercise you can already see in the dropdown below and click <strong>"Use as starting point"</strong>. Everything copies over — name, categories, material, description, and the court diagram — into this new exercise.</p>
        <p style="font-size:14.5px; line-height:1.7; margin:0 0 16px;">The original exercise is never touched — this always creates a brand new one. Review and change whatever you like before saving.</p>
        <button class="btn btn-primary" id="start-guide-close-btn" style="width:100%;">Got it</button>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector("#start-guide-close-btn").addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    try { localStorage.setItem(`pivot_start_guide_seen_${currentOrgId || "x"}`, "1"); } catch (e) { /* no pasa nada si el almacenamiento está bloqueado */ }
  }

  document.getElementById("start-from-toggle-btn").addEventListener("click", () => {
    toggleCreatorCard("start-from-card", () => {
      let seen = true;
      try { seen = localStorage.getItem(`pivot_start_guide_seen_${currentOrgId || "x"}`) === "1"; } catch (e) { /* no pasa nada */ }
      if (!seen) openStartGuideModal();
    });
  });

  document.getElementById("start-guide-link").addEventListener("click", (e) => {
    e.preventDefault();
    openStartGuideModal();
  });

  function populateStartFromSelect() {
    const sel = document.getElementById("start-from-select");
    const current = sel.value;
    sel.innerHTML = '<option value="">Pick an exercise…</option>';
    allExercises.slice().sort((a, b) => (a.number || 0) - (b.number || 0)).forEach((e) => {
      const opt = document.createElement("option");
      opt.value = e.id;
      opt.textContent = `#${e.number || "—"} — ${e.name}${e.organization_id !== currentOrgId ? " 🌐" : ""}`;
      sel.appendChild(opt);
    });
    sel.value = current;
  }

  document.getElementById("start-from-btn").addEventListener("click", () => {
    const id = document.getElementById("start-from-select").value;
    if (!id) { showMessage("Pick an exercise from the list first.", "error"); return; }
    const source = allExercises.find((e) => e.id === id);
    if (!source) return;
    applyParsedData({
      number: nextNumber(), name: source.name, difficulty: source.difficulty,
      age: source.age, categories: source.categories, material: source.material,
      tags: (source.tags || []).join("; "), objectives: source.objectives,
      summary: source.summary, description: source.description, variants: source.variants,
    });
    diagram = JSON.parse(JSON.stringify(source.diagram || {}));
    diagramCourtTypes = Object.assign(defaultDiagramCourtTypes(), source.court_types || {});
    currentStep = "court_1";
    buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render();
    document.getElementById("start-from-select").value = "";
    showMessage(`Started from "${source.name}" — review everything, then save as your own.`, "success");
  });

  // ============================================================================
  // 8. TICK-LISTS
  // Ages, categories and material, and the text on their buttons.
  // ============================================================================

  function buildCheckboxGroup(containerId, options, prefix) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    options.forEach((opt) => {
      const label = document.createElement("label");
      label.className = "checkbox-field";
      const icon = CATEGORY_ICONS[opt] ? `<span class="category-icon">${CATEGORY_ICONS[opt]}</span> ` : "";
      label.innerHTML = `<input type="checkbox" value="${opt}" data-group="${prefix}" /> <span style="font-size:13px;">${icon}${opt}</span>`;
      el.appendChild(label);
    });
  }
  buildCheckboxGroup("age-group", AGE_GROUPS, "age");
  buildCheckboxGroup("categories-group", CATEGORIES, "categories");
  buildCheckboxGroup("material-group", MATERIALS, "material");

  function getCheckedValues(prefix) {
    return Array.from(document.querySelectorAll(`input[data-group="${prefix}"]:checked`)).map((cb) => cb.value);
  }
  function setCheckedValues(prefix, values) {
    document.querySelectorAll(`input[data-group="${prefix}"]`).forEach((cb) => { cb.checked = (values || []).includes(cb.value); });
    updateGroupToggleLabels();
  }

  // Age groups/Categories/Material -- cerrados por defecto (como el
  // "▸ Fill in with AI" de más arriba), en vez de siempre visibles, para
  // que el formulario ocupe menos alto. La etiqueta muestra cuántos hay
  // marcados aunque el grupo esté cerrado.
  const GROUP_TOGGLES = [["age-group", "Age groups", "age"], ["categories-group", "Categories", "categories"], ["material-group", "Material", "material"]];
  function updateGroupToggleLabels() {
    GROUP_TOGGLES.forEach(([key, label, prefix]) => {
      const section = document.getElementById(key);
      const toggle = document.getElementById(`${key}-toggle`);
      const isOpen = section.style.display !== "none";
      const count = getCheckedValues(prefix).length;
      toggle.textContent = (isOpen ? "▾ " : "▸ ") + _t(label) + (count ? ` (${count})` : "");
    });
  }
  GROUP_TOGGLES.forEach(([key]) => {
    const section = document.getElementById(key);
    document.getElementById(`${key}-toggle`).addEventListener("click", (e) => {
      e.preventDefault();
      section.style.display = section.style.display === "none" ? "" : "none";
      updateGroupToggleLabels();
    });
    section.addEventListener("change", updateGroupToggleLabels);
  });
  updateGroupToggleLabels();

  // ============================================================================
  // 9. DRAWING TOOLS AND DIAGRAM TABS
  // The toolbar is shared with Play design. Each tab is an independent court.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Barre d'outils du diagramme (17 outils, comme court_editor.py)
  // -----------------------------------------------------------------------
  buildSharedToolbar(["tools-row1", "tools-row2", "tools-row3"], (key) => { activeTool = key; }, { text: true });

  // Antes el nombre de la pestaña incluía el tipo FIJO ("Diagram 4
  // (vertical)") porque nunca podía cambiar. Ahora que sí puede, se
  // calcula en vivo a partir de diagramCourtTypes -- así la pestaña
  // siempre dice la verdad, sea cual sea el tipo elegido para ese
  // diagrama en concreto.
  const COURT_TYPE_SHORT_LABEL = { half: "half court", vertical: "vertical", full: "full court" };
  function stepTabLabel(i, cid) {
    return `Diagram ${i + 1} (${COURT_TYPE_SHORT_LABEL[diagramCourtTypes[cid]] || "half court"})`;
  }

  function buildStepTabs() {
    const row = document.getElementById("step-tabs");
    row.innerHTML = "";
    COURT_IDS.forEach((cid, i) => {
      const btn = document.createElement("button");
      btn.className = "step-tab" + (cid === currentStep ? " active" : "");
      btn.textContent = stepTabLabel(i, cid);
      btn.addEventListener("click", () => { currentStep = cid; buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render(); });
      row.appendChild(btn);
    });
    // BUG arreglado (Dani, voz, 2026-10-04: "cuando haces la siguiente
    // etapa no siempre funciona bien el de ejercicios"): "Copy to next
    // diagram" no tiene a dónde copiar estando ya en "Diagram 5" (el
    // último de los 5, no hay un "Diagram 6") -- el click no hacía NADA,
    // sin ningún aviso ni mensaje, así que parecía que el botón estaba
    // roto en vez de que simplemente no hubiera un "siguiente" a donde ir.
    // Ahora se deshabilita visualmente (atenuado + tooltip) en ese caso,
    // en vez de fingir que funciona y quedarse callado.
    if (els.copyStepBtn) {
      const isLast = currentStep === COURT_IDS[COURT_IDS.length - 1];
      els.copyStepBtn.disabled = isLast;
      els.copyStepBtn.title = isLast ? "This is already the last diagram — there's no \"next\" one to copy into." : "";
    }
  }

  function syncCourtTypeSelect() {
    els.stepCourtType.value = diagramCourtTypes[currentStep] || "half";
  }
  els.stepCourtType.addEventListener("change", () => {
    diagramCourtTypes[currentStep] = els.stepCourtType.value;
    buildStepTabs(); resizeCanvasForStep(); render();
  });

  // ============================================================================
  // 10. DRAWING ON SCREEN
  // Repaints the court, the elements and the selection outline.
  // ============================================================================

  function resizeCanvasForStep() {
    [cssW, cssH] = CANVAS_SIZES[diagramCourtTypes[currentStep] || "half"];
    ctx = setupHiDPICanvas(els.canvas, cssW, cssH);
  }

  // -----------------------------------------------------------------------
  // Fonds de terrain (visuels seulement, jamais exportés)
  // -----------------------------------------------------------------------
  function drawBackground() {
    drawCourtBackground(ctx, els.canvas, diagramCourtTypes[currentStep] || "half", cssW, cssH);
  }

  function toPx(x, y) { return [x * cssW, y * cssH]; }
  function currentElements() { return diagram[currentStep] || (diagram[currentStep] = []); }

  function render() {
    drawBackground();
    currentElements().forEach((el) => drawDiagramElement(ctx, toPx, els.canvas, el));
    drawSelectionHighlight();
  }

  // Aro discontinuo (punto/zona) o línea discontinua más gruesa por
  // detrás (flecha/pase/pantalla) alrededor del elemento seleccionado --
  // sin tocar court-diagram.js, que no sabe nada de selección. Se
  // comprueba que `selectedElement` siga en el diagrama actual antes de
  // dibujar nada -- así, cambiar de paso/deshacer/borrar hace que el
  // resalte desaparezca solo, sin tener que acordarse de limpiar la
  // variable en cada sitio que toca el diagrama.
  function drawSelectionHighlight() {
    if (activeTool !== "select" || !selectedElement || !currentElements().includes(selectedElement)) return;
    const el = selectedElement;
    ctx.save();
    ctx.strokeStyle = "#ec6718";
    ctx.setLineDash([4, 3]);
    if (el.points && el.points.length >= 2) {
      const [x1, y1] = el.points[0], [x2, y2] = el.points[el.points.length - 1];
      const [px1, py1] = toPx(x1, y1), [px2, py2] = toPx(x2, y2);
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.45;
      ctx.beginPath(); ctx.moveTo(px1, py1); ctx.lineTo(px2, py2); ctx.stroke();
    } else if (el.type === "zone") {
      const [x, y] = toPx(el.x, el.y);
      const [x2, y2] = toPx(el.x + el.w, el.y + el.h);
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 3, y - 3, (x2 - x) + 6, (y2 - y) + 6);
    } else if (el.type === "text") {
      const [px, py] = toPx(el.x, el.y), b = diagramTextBox(el);
      ctx.lineWidth = 2;
      ctx.strokeRect(px - b.w / 2 - 3, py - b.h / 2 - 3, b.w + 6, b.h + 6);
    } else if (el.x !== undefined) {
      const [px, py] = toPx(el.x, el.y);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // Extraído a su propia función para poder llamarlo tanto desde
  // Del/Backspace como desde el botón "🗑 Delete element" (a petición de
  // Dani -- en una tablet/pista no siempre hay teclado a mano).
  function deleteSelectedElement() {
    if (!selectedElement || !currentElements().includes(selectedElement)) return;
    const idx = currentElements().indexOf(selectedElement);
    if (idx !== -1) currentElements().splice(idx, 1);
    selectedElement = null;
    dragging = null;
    render();
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    // No robarle Backspace a un campo de texto normal de la página
    // (nombre, descripción, tags...) -- solo actúa si el foco no está
    // en un input/textarea/select y hay algo seleccionado en el lienzo.
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!selectedElement || !currentElements().includes(selectedElement)) return;
    e.preventDefault();
    deleteSelectedElement();
  });
  document.getElementById("delete-element-btn").addEventListener("click", deleteSelectedElement);

  // ============================================================================
  // 11. MOUSE AND TOUCH
  // Positions are stored as fractions of the court, so a drawing looks the same on any screen. Adds,
  // moves, selects and writes text.
  // ============================================================================

  function eventToFraction(e) {
    const rect = els.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
  }
  // BUG arreglado (Dani, voz, 2026-10-04: "el botón de borrar elemento no
  // funciona"): una "zone" (rectángulo resaltado) guarda su ESQUINA
  // superior-izquierda en `el.x`/`el.y`, no su centro -- esta función
  // trataba esa esquina como si fuera un punto normal (jugador, cono...)
  // y solo la "seleccionaba" si se hacía clic a menos de 0.06 de esa
  // esquina EXACTA. Hacer clic en cualquier otro punto del rectángulo
  // (lo normal: el centro, o cualquier sitio dentro) no encontraba nada
  // que seleccionar -- así que "🗑 Delete element" no tenía nada que
  // borrar y parecía que el botón simplemente no funcionaba, para una
  // zone en concreto. Ahora, para una zone, se comprueba si (x,y) cae
  // DENTRO del rectángulo (con un pequeño margen); el resto de elementos
  // (jugador, cono, balón...) sigue igual que siempre.
  function elementAt(x, y) {
    return currentElements().find((el) => {
      if (el.type === "zone") {
        const pad = 0.015;
        return x >= el.x - pad && x <= el.x + el.w + pad && y >= el.y - pad && y <= el.y + el.h + pad;
      }
      if (el.type === "text") {
        // Texto libre: se selecciona haciendo clic en cualquier punto de su caja (con un pequeño margen).
        const b = diagramTextBox(el), pad = 4;
        return Math.abs(x - el.x) * cssW <= b.w / 2 + pad && Math.abs(y - el.y) * cssH <= b.h / 2 + pad;
      }
      return el.x !== undefined && Math.hypot(el.x - x, el.y - y) < 0.06;
    });
  }
  // Distancia de un punto al segmento [x1,y1]-[x2,y2] -- para poder
  // seleccionar una flecha/pase/pantalla haciendo clic CERCA de la
  // línea, no solo exactamente sobre uno de sus dos extremos.
  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function elementAtAny(x, y) {
    const point = elementAt(x, y);
    if (point) return point;
    return currentElements().find((el) => {
      if (!el.points || el.points.length < 2) return false;
      const [x1, y1] = el.points[0], [x2, y2] = el.points[el.points.length - 1];
      return distToSegment(x, y, x1, y1, x2, y2) < 0.02;
    }) || null;
  }

  // Texto libre sobre la pista: pregunta el texto (diálogo propio) y lo coloca donde se hizo clic.
  // Cancelar o dejarlo vacío no añade nada. Doble clic sobre un texto lo edita (vacío = lo borra).
  const FREE_TEXT_MAX = 80;
  async function placeTextAt(x, y) {
    const t = await pivotPrompt(_t("Text to write on the diagram:"), "");
    if (t === null || t === undefined) return;
    const text = String(t).replace(/\s+/g, " ").trim().slice(0, FREE_TEXT_MAX);
    if (!text) return;
    currentElements().push({ type: "text", x: Math.min(0.97, Math.max(0.03, x)), y: Math.min(0.97, Math.max(0.03, y)), text, color: els.colorSelect.value });
    exerciseDirty = true; render();
  }
  els.canvas.addEventListener("mousedown", onDown); els.canvas.addEventListener("touchstart", onDown);
  function onDown(e) {
    e.preventDefault();
    const { x, y } = eventToFraction(e);
    if (activeTool === "select") {
      const hit = elementAtAny(x, y);
      selectedElement = hit;
      // Solo los elementos de "punto" (jugador, cono, zona...) se
      // arrastran, como ya era -- una flecha/pase/pantalla se
      // selecciona (para poder borrarla) pero no se arrastra de un
      // clic, sus dos extremos no tienen una sola posición que mover.
      dragging = hit && hit.x !== undefined ? hit : null;
      dragOffset = dragging && dragging.type === "zone" ? { dx: dragging.x - x, dy: dragging.y - y } : { dx: 0, dy: 0 };
      render();
      return;
    }
    if (activeTool === "text") { placeTextAt(x, y); return; }
    if (["player","defender","coach","cone","ball","post","handoff"].includes(activeTool)) {
      const el = { type: activeTool, x, y, color: els.colorSelect.value };
      // BUG arreglado (Dani, voz, 2026-10-04: "cuando clicas jugadores...
      // uno te dice el jugador o el número y el otro no te dice nada"):
      // Play design SÍ preguntaba el número al colocar un jugador/defensor
      // (prompt con el siguiente número como valor por defecto, editable
      // ahí mismo); aquí se asignaba el siguiente número en silencio, sin
      // preguntar nada -- la auto-numeración era la MISMA, solo que un
      // editor avisaba y el otro no. Ahora pregunta igual que en Play
      // design; cancelar el prompt cancela la colocación (no se añade
      // nada), igual que allí.
      if (activeTool === "player" || activeTool === "defender") {
        const counterKey = activeTool === "player" ? "nextPlayerNum" : "nextDefenderNum";
        const label = prompt("Number/label for this " + activeTool + ":", String(pointCounters[counterKey]));
        if (label === null) return; // cancelado -- no se coloca nada
        el.label = label.trim();
        pointCounters[counterKey]++;
      }
      currentElements().push(el);
      render();
      return;
    }
    if (activeTool === "zone") { drawingFrom = { x, y }; return; }
    drawingFrom = { x, y };
  }
  els.canvas.addEventListener("mousemove", onMove); els.canvas.addEventListener("touchmove", onMove);
  function onMove(e) {
    if (!dragging && !drawingFrom) return;
    e.preventDefault();
    const { x, y } = eventToFraction(e);
    if (dragging) { dragging.x = Math.min(0.97, Math.max(0.03, x + dragOffset.dx)); dragging.y = Math.min(0.97, Math.max(0.03, y + dragOffset.dy)); render(); }
    else if (activeTool === "zone") {
      render();
      drawZoneElement(ctx, toPx, els.canvas, { x: Math.min(drawingFrom.x, x), y: Math.min(drawingFrom.y, y), w: Math.abs(x - drawingFrom.x), h: Math.abs(y - drawingFrom.y), color: els.colorSelect.value });
    } else {
      render();
      const previewType = activeTool === "screen" ? "screen" : activeTool;
      if (previewType === "screen") drawScreenElement(ctx, toPx, { points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value });
      else drawLineElement(ctx, toPx, { type: activeTool, points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value });
    }
  }
  window.addEventListener("mouseup", onUp); window.addEventListener("touchend", onUp);
  function onUp(e) {
    if (dragging) { dragging = null; return; }
    if (drawingFrom) {
      const { x, y } = eventToFraction(e.changedTouches ? e.changedTouches[0] : e);
      if (activeTool === "zone") {
        if (Math.abs(x - drawingFrom.x) > 0.02 && Math.abs(y - drawingFrom.y) > 0.02) {
          currentElements().push({ type: "zone", x: Math.min(drawingFrom.x, x), y: Math.min(drawingFrom.y, y), w: Math.abs(x - drawingFrom.x), h: Math.abs(y - drawingFrom.y), color: els.colorSelect.value });
        }
      } else if (Math.hypot(x - drawingFrom.x, y - drawingFrom.y) > 0.03) {
        currentElements().push({ type: activeTool, points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value });
      }
      drawingFrom = null; render();
    }
  }
  els.canvas.addEventListener("dblclick", async (e) => {
    const { x, y } = eventToFraction(e);
    const el = elementAt(x, y);
    if (el && el.type === "text") {
      const t = await pivotPrompt(_t("Text to write on the diagram:"), el.text || "");
      if (t === null || t === undefined) return;
      const text = String(t).replace(/\s+/g, " ").trim().slice(0, FREE_TEXT_MAX);
      if (!text) { selectedElement = el; deleteSelectedElement(); } else { el.text = text; render(); }
      exerciseDirty = true;
      return;
    }
    if (el && (el.type === "player" || el.type === "defender")) {
      const label = prompt("Label for this player:", el.label || "");
      if (label !== null) { el.label = label.trim(); render(); }
    }
  });

  // ============================================================================
  // 12. UNDO, CLEAR AND COPY A DIAGRAM
  // "Copy" starts the next diagram where the movements of the previous one ended.
  // ============================================================================

  document.getElementById("undo-btn").addEventListener("click", () => { currentElements().pop(); render(); });
  document.getElementById("clear-btn").addEventListener("click", () => { diagram[currentStep] = []; render(); });
  // Dani, test funcional ronda 30 (hallazgo MEDIO nº6, mismo botón que
  // ya se había aclarado con Dani en la ronda 27): esto ACUMULABA sobre
  // lo que ya hubiera en el diagrama siguiente en vez de reemplazarlo --
  // usar el botón dos veces sobre el mismo destino (el propio flujo que
  // invita el hint-text: copiar, ajustar, copiar otra vez) dejaba
  // jugadores/flechas/conos duplicados superpuestos. "Copy to next
  // diagram" reemplaza el diagrama siguiente por una copia del actual,
  // como ya dice el texto de ayuda ("duplicates everything into the
  // next diagram") -- no lo suma a lo que ya hubiera ahí.
  // A petición de Dani: "Copy to next diagram" debería aplicar el
  // movimiento, como ya hace "+ Add step" en Play design (play_design.html)
  // -- si hay una flecha/dribble/pase/tiro moviendo a un jugador o al
  // balón, el diagrama copiado empieza con ese jugador/balón YA en el
  // punto de llegada, no en el de salida.
  //
  // A diferencia de Play design, aquí cada línea de movimiento NO guarda
  // a qué jugador pertenece (pointId) -- el editor de ejercicios siempre
  // ha sido más de "dibujo libre", sin ese enganche. Así que se resuelve
  // por proximidad: el jugador/balón/etc. más cercano al INICIO de la
  // línea es a quien mueve -- mismo margen de tolerancia (0.09, en
  // fracción de cancha) que usa Play design para el mismo gesto al
  // EMPEZAR a dibujar una línea de movimiento. Si no hay nada
  // suficientemente cerca del inicio, esa línea no mueve a nadie.
  //
  // Las líneas de movimiento reales (arrow/dribble/pass/shot) Y las
  // fintas (fake_move/fake_pass/fake_shot) no pasan al diagrama
  // siguiente -- representan algo que "ya pasó" en ESTE diagrama, y
  // dejarlas dibujadas encima de un jugador que ya se movió quedaría mal
  // (y habría que borrarlas a mano de todas formas). Todo lo demás
  // (jugadores, defensas, coach, balón, conos, postes, handoffs,
  // pantallas, zonas) se copia igual que antes, en su sitio.
  const MOVER_LINE_TYPES = ["arrow", "dribble", "pass", "shot"];
  const DROPPED_LINE_TYPES = ["arrow", "dribble", "pass", "shot", "fake_move", "fake_pass", "fake_shot"];
  const POINT_TYPES_FOR_MOVEMENT = ["player", "defender", "coach", "ball", "cone", "post", "handoff"];
  const MOVE_MATCH_RADIUS = 0.09;
  const BALL_ATTACH_RADIUS = 0.06;

  function nearestPointElement(elements, x, y, excludeSet) {
    let best = null, bestDist = Infinity;
    elements.forEach((el) => {
      if (!POINT_TYPES_FOR_MOVEMENT.includes(el.type) || excludeSet.has(el)) return;
      const d = Math.hypot(el.x - x, el.y - y);
      if (d < MOVE_MATCH_RADIUS && d < bestDist) { best = el; bestDist = d; }
    });
    return best;
  }

  function resolveMovementForCopy(elements) {
    // Primero se decide QUIÉN se mueve con cada línea, sobre las
    // posiciones originales -- así, si dos líneas se resuelven en el
    // mismo lote, la segunda no "engancha" por error al jugador que la
    // primera ya movió.
    const usedAsTarget = new Set();
    const moves = [];
    elements.forEach((el) => {
      if (!MOVER_LINE_TYPES.includes(el.type) || !el.points || el.points.length < 2) return;
      const [sx, sy] = el.points[0];
      const [ex, ey] = el.points[el.points.length - 1];
      let target = nearestPointElement(elements, sx, sy, usedAsTarget);
      if (!target) return;
      if ((el.type === "pass" || el.type === "shot") && (target.type === "player" || target.type === "defender")) {
        // Una pase/tiro: quien vuela es el balón, no quien lo envía --
        // igual que en Play design.
        const ball = elements.find((b) => b !== target && b.type === "ball" && Math.hypot(b.x - target.x, b.y - target.y) < BALL_ATTACH_RADIUS);
        if (ball) target = ball; else return; // sin balón cerca, no hay nada que mover con un pase/tiro
      }
      usedAsTarget.add(target);
      moves.push({ target, dx: ex - target.x, dy: ey - target.y, carriesCompanion: el.type === "arrow" || el.type === "dribble" });
    });
    moves.forEach(({ target, dx, dy, carriesCompanion }) => {
      if (carriesCompanion && (target.type === "player" || target.type === "defender")) {
        const ball = elements.find((b) => b !== target && b.type === "ball" && Math.hypot(b.x - target.x, b.y - target.y) < BALL_ATTACH_RADIUS);
        if (ball) { ball.x += dx; ball.y += dy; }
      }
      target.x += dx; target.y += dy;
    });
    return elements.filter((el) => !DROPPED_LINE_TYPES.includes(el.type));
  }

  document.getElementById("copy-step-btn").addEventListener("click", async () => {
    const idx = COURT_IDS.indexOf(currentStep);
    if (idx >= COURT_IDS.length - 1) return;
    const nextStep = COURT_IDS[idx + 1];
    // A petición de Dani: avisar antes de reemplazar -- si el diagrama de
    // destino ya tenía algo dibujado, "Copy to next diagram" lo sustituía
    // en silencio (así quedó decidido en la ronda 30, para que usar el
    // botón dos veces no acumulara duplicados), pero sustituir sin avisar
    // significa que un diagrama ya trabajado se puede perder sin querer.
    if ((diagram[nextStep] || []).length > 0 && !await pivotConfirm(`${stepTabLabel(COURT_IDS.indexOf(nextStep), nextStep)} already has something drawn on it. Replace it with a copy of ${stepTabLabel(idx, currentStep)}?`)) return;
    const cloned = JSON.parse(JSON.stringify(currentElements()));
    diagram[nextStep] = resolveMovementForCopy(cloned);
    // Dani (voz, 2026-10-04): si vas a copiar lo dibujado a la siguiente
    // pista, lo lógico es que la siguiente tenga el MISMO tipo de pista --
    // si no, las posiciones (guardadas como fracción 0-1 del ancho/alto)
    // se reinterpretan sobre una forma distinta y el dibujo copiado queda
    // descolocado. Mismo criterio que "+ Add step" en Jugadas (play_design.html),
    // que ya hace esto. Si el usuario había elegido OTRO tipo a propósito
    // para la siguiente pista, esto se lo pisa -- pero es lo más seguro
    // por defecto al encadenar una secuencia, que es justo para lo que
    // existe este botón.
    diagramCourtTypes[nextStep] = diagramCourtTypes[currentStep];
    currentStep = nextStep;
    buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render();
  });

  // ============================================================================
  // 13. CLUB AND EXERCISE LIST
  // Finds the club and role, and loads the exercises used for numbering and copying.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Club + logo
  // -----------------------------------------------------------------------
  async function loadMyOrganization() { // lo hace shared/core/page-common.js; aquí solo se guarda lo que usa esta página
    const me = await pivotLoadMyClub(els.orgName, els.orgLogo);
    currentUserId = me.userId; isPlatformController = me.isPlatformController; document.getElementById("ai-direct").style.display = isPlatformController ? "block" : "none"; myOrgIds = me.orgIds; myRole = me.role;
    if (!me.orgId) return null;
    currentOrgId = me.orgId;
    return currentOrgId;
  }

  let creatorNames = {}; // user_id -> full_name, para "Created by" (ver openExercise)

  async function loadExercises() {
    // Las 2 consultas no dependen una de otra -- se lanzan a la vez
    // (Promise.all) en vez de una detrás de otra.
    // 2026-09-30 (Dani, mismo arreglo que Training builder): visible_exercises()
    // filtra por los 4 círculos reales sin el atajo de platform controller;
    // pivotFilterVisibleRows quita además mis propios ejercicios de OTRO
    // club (no son "de otro club" de verdad -- antes salían marcados con
    // 🌐 en "Start from an existing exercise" como si lo fueran).
    const [{ data, error }, { data: favRows }] = await Promise.all([
      supabaseClient.rpc("visible_exercises").select("*").order("number"),
      supabaseClient.from("exercise_favorites").select("exercise_id").eq("user_id", currentUserId),
    ]);
    if (error) { showMessage(error.message, "error"); console.error(error); return; }
    allExercises = pivotFilterVisibleRows(data || [], currentOrgId, myOrgIds);
    populateStartFromSelect();

    myFavoriteIds = new Set((favRows || []).map((r) => r.exercise_id));
    if (currentExId) els.favorite.checked = myFavoriteIds.has(currentExId);

    // "Created by" -- consulta aparte (no un join embebido de PostgREST)
    // porque no hay garantía de que exercises.created_by tenga una relación
    // de clave foránea declarada hacia profiles; esto funciona siempre.
    const creatorIds = Array.from(new Set(allExercises.map((e) => e.created_by).filter(Boolean)));
    if (creatorIds.length > 0) {
      const { data: creators } = await supabaseClient.from("profiles").select("id, full_name").in("id", creatorIds);
      creatorNames = {};
      (creators || []).forEach((p) => { creatorNames[p.id] = p.full_name; });
    }
    updateNumberHint();
  }

  // ============================================================================
  // 14. FORM: DEFAULTS, RESET AND NUMBERING
  // Remembers the last language and sharing level, empties the form and suggests the next number.
  // ============================================================================

  function lastPrefsKey() { return `pivot_ex_last_prefs_${currentOrgId || ""}`; }
  function loadLastExercisePrefs() {
    try { return JSON.parse(localStorage.getItem(lastPrefsKey())) || {}; } catch (e) { return {}; }
  }
  function saveLastExercisePrefs() {
    try { localStorage.setItem(lastPrefsKey(), JSON.stringify({ language: els.language.value, visibility: els.visibility.value })); } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }
  function hasSelectOption(sel, value) {
    return !!value && [...sel.options].some((o) => o.value === value && !o.disabled);
  }

  function resetForm() {
    els.number.value = ""; els.name.value = ""; els.difficulty.value = "1"; els.favorite.checked = false;
    els.tags.value = ""; els.objectives.value = ""; els.summary.value = ""; els.description.value = ""; els.variants.value = "";
    // Dani 2026-11-06: recordar el último idioma y la última opción de "¿Quién puede ver este ejercicio?"
    // que se usaron, para no cambiarlos en cada ejercicio nuevo.
    const lastPrefs = loadLastExercisePrefs();
    els.visibility.value = hasSelectOption(els.visibility, lastPrefs.visibility) ? lastPrefs.visibility : "team";
    els.language.value = hasSelectOption(els.language, lastPrefs.language) ? lastPrefs.language : "en";
    currentTranslationGroupId = null;
    setCheckedValues("age", []); setCheckedValues("categories", []); setCheckedValues("material", []);
    diagram = {}; currentStep = "court_1";
    diagramCourtTypes = defaultDiagramCourtTypes();
    pointCounters.nextPlayerNum = 1; pointCounters.nextDefenderNum = 1;
  }

  function nextNumber() {
    // seulement les exercices du club actuel -- sinon les modèles partagés
    // (jusqu'au numéro 99) feraient exploser la numérotation de tout
    // nouveau club à "100" dès le premier exercice
    return allExercises
      .filter((e) => e.organization_id === currentOrgId)
      .reduce((max, e) => Math.max(max, e.number || 0), 0) + 1;
  }

  // A petición de Dani: "no tiene demasiado sentido el número si no
  // sabemos dónde está el conteo" -- un texto junto a "Number" con cuántos
  // ejercicios tiene ya el club, para que el número asignado tenga
  // contexto. Mismo filtro que nextNumber() (solo el club actual, no los
  // ejercicios compartidos de otros clubes) para que la cifra y el número
  // asignado cuadren entre sí.
  function updateNumberHint() {
    if (!els.numberHint) return;
    const count = allExercises.filter((e) => e.organization_id === currentOrgId).length;
    els.numberHint.textContent = count === 0
      ? "— your library is empty so far"
      : `— ${count} exercise${count === 1 ? "" : "s"} already in your library`;
  }

  function resetPdfPreview() {
    document.getElementById("pdf-preview-frame").style.display = "none";
    document.getElementById("pdf-preview-empty").style.display = "block";
  }

  // ============================================================================
  // 15. AUTOMATIC DRAFT
  // Keeps unsaved work in this browser and offers it again after an accident.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Borrador automático (2026-11-07): mientras se escribe un ejercicio NUEVO
  // se guarda una copia en este navegador (cada ~1,5 s tras el último
  // cambio). Si se cierra la pestaña sin guardar, al abrir "nuevo ejercicio"
  // se ofrece recuperarla. Se borra al guardar o al descartarla.
  // -----------------------------------------------------------------------
  function draftKey() { return `pivot_ex_draft_${currentOrgId || ""}`; }
  function collectDraft() {
    return { savedAt: Date.now(), number: els.number.value, name: els.name.value, difficulty: els.difficulty.value, favorite: els.favorite.checked, tags: els.tags.value, objectives: els.objectives.value,
      summary: els.summary.value, description: els.description.value, variants: els.variants.value, language: els.language.value, visibility: els.visibility.value,
      age: getCheckedValues("age"), categories: getCheckedValues("categories"), material: getCheckedValues("material"), diagram: diagram, court_types: diagramCourtTypes };
  }
  function draftHasContent(d) {
    return !!((d.name || "").trim() || (d.summary || "").trim() || (d.description || "").trim() || (d.variants || "").trim() || (d.objectives || "").trim() || (d.tags || "").trim() || Object.values(d.diagram || {}).some((a) => a && a.length));
  }
  let draftTimer = null;
  function scheduleDraftSave() {
    if (currentExId) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (currentExId) return;
      try { const d = collectDraft(); if (draftHasContent(d)) localStorage.setItem(draftKey(), JSON.stringify(d)); } catch (e) {}
    }, 1500);
  }
  function clearDraft() { clearTimeout(draftTimer); try { localStorage.removeItem(draftKey()); } catch (e) {} const b = document.getElementById("draft-banner"); if (b) b.style.display = "none"; }
  function offerDraft() {
    const banner = document.getElementById("draft-banner");
    if (!banner) return;
    banner.style.display = "none";
    if (currentExId) return;
    let d = null; try { d = JSON.parse(localStorage.getItem(draftKey()) || "null"); } catch (e) {}
    if (!d || !draftHasContent(d)) return;
    if (els.name.value.trim()) return; // ya se está escribiendo otro
    const when = new Date(d.savedAt || Date.now()).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    document.getElementById("draft-banner-text").textContent = _t("You have an unsaved draft{name} from {when}.", { name: d.name && d.name.trim() ? ` (“${d.name.trim()}”)` : "", when });
    banner.style.display = "flex";
  }
  function applyDraft() {
    let d = null; try { d = JSON.parse(localStorage.getItem(draftKey()) || "null"); } catch (e) {}
    if (!d) return;
    els.number.value = d.number || els.number.value; els.name.value = d.name || ""; els.difficulty.value = d.difficulty || "1"; els.favorite.checked = !!d.favorite;
    els.tags.value = d.tags || ""; els.objectives.value = d.objectives || ""; els.summary.value = d.summary || ""; els.description.value = d.description || ""; els.variants.value = d.variants || "";
    if (d.language) els.language.value = d.language; if (d.visibility) els.visibility.value = d.visibility;
    setCheckedValues("age", d.age || []); setCheckedValues("categories", d.categories || []); setCheckedValues("material", d.material || []);
    diagram = d.diagram || {};
    diagramCourtTypes = Object.assign(defaultDiagramCourtTypes(), d.court_types || {});
    currentStep = "court_1";
    pointCounters.nextPlayerNum = 1; pointCounters.nextDefenderNum = 1;
    Object.values(diagram).forEach((elements) => (elements || []).forEach((el) => {
      const n = parseInt(el.label, 10); if (isNaN(n)) return;
      if (el.type === "player" && n >= pointCounters.nextPlayerNum) pointCounters.nextPlayerNum = n + 1;
      if (el.type === "defender" && n >= pointCounters.nextDefenderNum) pointCounters.nextDefenderNum = n + 1;
    }));
    buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render();
    document.getElementById("draft-banner").style.display = "none";
    exerciseDirty = true;
  }
  document.getElementById("draft-restore-btn").addEventListener("click", applyDraft);
  document.getElementById("draft-discard-btn").addEventListener("click", clearDraft);
  window.addEventListener("beforeunload", () => { if (!currentExId) { try { const d = collectDraft(); if (draftHasContent(d)) localStorage.setItem(draftKey(), JSON.stringify(d)); } catch (e) {} } });

  // ============================================================================
  // 16. OPEN, SAVE AND DELETE
  // Creates or updates the exercise. The Save button is locked while saving.
  // ============================================================================

  function newExercise() {
    currentExId = null;
    resetForm();
    els.number.value = nextNumber();
    buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render();
    els.editorArea.style.display = "block";
    document.getElementById("delete-ex-btn").style.display = "none";
    document.getElementById("save-ex-btn").style.display = "inline-block";
    [els.number, els.name, els.difficulty, els.favorite, els.tags, els.objectives, els.summary, els.description, els.variants, els.language, els.visibility]
      .forEach((el) => (el.disabled = false));
    resetPdfPreview();
    document.getElementById("ex-created-by").style.display = "none";
    document.getElementById("new-after-save-btn").style.display = "none";
    exerciseDirty = false;
    offerDraft();
  }

  function openExercise(id) {
    const e = allExercises.find((ex) => ex.id === id);
    if (!e) return;
    document.getElementById("new-after-save-btn").style.display = "none";
    exerciseDirty = false;
    currentExId = id;
    currentTranslationGroupId = e.translation_group_id || null;
    els.number.value = e.number || ""; els.name.value = e.name; els.difficulty.value = String(e.difficulty || 1);
    els.favorite.checked = myFavoriteIds.has(e.id);
    els.tags.value = (e.tags || []).join("; ");
    els.objectives.value = (e.objectives || []).join("\n");
    els.summary.value = e.summary || ""; els.description.value = e.description || ""; els.variants.value = e.variants || "";
    els.visibility.value = e.visibility || "team";
    els.language.value = e.language || "en";
    const createdByEl = document.getElementById("ex-created-by");
    const creatorName = e.created_by ? creatorNames[e.created_by] : null;
    if (creatorName) { createdByEl.textContent = `Created by ${creatorName}`; createdByEl.style.display = "block"; }
    else { createdByEl.style.display = "none"; }
    setCheckedValues("age", e.age); setCheckedValues("categories", e.categories); setCheckedValues("material", e.material);
    diagram = e.diagram || {};
    diagramCourtTypes = Object.assign(defaultDiagramCourtTypes(), e.court_types || {});
    currentStep = "court_1";
    // Continue la numérotation là où l'ejercicio l'avait laissée --
    // même logique que Play design.
    pointCounters.nextPlayerNum = 1; pointCounters.nextDefenderNum = 1;
    Object.values(diagram).forEach((elements) => (elements || []).forEach((el) => {
      const n = parseInt(el.label, 10);
      if (isNaN(n)) return;
      if (el.type === "player" && n >= pointCounters.nextPlayerNum) pointCounters.nextPlayerNum = n + 1;
      if (el.type === "defender" && n >= pointCounters.nextDefenderNum) pointCounters.nextDefenderNum = n + 1;
    }));
    buildStepTabs(); resizeCanvasForStep(); syncCourtTypeSelect(); render();
    els.editorArea.style.display = "block";
    resetPdfPreview();
    const owned = e.organization_id === currentOrgId;
    document.getElementById("delete-ex-btn").style.display = (owned && canDelete()) ? "inline-block" : "none";
    // Un ejercicio compartido por otro club se mira, pero no se edita ni
    // se guarda aquí -- antes solo se escondía "Delete", pero "Save" y
    // los campos seguían activos: si alguien escribía y guardaba,
    // Supabase lo rechazaba con un error de permisos en vez de
    // impedirlo limpiamente desde la interfaz.
    document.getElementById("save-ex-btn").style.display = owned ? "inline-block" : "none";
    [els.number, els.name, els.difficulty, els.favorite, els.tags, els.objectives, els.summary, els.description, els.variants, els.language, els.visibility]
      .forEach((el) => (el.disabled = !owned));
    if (!owned) showMessage("This exercise belongs to another club — you can look, but not edit or save changes.", "success");
  }

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4): dos clics rápidos
  // en "Save exercise" veían ambos `currentExId` vacío (solo se rellena
  // DESPUÉS del insert) y creaban dos fichas duplicadas -- se
  // deshabilita el botón de forma síncrona mientras se guarda.
  async function saveExercise() {
    const saveBtn = document.getElementById("save-ex-btn");
    if (saveBtn.disabled) return;
    const name = els.name.value.trim();
    if (!name) { showMessage("Give the exercise a name first.", "error"); return; }
    // Le matériel visible sur le schéma (cônes, plots, ballons) s'ajoute
    // automatiquement, comme dans l'app de bureau -- sinon la fiche
    // pourrait montrer des cônes sur le dessin sans les lister.
    const checkedMaterial = getCheckedValues("material");
    const inferredMaterial = materialFromDiagram(diagram);
    const material = [...checkedMaterial];
    inferredMaterial.forEach((m) => { if (!material.includes(m)) material.push(m); });
    setCheckedValues("material", material);
    const payload = {
      organization_id: currentOrgId,
      number: els.number.value ? parseInt(els.number.value, 10) : nextNumber(),
      name,
      difficulty: parseInt(els.difficulty.value, 10),
      age: getCheckedValues("age"),
      categories: getCheckedValues("categories"),
      material,
      tags: els.tags.value.split(";").map((t) => t.trim()).filter(Boolean),
      objectives: els.objectives.value.split("\n").map((t) => t.trim()).filter(Boolean).slice(0, 4),
      summary: els.summary.value.trim().slice(0, 240) || null,
      description: els.description.value.trim() || null,
      variants: els.variants.value.trim() || null,
      visibility: els.visibility.value,
      language: els.language.value,
      diagram,
      // Dani (voz, 2026-10-04): el tipo de pista de cada uno de los 5
      // diagramas (antes fijo, ver court-diagram.js COURT_TYPES) ahora se
      // guarda por ejercicio -- columna nueva, step90_exercise_diagram_court_types.sql.
      court_types: diagramCourtTypes,
    };
    // Un ejercicio nuevo, escrito desde cero, empieza su propio grupo de
    // traducción (de momento con un solo idioma dentro). Solo cuando se
    // crea a partir de "Duplicate as translation" en la Library ese
    // grupo viene heredado del original -- así es como varias filas se
    // reconocen entre sí como "el mismo ejercicio, en otro idioma".
    if (currentTranslationGroupId) payload.translation_group_id = currentTranslationGroupId;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true; saveBtn.textContent = "Saving…";
    try {
      let error;
      if (currentExId) {
        // Chaque modification d'une fiche déjà existante fait avancer sa
        // version (jamais à la création) -- comme dans l'app de bureau.
        const existing = allExercises.find((e) => e.id === currentExId);
        payload.version = (existing && existing.version ? existing.version : 1) + 1;
        ({ error } = await supabaseClient.from("exercises").update(payload).eq("id", currentExId));
        // Mini resumen (step102): si la columna aún no existe en la base de datos, se guarda el resto igualmente.
        if (error && /summary/i.test(error.message || "")) { delete payload.summary; ({ error } = await supabaseClient.from("exercises").update(payload).eq("id", currentExId)); }
      } else {
        // "Created by" (a petición de Dani, sección "¿dónde se ve?") --
        // faltaba esto: el insert nunca guardaba quién lo creó, así que el
        // campo nunca tenía nada que mostrar. Solo se pone al CREAR, nunca
        // al editar -- así el autor original no cambia si otra persona del
        // club edita el ejercicio después.
        payload.created_by = currentUserId;
        let { data, error: insErr } = await supabaseClient.from("exercises").insert(payload).select("id, translation_group_id").single();
        if (insErr && /summary/i.test(insErr.message || "")) { delete payload.summary; ({ data, error: insErr } = await supabaseClient.from("exercises").insert(payload).select("id, translation_group_id").single()); }
        error = insErr;
        if (!error) { currentExId = data.id; currentTranslationGroupId = data.translation_group_id; }
      }
      if (error) throw error;
      // Favorito personal (tabla exercise_favorites, no una columna
      // compartida en la fila del ejercicio) -- ver library.html para el
      // resto de este cambio.
      const wasFav = myFavoriteIds.has(currentExId);
      const isFav = els.favorite.checked;
      if (isFav !== wasFav) {
        const table = supabaseClient.from("exercise_favorites");
        const { error: favError } = isFav
          ? await table.insert({ user_id: currentUserId, exercise_id: currentExId })
          : await table.delete().eq("user_id", currentUserId).eq("exercise_id", currentExId);
        if (favError) throw favError;
      }
      showMessage("Exercise saved.", "success");
      saveLastExercisePrefs();
      exerciseDirty = false;
      clearDraft();
      document.getElementById("new-after-save-btn").style.display = "inline-block";
      await loadExercises();
    } catch (err) {
      showMessage(err.message || "Couldn't save that exercise.", "error");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = originalLabel;
    }
  }

  async function deleteExercise() {
    if (!currentExId || !await pivotConfirm("Delete this exercise?")) return;
    const { error } = await supabaseClient.from("exercises").delete().eq("id", currentExId);
    if (error) { showMessage(error.message, "error"); return; }
    els.editorArea.style.display = "block"; newExercise();
    currentExId = null;
    await loadExercises();
  }

  // ============================================================================
  // 17. EXPORT TO PDF AND PREVIEW
  // Two pages per exercise. The page design lives in shared/pdf/pdf-sheets.js.
  // ============================================================================


  async function loadPdfSections(orgId) {
    try {
      const { data } = await supabaseClient.from("organizations").select("pdf_sections").eq("id", orgId).single();
      return (data && data.pdf_sections) || {};
    } catch (e) { return {}; }
  }

  // Ficha de ejercicio: A4 apaisado, DOS páginas (recto: datos y texto · verso: diagramas grandes y notas) para una sola hoja a doble cara.
  // El diseño vive en pdf-sheets.js (el mismo que usan la Biblioteca y el Entrenamiento).
  async function buildExercisePdfDoc() {
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon")) || !(await pivotLoadLib("pdfsheets"))) return null;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    const clubName = (els.orgName.textContent || "").trim();
    const material = [...getCheckedValues("material")];
    materialFromDiagram(diagram).forEach((m) => { if (!material.includes(m)) material.push(m); });
    const ex = {
      number: els.number.value, name: els.name.value, difficulty: parseInt(els.difficulty.value, 10) || 1,
      age: getCheckedValues("age"), categories: getCheckedValues("categories"), material,
      objectives: els.objectives.value.split("\n").map((t) => t.trim()).filter(Boolean).slice(0, 4),
      summary: (els.summary.value || "").trim(), description: (els.description.value || "").trim(), variants: els.variants.value || "",
      diagram, court_types: diagramCourtTypes,
    };
    await PivotPdf.prepare(doc, PivotPdf.collectStrings(ex).concat([clubName]));
    const [logoDataUrl, sections] = await Promise.all([pivotClubLogo(currentOrgId), loadPdfSections(currentOrgId)]);
    PivotSheets.exercise(doc, ex, { reuseFirstPage: true, club: clubName, logo: logoDataUrl, sections, t: window._t });
    PivotPdf.finish(doc, PivotSheets.footer);
    return doc;
  }

  async function exportExercisePdf() {
    try {
      const doc = await buildExercisePdfDoc();
      if (!doc) return;
      doc.save(`${(els.name.value || _t("exercise||file name word")).replace(/\s+/g, "_")}.pdf`);
      showMessage("Print tip: A4 landscape, double-sided, flip on the short edge.", "success");
    } catch (err) {
      console.error("Export PDF error:", err);
      showMessage("Couldn't generate that PDF: " + (err.message || "unknown error"), "error");
    }
  }

  // Comme dans l'app de bureau (l'onglet "Aperçu PDF") : voir le PDF
  // avant de le télécharger, dans un nouvel onglet du navigateur, sans
  // rien enregistrer sur le disque.
  // Le bouton "Update PDF" à gauche remplace l'ancien "Preview PDF" qui
  // ouvrait un nouvel onglet -- maintenant il met à jour l'aperçu
  // directement dans la page, sans rien ouvrir ailleurs.
  async function updatePdfPreview() {
    const btn = document.getElementById("update-pdf-btn");
    const original = btn.textContent;
    btn.textContent = "Rendering…"; btn.disabled = true;
    try {
      const doc = await buildExercisePdfDoc();
      if (!doc) return;
      const url = doc.output("bloburl");
      const frame = document.getElementById("pdf-preview-frame");
      frame.src = url;
      frame.style.display = "block";
      document.getElementById("pdf-preview-empty").style.display = "none";
    } finally {
      btn.textContent = original; btn.disabled = false;
    }
  }
  document.getElementById("update-pdf-btn").addEventListener("click", updatePdfPreview);

  // ============================================================================
  // 18. NOTICING CHANGES AND CONNECTING BUTTONS
  // Marks the exercise as changed, saves the draft and connects the remaining buttons.
  // ============================================================================

  // "＋ New exercise" (aparece tras guardar): limpia el formulario sin tener que refrescar la página.
  // Si después de guardar se tocó algo, pregunta antes de descartarlo.
  els.editorArea.addEventListener("input", () => { exerciseDirty = true; scheduleDraftSave(); });
  els.editorArea.addEventListener("change", () => { exerciseDirty = true; scheduleDraftSave(); });
  document.getElementById("court-canvas").addEventListener("pointerdown", () => { exerciseDirty = true; });
  document.getElementById("court-canvas").addEventListener("pointerup", () => { scheduleDraftSave(); });
  els.language.addEventListener("change", saveLastExercisePrefs);
  els.visibility.addEventListener("change", saveLastExercisePrefs);
  document.getElementById("new-after-save-btn").addEventListener("click", async () => {
    if (exerciseDirty && !await pivotConfirm(_t("You have changes that aren't saved yet. Start a new exercise anyway?"))) return;
    clearDraft();
    newExercise();
    window.scrollTo({ top: 0, behavior: "smooth" });
    showMessage("New exercise ready.", "success");
  });

  document.getElementById("save-ex-btn").addEventListener("click", saveExercise);
  document.getElementById("pdf-ex-btn").addEventListener("click", exportExercisePdf);
  document.getElementById("delete-ex-btn").addEventListener("click", deleteExercise);


  // El "Help" del menú lateral todavía no tiene su propia sección aquí --
  // de momento manda al Dashboard, que sí sabe abrir "Contact us" directamente.

  els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  // ============================================================================
  // 19. PAGE START AND FOLDING SECTIONS
  // Starts the page (?id=... opens that exercise) and lets the long sections be folded.
  // ============================================================================

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    const orgId = await loadMyOrganization();
    if (orgId) {
      pivotInitTopbarWidgets();
      await loadExercises();
      const params = new URLSearchParams(window.location.search);
      const wantedId = params.get("id");
      if (wantedId && allExercises.some((e) => e.id === wantedId)) openExercise(wantedId);
      else newExercise();
    }
  }
  // Secciones plegables: "Exercise data" y "Court diagram" se pueden plegar, y hay
  // un salto directo a la pista (antes quedaba a varias pantallas de distancia).
  (function initSections() {
    const KEY = "pivot_ex_sections";
    let saved = {}; try { saved = JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch (e) {}
    function apply(btn, open) {
      const body = document.getElementById(btn.dataset.target); if (!body) return;
      body.style.display = open ? "" : "none";
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.textContent = (open ? "▾ " : "▸ ") + btn.textContent.slice(2);
      saved[btn.dataset.target] = open; try { sessionStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
    }
    document.querySelectorAll(".sec-toggle").forEach((b) => {
      if (saved[b.dataset.target] === false) apply(b, false);
      b.addEventListener("click", () => apply(b, b.getAttribute("aria-expanded") !== "true"));
    });
    const go = (id, openId) => { const t = document.getElementById(openId); if (t && t.getAttribute("aria-expanded") !== "true") t.click(); const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
    document.getElementById("jump-diagram-btn").addEventListener("click", () => go("sec-diagram-head", "sec-diagram-toggle"));
    document.getElementById("jump-data-btn").addEventListener("click", () => go("sec-data-toggle", "sec-data-toggle"));
  })();

  init();
