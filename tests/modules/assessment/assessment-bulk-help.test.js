// Seguimiento desde tabla, igual que Día de partido: menús Exportar/Importar, plantilla Excel, importar Excel, tarjeta de IA, tablas markdown (paquete 98). Uso: node t_assessment_bulk_help.js [en|fr|es]
const { open } = require("../../helpers/harness");
const XLSX = require("xlsx");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const xlsxBuf = (sheets) => { const wb = XLSX.utils.book_new(); sheets.forEach(([n, aoa]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)); return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }); };
(async () => {
  const h = await open("assessment", lang, { query: "?i18n_debug=1", realXlsx: true }); const { page } = h;
  page.on("dialog", async (d) => { await d.accept(); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
    db.players = [["Arthur", "Amândio"], ["Kyo", "Aribot"], ["Olivia", "Bocchetti"], ["Max", "De Caro"]].map((n, i) => ({ id: "p" + (i + 1), first_name: n[0], last_name: n[1], active: true, ...base }));
    db.players.push({ id: "p99", first_name: "Old", last_name: "Timer", active: false, ...base });
    db.teams = [{ ...base }]; db.player_assessments = []; db.player_tracking_entries = [];
    buildForm(); buildChart();
    currentOrgId = "o1"; myRole = "admin"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed";
    try { await loadTree(); } catch (e) {}
    await loadPlayersIntoSelect();
    window.__clip = null; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__clip = t; } }, configurable: true });
  });
  await page.waitForTimeout(250);
  const ev = (f, a) => page.evaluate(f, a);
  const msg = () => ev(() => els.msg.textContent);
  const sheets = () => ev(() => { const wb = window.__xlsxData; if (!wb) return null; return { names: wb.SheetNames, first: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" }), info: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]], { header: 1, defval: "" }) }; });
  const load = async (buf) => { await page.setInputFiles("#import-tracking-file-input", { name: "t.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: buf }); await page.waitForTimeout(400); };
  const state = () => ev(() => bulk ? { cols: bulk.cols.map((c) => [c.criterion, c.unit]), rows: bulk.rows.map((r) => [r.name, r.playerId, r.cells.map((c) => c.value), r.note]) } : null);

  await ev(() => document.getElementById("paste-tracking-btn").click());
  // menús como en Día de partido (Exportar / Importar) dentro de la tarjeta Tracking
  const menus = await ev(() => Array.from(document.querySelectorAll("#tracking-io-bar .menu-wrap")).map((w) => [w.querySelector("[data-menu-toggle]").textContent, Array.from(w.querySelectorAll(".menu-item")).map((b) => b.id)]));
  console.log("MENUS", JSON.stringify(menus));
  ok(menus.length === 2 && menus[0][1].join() === "download-tracking-template-btn" && menus[1][1].join() === "import-tracking-btn,paste-tracking-btn,ai-tracking-toggle-btn", "menús Exportar (plantilla) e Importar (Excel, pegar tabla, IA)");
  await ev(() => document.querySelector("#tracking-io-bar [data-menu-toggle]").click());
  ok(await ev(() => document.querySelector("#tracking-io-bar .menu-wrap").classList.contains("open") && getComputedStyle(document.querySelector("#tracking-io-bar .menu-panel")).display !== "none"), "el menú Exportar se despliega al pulsarlo");
  await ev(() => document.body.click());
  ok(await ev(() => !document.querySelector("#tracking-io-bar .menu-wrap.open")), "y se cierra al pulsar fuera");

  // --- plantilla sin medidas previas: columnas de ejemplo + los 4 jugadores activos (sin el inactivo)
  await ev(() => document.getElementById("download-tracking-template-btn").click()); await page.waitForTimeout(300);
  let t = await sheets(); console.log("TPL1", JSON.stringify(t));
  ok(t && t.names.length === 2 && t.first.length === 5 && t.first[0].length === 5, "plantilla: hoja de datos (cabecera + 4 jugadores) y hoja de instrucciones");
  ok(t.first.slice(1).map((r) => r[0]).join("|") === "Arthur Amândio|Kyo Aribot|Olivia Bocchetti|Max De Caro", "los jugadores activos van en la primera columna (el inactivo no)");
  ok(t.info.length >= 6 && t.info.every((r) => !/^\s*$/.test(r[0]) || true) && t.info.filter((r) => r[0]).length >= 6, "las instrucciones están en la segunda hoja");
  ok(/\.xlsx$/.test(await ev(() => window.__xlsx)), "se descarga como .xlsx: " + (await ev(() => window.__xlsx)));
  // la propia plantilla se puede cargar de vuelta (solo nombres -> sin valores: avisa que no hay nada)
  await load(xlsxBuf([["Hoja", t.first]]));
  console.log("MSG-empty-template", await msg());
  ok((await state()) === null && /\S/.test(await msg()), "la plantilla sin rellenar no inventa nada: aviso de que no hay valores");

  // --- plantilla con medidas previas: usa las pruebas que el equipo ya tiene
  await ev(() => { window.__DB.player_tracking_entries = [
    { id: "e1", player_id: "p1", criterion: "Sprint", unit: "s", date: "2026-11-01", result: 8.3 },
    { id: "e2", player_id: "p2", criterion: "Sprint", unit: "s", date: "2026-11-01", result: 8.8 },
    { id: "e3", player_id: "p1", criterion: "Tiros", unit: "/15", date: "2026-11-01", result: 1 }]; });
  await ev(() => { document.getElementById("bulk-cancel-btn").click(); document.getElementById("paste-tracking-btn").click(); });
  await ev(() => { window.__xlsxData = null; document.getElementById("download-tracking-template-btn").click(); }); await page.waitForTimeout(300);
  t = await sheets(); console.log("TPL2", JSON.stringify(t.first[0]));
  ok(t.first[0][1] === "Sprint (s)" && t.first[0][2] === "Tiros /15" && t.first[0].length === 4, "con medidas previas la cabecera usa las del equipo (más usadas primero), con el formato «Nombre (unidad)» / «Nombre /máx»");

  // --- cargar un Excel: hoja de instrucciones primero, título suelto, números y textos con coma, notas
  const infoName = lang === "es" ? "Instrucciones" : "Instructions";
  await load(xlsxBuf([[infoName, [["Cómo usar"], ["texto"]]], ["Datos", [
    ["Evaluación U10 — resumen"],
    ["Jugador", "Sprint (s)", "Tiros /15", "Notas"],
    ["Arthur Amândio", 8.3, 1, "ok"],
    ["Kyo Aribot", "8,8", 9, ""],
    ["Olivia Bocchetti", "", "", ""],
    ["Max DeCaro", 7.9, "—", "mejor"],
  ]]]));
  let st = await state(); console.log("LOAD", JSON.stringify(st));
  ok(st && JSON.stringify(st.cols) === JSON.stringify([["Sprint", "s"], ["Tiros", "/15"]]), "se carga la hoja de datos (salta «Instrucciones» y el título suelto)");
  ok(st.rows.length === 3 && st.rows.every((r) => r[1]), "3 jugadores emparejados con el roster (Olivia sin valores se descarta; «Max DeCaro» = Max De Caro)");
  ok(st.rows[0][2][0] === 8.3 && st.rows[1][2][0] === 8.8 && st.rows[2][2][1] === null && st.rows[0][3] === "ok", "número real 8.3, texto «8,8» y «—» vacío se leen bien; la columna Notas pasa a cada medida");
  ok(await ev(() => document.getElementById("bulk-paste").value.includes("\t")), "el contenido del Excel queda visible en el cuadro de texto (se puede revisar/editar)");
  // guardar
  await ev(() => { document.getElementById("bulk-date").value = "2026-12-02"; window.__WRITES = []; });
  await ev(() => document.getElementById("bulk-save-btn").click()); await page.waitForTimeout(400);
  const ins = await ev(() => (window.__WRITES || []).filter((w) => w[0] === "insert" && w[1] === "player_tracking_entries").map((w) => w[2]));
  ok(ins.length === 1 && ins[0].length >= 4, "y se crean las medidas al guardar: " + (ins[0] ? ins[0].length : 0) + " filas");

  // --- cargar desde el menú sin tener la tarjeta abierta: se abre sola
  await ev(() => { document.getElementById("bulk-cancel-btn").click(); });
  ok(await ev(() => document.getElementById("bulk-card").style.display === "none"), "tarjeta cerrada antes de importar");
  await load(xlsxBuf([["Datos", [["Jugador", "Salto (cm)"], ["Kyo Aribot", 30]]]]));
  ok(await ev(() => document.getElementById("bulk-card").style.display === "block") && (await state()) && (await state()).rows.length === 1, "«Importar tabla desde Excel» abre la tarjeta y deja la vista previa lista");

  // --- Excel sin tabla / ilegible
  await ev(() => document.getElementById("bulk-cancel-btn").click());
  await load(xlsxBuf([["Vacio", [["solo una celda"]]]]));
  ok((await state()) === null && /\S/.test(await msg()), "un Excel sin tabla: mensaje, nada se carga: " + (await msg()));
  await page.setInputFiles("#import-tracking-file-input", { name: "x.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("esto no es un excel") }); await page.waitForTimeout(300);
  ok((await state()) === null && /\S/.test(await msg()), "un archivo que no es Excel: mensaje, sin romper: " + (await msg()));

  // --- respuesta de IA en tabla markdown y dentro de bloque de código
  await ev(() => { document.getElementById("bulk-paste").value = "```\n| Player | Sprint (s) | Tiros /15 | Notes |\n|---|---|---|---|\n| Arthur Amândio | 8,3 | 1 | ok |\n| Kyo Aribot | 8,8 | — | |\n```"; document.getElementById("bulk-read-btn").click(); });
  await page.waitForTimeout(200);
  st = await state(); console.log("MD", JSON.stringify(st));
  ok(st && st.rows.length === 2 && JSON.stringify(st.cols) === JSON.stringify([["Sprint", "s"], ["Tiros", "/15"]]) && st.rows[0][2][0] === 8.3 && st.rows[0][3] === "ok", "una tabla markdown con | (dentro de ```) se lee igual que una pegada de Excel");
  await ev(() => { document.getElementById("bulk-paste").value = "```\nJugador\tSprint (s)\nArthur Amândio\t8,3\n```"; document.getElementById("bulk-read-btn").click(); });
  await page.waitForTimeout(150);
  st = await state();
  ok(st && st.rows.length === 1 && st.rows[0][2][0] === 8.3, "tabla con tabuladores dentro de un bloque ``` también");

  // --- tarjeta de IA (como Día de partido): prompt visible, copiar, pegar respuesta, rellenar
  await ev(() => { document.getElementById("bulk-cancel-btn").click(); document.querySelectorAll("div").forEach(() => {}); });
  ok(await ev(() => document.getElementById("ai-tracking-card").style.display === "none"), "la tarjeta de IA está oculta al principio");
  await ev(() => document.getElementById("ai-tracking-toggle-btn").click()); await page.waitForTimeout(400);
  ok(await ev(() => document.getElementById("ai-tracking-card").style.display === "block"), "«Rellenar con IA» abre la tarjeta");
  const guide = await ev(() => { const o = Array.from(document.body.children).find((e) => e.style && e.style.position === "fixed" && /Got it|Entendido|Compris/.test(e.textContent)); return o ? o.querySelectorAll("p").length : 0; });
  ok(guide >= 4, "la primera vez sale la guía «qué hace esto» (" + guide + " párrafos)");
  await ev(() => { const o = Array.from(document.body.children).find((e) => e.style && e.style.position === "fixed"); o.querySelector("button").click(); });
  ok(await ev(() => !Array.from(document.body.children).some((e) => e.style && e.style.position === "fixed")), "«Entendido» la cierra");
  await ev(() => document.getElementById("ai-tracking-guide-link").click());
  ok(await ev(() => Array.from(document.body.children).some((e) => e.style && e.style.position === "fixed")), "el enlace «Qué hace esto» la vuelve a abrir");
  await ev(() => { Array.from(document.body.children).find((e) => e.style && e.style.position === "fixed").querySelector("button").click(); });
  await ev(() => { document.getElementById("ai-tracking-toggle-btn").click(); document.getElementById("ai-tracking-toggle-btn").click(); }); await page.waitForTimeout(400);
  ok(await ev(() => document.getElementById("ai-tracking-card").style.display === "block"), "se puede cerrar y volver a abrir");
  await ev(() => { window.__clip = null; document.getElementById("copy-ai-tracking-prompt-btn").click(); }); await page.waitForTimeout(300);
  const shown = await ev(() => document.getElementById("ai-tracking-prompt-template").value), clip = await ev(() => window.__clip);
  ok(shown.length > 500 && clip === shown, "el prompt se ve en la caja y el botón copia exactamente eso");
  ok(["Arthur Amândio", "Kyo Aribot", "Olivia Bocchetti", "Max De Caro"].every((n) => clip.includes("- " + n)) && !clip.includes("Old Timer"), "el prompt lleva los nombres de los jugadores activos (no el inactivo)");
  ok(clip.includes("- Sprint (s)") && clip.includes("- Tiros /15"), "y las pruebas que el equipo ya usa, con su nombre exacto");
  ok(/TAB/.test(clip) && /Never guess/.test(clip) && /WAIT/.test(clip) && /Free throws \/15/.test(clip), "explica el formato (tabuladores, unidad en la cabecera), pregunta paso a paso y prohíbe inventar");
  // respuesta vacía
  await ev(() => document.getElementById("fill-tracking-from-ai-btn").click());
  ok(/\S/.test(await msg()) && (await ev(() => document.getElementById("bulk-card").style.display)) === "none", "respuesta vacía: aviso y no abre nada: " + (await msg()));
  // respuesta buena (tabla markdown): abre la tarjeta con la vista previa
  await ev(() => { document.getElementById("ai-tracking-reply-input").value = "| Player | Salto (cm) |\n|---|---|\n| Kyo Aribot | 30 |\n| Max De Caro | 41 |"; document.getElementById("fill-tracking-from-ai-btn").click(); });
  await page.waitForTimeout(300);
  st = await state(); console.log("AI-REPLY", JSON.stringify(st));
  ok(st && st.rows.length === 2 && st.rows.every((r) => r[1]) && st.cols[0][0] === "Salto" && await ev(() => document.getElementById("bulk-card").style.display === "block"), "«Rellenar desde la respuesta» abre la tarjeta con la vista previa (2 jugadores emparejados)");
  // respuesta rara
  await ev(() => { document.getElementById("bulk-cancel-btn").click(); document.getElementById("ai-tracking-reply-input").value = "Claro, aquí tienes los datos que me diste, ¿quieres algo más?"; document.getElementById("fill-tracking-from-ai-btn").click(); });
  await page.waitForTimeout(200);
  ok(/\S/.test(await msg()) && (await state()) === null, "una respuesta que no es una tabla: mensaje y no se carga nada: " + (await msg()));
  // sin medidas previas: no hay bloque de pruebas
  await ev(() => { window.__DB.player_tracking_entries = []; document.getElementById("bulk-cancel-btn").click(); document.getElementById("ai-tracking-toggle-btn").click(); document.getElementById("ai-tracking-toggle-btn").click(); }); await page.waitForTimeout(400);
  ok(!(await ev(() => document.getElementById("ai-tracking-prompt-template").value)).includes("already tracks"), "sin medidas previas no pide reutilizar nombres");

  console.log("MISSING:", JSON.stringify(await ev(() => pivotI18n.missing())).slice(0, 9000));
  console.log("ERRORS:", h.errors);
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
  await h.close();
})();
