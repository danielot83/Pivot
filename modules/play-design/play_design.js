/*
 * modules/play-design/play_design.js
 *
 * Play design: draw a play step by step, give it alternative options (branches), animate it, and
 * export it as GIF, video or PDF.
 *
 * Contents of this file (search for the title):
 *   1. Connection, page elements and state
 *   2. Branches and animation settings
 *   3. Steps: finding the current one
 *   4. Where everything ends up
 *   5. Drawing on screen
 *   6. Step tabs
 *   7. Options (branches)
 *   8. Step note and court type
 *   9. Mouse and touch: finding elements
 *  10. Mouse and touch: drawing
 *  11. Toolbar, undo and clear
 *  12. Animation and export: shared parts
 *  13. Options in animations
 *  14. Play the animation or save it as GIF
 *  15. One GIF with every option
 *  16. Save as video
 *  17. Club and team picker
 *  18. Saved plays
 *  19. Reading older plays
 *  20. New, open, duplicate, save and delete
 *  21. Export to PDF: drawing the court
 *  22. Export to PDF: pages
 *  23. Buttons, log out and page start
 */

  // ============================================================================
  // 1. CONNECTION, PAGE ELEMENTS AND STATE
  // Database connection, the team, and the play being drawn: its steps, the current step and the
  // selected element.
  // ============================================================================
  const SUPABASE_URL = "https://eeucbnhqsnfitzwzghtg.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldWNibmhxc25maXR6d3pnaHRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzOTE4NzMsImV4cCI6MjEwMDk2Nzg3M30.AHdw810kcl7CvdV5YhhEbcWfZssuSkp2r-BWnV16L6M";
  const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const VISIBILITY_ICONS = { private: "🔒", team: "👥", association: "🤝", community: "🌐" };
  function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  function filterByCategory(query, category) {
    return category ? query.eq("team_category", category) : query.is("team_category", null);
  }
  function filterByGender(query, gender) {
    return gender ? query.eq("team_gender", gender) : query.is("team_gender", null);
  }

  const els = {
    orgName: document.getElementById("org-name-big"),
    orgLogo: document.getElementById("org-logo-big"),
    logoutBtn: document.getElementById("logout-btn"),
    msg: document.getElementById("msg"),
    playsTree: document.getElementById("plays-tree"),
    playbookTeamLabel: document.getElementById("playbook-team-label"),
    playName: document.getElementById("play-name"),
    playCategory: document.getElementById("play-category"),
    playVisibility: document.getElementById("play-visibility"),
    playLanguage: document.getElementById("play-language"),
    canvas: document.getElementById("court-canvas"),
    colorSelect: document.getElementById("color-select"),
    stepCourtType: document.getElementById("step-court-type"),
    stepNote: document.getElementById("step-note"),
    stepNoteDisplay: document.getElementById("step-note-display"),
    stepHint: document.getElementById("step-hint"),
    animSpeed: document.getElementById("anim-speed"),
  };
  let ctx = els.canvas.getContext("2d");
  let cssW = 480, cssH = 460;

  let currentOrgId = null;
  let currentUserId = null;
  let canValidateAssociations = false;
  let myRole = null;
  let isPlatformController = false;
  const canDelete = () => myRole === "admin" || myRole === "coach";
  let currentPlayId = null;
  let currentTranslationGroupId = null;
  // Equipo/temporada del play que está abierto AHORA en el editor -- no
  // necesariamente el mismo que currentTeam/currentSeason de arriba (por
  // ejemplo, un play antiguo sin equipo asignado, o uno que se abrió desde
  // otro equipo antes de cambiar arriba). newPlay() los iguala a
  // currentTeam/currentSeason; openPlay() los recupera del play mismo.
  // savePlay() usa SIEMPRE estos dos, nunca directamente currentTeam/
  // currentSeason, para no reasignar sin querer un play antiguo al
  // cambiar el selector de arriba mientras lo tienes abierto.
  let editingPlayTeam = null;
  let editingPlaySeason = null;
  let currentSeason = null;
  let currentTeam = null;
  let currentTeamCategory = "";
  let currentTeamGender = "";
  let logoRequestToken = 0;
  let teamPlayers = [];
  let activeTool = "select";
  // steps = tableau ordonné, pas de nombre fixe. Chaque étape : son propre
  // type de terrain, sa propre note, ses propres points (joueurs/cônes/...)
  // et actions -- rien n'est pré-rempli, l'utilisateur ajoute ce qu'il faut.
  let steps = [];
  let currentStepIndex = 0;
  let dragging = null, drawingFrom = null, draggingBallId = null;
  let animating = false;
  // A petición de Dani: poder borrar UN elemento suelto (un punto o una
  // línea/pantalla/zona) con "Move/Select" + un botón, en vez de solo
  // "Undo last" (el último trazo) o "Clear this step" (todo). Guarda una
  // referencia { item, kind: "point"|"action" } -- hace falta saber de
  // qué array (step.points o step.actions) borrarlo.
  let selectedElement = null;

  // ============================================================================
  // 2. BRANCHES AND ANIMATION SETTINGS
  // A play is a list of steps; a step can split into options. branchPath says which option is on
  // screen.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Jugadas con opciones (Dani, 2026-10-19): "cuando ocurren cosas en el
  // juego que es o una cosa o la otra" -- una jugada puede bifurcarse en N
  // opciones a partir de CUALQUIER step que sea el último de su secuencia.
  // Cada opción es su propia mini-secuencia de steps (branch.steps, mismo
  // formato que el array `steps` de siempre), así que todo el editor de
  // steps/dibujo se reutiliza sin cambios dentro de una opción.
  //
  // branchPath = desde la raíz (`steps`), la cadena de "en qué step me
  // bifurqué y a qué opción entré" que describe en qué nivel está
  // editando ahora mismo el usuario. [] = editando la secuencia principal.
  // Un step solo puede tener `branches` si es el ÚLTIMO de su secuencia --
  // así nunca hay ambigüedad entre "sigue un step más" y "aquí se
  // bifurca"; una vez que un step tiene branches, "+ Add step" se oculta
  // para esa secuencia y en vez de eso se sigue por una de las opciones.
  // -----------------------------------------------------------------------
  let branchPath = []; // [{ stepIndex, branchId }, ...]
  // Mismo set de 6 colores validado (dataviz skill) que ya usa stats.html
  // para "Trends over the season", arrancando en el 2º color -- el 1º
  // (#ec6718, el naranja de marca) se deja libre porque ya lo usa el
  // resaltado de "elemento seleccionado" (drawSelectionHighlight), y
  // superpuesto sobre una flecha del mismo naranja perdía contraste.
  const BRANCH_PALETTE = ["#2a78d6", "#1baf7a", "#eda100", "#e87ba4", "#6250d6", "#008300"];
  function genBranchId() { return "b" + Date.now() + Math.floor(Math.random() * 1000); }
  // Dani (voz, 2026-10-19): "puede ser que las cosas se compliquen y que
  // haya variantes de variantes [...] quizás cuando haya subvariantes
  // puede hacer una degradación del color que da la variante. Por
  // ejemplo, del rojo a rojo oscuro, a rojo oscuro... blanco, etc." --
  // una SUBopción (una opción creada mientras ya se está dentro de otra
  // opción) no toma el siguiente color de BRANCH_PALETTE (eso sería un
  // tono sin relación con el padre); toma un tono más claro/oscuro del
  // color DE SU PADRE, para que de un vistazo se note que es "parte de"
  // esa opción. Los deltas alternan más oscuro/más claro para que dos
  // subopciones consecutivas del mismo padre no queden casi iguales.
  const BRANCH_SHADE_DELTAS = [-35, 35, -60, 60, -15, 15, -80, 80];
  // Dani (2026-10-19): "llevo esperando como 5 minutos... puede ser un
  // fallo" -- el GIF combinado se quedaba colgado de verdad (0% fijo) en
  // jugadas de tamaño normal. Dos palancas para que haya menos trabajo
  // que codificar: GIF_QUALITY más alto (gif.js: cuanto más alto, MENOS
  // minucioso/más rápido es el muestreo de colores -- antes 8, ahora 16;
  // para dibujos de líneas planas como estos la diferencia de calidad es
  // imperceptible) y menos cuadros capturados por animación
  // (GIF_FRAME_CAPTURE_INTERVAL_MS, antes 80ms -> ahora 130ms, igual para
  // los 3 tipos de exportación). Solo afecta a lo que se graba en el
  // GIF -- "Animate" en pantalla (sin grabar) sigue tan fluido como
  // siempre, porque ese caso nunca pasa por este umbral.
  const GIF_QUALITY = 16;
  const GIF_FRAME_CAPTURE_INTERVAL_MS = 130;
  const GIF_STEP_HOLD_MS = 450; // pausa al final de cada paso (como en pantalla)
  // Si gif.js no manda ni un solo evento de progreso en este tiempo (ni
  // para arrancar, ni durante la codificación), se asume que está
  // colgado de verdad y se corta con un aviso -- ver wireGifProgress().
  const GIF_PROGRESS_WATCHDOG_MS = 25000;
  function shadeColor(hex, percent) {
    const n = parseInt(hex.replace("#", ""), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const target = percent < 0 ? 0 : 255;
    const p = Math.min(1, Math.abs(percent) / 100);
    r = Math.round(r + (target - r) * p);
    g = Math.round(g + (target - g) * p);
    b = Math.round(b + (target - b) * p);
    return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  // El color para la N-ésima opción nueva de un step: color plano de la
  // paleta si se está bifurcando en la secuencia principal (parentColor
  // null); un tono del color del padre si se está bifurcando DENTRO de
  // otra opción (subopción).
  //
  // Dani (voz, 2026-10-19): "la version 1... deberia de no cambiar de
  // color... empezamos con el negro... cuando empieza una nueva version,
  // debe de cambiar de color TODO." -- la primera opción creada a nivel
  // raíz (V1) ya no toma el primer color de la paleta: se queda en el
  // negro de base de la jugada (#141414, el mismo que usan las flechas
  // sin ninguna opción), así que "V1" se ve exactamente igual que la
  // jugada sin ramificar. Recién desde la SEGUNDA opción (V2) se empieza
  // a usar la paleta de colores (ahora corrida una posición: V2 toma lo
  // que antes era el color de V1, V3 lo que era el de V2, etc.) -- así
  // cuando arranca una variante nueva, el cambio de color es total y
  // obvio, en vez de "la primera variante también viene coloreada".
  function colorForNewBranch(existingCount, parentColor) {
    if (parentColor) return shadeColor(parentColor, BRANCH_SHADE_DELTAS[existingCount % BRANCH_SHADE_DELTAS.length]);
    if (existingCount === 0) return "#141414";
    return BRANCH_PALETTE[(existingCount - 1) % BRANCH_PALETTE.length];
  }

  // ============================================================================
  // 3. STEPS: FINDING THE CURRENT ONE
  // Creates a step and finds the list of steps being edited, inside a branch or not.
  // ============================================================================

  function showMessage(text, type) { els.msg.textContent = (type === "error" ? "⚠ " : "✓ ") + text; els.msg.className = "msg " + type; }

  function newStep() { return { courtType: "half", note: "", points: [], actions: [], branches: null }; }
  // Dado un camino de bifurcaciones (p.ej. branchPath, o branchPath.slice(0,-1)),
  // devuelve el array de steps real (no una copia) al que apunta -- [] devuelve
  // directamente `steps`, así que todo el código de edición puede llamar siempre
  // a activeSequence() en vez de usar el global `steps` a mano, y funciona igual
  // tanto en la secuencia principal como dentro de cualquier opción.
  function sequenceAtPath(path) {
    let seq = steps;
    for (const seg of path) {
      const step = seq[seg.stepIndex];
      const branch = step && step.branches && step.branches.find((b) => b.id === seg.branchId);
      seq = branch ? branch.steps : [];
    }
    return seq;
  }
  function activeSequence() { return sequenceAtPath(branchPath); }
  // El color fijo de la opción en la que se está editando AHORA (la más
  // interna si hay varias bifurcaciones anidadas), o null si se está en la
  // secuencia principal -- ninguna opción, sin color especial.
  function currentBranchColor() {
    if (!branchPath.length) return null;
    const parentSeq = sequenceAtPath(branchPath.slice(0, -1));
    const seg = branchPath[branchPath.length - 1];
    const step = parentSeq[seg.stepIndex];
    const branch = step && step.branches && step.branches.find((b) => b.id === seg.branchId);
    return branch ? branch.color : null;
  }
  function currentStep() { return activeSequence()[currentStepIndex]; }

  // ============================================================================
  // 4. WHERE EVERYTHING ENDS UP
  // A player who moves with the ball carries it. Works out the positions at the end of a step, used
  // to start the next one.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Continuité logique : applique les mouvements (coupe/dribble) d'une
  // étape à ses points, pour que l'étape suivante démarre là où le
  // ballon/les joueurs ont fini -- pas avec les positions de départ.
  // -----------------------------------------------------------------------
  // Retourne le point "collé" à p (le ballon qu'un joueur porte, ou le
  // joueur qui porte ce ballon) -- pour que les deux se déplacent
  // ensemble sur un mouvement/dribble. Une passe ne compte pas : le
  // passeur reste sur place, seul le ballon doit voler.
  //
  // On préfère le lien explicite "carriedBy" (posé une fois pour toutes
  // quand le ballon est déposé près d'un joueur) à un simple calcul de
  // distance à chaque fois -- sinon, selon que le clic tombe à 3px ou à
  // 8px du joueur, le lien "voyait" ou "ne voyait pas" le ballon, ce qui
  // cassait la continuité de façon imprévisible.
  const ATTACH_RADIUS = 0.06;
  function findAttachedCompanion(points, p) {
    if (p.type === "ball") {
      if (p.carriedBy) {
        const owner = points.find((o) => o.id === p.carriedBy);
        if (owner) return owner;
      }
      return points.find((o) => o.id !== p.id && (o.type === "player" || o.type === "defender") && Math.hypot(o.x - p.x, o.y - p.y) < ATTACH_RADIUS);
    }
    if (p.type === "player" || p.type === "defender") {
      const carried = points.find((o) => o.type === "ball" && o.carriedBy === p.id);
      if (carried) return carried;
      return points.find((o) => o.id !== p.id && o.type === "ball" && Math.hypot(o.x - p.x, o.y - p.y) < ATTACH_RADIUS);
    }
    return null;
  }

  function resolvedPoints(step) {
    const resolved = step.points.map((p) => ({ ...p }));
    step.actions.forEach((a) => {
      // "pass" est inclus : c'est normalement comme ça que le ballon se
      // déplace d'un joueur à l'autre -- sans ça, un ballon posé sur le
      // terrain ne suivait jamais la jugada. "shot" aussi : un tir, c'est
      // en fait une passe vers le panier -- le ballon doit finir au
      // cercle, pas rester collé au tireur. "screen" aussi (Dani,
      // 2026-10-19): el jugador que pone la pantalla se desplaza de
      // verdad hasta donde la pone -- antes se quedaba dibujada la línea
      // pero el jugador no la seguía, así que el siguiente step lo
      // arrancaba en el lugar de SIEMPRE, no donde puso la pantalla.
      if ((a.type === "arrow" || a.type === "dribble" || a.type === "pass" || a.type === "shot" || a.type === "screen") && a.pointId && a.points) {
        const p = resolved.find((pp) => pp.id === a.pointId);
        if (p) {
          const dx = a.points[1][0] - p.x;
          const dy = a.points[1][1] - p.y;
          // Mouvement/dribble/screen : le ballon (ou le joueur) et sa
          // compagnie avancent ensemble. Passe et tir : seul le ballon
          // vole.
          if (a.type !== "pass" && a.type !== "shot") {
            const companion = findAttachedCompanion(resolved, p);
            if (companion) { companion.x += dx; companion.y += dy; }
          }
          p.x = a.points[1][0]; p.y = a.points[1][1];
          if (a.type === "pass" && p.type === "ball") {
            // Une passe change de main : le ballon appartient maintenant
            // à qui se trouve à l'endroit où il atterrit (le receveur),
            // plus à celui qui vient de l'envoyer -- sinon l'étape
            // suivante "pense" encore que l'ancien porteur l'a, même
            // s'il est resté loin derrière.
            const receiver = resolved.find((o) => o.id !== p.id && (o.type === "player" || o.type === "defender") && Math.hypot(o.x - p.x, o.y - p.y) < ATTACH_RADIUS);
            p.carriedBy = receiver ? receiver.id : undefined;
          } else if (a.type === "shot" && p.type === "ball") {
            // Après un tir, le ballon est au panier -- personne ne le
            // "porte" plus.
            p.carriedBy = undefined;
          }
        }
      }
    });
    return resolved;
  }

  // ============================================================================
  // 5. DRAWING ON SCREEN
  // Paints the court, the elements and the selection outline.
  // ============================================================================

  function toPx(x, y) { return [x * cssW, y * cssH]; }

  function render() {
    const step = currentStep();
    if (!step) return;
    drawCourtBackground(ctx, els.canvas, step.courtType, cssW, cssH);
    // Dentro de una opción, las flechas/pantallas/zonas de ese step se
    // pintan con el color fijo de la opción (pedido de Dani: "color
    // también en las flechas de esa rama") -- los puntos (jugadores/
    // balón/etc.) NO cambian de color, se dibujan igual que siempre.
    const branchColor = currentBranchColor();
    step.actions.forEach((a) => drawDiagramElement(ctx, toPx, els.canvas, branchColor ? { ...a, color: branchColor } : a));
    step.points.forEach((p) => drawPointElement(ctx, toPx, p));
    drawSelectionHighlight();
    els.stepNote.value = step.note || "";
  }

  // Aro/línea discontinua alrededor del elemento seleccionado -- mismo
  // patrón visual que ya usa Exercise creator (exercises.html) para lo
  // mismo, adaptado a que aquí los puntos y las acciones viven en dos
  // arrays separados (step.points / step.actions).
  function drawSelectionHighlight() {
    if (activeTool !== "select" || !selectedElement) return;
    const step = currentStep();
    const el = selectedElement.item;
    const stillThere = selectedElement.kind === "point" ? step.points.includes(el) : step.actions.includes(el);
    if (!stillThere) { selectedElement = null; return; }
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
    } else if (el.x !== undefined) {
      const [px, py] = toPx(el.x, el.y);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // Separado de resizeCanvasForStep() para poder redimensionar a partir de
  // un step cualquiera (p.ej. de otra rama, durante la animación/GIF de
  // una opción) sin depender de currentStep()/activeSequence().
  function resizeCanvasFor(courtType) {
    [cssW, cssH] = CANVAS_SIZES[courtType];
    ctx = setupHiDPICanvas(els.canvas, cssW, cssH);
  }
  function resizeCanvasForStep() {
    const step = currentStep();
    if (!step) return;
    resizeCanvasFor(step.courtType);
  }

  // ============================================================================
  // 6. STEP TABS
  // One tab per step, with names that can be changed.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Onglets d'étapes -- nombre libre. "+ Add step" crée la suite logique.
  // -----------------------------------------------------------------------
  function buildStepTabs() {
    const seq = activeSequence();
    const isForked = seq.length > 0 && seq[seq.length - 1].branches && seq[seq.length - 1].branches.length > 0;
    els.stepHint.textContent = (seq.length > 1
      ? _t("Step {n} of {total} — points start where the previous step's moves ended.", { n: currentStepIndex + 1, total: seq.length })
      : _t("Add more steps to build out the full sequence of the play."))
      + " " + _t('Click anything with "Move/Select", then "🗑 Delete element" (or Backspace) to remove just that one.')
      + (isForked ? " " + _t("This step branches into options below — add steps inside an option instead.") : "");
    const row = document.getElementById("step-tabs");
    row.innerHTML = "";
    seq.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.className = "step-tab" + (i === currentStepIndex ? " active" : "");
      btn.innerHTML = _t("Step {n}", { n: i + 1 }) + (seq.length > 1 ? ` <span class="del-step" data-idx="${i}">✕</span>` : "");
      btn.addEventListener("click", (e) => {
        if (e.target.classList.contains("del-step")) return;
        commitNoteField();
        currentStepIndex = i;
        buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
      });
      row.appendChild(btn);
    });
    row.querySelectorAll(".del-step").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = parseInt(el.dataset.idx, 10);
        const seq2 = activeSequence();
        if (seq2.length <= 1) return;
        seq2.splice(idx, 1);
        // Dani, test funcional ronda 30 (hallazgo MEDIO nº8): esto solo
        // recortaba currentStepIndex para que siguiera siendo un índice
        // válido, pero no lo desplazaba cuando el step borrado estaba
        // ANTES del que se estaba viendo -- al quitar un elemento de en
        // medio de la lista, todo lo de después se corre una posición,
        // así que quedarse con el mismo NÚMERO de índice termina
        // apuntando al contenido de otro step (el que antes iba justo
        // después del que se estaba viendo), aunque la pestaña activa
        // muestre la numeración correcta ("Step 3 of 3") -- parecía que
        // seguías en el mismo paso y en realidad estabas editando otro.
        if (idx < currentStepIndex) currentStepIndex -= 1;
        currentStepIndex = Math.max(0, Math.min(currentStepIndex, seq2.length - 1));
        buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
      });
    });
    if (!isForked) {
      const addBtn = document.createElement("button");
      addBtn.className = "add-step-btn";
      addBtn.textContent = "+ Add step";
      addBtn.addEventListener("click", () => {
        commitNoteField();
        const seq3 = activeSequence();
        const prev = seq3[currentStepIndex];
        const carried = resolvedPoints(prev);
        const next = newStep();
        next.points = carried;
        next.courtType = prev.courtType;
        seq3.push(next);
        currentStepIndex = seq3.length - 1;
        buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
      });
      row.appendChild(addBtn);
    }
    buildBranchUI();
    updateGifButtonsForBranching();
  }

  // Dani (2026-10-19): además de "un GIF por opción" (ya implementado),
  // quiso poder elegir también descargar TODAS las opciones en un solo
  // archivo -- así que, solo cuando la jugada de verdad tiene opciones,
  // aparece un segundo botón al lado del de siempre (que pasa a dejar
  // claro que descarga por separado). Sin opciones, todo queda igual que
  // antes de este cambio: un solo botón, un solo GIF.
  function updateGifButtonsForBranching() {
    const downloadBtn = document.getElementById("download-gif-btn");
    const combinedBtn = document.getElementById("download-gif-combined-btn");
    if (!downloadBtn || !combinedBtn) return;
    const hasOptions = collectLeafSequences(steps, [], null).length > 1;
    if (!gifBusy) downloadBtn.textContent = hasOptions ? "⬇ Download separate GIFs (one per option)" : "⬇ Download animation (GIF)";
    combinedBtn.style.display = hasOptions ? "inline-block" : "none";
  }

  // ============================================================================
  // 7. OPTIONS (BRANCHES)
  // Shows, adds and deletes the alternatives of a step.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Breadcrumb ("⬅ volver") + pestañas de opciones -- se reconstruyen
  // cada vez que buildStepTabs() corre, así que quedan al día sin tener
  // que tocar cada uno de sus puntos de llamada por separado.
  // -----------------------------------------------------------------------
  function buildBranchUI() {
    const crumbsRow = document.getElementById("branch-crumbs");
    crumbsRow.innerHTML = "";
    if (branchPath.length > 0) {
      branchPath.forEach((seg, depth) => {
        const parentSeq = sequenceAtPath(branchPath.slice(0, depth));
        const step = parentSeq[seg.stepIndex];
        const branch = step && step.branches && step.branches.find((b) => b.id === seg.branchId);
        if (!branch) return;
        const btn = document.createElement("button");
        btn.className = "branch-crumb-btn";
        btn.innerHTML = `<span class="branch-crumb-dot" style="background:${branch.color}"></span>${depth === 0 ? "" : "› "}${escapeHtml(branch.name)}`;
        btn.title = "Go back to this option's parent";
        btn.addEventListener("click", () => {
          commitNoteField();
          branchPath = branchPath.slice(0, depth);
          currentStepIndex = seg.stepIndex;
          buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
        });
        crumbsRow.appendChild(btn);
      });
      const backBtn = document.createElement("button");
      backBtn.className = "branch-crumb-btn";
      backBtn.textContent = "⬅ Back";
      backBtn.addEventListener("click", () => {
        commitNoteField();
        const lastSeg = branchPath[branchPath.length - 1];
        branchPath = branchPath.slice(0, -1);
        currentStepIndex = lastSeg.stepIndex;
        buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
      });
      crumbsRow.insertBefore(backBtn, crumbsRow.firstChild);
    }

    const seq = activeSequence();
    const forkStepIndex = seq.length - 1;
    const forkStep = seq[forkStepIndex];
    const branchRow = document.getElementById("branch-tabs");
    branchRow.innerHTML = "";
    const hasBranches = forkStep && forkStep.branches && forkStep.branches.length > 0;

    if (hasBranches) {
      forkStep.branches.forEach((branch) => {
        const isActive = branchPath.length > 0 && branchPath[branchPath.length - 1].stepIndex === forkStepIndex && branchPath[branchPath.length - 1].branchId === branch.id;
        const tab = document.createElement("button");
        tab.className = "branch-tab" + (isActive ? " active" : "");
        tab.style.borderColor = branch.color;
        tab.innerHTML = `<span class="branch-crumb-dot" style="background:${branch.color}"></span>${escapeHtml(branch.name)} <span class="del-branch" data-id="${branch.id}">✕</span>`;
        tab.addEventListener("click", (e) => {
          if (e.target.classList.contains("del-branch")) return;
          commitNoteField();
          branchPath = branchPath.concat([{ stepIndex: forkStepIndex, branchId: branch.id }]);
          currentStepIndex = 0;
          buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
        });
        tab.addEventListener("dblclick", async (e) => {
          e.stopPropagation();
          const label = await pivotPrompt("Name for this option:", branch.name);
          if (label !== null && label.trim()) { branch.name = label.trim(); buildStepTabs(); }
        });
        branchRow.appendChild(tab);
      });
      branchRow.querySelectorAll(".del-branch").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          deleteBranch(forkStepIndex, el.dataset.id);
        });
      });
    }

    const addBranchBtn = document.createElement("button");
    addBranchBtn.className = "add-step-btn";
    addBranchBtn.textContent = hasBranches ? "🔀 + Add another option" : "🔀 Split into options here";
    addBranchBtn.addEventListener("click", () => addBranchOption(forkStepIndex));
    branchRow.appendChild(addBranchBtn);

    let hint = document.getElementById("branch-hint");
    if (!hint) {
      hint = document.createElement("p");
      hint.id = "branch-hint";
      hint.className = "branch-hint";
      branchRow.parentNode.insertBefore(hint, branchRow.nextSibling);
    }
    hint.textContent = currentBranchColor()
      ? "You're inside an option — its lines/screens/zones are drawn in this option's own color automatically."
      : (hasBranches ? "This play branches into the options above — pick one to keep drawing it, or add another." : "");
  }

  // Crea (si hace falta) branches en el step indicado y agrega una opción
  // nueva, arrancando con los puntos donde el step bifurcado los dejó
  // (misma continuidad que "+ Add step") -- y entra directo a editarla.
  function addBranchOption(forkStepIndex) {
    commitNoteField();
    const seq = activeSequence();
    const forkStep = seq[forkStepIndex];
    if (!forkStep) return;
    if (!forkStep.branches) forkStep.branches = [];
    const carried = resolvedPoints(forkStep);
    // currentBranchColor() es el color de la opción en la que ya se
    // está editando ahora mismo (null si se está en la secuencia
    // principal) -- una subopción hereda un tono de ESE color en vez de
    // tomar el siguiente de la paleta plana.
    const parentColor = currentBranchColor();
    const branch = {
      id: genBranchId(),
      name: "Variante " + String.fromCharCode(65 + forkStep.branches.length),
      color: colorForNewBranch(forkStep.branches.length, parentColor),
      steps: [{ courtType: forkStep.courtType, note: "", points: carried, actions: [], branches: null }],
    };
    forkStep.branches.push(branch);
    branchPath = branchPath.concat([{ stepIndex: forkStepIndex, branchId: branch.id }]);
    currentStepIndex = 0;
    buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
  }

  // Borra una opción entera (con confirmación, como el resto de borrados
  // destructivos de esta página). Si no queda ninguna opción, el step
  // vuelve a ser un step normal ("+ Add step" reaparece). Su botón ✕ solo
  // aparece en las pestañas de la secuencia PADRE (buildBranchUI siempre
  // las dibuja a partir de activeSequence(), la secuencia que se está
  // editando AHORA) -- nunca estando ya dentro de la opción que se borra,
  // así que forkStepIndex siempre es válido contra activeSequence() en el
  // momento del click.
  async function deleteBranch(forkStepIndex, branchId) {
    const seq = activeSequence();
    const forkStep = seq[forkStepIndex];
    if (!forkStep || !forkStep.branches) return;
    const branch = forkStep.branches.find((b) => b.id === branchId);
    if (!branch) return;
    if (!await pivotConfirm(_t('Delete option "{name}"? This can\'t be undone.', { name: branch.name }))) return;
    forkStep.branches = forkStep.branches.filter((b) => b.id !== branchId);
    if (forkStep.branches.length === 0) forkStep.branches = null;
    buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
  }

  // ============================================================================
  // 8. STEP NOTE AND COURT TYPE
  // Saves the text and the kind of court of the current step.
  // ============================================================================

  function commitNoteField() {
    const step = currentStep();
    if (step) step.note = els.stepNote.value;
  }
  els.stepNote.addEventListener("input", commitNoteField);

  function syncControls() {
    const step = currentStep();
    if (step) { els.stepCourtType.value = step.courtType; els.stepNote.value = step.note || ""; }
  }
  els.stepCourtType.addEventListener("change", () => {
    const step = currentStep();
    if (!step) return;
    step.courtType = els.stepCourtType.value;
    resizeCanvasForStep(); render();
  });

  // ============================================================================
  // 9. MOUSE AND TOUCH: FINDING ELEMENTS
  // Which player, ball, line or zone is under the pointer, and deleting it.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Interaction souris/tactile -- gère les TROIS familles d'outils :
  // sélection/déplacement, placement de point (clic simple), et tracé de
  // ligne/écran/zone (clic-glisser). C'est ce qui manquait avant : les
  // outils de placement (joueur, ballon, cône...) ne faisaient jamais rien.
  // -----------------------------------------------------------------------
  const POINT_TOOLS = ["player", "defender", "coach", "ball", "cone", "post", "handoff"];

  function eventToFraction(e) {
    const rect = els.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
  }
  function pointAt(x, y, radius) {
    const step = currentStep();
    // Le point le PLUS PROCHE du clic, pas le premier trouvé dans la
    // liste -- sinon, quand un ballon est collé sur un joueur, on
    // "attrapait" toujours le même des deux par hasard (l'ordre de
    // création), même si l'autre était en réalité plus proche du clic.
    let best = null, bestDist = radius || 0.045;
    step.points.forEach((p) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) { best = p; bestDist = d; }
    });
    return best;
  }
  const pointCounters = { nextPlayerNum: 1, nextDefenderNum: 1 };

  // Distancia de un punto al segmento [x1,y1]-[x2,y2] -- para poder
  // seleccionar una flecha/pase/pantalla haciendo clic CERCA de la
  // línea, no solo exactamente sobre uno de sus dos extremos. Mismo
  // cálculo que ya usa Exercise creator para lo mismo.
  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  // Busca una ACCIÓN (línea de movimiento/pase/tiro, pantalla, o zona)
  // cerca de (x,y) -- para seleccionarla y poder borrarla. A diferencia
  // de los puntos, las acciones no se pueden arrastrar aquí (nunca se ha
  // podido), solo seleccionar.
  function actionAt(x, y) {
    const step = currentStep();
    // BUG arreglado (Dani, voz, 2026-10-04: "el botón de borrar elemento
    // no funciona"): una zone guarda su esquina superior-izquierda en
    // a.x/a.y, no su centro -- esto solo la "encontraba" si el clic caía
    // a menos de 0.06 de esa esquina EXACTA. Clic en el centro (lo
    // normal) o en cualquier otro punto del rectángulo no encontraba
    // nada, así que "Delete element" no tenía nada que borrar para una
    // zone, salvo clicando casi encima de su esquina. Ahora se comprueba
    // si (x,y) cae DENTRO del rectángulo (con un pequeño margen). Mismo
    // fix en exercises.html (elementAt).
    const zoneHit = step.actions.find((a) => {
      if (a.type !== "zone") return false;
      const pad = 0.015;
      return x >= a.x - pad && x <= a.x + a.w + pad && y >= a.y - pad && y <= a.y + a.h + pad;
    });
    if (zoneHit) return zoneHit;
    return step.actions.find((a) => {
      if (!a.points || a.points.length < 2) return false;
      const [x1, y1] = a.points[0], [x2, y2] = a.points[a.points.length - 1];
      return distToSegment(x, y, x1, y1, x2, y2) < 0.02;
    }) || null;
  }
  // Quita del step el elemento actualmente seleccionado (un punto o una
  // acción) -- desde el botón "🗑 Delete element" o Delete/Backspace.
  function deleteSelectedElement() {
    // Dani (2026-10-19): "no estoy seguro que se pueda eliminar un solo
    // elemento [...] creo que no funcionaba bien". Revisado a fondo: la
    // selección y el borrado en sí funcionan (y ya estaban probados en
    // la ronda del 28/9) -- lo que de verdad podía pasar es esto: después
    // de DIBUJAR algo (con "Arrow", "Pass", etc. activa), la herramienta
    // activa se queda en esa, NO vuelve sola a "Move/Select". Si en ese
    // momento se hace clic sobre lo recién dibujado para borrarlo, no se
    // selecciona nada (el clic se interpreta como "empezar otra línea
    // nueva", no como "seleccionar"), y el botón "🗑 Delete element" no
    // hacía nada -- EN SILENCIO, sin ningún aviso, así que parecía que el
    // botón estaba roto. Ahora avisa qué hacer en vez de no hacer nada.
    if (!selectedElement) {
      showMessage('Nothing selected to delete yet — click "Move/Select" above, then click the point/line/screen/zone you want to remove, then try again.', "error");
      return;
    }
    const step = currentStep();
    if (selectedElement.kind === "point") {
      const idx = step.points.indexOf(selectedElement.item);
      if (idx !== -1) step.points.splice(idx, 1);
    } else {
      const idx = step.actions.indexOf(selectedElement.item);
      if (idx !== -1) step.actions.splice(idx, 1);
    }
    selectedElement = null;
    dragging = null;
    render();
  }

  // ============================================================================
  // 10. MOUSE AND TOUCH: DRAWING
  // Adds, moves and connects elements.
  // ============================================================================

  els.canvas.addEventListener("mousedown", onPointerDown);
  els.canvas.addEventListener("touchstart", onPointerDown);
  function onPointerDown(e) {
    e.preventDefault();
    const { x, y } = eventToFraction(e);
    const step = currentStep();

    if (activeTool === "select") {
      const p = pointAt(x, y);
      if (p) {
        selectedElement = { item: p, kind: "point" };
        dragging = p.id;
        // si un ballon est juste à côté (le joueur "l'a en main"), il
        // doit suivre le joueur tant qu'on ne dessine pas un vrai pas/tir
        draggingBallId = null;
        if (p.type === "player" || p.type === "defender") {
          const ball = step.points.find((b) => b.type === "ball" && (b.carriedBy === p.id || (b.id !== p.id && Math.hypot(b.x - p.x, b.y - p.y) < ATTACH_RADIUS)));
          if (ball) draggingBallId = ball.id;
        }
        render();
        return;
      }
      // Ningún punto ahí -- ¿una línea/pantalla/zona? Se puede
      // seleccionar (para borrarla con el botón/Backspace) aunque no se
      // pueda arrastrar.
      const action = actionAt(x, y);
      selectedElement = action ? { item: action, kind: "action" } : null;
      dragging = null;
      render();
      return;
    }
    if (POINT_TOOLS.includes(activeTool)) {
      const id = "p" + Date.now() + Math.floor(Math.random() * 1000);
      const el = { id, type: activeTool, x, y, color: els.colorSelect.value };
      if (activeTool === "player" || activeTool === "defender") {
        // Attaque et défense comptent chacune à partir de 1 -- avant, un
        // seul compteur partagé faisait que le premier défenseur posé
        // héritait du prochain numéro de l'attaque (ex: "5") au lieu de
        // recommencer à 1, alors que visuellement ce sont deux groupes
        // séparés (couleur/contour différents).
        const counter = activeTool === "player" ? "nextPlayerNum" : "nextDefenderNum";
        const label = prompt(_t(activeTool === "player" ? "Number/label for this player:" : "Number/label for this defender:"), String(pointCounters[counter]));
        if (label === null) return; // annulé
        el.label = label.trim();
        pointCounters[counter]++;
      }
      // Si on pose un ballon juste à côté d'un joueur/défenseur, on note
      // explicitement "ce joueur le porte" -- ce lien reste vrai même si
      // plus tard les deux se retrouvent à une distance légèrement
      // différente (au lieu de le redeviner par la distance à chaque
      // fois, ce qui était fragile).
      if (activeTool === "ball") {
        const carrier = step.points.find((o) => (o.type === "player" || o.type === "defender") && Math.hypot(o.x - x, o.y - y) < ATTACH_RADIUS);
        if (carrier) el.carriedBy = carrier.id;
      }
      step.points.push(el);
      render();
      return;
    }
    // outils de ligne/écran/zone : clic-glisser
    // Pour les outils qui représentent un déplacement réel (arrow,
    // dribble, pass, screen), on est plus tolérant sur la précision du
    // clic -- sinon, un clic à quelques pixels du joueur/ballon crée une
    // ligne "orpheline" : elle se voit très bien à l'écran, mais comme
    // elle n'est rattachée à personne, rien ne bouge à l'étape suivante,
    // en silence, sans aucun message d'erreur.
    // "screen" inclus (Dani, 2026-10-19: "en el screen el jugador no
    // sigue, se queda donde estaba, debería de seguir") -- un screen
    // también es un jugador desplazándose (a poner la pantalla), así que
    // debe arrastrar al jugador igual que arrow/dribble, no quedarse
    // solo como una línea decorativa.
    const isMovementTool = activeTool === "arrow" || activeTool === "dribble" || activeTool === "pass" || activeTool === "shot" || activeTool === "screen";
    let startPoint = pointAt(x, y, isMovementTool ? 0.09 : 0.045);
    // Une PASSE (ou un TIR, qui est en fait une passe vers le panier),
    // c'est toujours le ballon qui vole -- jamais le joueur qui l'envoie.
    // Si le clic a "attrapé" le joueur (parce que le ballon est collé
    // dessus, à quelques pixels près), on redirige vers le ballon :
    // sinon, selon la précision du clic, c'était parfois le joueur qui
    // se retrouvait déplacé à la place du ballon.
    if ((activeTool === "pass" || activeTool === "shot") && startPoint && (startPoint.type === "player" || startPoint.type === "defender")) {
      const step2 = currentStep();
      const ball = step2.points.find((b) => b.type === "ball" && (b.carriedBy === startPoint.id || (b.id !== startPoint.id && Math.hypot(b.x - startPoint.x, b.y - startPoint.y) < ATTACH_RADIUS)));
      if (ball) startPoint = ball;
    }
    if (isMovementTool && !startPoint) {
      showMessage("This line didn't start on a player or ball, so it won't carry over to the next step. Start the drag right on the dot.", "error");
    }
    drawingFrom = { x, y, pointId: (startPoint || {}).id };
  }
  els.canvas.addEventListener("mousemove", onPointerMove);
  els.canvas.addEventListener("touchmove", onPointerMove);
  function onPointerMove(e) {
    if (!dragging && !drawingFrom) return;
    e.preventDefault();
    const { x, y } = eventToFraction(e);
    const step = currentStep();
    if (dragging) {
      const p = step.points.find((pl) => pl.id === dragging);
      if (p) {
        const dx = Math.min(0.97, Math.max(0.03, x)) - p.x;
        const dy = Math.min(0.97, Math.max(0.03, y)) - p.y;
        p.x += dx; p.y += dy;
        if (draggingBallId) {
          const ball = step.points.find((b) => b.id === draggingBallId);
          if (ball) { ball.x += dx; ball.y += dy; }
        }
        render();
      }
    } else if (drawingFrom) {
      render();
      if (activeTool === "zone") {
        drawZoneElement(ctx, toPx, els.canvas, { x: Math.min(drawingFrom.x, x), y: Math.min(drawingFrom.y, y), w: Math.abs(x - drawingFrom.x), h: Math.abs(y - drawingFrom.y), color: els.colorSelect.value });
      } else if (activeTool === "screen") {
        drawScreenElement(ctx, toPx, { points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value });
      } else {
        drawLineElement(ctx, toPx, { type: activeTool, points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value });
      }
    }
  }
  window.addEventListener("mouseup", onPointerUp);
  window.addEventListener("touchend", onPointerUp);
  function onPointerUp(e) {
    if (dragging) { dragging = null; draggingBallId = null; return; }
    if (drawingFrom) {
      const { x, y } = eventToFraction(e.changedTouches ? e.changedTouches[0] : e);
      const step = currentStep();
      if (activeTool === "zone") {
        if (Math.abs(x - drawingFrom.x) > 0.02 && Math.abs(y - drawingFrom.y) > 0.02) {
          step.actions.push({ type: "zone", x: Math.min(drawingFrom.x, x), y: Math.min(drawingFrom.y, y), w: Math.abs(x - drawingFrom.x), h: Math.abs(y - drawingFrom.y), color: els.colorSelect.value });
        }
      } else if (Math.hypot(x - drawingFrom.x, y - drawingFrom.y) > 0.03) {
        step.actions.push({ type: activeTool, points: [[drawingFrom.x, drawingFrom.y], [x, y]], color: els.colorSelect.value, pointId: drawingFrom.pointId });
      }
      drawingFrom = null;
      render();
    }
  }
  els.canvas.addEventListener("dblclick", (e) => {
    const { x, y } = eventToFraction(e);
    const p = pointAt(x, y);
    if (p && (p.type === "player" || p.type === "defender")) {
      const label = prompt("Label for this point:", p.label || "");
      if (label !== null) { p.label = label.trim(); render(); }
    } else if (p) {
      if (confirm("Remove this point from the step?")) {
        const step = currentStep();
        step.points = step.points.filter((pt) => pt.id !== p.id);
        render();
      }
    }
  });

  // ============================================================================
  // 11. TOOLBAR, UNDO AND CLEAR
  // The toolbar is shared with the Exercise creator.
  // ============================================================================

  buildSharedToolbar(["tools-row1", "tools-row2", "tools-row3"], (key) => { activeTool = key; });

  document.getElementById("undo-btn").addEventListener("click", () => {
    const step = currentStep();
    if (step.actions.length) step.actions.pop();
    else step.points.pop();
    render();
  });
  document.getElementById("clear-actions-btn").addEventListener("click", () => {
    const step = currentStep();
    step.actions = []; step.points = [];
    selectedElement = null;
    render();
  });
  document.getElementById("delete-element-btn").addEventListener("click", deleteSelectedElement);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    // No robarle Backspace a un campo de texto normal de la página
    // (nombre de la jugada, nota del step...) -- mismo criterio que en
    // Exercise creator para lo mismo.
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!selectedElement) return;
    e.preventDefault();
    deleteSelectedElement();
  });

  // ============================================================================
  // 12. ANIMATION AND EXPORT: SHARED PARTS
  // Progress messages, waiting state, and the helper file needed to create GIFs.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Anime toute la séquence, étape par étape, à la vitesse choisie.
  // -----------------------------------------------------------------------
  document.getElementById("animate-btn").addEventListener("click", () => runAnimation(false));
  document.getElementById("download-gif-btn").addEventListener("click", () => runAnimation(true));

  // Dani (2026-10-19): "llevo esperando como 5 minutos, no creo que sea
  // normal, puede ser un fallo." Con el aviso de porcentaje puesto, Dani
  // confirmó que no era solo lento: se quedaba FIJO en 0% para siempre,
  // en una jugada de tamaño normal (3-5 variantes, 10-20 steps) -- un
  // cuelgue de verdad, lo más probable por quedarse sin memoria en el
  // navegador (cada cuadro capturado es una copia completa del canvas, y
  // un GIF combinado repite el tronco por cada variante, así que el
  // número de cuadros se multiplica rápido) o porque los Web Workers que
  // codifican el GIF nunca llegaron a arrancar de verdad en ese
  // dispositivo. Dos arreglos en conjunto:
  //
  // 1. GIF_QUALITY/GIF_FRAME_CAPTURE_INTERVAL_MS más livianos (ver más
  //    abajo) para que haya menos trabajo que hacer, y así sea menos
  //    probable llegar a colgarse en primer lugar.
  // 2. Un "watchdog": si pasan GIF_PROGRESS_WATCHDOG_MS sin ni un solo
  //    avance de progreso (ni para arrancar, ni en medio de la
  //    codificación), se asume que de verdad está colgado -- se corta
  //    con gif.abort() (para liberar la memoria/los workers en vez de
  //    dejarlos tirados) y se avisa con un mensaje claro y accionable,
  //    en vez de dejar el "0%" callado para siempre sin que Dani sepa si
  //    seguir esperando o no. El tercer parámetro (watchdogMs) es solo
  //    para poder probarlo con un tiempo corto en los tests -- en
  //    producción se usa siempre GIF_PROGRESS_WATCHDOG_MS.
  function wireGifProgress(gif, label, watchdogMs) {
    const ms = watchdogMs || GIF_PROGRESS_WATCHDOG_MS;
    let lastPct = -1;
    let stopped = false;
    let watchdog = null;
    function armWatchdog() {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (stopped) return;
        stopped = true;
        // Primero abort() (sus manejadores ponen un mensaje genérico) y
        // DESPUÉS el aviso del watchdog, para que éste no quede pisado.
        try { gif.abort(); } catch (e) { /* ya estaba terminado/abortado */ }
        showMessage(_t("{label}: no progress for a long while — the GIF couldn't be generated. Try exporting the GIFs separately (one per option) instead of the combined one, reload the page with Ctrl/Cmd+Shift+R and, if it still fails, let us know.", { label }), "error");
      }, ms);
    }
    armWatchdog();
    gif.on("progress", (p) => {
      if (stopped) return;
      armWatchdog();
      const pct = Math.round(p * 100);
      if (pct !== lastPct) { lastPct = pct; showMessage(`${label}… ${pct}%`, "success"); }
    });
    gif.on("finished", () => { stopped = true; clearTimeout(watchdog); });
    gif.on("abort", () => { stopped = true; clearTimeout(watchdog); });
  }

  // Dani (2026-10-20): "cuando das a gif te debería decir que tarda un
  // tiempo y lo que va haciendo no se sabe si funciona". Un GIF tiene DOS
  // fases largas: (1) grabar -- la animación se reproduce en tiempo real,
  // cuadro a cuadro, y antes no había ningún mensaje durante esto; y (2)
  // codificar (porcentaje, ver wireGifProgress). Ahora: al pulsar se avisa
  // de que tarda y que no hay que cerrar la página, durante la grabación se
  // dice "Grabando paso X de N", y los botones de GIF quedan desactivados
  // con "Generating GIF…" para que se vea que está en marcha y no se
  // lance dos veces.
  let gifBusy = false;
  let videoBusy = false;
  
  function setGifBusy(busy) {
    gifBusy = busy;
    ["download-gif-btn", "download-gif-combined-btn", "download-video-btn"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = busy;
    });
    const vb = document.getElementById("download-video-btn");
    if (busy) {
      if (videoBusy) { if (vb) vb.textContent = "⏳ Recording video…"; }
      else {
        const b = document.getElementById("download-gif-btn");
        if (b) b.textContent = "⏳ Generating GIF…";
      }
    } else {
      if (vb) vb.textContent = "⬇ Download video (for mobile)";
      updateGifButtonsForBranching();
    }
  }
  function countGifEntries(leaves) { return leaves.reduce((n, l) => n + l.entries.length, 0); }
  function gifRecordingMessage(done, total, label) {
    return label
      ? _t("Recording the GIF ({label}) — step {done} of {total}. Next comes the encoding; this takes a while — keep this page open.", { label, done, total })
      : _t("Recording the GIF — step {done} of {total}. Next comes the encoding; this takes a while — keep this page open.", { done, total });
  }

  // CAUSA REAL del "0% para siempre" / "Couldn't render the combined GIF"
  // (Dani, 2026-10-20): la Content-Security-Policy de esta página no tenía
  // `worker-src`, así que el navegador la tomaba de `script-src` ('self'
  // 'unsafe-inline' cdn.jsdelivr.net) -- que NO incluye blob: -- y BLOQUEABA
  // en silencio el Web Worker que gif.js crea desde el blob de abajo
  // ("Refused to create a worker from 'blob:...'"). Sin worker no se
  // codifica ningún cuadro, nunca. Reproducido en Chromium real con esta
  // misma CSP: sin `worker-src blob:` se queda en 0% para siempre; con
  // ella termina el GIF. Arreglado añadiendo `worker-src blob:;` al <meta>
  // CSP de arriba (solo permite workers creados desde blob: del propio
  // sitio, no abre scripts externos nuevos).
  let cachedGifWorkerUrl = null;
  async function getGifWorkerUrl() {
    // Un Worker ne peut pas être créé directement depuis un script d'un
    // autre domaine (restriction de sécurité du navigateur) -- sans ça,
    // gif.js échouait en silence et rien ne se téléchargeait jamais.
    if (cachedGifWorkerUrl) return cachedGifWorkerUrl;
    const resp = await fetch("https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js");
    const text = await resp.text();
    const blob = new Blob([text], { type: "application/javascript" });
    cachedGifWorkerUrl = URL.createObjectURL(blob);
    return cachedGifWorkerUrl;
  }

  // ============================================================================
  // 13. OPTIONS IN ANIMATIONS
  // A GIF cannot branch, so each option becomes its own complete sequence, with its name printed on
  // it.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Jugadas con opciones: un GIF no puede "bifurcarse" según lo que pase
  // en la cancha -- es una animación fija. Así que, igual que las
  // herramientas reales de básquet (FastDraw, Coaches Clipboard), cada
  // opción se exporta como su PROPIO GIF completo (desde el principio de
  // la jugada), con una etiqueta de qué opción es quemada en la esquina.
  //
  // collectLeafSequences() recorre el árbol steps -> step.branches ->
  // branch.steps -> ... y devuelve un "camino completo" por cada opción
  // final (hoja): { labelParts: ["Variante A", ...], entries: [{step,
  // color}, ...] }. Cada entry ya sabe con qué color (el de SU opción, o
  // null si es un step compartido antes de cualquier bifurcación) se debe
  // dibujar -- esto también lo usa buildPdfPageList() para el PDF.
  //
  // Dani probó, el mismo día (2026-10-19), una versión que arrancaba cada
  // opción en el step donde se ramifica en vez de desde el principio de
  // toda la jugada ("no empezar de 0... sino donde se ramifica") -- pero
  // al usarla notó que entonces "Animate"/el GIF ya NO mostraba nada de lo
  // que pasa ANTES de la bifurcación ("no pone lo de antes"), ni siquiera
  // al reproducir la jugada completa. Confirmado con él (AskUserQuestion):
  // vuelve a mostrarse TODO desde el primer step, como aquí -- cada opción
  // se reproduce de principio a fin, tronco completo incluido.
  // -----------------------------------------------------------------------
  function collectLeafSequences(seq, labelParts, seqColor) {
    const entries = seq.map((s) => ({ step: s, color: seqColor }));
    const last = seq[seq.length - 1];
    if (last && last.branches && last.branches.length) {
      let results = [];
      last.branches.forEach((b) => {
        collectLeafSequences(b.steps, labelParts.concat([b.name]), b.color).forEach((child) => {
          results.push({ labelParts: child.labelParts, entries: entries.concat(child.entries) });
        });
      });
      return results;
    }
    return [{ labelParts, entries }];
  }

  // Dos etiquetas quemadas arriba de cada frame del GIF/preview de una
  // opción -- para que un archivo suelto, fuera de PlayPivot, diga de
  // qué jugada y de qué opción es: arriba, corta y en el color de la
  // opción ("V1", "V2"...); justo debajo, el nombre de la jugada (Dani,
  // 2026-10-19: "pon V1 en el color que sea... y el nombre de la jugada
  // justo debajo"). Antes había UNA sola línea con el breadcrumb completo
  // ("Variante A"/"Variante A → Sub A1"); con un nombre largo o anidado,
  // sobre todo en el canvas vertical (220px de ancho, el más angosto de
  // los 3), se salía por el borde aunque ya estuviera centrada -- partir
  // el texto en dos líneas más cortas (en vez de una sola larga) es lo
  // que de verdad soluciona que se corte, el centrado solo no alcanzaba.
  // `canvasWidth` centra cada línea por separado según el ancho real del
  // canvas; si de verdad no entra ni centrada, se clampea a un margen
  // seguro en vez de salirse por el lado contrario.
  function drawBranchLabelBadge(ctx2, topText, color, canvasWidth, bottomText) {
    ctx2.save();
    // Dani (2026-10-20): "la letra de white... esta cortada y mas grande"
    // -- causa: drawPointElement() (court-diagram.js) deja ctx.textAlign =
    // "center" puesto, y el cartel dibujaba el texto en la x del borde
    // izquierdo de la caja -> con alineación centrada la mitad izquierda
    // del texto se salía de la caja y se cortaba. Ahora la alineación se
    // fija explícitamente y el texto se centra en el medio de su caja.
    // También más grande (16px, antes 12px).
    ctx2.font = "bold 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx2.textAlign = "center";
    const paddingX = 12, boxH = 26, margin = 8, gapY = 5;
    function drawPill(text, y, bg) {
      const textW = ctx2.measureText(text).width;
      const boxW = textW + paddingX * 2;
      let boxX = margin;
      if (canvasWidth) {
        boxX = (canvasWidth - boxW) / 2;
        boxX = Math.max(margin, Math.min(boxX, canvasWidth - boxW - margin));
      }
      ctx2.fillStyle = bg;
      if (ctx2.roundRect) { ctx2.beginPath(); ctx2.roundRect(boxX, y, boxW, boxH, 5); ctx2.fill(); }
      else ctx2.fillRect(boxX, y, boxW, boxH);
      ctx2.fillStyle = "#ffffff";
      ctx2.textBaseline = "middle";
      ctx2.fillText(text, boxX + boxW / 2, y + boxH / 2 + 1);
    }
    // Dani (2026-10-20): "que aunque no tengan variantes aparezca el
    // nombre" -- sin topText ("V1"...) solo se dibuja la caja con el nombre
    // de la jugada, en la fila de arriba.
    let nextY = 8;
    if (topText) { drawPill(topText, nextY, color || "#1a1a1a"); nextY += boxH + gapY; }
    if (bottomText) drawPill(bottomText, nextY, "rgba(20,20,20,0.75)");
    ctx2.restore();
  }

  // ============================================================================
  // 14. PLAY THE ANIMATION OR SAVE IT AS GIF
  // Moves the players along their lines and, if asked, records every frame.
  // ============================================================================

  async function runAnimation(recordGif) {
    if (animating || gifBusy || steps.length === 0) return;
    if (recordGif) {
      setGifBusy(true);
      showMessage(_t("Starting the GIF — this takes a while — keep this page open."), "success");
    }
    try {
      await runAnimationCore(recordGif);
    } catch (err) {
      console.error("GIF/animation error:", err);
      animating = false;
      if (recordGif) { setGifBusy(false); showMessage(_t("Couldn't create the GIF: {msg}", { msg: (err && err.message) || _t("unknown error") }), "error"); }
    }
  }
  async function runAnimationCore(recordGif) {
    const leaves = collectLeafSequences(steps, [], null);
    animating = true;
    const speed = parseFloat(els.animSpeed.value) || 1;

    if (leaves.length <= 1) {
      // Sin opciones -- comportamiento de siempre, sin tocar nada.
      let gif = null;
      if (recordGif) {
        const workerUrl = await getGifWorkerUrl();
        gif = new GIF({ workers: 2, quality: GIF_QUALITY, width: els.canvas.width, height: els.canvas.height, workerScript: workerUrl });
        gif.on("abort", () => { showMessage("Couldn't render the GIF.", "error"); setGifBusy(false); });
        gif.on("finished", () => setGifBusy(false));
      }
      for (let i = 0; i < steps.length; i++) {
        if (gif) showMessage(gifRecordingMessage(i + 1, steps.length), "success");
        currentStepIndex = i;
        buildStepTabs(); resizeCanvasForStep(); syncControls();
        await animateStep(steps[i], speed, gif);
        await new Promise((r) => setTimeout(r, 350 * speed));
      }
      animating = false;
      render();
      if (gif) {
        showMessage(_t("Encoding the GIF — this takes a while — keep this page open."), "success");
        wireGifProgress(gif, _t("Encoding the GIF (keep this page open)"));
        gif.on("finished", (blob) => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${(els.playName.value || _t("play||file name word")).replace(/\s+/g, "_")}.gif`;
          // Un lien qui n'est pas dans le document est parfois ignoré par
          // le navigateur, surtout ici où le clic arrive de façon
          // asynchrone (après le rendu du GIF) et non pas au moment même
          // du clic de l'utilisateur -- il faut l'attacher au DOM.
          document.body.appendChild(a);
          a.click();
          a.remove();
          showMessage("GIF downloaded.", "success");
        });
        gif.render();
      }
      return;
    }

    // Jugada con opciones: una pasada completa por opción, cada una con
    // su propia etiqueta quemada en la esquina; si se está descargando,
    // un archivo .gif por opción (pedido de Dani: "un GIF separado por
    // cada opción").
    for (let leafIndex = 0; leafIndex < leaves.length; leafIndex++) {
      const leaf = leaves[leafIndex];
      const label = leaf.labelParts.join(" → ");
      // El cartel quemado en el frame usa "V1"/"V2"... (corto, para que no
      // se corte) -- los mensajes en pantalla y el nombre del archivo
      // descargado siguen usando el nombre completo de la opción (`label`).
      const shortLabel = "V" + (leafIndex + 1);
      let gif = null;
      if (recordGif) {
        const workerUrl = await getGifWorkerUrl();
        gif = new GIF({ workers: 2, quality: GIF_QUALITY, width: els.canvas.width, height: els.canvas.height, workerScript: workerUrl });
        gif.on("abort", () => showMessage(_t('Couldn\'t render the GIF for "{label}".', { label }), "error"));
      } else {
        showMessage(_t("Playing: {label}", { label }), "success");
      }
      let recorded = 0;
      for (const entry of leaf.entries) {
        recorded++;
        if (gif) showMessage(gifRecordingMessage(recorded, leaf.entries.length, _t("option {i} of {n}: {label}", { i: leafIndex + 1, n: leaves.length, label })), "success");
        resizeCanvasFor(entry.step.courtType);
        await animateStep(entry.step, speed, gif, entry.color, shortLabel);
        await new Promise((r) => setTimeout(r, 350 * speed));
      }
      if (gif) {
        showMessage(_t('Encoding the GIF for "{label}" ({i} of {n}) — this takes a while — keep this page open.', { label, i: leafIndex + 1, n: leaves.length }), "success");
        wireGifProgress(gif, _t('Encoding the GIF for "{label}" (keep this page open)', { label }));
        await new Promise((resolve) => {
          gif.on("finished", (blob) => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            const safeLabel = label.replace(/[^a-z0-9]+/gi, "_");
            a.download = `${(els.playName.value || _t("play||file name word")).replace(/\s+/g, "_")}_${safeLabel}.gif`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            resolve();
          });
          gif.on("abort", () => resolve()); // el watchdog puede abortar: no dejar la exportación colgada
          gif.render();
        });
      } else {
        await new Promise((r) => setTimeout(r, 650));
      }
    }
    animating = false;
    resizeCanvasForStep(); render();
    if (recordGif) { setGifBusy(false); showMessage(_t("{n} GIFs downloaded — one per option.", { n: leaves.length }), "success"); }
  }

  // Dani (2026-10-20): "en las animaciones se podrían borrar las líneas de
  // desplazamiento (salvo los tiros y el final del bloqueo por ejemplo)".
  // Durante "Animate"/GIF las líneas de desplazamiento (movimiento sin
  // balón, con regate, y el trazo de la pantalla) no se dibujan: el jugador
  // simplemente se mueve. Se siguen dibujando los pases, los tiros, las
  // zonas y la barra en T del final del bloqueo (ver drawScreenElement).
  // El editor (dibujo estático) NO cambia -- allí se siguen viendo todas.
  // Poner ANIM_HIDE_MOVEMENT_LINES = false lo deja como antes.
  const ANIM_HIDE_MOVEMENT_LINES = true;
  function animationActionToDraw(a, colorOverride) {
    const act = colorOverride ? { ...a, color: colorOverride } : a;
    if (!ANIM_HIDE_MOVEMENT_LINES) return act;
    if (a.type === "arrow" || a.type === "dribble") return null;
    if (a.type === "screen") return { ...act, hideLine: true };
    return act;
  }

  function animateStep(step, speed, gif, colorOverride, cornerLabel) {
    return new Promise((resolve) => {
      const start = performance.now();
      const duration = 1300 * speed;
      let lastFrameTime = 0;
      function frame(now) {
        const t = Math.min(1, (now - start) / duration);
        drawCourtBackground(ctx, els.canvas, step.courtType, cssW, cssH);
        step.actions.forEach((a) => {
          const shown = animationActionToDraw(a, colorOverride);
          if (shown) drawDiagramElement(ctx, toPx, els.canvas, shown, t);
        });
        const moved = step.points.map((p) => ({ ...p }));
        // Dani (2026-10-20): "la trayectoria del balón no acababa en el buen
        // punto". Un balón que VUELA en este step (pase o tiro) se coloca
        // directamente sobre su trayectoria; no debe además arrastrarlo,
        // como "compañero", el jugador que lo tenía cuando ESE jugador se
        // mueve en el mismo step (pase y corte, regate y tiro dibujados en
        // ese orden...) -- antes el movimiento del pasador se le sumaba al
        // balón y acababa fuera del punto de llegada. resolvedPoints() ya
        // lo trataba bien (por eso el siguiente step sí empezaba bien).
        const flyingBalls = new Set(step.actions.filter((a) => (a.type === "pass" || a.type === "shot") && a.pointId).map((a) => a.pointId));
        step.actions.forEach((a) => {
          // "screen" incluido junto a arrow/dribble/pass/shot (ver
          // resolvedPoints() más arriba) -- mismo arreglo para que el
          // jugador se vea moverse de verdad hasta la pantalla durante la
          // animación/GIF, no solo al pasar al siguiente step.
          if ((a.type === "arrow" || a.type === "dribble" || a.type === "pass" || a.type === "shot" || a.type === "screen") && a.pointId && a.points) {
            const p = moved.find((pp) => pp.id === a.pointId);
            if (p) {
              const newX = a.points[0][0] + (a.points[1][0] - a.points[0][0]) * t;
              const newY = a.points[0][1] + (a.points[1][1] - a.points[0][1]) * t;
              const dx = newX - p.x, dy = newY - p.y;
              if (a.type !== "pass" && a.type !== "shot") {
                const companion = findAttachedCompanion(moved, p);
                if (companion && !flyingBalls.has(companion.id)) { companion.x += dx; companion.y += dy; }
              }
              p.x = newX; p.y = newY;
            }
          }
        });
        moved.forEach((p) => drawPointElement(ctx, toPx, p));
        if (step.note) {
          els.stepNoteDisplay.textContent = step.note;
          els.stepNoteDisplay.style.display = "block";
        } else {
          els.stepNoteDisplay.style.display = "none";
        }
        const badgePlayName = els.playName.value.trim() || null;
        if (cornerLabel || badgePlayName) drawBranchLabelBadge(ctx, cornerLabel || null, colorOverride, cssW, badgePlayName);
        // Retardo de cada cuadro = el intervalo real entre capturas (antes un 90 fijo con capturas cada 130 ms: el GIF
        // salía ~1,5 veces más rápido que en pantalla), y el último cuadro de cada paso se mantiene un momento.
        if (gif && (t >= 1 || now - lastFrameTime > GIF_FRAME_CAPTURE_INTERVAL_MS)) {
          gif.addFrame(els.canvas, { copy: true, delay: t >= 1 ? Math.round(GIF_STEP_HOLD_MS * speed) : GIF_FRAME_CAPTURE_INTERVAL_MS });
          lastFrameTime = now;
        }
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  // ============================================================================
  // 15. ONE GIF WITH EVERY OPTION
  // All the options one after another in a single file.
  // ============================================================================

  // Dani (2026-10-19): "o descargar una al completo [...] en la que cada
  // vez que hay un cambio de variante te pone variante 1, variante 2,
  // variante 3". Un solo archivo con TODAS las opciones completas, una
  // detrás de otra (el tramo compartido se repite al principio de cada
  // una -- cada opción queda autoexplicada de punta a punta), con su
  // propio rótulo quemado en la esquina que cambia justo al pasar a la
  // siguiente opción.
  async function runCombinedGifExport() {
    if (animating || gifBusy || steps.length === 0) return;
    setGifBusy(true);
    showMessage(_t("Starting the combined GIF — this takes a while — keep this page open."), "success");
    try { await runCombinedGifExportCore(); }
    catch (err) {
      console.error("Combined GIF error:", err);
      animating = false; setGifBusy(false);
      showMessage(_t("Couldn't create the combined GIF: {msg}", { msg: (err && err.message) || _t("unknown error") }), "error");
    }
  }
  async function runCombinedGifExportCore() {
    const leaves = collectLeafSequences(steps, [], null);
    const totalEntries = countGifEntries(leaves);
    let recorded = 0;
    animating = true;
    const speed = parseFloat(els.animSpeed.value) || 1;
    const workerUrl = await getGifWorkerUrl();
    const gif = new GIF({ workers: 2, quality: GIF_QUALITY, width: els.canvas.width, height: els.canvas.height, workerScript: workerUrl });
    gif.on("abort", () => { showMessage("Couldn't render the combined GIF.", "error"); setGifBusy(false); });
    gif.on("finished", () => setGifBusy(false));
    for (let leafIndex = 0; leafIndex < leaves.length; leafIndex++) {
      const leaf = leaves[leafIndex];
      // Mismo cartel corto "V1"/"V2"... que en el GIF separado por opción
      // (ver runAnimation) -- el nombre completo de la opción ya no se
      // quema en el frame, solo en los mensajes y el nombre del archivo.
      const shortLabel = "V" + (leafIndex + 1);
      for (const entry of leaf.entries) {
        recorded++;
        showMessage(gifRecordingMessage(recorded, totalEntries, _t("option {i} of {n}", { i: leafIndex + 1, n: leaves.length })), "success");
        resizeCanvasFor(entry.step.courtType);
        await animateStep(entry.step, speed, gif, entry.color, shortLabel);
        await new Promise((r) => setTimeout(r, 350 * speed));
      }
    }
    animating = false;
    resizeCanvasForStep(); render();
    showMessage(_t("Encoding the combined GIF — this takes a while — keep this page open."), "success");
    wireGifProgress(gif, _t("Encoding the combined GIF (keep this page open)"));
    gif.on("finished", (blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(els.playName.value || _t("play||file name word")).replace(/\s+/g, "_")}_all_options.gif`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showMessage("Combined GIF downloaded — all options in one file.", "success");
    });
    gif.render();
  }
  document.getElementById("download-gif-combined-btn").addEventListener("click", () => runCombinedGifExport());

  // ============================================================================
  // 16. SAVE AS VIDEO
  // Records the animation in the format this browser supports.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Vídeo para el móvil (Dani, 2026-12-07): el GIF descargado "parece una imagen" en el móvil (galería, WhatsApp...).
  // Se graba la misma animación en un vídeo (MP4 si el navegador puede; si no, WebM) que se reproduce en todos los
  // móviles. Una jugada con opciones sale en un solo vídeo, una opción detrás de otra (como el GIF combinado).
  // Se graba desde un lienzo auxiliar de tamaño fijo, para que cambiar de tipo de pista entre pasos no estropee el vídeo.
  // -----------------------------------------------------------------------
  function pickVideoMime() {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    const list = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    return list.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || null;
  }
  async function runVideoExport() {
    if (animating || gifBusy || steps.length === 0) return;
    const mime = pickVideoMime();
    if (!mime) { showMessage(_t("This browser can't record video. Use the GIF instead, or try Chrome or Safari."), "error"); return; }
    videoBusy = true; setGifBusy(true);
    showMessage(_t("Recording the video — keep this page open."), "success");
    let rec = null, recording = false;
    try {
      const leaves = collectLeafSequences(steps, [], null);
      const speed = parseFloat(els.animSpeed.value) || 1;
      const plan = leaves.length <= 1
        ? steps.map((st, i) => ({ step: st, index: i, color: null, label: null }))
        : leaves.flatMap((leaf, li) => leaf.entries.map((en) => ({ step: en.step, color: en.color, label: "V" + (li + 1) })));
      const sizes = plan.map((e) => CANVAS_SIZES[e.step.courtType] || CANVAS_SIZES.half);
      const even = (n) => Math.max(2, Math.round(n / 2) * 2);
      const W = even(Math.max(...sizes.map((z) => z[0])) * 2), H = even(Math.max(...sizes.map((z) => z[1])) * 2);
      const rc = document.createElement("canvas"); rc.width = W; rc.height = H;
      const rctx = rc.getContext("2d");
      const paint = () => {
        rctx.fillStyle = "#ffffff"; rctx.fillRect(0, 0, W, H);
        const sw = els.canvas.width, sh = els.canvas.height;
        if (sw && sh) { const k = Math.min(W / sw, H / sh); rctx.drawImage(els.canvas, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k); }
      };
      paint();
      const chunks = [];
      rec = new MediaRecorder(rc.captureStream(30), { mimeType: mime, videoBitsPerSecond: 3000000 });
      rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
      const stopped = new Promise((resolve) => { rec.onstop = resolve; });
      const loop = () => { if (!recording) return; paint(); requestAnimationFrame(loop); };
      recording = true; rec.start(250); requestAnimationFrame(loop);
      animating = true;
      let done = 0;
      for (const e of plan) {
        done++;
        showMessage(_t("Recording the video — step {done} of {total}. Keep this page open.", { done, total: plan.length }), "success");
        if (leaves.length <= 1) { currentStepIndex = e.index; buildStepTabs(); resizeCanvasForStep(); syncControls(); }
        else resizeCanvasFor(e.step.courtType);
        await animateStep(e.step, speed, null, e.color, e.label);
        await new Promise((r) => setTimeout(r, 350 * speed));
      }
      await new Promise((r) => setTimeout(r, 700)); // que el último cuadro se vea un momento antes de cortar
      recording = false; rec.stop(); await stopped;
      animating = false; resizeCanvasForStep(); render();
      const type = (rec.mimeType || mime).split(";")[0];
      const blob = new Blob(chunks, { type });
      if (!blob.size) throw new Error(_t("unknown error"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(els.playName.value || _t("play||file name word")).replace(/\s+/g, "_")}${leaves.length > 1 ? "_all_options" : ""}.${type.includes("mp4") ? "mp4" : "webm"}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      showMessage(_t("Video downloaded."), "success");
    } catch (err) {
      console.error("Video export error:", err);
      recording = false; try { if (rec && rec.state !== "inactive") rec.stop(); } catch (e) {}
      animating = false; try { resizeCanvasForStep(); render(); } catch (e) {}
      showMessage(_t("Couldn't create the video: {msg}", { msg: (err && err.message) || _t("unknown error") }), "error");
    } finally {
      videoBusy = false; setGifBusy(false);
    }
  }
  document.getElementById("download-video-btn").addEventListener("click", () => runVideoExport());

  // ============================================================================
  // 17. CLUB AND TEAM PICKER
  // Finds the club, draws the selector bar, and edits or deletes the team.
  // ============================================================================

  // -----------------------------------------------------------------------
  // Club + logo + saisons/équipes réelles du Roster
  // -----------------------------------------------------------------------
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
    myRole = chosen.role;
    if (!isPlatformController) pivotUpdateSidebarUser(null, myRole === "admin" ? "Club admin" : "Coach");
    els.orgName.textContent = (chosen.organizations && chosen.organizations.name) || "";
    els.orgLogo.onload = () => { els.orgLogo.style.display = "inline-block"; };
    els.orgLogo.onerror = () => { els.orgLogo.style.display = "none"; };
    els.orgLogo.src = `${SUPABASE_URL}/storage/v1/object/public/logos/${currentOrgId}/logo.png?t=${Date.now()}`;
    return currentOrgId;
  }


  // -----------------------------------------------------------------------
  // Teams & Seasons -- misma tarjeta interconectada que en Roster/
  // Attendance/Match day/Training builder/Player assessment, agregada
  // abajo del todo por ahora (este módulo se va a reorganizar más
  // adelante). No reemplaza "Filter by team" de arriba, que sigue igual
  // -- este otro solo mantiene el mismo equipo/temporada sincronizado
  // entre páginas via localStorage.
  // -----------------------------------------------------------------------
  async function loadTree() {
    const { data, error } = await pivotFetchAll((o) => supabaseClient.from("players").select("season, team, team_category, team_gender", o).eq("organization_id", currentOrgId));
    if (error) {
      showMessage("Couldn't load your teams: " + (error.message || "unknown error"), "error");
      console.error("loadTree error:", error);
      return;
    }
    const { data: teamRows } = await supabaseClient.from("teams").select("season, team, team_category, team_gender").eq("organization_id", currentOrgId);
    const rows = mergeTeamRows(data, teamRows);

    // Igual que en Roster/Training builder: si todavía no hay nada elegido,
    // se recupera el último equipo usado en este club (compartido entre
    // Roster/Attendance/Match day/etc. via la misma key de localStorage),
    // o si no hay nada guardado, el primero disponible.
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

  async function loadTeamPlayersCount() {
    if (!currentSeason || !currentTeam) { teamPlayers = []; return; }
    const { data } = await filterByGender(filterByCategory(
      supabaseClient
        .from("players").select("id")
        .eq("organization_id", currentOrgId).eq("season", currentSeason).eq("team", currentTeam)
        .eq("active", true),
      currentTeamCategory
    ), currentTeamGender);
    teamPlayers = data || [];
    const playersChip = document.getElementById("tsc-chip-players");
    if (playersChip) playersChip.textContent = teamPlayers.length;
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
        await loadTree(); await loadTeamPlayersCount(); await loadPlaysList();
        showMessage("Team updated.", "success");
      },
    });
  }

  document.getElementById("tsc-edit-btn").addEventListener("click", openEditTeamDialog);
  document.getElementById("tsc-delete-btn").addEventListener("click", () => deleteTeamSeason(currentSeason, currentTeam, currentTeamCategory));

  async function deleteTeamSeason(season, team, category) {
    const gender = currentTeamGender;
    if (!await pivotConfirm(_t(`Remove "{label}" ({season}) and all its players? This can't be undone.`, { label: `${team}${category ? " (" + category + ")" : ""}${gender ? " " + _t(gender) : ""}`, season }))) return;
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
    }
    showMessage(_t(`"{label}" ({season}) removed.`, { label: `${team}${category ? " (" + category + ")" : ""}`, season }), "success");
    await loadTree();
    await loadTeamPlayersCount();
    await loadPlaysList();
  }

  async function selectSeasonTeam(season, team) {
    currentSeason = season;
    currentTeam = team;
    // Dani (2026-10-19): "sigue sin aparecer... sigue apareciendo [No
    // team]" -- el primer arreglo (sincronizar justo después de
    // loadTree() en init()) solo cubre la carga inicial de la página.
    // Si el usuario cambia el selector de equipo/temporada ARRIBA
    // mientras todavía está en la jugada en blanco sin guardar (no
    // volvió a tocar "+ New play"), editingPlayTeam/editingPlaySeason se
    // quedaban con lo que fuera que había cuando se cargó la página por
    // primera vez. Este es el otro único sitio donde currentTeam/
    // currentSeason cambian -- así que sincronizar aquí también cubre
    // ese caso, sin tocar una jugada YA guardada y abierta (ver el
    // comentario de syncEditingTeamSeasonIfBlank()).
    syncEditingTeamSeasonIfBlank();
    try { localStorage.setItem(`pivot-roster-last-${currentOrgId}`, JSON.stringify({ season, team, category: currentTeamCategory || "", gender: currentTeamGender || "" })); } catch (e) { /* no pasa nada si el storage está lleno/bloqueado */ }
    await loadTree();
    await loadTeamPlayersCount();
    await loadPlaysList();
  }

  // ============================================================================
  // 18. SAVED PLAYS
  // List of saved plays and the "duplicate a saved play" list.
  // ============================================================================

  // -----------------------------------------------------------------------
  // "Your saved plays" (llamado "Your playbook" hasta 2026-09-18, renombrado
  // a petición de Dani para que "Playbook" solo signifique una cosa en toda
  // la app: la página play_library.html) -- a petición de Dani (8/9), ya NO
  // es un árbol Temporada→Equipo→Categoría de TODA la organización: ahora
  // vive encajado con el selector "Teams & Seasons" de arriba, igual que en
  // Roster/Attendance/Match day. Solo muestra los plays del EQUIPO
  // elegido arriba (currentTeam), agrupados por "Category" (antes
  // llamado "Category (folder)", luego "Playbook" hasta hoy -- mismo campo
  // `category` en la BD, solo cambió la etiqueta). Deliberadamente NO se
  // filtra también por temporada -- una categoría de "Ataque" de un equipo
  // suele servir igual pase lo que pase la temporada.
  //
  // Los plays de otros clubes (asociación/comunidad) y el resto de tus
  // propios plays fuera del equipo seleccionado ya no aparecen aquí --
  // para eso está "Playbook" (play_library.html), enlazado debajo de esta
  // tarjeta.
  // -----------------------------------------------------------------------
  // Línea gris bajo el nombre de cada jugada guardada: club · equipo ·
  // by <creador> · categoría (se omiten las partes que no existen).
  // Una jugada antigua sin equipo (dato de cuando "Team" era opcional) se
  // muestra bajo el equipo seleccionado, igual que ya se listaba -- así
  // ya no sale "no team"; se guarda de verdad la próxima vez que se
  // guarde (ver savePlay()).
  function buildPlayMetaLine(p, creatorName, clubName, selectedTeam) {
    const parts = [];
    if (clubName) parts.push(clubName);
    const team = p.team || selectedTeam;
    if (team) parts.push(team);
    if (creatorName) parts.push(_t("by {name}", { name: creatorName }));
    if (p.category) parts.push(p.category);
    return parts.join(" · ");
  }
  async function fetchCreatorNames(ids) {
    const uniq = Array.from(new Set((ids || []).filter(Boolean)));
    const names = {};
    if (!uniq.length) return names;
    try {
      const { data } = await supabaseClient.from("profiles").select("id, full_name").in("id", uniq);
      (data || []).forEach((r) => { names[r.id] = r.full_name; });
    } catch (e) { /* sin nombres, la fila sigue mostrándose */ }
    return names;
  }

  async function loadPlaysList() {
    if (els.playbookTeamLabel) {
      els.playbookTeamLabel.textContent = currentTeam
        ? _t("For {team} — across all seasons. Looking for something else? Try Playbook below.", { team: currentTeam })
        : "Pick a team above to see its saved plays.";
    }
    if (!currentTeam) { els.playsTree.innerHTML = ""; renderStartFromPlayList([]); return; }

    const { data, error } = await supabaseClient
      .from("plays").select("id, name, season, team, category, visibility, organization_id, created_by").eq("organization_id", currentOrgId).order("name");
    els.playsTree.innerHTML = "";
    if (error) { console.error("loadPlaysList error:", error); return; }
    // Dani (2026-10-20): "deberia de salir club, equipo, creado, categoria"
    // -- cada fila muestra ahora club · equipo · by <creador> · categoría
    // (mismo patrón que play_library.html: nombres desde profiles).
    const creatorNames = await fetchCreatorNames((data || []).map((p) => p.created_by));

    // Un play sin equipo asignado (dato antiguo, de cuando "Team" era un
    // campo opcional) se sigue mostrando aquí también -- para no
    // esconderlo -- en vez de solo bajo el equipo exacto.
    const mine = (data || []).filter((p) => p.team === currentTeam || !p.team);
    renderStartFromPlayList(mine);

    const byCategory = {};
    mine.forEach((p) => {
      const cat = p.category || "Uncategorized";
      (byCategory[cat] = byCategory[cat] || []).push(p);
    });

    if (mine.length === 0) {
      const hint = document.createElement("p");
      hint.className = "hint";
      hint.style.margin = "4px 0 0";
      hint.textContent = _t("No plays for {team} yet — start one above.", { team: currentTeam });
      els.playsTree.appendChild(hint);
    }

    Object.keys(byCategory).sort().forEach((cat) => {
      const catEl = document.createElement("details");
      catEl.className = "tree-folder tree-folder-team";
      catEl.style.marginLeft = "0";
      catEl.open = true;
      const catSummary = document.createElement("summary");
      catSummary.textContent = cat;
      if (cat !== "Uncategorized") catSummary.setAttribute("data-i18n-skip", "");
      catEl.appendChild(catSummary);
      byCategory[cat].forEach((p) => {
        const leaf = document.createElement("div");
        leaf.className = "tree-folder-leaf-row" + (p.id === currentPlayId ? " active-row" : "");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tree-folder-leaf" + (p.id === currentPlayId ? " active" : "");
        btn.setAttribute("data-i18n-skip", ""); // nombre/equipo/categoría = datos del usuario: nunca se traducen
        btn.appendChild(document.createTextNode(`${VISIBILITY_ICONS[p.visibility || "team"] || ""} ${p.name}`));
        const metaEl = document.createElement("span");
        metaEl.className = "leaf-meta";
        metaEl.textContent = buildPlayMetaLine(p, creatorNames[p.created_by], els.orgName.textContent, currentTeam);
        btn.appendChild(metaEl);
        btn.addEventListener("click", () => openPlay(p.id));
        leaf.appendChild(btn);
        const del = document.createElement("button");
        del.type = "button";
        del.title = "Delete";
        del.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M18 7l-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7"/></svg>`;
        del.className = "team-pill-del";
        del.addEventListener("click", (e) => { e.stopPropagation(); deletePlay(p.id); });
        leaf.appendChild(del);
        catEl.appendChild(leaf);
      });
      els.playsTree.appendChild(catEl);
    });
  }

  // Lista plana (sin agrupar por categoría, a diferencia del árbol de al
  // lado -- aquí es solo para elegir rápido un punto de partida) para el
  // panel "Duplicate a saved play", con las mismas jugadas del equipo
  // seleccionado (`mine`, ya calculado en loadPlaysList).
  function renderStartFromPlayList(mine) {
    const list = document.getElementById("start-from-play-list");
    if (!list) return;
    list.innerHTML = "";
    if (!mine || mine.length === 0) {
      list.innerHTML = '<p style="font-size:12px; color:var(--muted); margin:4px 6px;">No saved plays for this team yet.</p>';
      return;
    }
    mine.forEach((p) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "tree-folder-leaf";
      row.style.display = "block"; row.style.width = "100%"; row.style.textAlign = "left";
      row.setAttribute("data-i18n-skip", "");
      row.textContent = `${VISIBILITY_ICONS[p.visibility || "team"] || ""} ${p.name}`;
      row.addEventListener("click", () => {
        document.getElementById("play-picker-panel").classList.remove("open");
        startFromPlay(p.id);
      });
      list.appendChild(row);
    });
  }

  // ============================================================================
  // 19. READING OLDER PLAYS
  // Completes plays saved before some features existed, so that they still open.
  // ============================================================================

  // Normaliza un step cargado de la base de datos (o de un play viejo
  // guardado antes de que existieran las opciones) a la forma que espera
  // el resto del código -- recorriendo también sus branches, si tiene,
  // para no perderlas al reabrir una jugada ramificada.
  function normalizeStep(s) {
    return {
      courtType: s.courtType || "half",
      note: s.note || "",
      points: s.points || [],
      actions: s.actions || [],
      branches: (Array.isArray(s.branches) && s.branches.length)
        ? s.branches.map((b) => ({
            id: b.id || genBranchId(),
            name: b.name || "Variante",
            color: b.color || BRANCH_PALETTE[0],
            steps: normalizeSteps(b.steps),
          }))
        : null,
    };
  }
  function normalizeSteps(arr) {
    return (Array.isArray(arr) && arr.length) ? arr.map(normalizeStep) : [newStep()];
  }
  // Recorre TODOS los steps de la jugada, incluidos los de cualquier
  // opción (a cualquier profundidad) -- usado para la numeración de
  // jugadores/defensores, que debe seguir siendo única en toda la jugada,
  // no solo en la secuencia principal.
  function walkAllSteps(seq, cb) {
    seq.forEach((s) => {
      cb(s);
      if (s.branches) s.branches.forEach((b) => walkAllSteps(b.steps, cb));
    });
  }

  // ============================================================================
  // 20. NEW, OPEN, DUPLICATE, SAVE AND DELETE
  // A play belongs to the team it was made for. The Save button is locked while saving.
  // ============================================================================

  // Dani (2026-10-19): "ahora le he puesto white y pone no team... debería
  // de guardarla con el nombre del equipo... Paransag y la temporada
  // 2026-2027." Causa: init() llama a newPlay() ANTES de que
  // loadMyOrganization()/loadTree() hayan terminado de leer el equipo y
  // temporada seleccionados (currentTeam/currentSeason siguen en null en
  // ese momento) -- así que la jugada en blanco con la que arranca la
  // página siempre capturaba editingPlayTeam/editingPlaySeason = null, y
  // se quedaban así salvo que el usuario volviera a tocar "+ New play" a
  // mano DESPUÉS de que el equipo ya estuviera cargado. Esta función se
  // llama otra vez, ya con currentTeam/currentSeason al día, justo
  // después de que se cargan -- pero solo si todavía estás en esa jugada
  // en blanco sin guardar (currentPlayId null); si mientras tanto se
  // abrió una jugada guardada (?openPlay=... o el usuario ya hizo algo),
  // no toca nada, para no pisar un equipo/temporada ya correctos.
  function syncEditingTeamSeasonIfBlank() {
    if (currentPlayId) return;
    editingPlayTeam = currentTeam || null;
    editingPlaySeason = currentSeason || null;
  }

  function newPlay() {
    currentPlayId = null;
    els.playName.value = "";
    editingPlayTeam = currentTeam || null;
    editingPlaySeason = currentSeason || null;
    els.playCategory.value = "";
    els.playVisibility.value = "team";
    els.playLanguage.value = "en"; currentTranslationGroupId = null;
    steps = [newStep()];
    currentStepIndex = 0;
    branchPath = [];
    pointCounters.nextPlayerNum = 1;
    pointCounters.nextDefenderNum = 1;
    buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
    document.getElementById("delete-play-btn").style.display = "none";
    document.getElementById("save-play-btn").style.display = "inline-block";
    [els.playName, els.playCategory, els.playVisibility, els.playLanguage].forEach((el) => (el.disabled = false));
    showMessage("New blank play — pick a tool and draw on the court, then Save when ready.", "success");
    scrollToStage();
  }

  // Lleva la vista a las herramientas + pista (en tablet/móvil quedaban fuera de pantalla).
  function scrollToStage() {
    const t = document.getElementById("tools-card");
    if (t) setTimeout(() => t.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  async function openPlay(id) {
    const { data, error } = await supabaseClient.from("plays").select("*").eq("id", id).single();
    if (error) { showMessage(error.message, "error"); return; }
    currentPlayId = id;
    const owned = data.organization_id === currentOrgId;
    els.playName.value = data.name;
    editingPlaySeason = data.season || null;
    editingPlayTeam = data.team || null;
    els.playCategory.value = data.category || "";
    els.playVisibility.value = data.visibility || "team";
    els.playLanguage.value = data.language || "en"; currentTranslationGroupId = data.translation_group_id || null;
    steps = normalizeSteps(data.diagram && data.diagram.steps);
    currentStepIndex = 0;
    branchPath = [];
    // Reprend la numérotation là où la jugada l'avait laissée -- sinon,
    // ouvrir une jugada qui a déjà les joueurs 1 à 5 et en ajouter un
    // nouveau proposait à nouveau "1", au lieu de "6". walkAllSteps()
    // también mira dentro de cualquier opción, no solo la secuencia
    // principal -- un jugador numerado solo dentro de una opción no debía
    // hacer que el próximo jugador afuera repitiera su número.
    ["player", "defender"].forEach((kind) => {
      const key = kind === "player" ? "nextPlayerNum" : "nextDefenderNum";
      let max = 0;
      walkAllSteps(steps, (s) => s.points.forEach((p) => {
        if (p.type === kind) { const n = parseInt(p.label, 10); if (!isNaN(n) && n > max) max = n; }
      }));
      pointCounters[key] = max + 1;
    });
    buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
    document.getElementById("delete-play-btn").style.display = (owned && canDelete()) ? "inline-block" : "none";
    // Une jugada partagée par un autre club se regarde, mais ne s'édite
    // ni ne se sauvegarde ici -- comme pour les exercices dans la
    // Library. Copier chez soi n'est pas encore proposé pour les
    // jugadas -- à ajouter si Daniel veut la même chose que pour les
    // exercices.
    document.getElementById("save-play-btn").style.display = owned ? "inline-block" : "none";
    [els.playName, els.playCategory, els.playVisibility, els.playLanguage].forEach((el) => (el.disabled = !owned));
    if (!owned) showMessage("This play belongs to another club — you can look, but not edit or save changes.", "success");
    scrollToStage();
    await loadPlaysList();
  }

  // "Duplicate a saved play" -- a petición de Dani (2026-09-18): igual que
  // openPlay() (carga el mismo diagrama/pasos) pero con currentPlayId=null,
  // así que "Save play" crea una jugada NUEVA en vez de sobrescribir la
  // original -- ésta queda intacta. El nombre se sufija " (copy)" para que
  // se note que es un punto de partida, no la jugada de siempre.
  async function startFromPlay(id) {
    const { data, error } = await supabaseClient.from("plays").select("*").eq("id", id).single();
    if (error) { showMessage(error.message, "error"); return; }
    currentPlayId = null;
    els.playName.value = data.name ? `${data.name} (copy)` : "";
    editingPlaySeason = currentSeason || data.season || null;
    editingPlayTeam = currentTeam || data.team || null;
    els.playCategory.value = data.category || "";
    els.playVisibility.value = data.visibility || "team";
    els.playLanguage.value = data.language || "en"; currentTranslationGroupId = null;
    steps = normalizeSteps(data.diagram && data.diagram.steps);
    currentStepIndex = 0;
    branchPath = [];
    ["player", "defender"].forEach((kind) => {
      const key = kind === "player" ? "nextPlayerNum" : "nextDefenderNum";
      let max = 0;
      walkAllSteps(steps, (s) => s.points.forEach((p) => {
        if (p.type === kind) { const n = parseInt(p.label, 10); if (!isNaN(n) && n > max) max = n; }
      }));
      pointCounters[key] = max + 1;
    });
    buildStepTabs(); resizeCanvasForStep(); syncControls(); render();
    document.getElementById("delete-play-btn").style.display = "none";
    document.getElementById("save-play-btn").style.display = "inline-block";
    [els.playName, els.playCategory, els.playVisibility, els.playLanguage].forEach((el) => (el.disabled = false));
    showMessage(_t('Started a new play from "{name}" — edit freely, the original is untouched until you hit Save.', { name: data.name }), "success");
    await loadPlaysList();
  }

  // Dani, test funcional ronda 30 (hallazgo ALTO nº4): dos clics rápidos
  // en "Save play" veían ambos `currentPlayId` vacío y creaban dos
  // jugadas duplicadas -- se deshabilita el botón de forma síncrona
  // mientras se guarda.
  async function savePlay() {
    const saveBtn = document.getElementById("save-play-btn");
    if (saveBtn.disabled) return;
    if (!currentOrgId) { showMessage("Join or create a club first.", "error"); return; }
    const name = els.playName.value.trim();
    if (!name) { showMessage("Give the play a name first.", "error"); return; }
    commitNoteField();
    const payload = {
      organization_id: currentOrgId,
      // Dani (2026-10-20): "sigue saliendo no team". Red de seguridad
      // final: si por la razón que sea editingPlayTeam/Season quedó vacío
      // pero hay un equipo/temporada elegidos arriba, se guardan esos --
      // nunca se guarda en blanco teniendo un equipo seleccionado.
      season: editingPlaySeason || currentSeason || null,
      team: editingPlayTeam || currentTeam || null,
      category: els.playCategory.value.trim() || null,
      visibility: els.playVisibility.value,
      // Dani 2026-09-17 (limpieza rol player/assistant/viewer, retirado de la base de datos desde step55): visible_to_players era un campo muerto, siempre false, nunca leído en ningún sitio -- se deja de escribir.
      language: els.playLanguage.value,
      name, court_type: "multi-step",
      diagram: { steps },
      updated_at: new Date().toISOString(),
    };
    // Una jugada nueva empieza su propio grupo de traducción (un solo
    // idioma por ahora); solo cuando venga de un futuro "duplicar como
    // traducción" heredaría el grupo del original.
    if (currentTranslationGroupId) payload.translation_group_id = currentTranslationGroupId;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true; saveBtn.textContent = "Saving…";
    try {
      let error;
      if (currentPlayId) ({ error } = await supabaseClient.from("plays").update(payload).eq("id", currentPlayId));
      else {
        // "Created by" -- igual que en Exercise creator (ronda 4): solo se
        // pone al CREAR, nunca al editar, para que el autor original no
        // cambie si otra persona del club edita el play después. Necesita
        // la columna plays.created_by (ver step69_plays_created_by.sql).
        payload.created_by = currentUserId;
        const { data, error: insErr } = await supabaseClient.from("plays").insert(payload).select("id, translation_group_id").single();
        error = insErr;
        if (!error) { currentPlayId = data.id; currentTranslationGroupId = data.translation_group_id; }
      }
      if (error) throw error;
      showMessage("Play saved.", "success");
      document.getElementById("delete-play-btn").style.display = canDelete() ? "inline-block" : "none";
      await loadPlaysList();
    } catch (err) {
      showMessage(err.message || "Couldn't save that play.", "error");
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = originalLabel;
    }
  }

  async function deletePlay(id) {
    if (!await pivotConfirm("Delete this play? This can't be undone.")) return;
    const { error } = await supabaseClient.from("plays").delete().eq("id", id);
    if (error) { showMessage(error.message, "error"); return; }
    if (id === currentPlayId) newPlay();
    await loadPlaysList();
  }

  // ============================================================================
  // 21. EXPORT TO PDF: DRAWING THE COURT
  // Draws the same court as on screen, with lines instead of a picture.
  // ============================================================================

  // -----------------------------------------------------------------------
  // PDF vectoriel : une page par étape, avec sa note en légende
  // -----------------------------------------------------------------------
  function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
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

  // Dessine un arc en petits segments de droite -- jsPDF n'a pas d'arc
  // paramétrique direct, donc on suit la même logique que la vérification
  // Python qui a servi à corriger court-diagram.js.
  function pdfArc(doc, cx, cy, r, a1, a2, n) {
    n = n || 30;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a1 + (a2 - a1) * i / n;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    for (let i = 0; i < pts.length - 1; i++) doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }

  // Même géométrie exacte que le terrain à l'écran (voir court-diagram.js)
  // -- pour que le PDF ne soit jamais "différent de ce qu'on voit".
  function drawPdfHalfCourt(doc, originX, originY, courtW, courtH, basketAtBottom) {
    const cx = originX + courtW / 2;
    const keyW = courtW * 0.32, keyH = courtH * 0.38;
    const keyX = cx - keyW / 2;
    const keyY = basketAtBottom ? originY + courtH - keyH : originY;
    doc.rect(keyX, keyY, keyW, keyH);

    const ftY = basketAtBottom ? keyY : keyY + keyH;
    const ftR = keyW * 0.375;
    pdfArc(doc, cx, ftY, ftR, 0, Math.PI * 2);

    const basketY = basketAtBottom ? originY + courtH - 7 : originY + 7;
    const backboardY = basketAtBottom ? basketY - 9 : basketY + 9;
    doc.line(cx - 15, backboardY, cx + 15, backboardY);
    pdfArc(doc, cx, basketY, 4, 0, Math.PI * 2, 16);

    const raR = keyW * 0.26;
    if (basketAtBottom) pdfArc(doc, cx, basketY, raR, Math.PI, 2 * Math.PI);
    else pdfArc(doc, cx, basketY, raR, 0, Math.PI);

    const r3 = courtW * 0.475;
    const cornerX = courtW * 0.44;
    const cornerReach = Math.sqrt(Math.max(r3 * r3 - cornerX * cornerX, 0));
    const phi = Math.acos(cornerX / r3);
    if (basketAtBottom) {
      const baseY = originY + courtH - 3;
      const straightTopY = basketY - cornerReach;
      doc.line(cx - cornerX, baseY, cx - cornerX, straightTopY);
      pdfArc(doc, cx, basketY, r3, Math.PI + phi, 2 * Math.PI - phi);
      doc.line(cx + cornerX, straightTopY, cx + cornerX, baseY);
    } else {
      const baseY = originY + 3;
      const straightBottomY = basketY + cornerReach;
      doc.line(cx - cornerX, baseY, cx - cornerX, straightBottomY);
      pdfArc(doc, cx, basketY, r3, Math.PI - phi, phi, 30); // même sens que le correctif de la diagonale
      doc.line(cx + cornerX, straightBottomY, cx + cornerX, baseY);
    }
  }

  // Même transformation vérifiée que court-diagram.js pour "full" :
  // un point local (lx,ly) devient (ly, H-lx) une fois tourné à 90°.
  // On dessine donc drawPdfHalfCourt dans un espace local, puis on
  // convertit chaque primitive avec cette règle avant de l'envoyer à jsPDF.
  // Version horizontale directe (basket a gauche ou a droite), sans
  // passer par une rotation -- plus simple a verifier et moins risque
  // de refaire l'erreur de transformation.
  function drawPdfHalfCourtRotated(doc, courtX, top, courtW, courtH, basketAtLeft) {
    const cy = top + courtH / 2;
    const keyWidth = courtH * 0.32, keyDepth = (courtW / 2) * 0.38;
    const keyX = basketAtLeft ? courtX : courtX + courtW - keyDepth;
    doc.rect(keyX, cy - keyWidth / 2, keyDepth, keyWidth);

    const ftX = basketAtLeft ? keyX + keyDepth : keyX;
    const ftR = keyWidth * 0.375;
    pdfArc(doc, ftX, cy, ftR, 0, Math.PI * 2);

    const basketX = basketAtLeft ? courtX + 7 : courtX + courtW - 7;
    const backboardX = basketAtLeft ? basketX + 9 : basketX - 9;
    doc.line(backboardX, cy - 15, backboardX, cy + 15);
    pdfArc(doc, basketX, cy, 4, 0, Math.PI * 2, 16);

    const raR = keyWidth * 0.26;
    if (basketAtLeft) pdfArc(doc, basketX, cy, raR, -Math.PI / 2, Math.PI / 2);
    else pdfArc(doc, basketX, cy, raR, Math.PI / 2, Math.PI * 1.5);

    const r3 = courtH * 0.475;
    const cornerDist = courtH * 0.44;
    const cornerReach = Math.sqrt(Math.max(r3 * r3 - cornerDist * cornerDist, 0));
    const phi = Math.acos(cornerDist / r3);
    const baseX = basketAtLeft ? courtX + 3 : courtX + courtW - 3;
    if (basketAtLeft) {
      const straightX = basketX + cornerReach;
      doc.line(baseX, cy - cornerDist, straightX, cy - cornerDist);
      pdfArc(doc, basketX, cy, r3, -phi, phi, 30);
      doc.line(straightX, cy + cornerDist, baseX, cy + cornerDist);
    } else {
      const straightX = basketX - cornerReach;
      doc.line(baseX, cy - cornerDist, straightX, cy - cornerDist);
      pdfArc(doc, basketX, cy, r3, Math.PI - phi, Math.PI + phi, 30);
      doc.line(straightX, cy + cornerDist, baseX, cy + cornerDist);
    }
  }

  function drawStepOnPdf(doc, step, marginX, top, colorOverride) {
    const isHalf = step.courtType === "half";
    const courtW = isHalf ? 300 : 460;
    const courtH = isHalf ? 280 : 240;
    const courtX = marginX + (495 - courtW) / 2;
    doc.setDrawColor(190, 190, 195); doc.setLineWidth(0.7);
    doc.rect(courtX, top, courtW, courtH);

    if (isHalf) {
      pdfArc(doc, courtX + courtW / 2, top, courtW * 0.22, 0, Math.PI);
      drawPdfHalfCourt(doc, courtX, top, courtW, courtH, true);
    } else {
      doc.line(courtX + courtW / 2, top, courtX + courtW / 2, top + courtH);
      pdfArc(doc, courtX + courtW / 2, top + courtH / 2, courtH * 0.22, 0, Math.PI * 2);
      // même rotation que le canvas : les deux moitiés partagent l'axe vertical
      drawPdfHalfCourtRotated(doc, courtX, top, courtW, courtH, false);
      drawPdfHalfCourtRotated(doc, courtX, top, courtW, courtH, true);
    }

    function toPdfXY(x, y) { return [courtX + x * courtW, top + y * courtH]; }

    doc.setLineWidth(1.2);
    step.actions.forEach((a) => {
      const pts = a.points || [];
      if (pts.length < 2) return;
      const [fx, fy] = toPdfXY(pts[0][0], pts[0][1]);
      const [tx, ty] = toPdfXY(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      // Dentro de una opción, las líneas/pantallas/zonas también salen en
      // el PDF con el color fijo de esa opción (colorOverride) -- misma
      // idea que en pantalla/GIF, para que una página suelta del PDF ya
      // deje claro de qué opción es.
      const [r, g, b] = hexToRgb(colorOverride || a.color || "#1a1a1a");
      doc.setDrawColor(r, g, b); doc.setFillColor(r, g, b);
      if (a.type === "pass" || a.type === "fake_pass") doc.setLineDash([3, 2]); else doc.setLineDash([]);
      doc.line(fx, fy, tx, ty);
      doc.setLineDash([]);
      if (a.type !== "zone") {
        // pointe de flèche -- c'est ce qui manquait complètement avant
        const angle = Math.atan2(ty - fy, tx - fx);
        const ah = 6;
        const p1 = [tx - ah * Math.cos(angle - 0.4), ty - ah * Math.sin(angle - 0.4)];
        const p2 = [tx - ah * Math.cos(angle + 0.4), ty - ah * Math.sin(angle + 0.4)];
        doc.triangle(tx, ty, p1[0], p1[1], p2[0], p2[1], "F");
      }
    });

    step.points.forEach((p) => {
      const [px, py] = toPdfXY(p.x, p.y);
      const [r, g, b] = p.color ? hexToRgb(p.color) : [26, 26, 26];
      doc.setDrawColor(r, g, b); doc.setFillColor(r, g, b);
      if (p.type === "player") {
        doc.circle(px, py, 8, "F");
        if (p.label) { doc.setTextColor(255, 255, 255); doc.setFontSize(8); doc.setFont("helvetica", "bold"); doc.text(String(p.label).slice(0, 2), px - 3, py + 3); }
      } else if (p.type === "defender") {
        doc.setLineWidth(1); doc.circle(px, py, 8, "S");
        if (p.label) { doc.setTextColor(r, g, b); doc.setFontSize(8); doc.setFont("helvetica", "bold"); doc.text(String(p.label).slice(0, 2), px - 3, py + 3); }
      } else if (p.type === "ball") {
        doc.setLineWidth(1); doc.circle(px, py, 5, "S");
      } else if (p.type === "cone") {
        doc.triangle(px, py - 6, px + 5, py + 5, px - 5, py + 5, "F");
      } else if (p.type === "post") {
        doc.rect(px - 5, py - 5, 10, 10, "F");
      } else if (p.type === "coach" || p.type === "handoff") {
        doc.setTextColor(r, g, b); doc.setFontSize(10); doc.setFont("helvetica", "bold");
        doc.text(p.type === "coach" ? "C" : "#", px - 3, py + 3);
      }
    });
    return top + courtH;
  }

  // ============================================================================
  // 22. EXPORT TO PDF: PAGES
  // One page per step; steps shared by several options are printed once.
  // ============================================================================

  // Recorre todo el árbol de steps/opciones UNA SOLA VEZ (a diferencia del
  // GIF, el PDF no necesita repetir los steps compartidos antes de la
  // bifurcación en cada opción -- el lector ya los vio en las páginas
  // anteriores) y devuelve, en orden, una página por step con su
  // subtítulo ("Variante A → step 2 of 3") y el color fijo de la opción (si
  // corresponde) para pintar sus flechas/pantallas/zonas. Función pura,
  // sin tocar jsPDF -- así se puede probar sola.
  function buildPdfPageList(seq, breadcrumbPrefix, colorOverride) {
    let pages = [];
    seq.forEach((step, i) => {
      pages.push({ step, subtitle: `${breadcrumbPrefix}${_t("step {n} of {total}", { n: i + 1, total: seq.length })}`, colorOverride });
      if (step.branches && step.branches.length) {
        step.branches.forEach((b) => {
          pages = pages.concat(buildPdfPageList(b.steps, `${breadcrumbPrefix}${b.name} → `, b.color));
        });
      }
    });
    return pages;
  }

  async function exportToPdf() {
    const logoDataUrl = await loadLogoDataUrl(currentOrgId);
    if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = 595, pageH = 842, marginX = 50;
    const pages = buildPdfPageList(steps, "", null);
    const clubName = els.orgName.textContent || "PlayPivot";
    const playTitle = els.playName.value || _t("Untitled play");
    // Fuente con alfabeto completo SOLO si algún texto (nombre de la jugada, notas, etiquetas…) lleva letras que Helvetica no tiene.
    const strings = [clubName, playTitle];
    pages.forEach((pg) => { strings.push(pg.subtitle, pg.step.note); (pg.step.points || []).forEach((pt) => strings.push(pt.label)); });
    await PivotPdf.prepare(doc, strings);

    pages.forEach((page, i) => {
      if (i > 0) doc.addPage();
      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5);
      const top = PivotPdf.header(doc, { club: clubName, subtitle: PivotPdf.fit(doc, `${playTitle} — ${page.subtitle}`, pageW - marginX * 2 - 56), logo: logoDataUrl, pageW, marginX });
      const bottom = drawStepOnPdf(doc, page.step, marginX, top, page.colorOverride);
      if (page.step.note) {
        doc.setFont("helvetica", "italic"); doc.setFontSize(10); doc.setTextColor(60, 60, 60);
        doc.text(page.step.note, marginX, bottom + 20, { maxWidth: 495 });
      }
    });
    PivotPdf.finish(doc, { pageW, pageH, marginX, left: _t("Generated by PlayPivot on {date}", { date: pivotToday() }) });

    doc.save(`${(els.playName.value || _t("play||file name word")).replace(/\s+/g, "_")}.pdf`);
  }

  // ============================================================================
  // 23. BUTTONS, LOG OUT AND PAGE START
  // Connects the buttons and starts the page (?openPlay=... opens that play).
  // ============================================================================

  document.getElementById("save-play-btn").addEventListener("click", savePlay);
  document.getElementById("export-pdf-btn").addEventListener("click", exportToPdf);
  document.getElementById("delete-play-btn").addEventListener("click", () => currentPlayId && deletePlay(currentPlayId));


els.logoutBtn.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.href = "../login/login.html";
  });

  document.getElementById("new-play-btn").addEventListener("click", newPlay);
  document.getElementById("start-from-play-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("play-picker-panel").classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    const panel = document.getElementById("play-picker-panel");
    if (panel.classList.contains("open") && !panel.contains(e.target) && e.target.id !== "start-from-play-btn") panel.classList.remove("open");
  });

  async function init() {
    const { data } = await supabaseClient.auth.getSession();
    if (!data.session) { window.location.href = "../login/login.html"; return; }
    pivotInitSidebarChrome();
    newPlay();
    const orgId = await loadMyOrganization();
    pivotInitTopbarWidgets();
    if (orgId) {
      await loadTree();
      syncEditingTeamSeasonIfBlank();
      await loadTeamPlayersCount();
      await loadPlaysList();
      // Enlace directo desde Playbook ("Open in Play design →") -- si
      // viene con ?openPlay=<id>, abrimos esa jugada nada más cargar, en
      // vez de dejar el editor en blanco.
      const params = new URLSearchParams(window.location.search);
      const openId = params.get("openPlay");
      if (openId) await openPlay(openId);
    }
  }
  init();
