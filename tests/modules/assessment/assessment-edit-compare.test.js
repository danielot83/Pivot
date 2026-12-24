// Evaluación: modificar lo existente + comparar jugadores (paquete 94). Uso: node t_assessment_edit_compare.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("assessment", lang, { query: "?i18n_debug=1", realXlsx: true }); const { page } = h;
  const dialogs = []; let accept = true;
  page.on("dialog", async (d) => { dialogs.push(d.message()); if (accept) await d.accept(); else await d.dismiss(); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB;
    const base = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
    db.players = [
      { id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...base },
      { id: "p2", first_name: "Luc", last_name: "Martin", active: false, ...base },
      { id: "p3", first_name: "Bea", last_name: "Sanz", active: true, ...base },
    ];
    db.teams = [{ ...base }];
    const mk = (t, i, v) => { const r = emptyRatings(); r.technique.dribble[0] = t; r.intelligence.sans_ballon[0] = i; r.personnalite.attitude[0] = v; return r; };
    db.player_assessments = [
      { id: "a1", player_id: "p1", organization_id: "o1", date: "2026-09-20", location: "Hall", ratings: mk(2, 3, 4), visibility: "team", language: "en" },
      { id: "a2", player_id: "p1", organization_id: "o1", date: "2026-10-20", location: "Hall", ratings: mk(4, 4, 5), visibility: "team", language: "en" },
      { id: "a3", player_id: "p2", organization_id: "o1", date: "2026-10-01", location: "Hall", ratings: mk(5, 2, 3), visibility: "team", language: "en" },
    ];
    db.player_tracking_entries = [
      { id: "t1", player_id: "p1", criterion: "Sprint", unit: "s", date: "2026-09-01", result: 4.2, evaluation: "ok" },
      { id: "t2", player_id: "p1", criterion: "Sprint", unit: "s", date: "2026-10-01", result: 4.0, evaluation: "" },
      { id: "t3", player_id: "p2", criterion: "sprint", unit: "S", date: "2026-10-01", result: 4.6, evaluation: "" },
      { id: "t4", player_id: "p1", criterion: "Tiros", unit: "/15", date: "2026-10-01", result: 9, evaluation: "" },
      { id: "t5", player_id: "p3", criterion: "Tiros", unit: "/15", date: "2026-10-01", result: 11, evaluation: "" },
      { id: "t6", player_id: "p3", criterion: "<img src=x onerror=window.__x=1>", unit: "", date: "2026-10-05", result: 7.5, evaluation: "" },
    ];
    buildForm(); buildChart();
    currentOrgId = "o1"; myRole = "admin"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed";
    try { await loadTree(); } catch (e) {}
    await loadPlayersIntoSelect();
    els.playerSelect.value = "p1"; await loadHistory(); await loadTracking();
    window.__x = 0;
  });
  await page.waitForTimeout(250);
  const ev = (f, a) => page.evaluate(f, a);
  const msg = () => ev(() => els.msg.textContent);
  const wr = (kind, table) => ev(([k, t]) => (window.__WRITES || []).filter((w) => w[0] === k && w[1] === t).map((w) => [w[2], (w[3] && w[3].eq) || null]), [kind, table]);

  // ---------- 1. evaluaciones: aviso de fecha repetida, abrir para modificar, confirmar
  ok((await ev(() => document.querySelectorAll(".history-row .edit-hint").length)) === 2, "cada evaluación de la lista muestra la pista «Editar»");
  await ev(() => { openNew(); els.date.value = "2026-10-20"; els.date.dispatchEvent(new Event("change")); });
  ok(await ev(() => document.getElementById("assess-dup").style.display === "flex" && !!document.getElementById("assess-open-dup")), "evaluación nueva en una fecha que ya existe -> aviso con botón «abrirla»");
  await ev(() => { els.date.value = "2026-11-15"; els.date.dispatchEvent(new Event("change")); });
  ok(await ev(() => document.getElementById("assess-dup").style.display === "none"), "en una fecha libre no hay aviso");
  ok((await ev(() => document.getElementById("assess-mode").textContent)).length > 3, "el rótulo de modo («Nueva evaluación») está");
  await ev(() => { els.date.value = "2026-10-20"; els.date.dispatchEvent(new Event("change")); document.getElementById("assess-open-dup").click(); });
  await page.waitForTimeout(250);
  ok(await ev(() => editingId === "a2" && els.date.value === "2026-10-20" && document.getElementById("assess-dup").style.display === "none"), "el botón abre la evaluación existente (editingId = a2) y el aviso desaparece");
  const modeEdit = await ev(() => document.getElementById("assess-mode").textContent);
  ok(/2026-10-20/.test(modeEdit), "el rótulo dice qué fecha se está modificando: " + modeEdit);
  // guardar editando = update, sin pregunta
  await ev(() => { window.__WRITES = []; }); dialogs.length = 0;
  await ev(async () => { await saveAssessment(); });
  await page.waitForTimeout(250);
  ok((await wr("update", "player_assessments")).length === 1 && (await wr("insert", "player_assessments")).length === 0 && dialogs.length === 0, "guardar una evaluación abierta = update, sin pregunta ni duplicado");
  // nueva en fecha repetida: pregunta; Cancelar no guarda; Aceptar guarda
  await ev(() => { openNew(); els.date.value = "2026-09-20"; });
  await ev(() => { window.__WRITES = []; }); dialogs.length = 0; accept = false;
  await ev(async () => { await saveAssessment(); });
  await page.waitForTimeout(250);
  ok(dialogs.length === 1 && /2026-09-20/.test(dialogs[0]) && (await wr("insert", "player_assessments")).length === 0, "guardar nueva en fecha repetida: pregunta (con la fecha) y, al cancelar, NO guarda: " + (dialogs[0] || "").slice(0, 80));
  accept = true; dialogs.length = 0;
  await ev(async () => { await saveAssessment(); });
  await page.waitForTimeout(250);
  ok(dialogs.length === 1 && (await wr("insert", "player_assessments")).length === 1, "y al aceptar se guarda como adicional");

  // ---------- 2. Suivi: modificar una medida
  ok((await ev(() => document.querySelectorAll("#tracking-groups .tracking-edit-btn").length)) === 3, "cada medida del Suivi tiene su botón ✎ (3 de Ana)");
  await ev(() => { window.__WRITES = []; document.querySelector('#tracking-groups .tracking-edit-btn[data-id="t2"]').click(); });
  const inputs = await ev(() => Array.from(document.querySelectorAll("#tracking-groups tr input")).map((i) => [i.type, i.value]));
  ok(inputs.length === 3 && inputs[0][1] === "2026-10-01" && inputs[1][1] === "4" && inputs[1][0] === "number", "la fila pasa a campos con fecha, resultado y nota: " + JSON.stringify(inputs));
  await ev(() => { const i = document.querySelectorAll("#tracking-groups tr input"); i[1].value = "3,9"; });   // number input rechaza la coma -> vacío
  await ev(() => { const i = document.querySelectorAll("#tracking-groups tr input"); i[1].value = ""; Array.from(document.querySelectorAll("#tracking-groups tr button")).find((b) => b.className.includes("btn-primary")).click(); });
  ok((await wr("update", "player_tracking_entries")).length === 0, "resultado vacío no se guarda: " + (await msg()));
  await ev(() => { const i = document.querySelectorAll("#tracking-groups tr input"); i[0].value = "2026-09-01"; i[1].value = "3.9"; Array.from(document.querySelectorAll("#tracking-groups tr button")).find((b) => b.className.includes("btn-primary")).click(); });
  await page.waitForTimeout(200);
  ok((await wr("update", "player_tracking_entries")).length === 0 && /\S/.test(await msg()), "mover la medida a una fecha donde ya hay otra del mismo criterio se rechaza: " + (await msg()));
  await ev(() => { const i = document.querySelectorAll("#tracking-groups tr input"); i[0].value = "2026-10-02"; i[1].value = "3.9"; i[2].value = "mejor"; Array.from(document.querySelectorAll("#tracking-groups tr button")).find((b) => b.className.includes("btn-primary")).click(); });
  await page.waitForTimeout(300);
  const up = await wr("update", "player_tracking_entries");
  ok(up.length === 1 && up[0][0].result === 3.9 && up[0][0].date === "2026-10-02" && up[0][0].evaluation === "mejor" && JSON.stringify(up[0][1]) === JSON.stringify([["id", "t2"]]), "guardar = un update por id con fecha/resultado/nota: " + JSON.stringify(up));
  console.log("MSG-edit", await msg());
  await ev(() => { document.querySelector('#tracking-groups .tracking-edit-btn[data-id="t1"]').click(); });
  await ev(() => { Array.from(document.querySelectorAll("#tracking-groups tr button")).find((b) => b.className.includes("btn-secondary")).click(); });
  ok(await ev(() => document.querySelectorAll("#tracking-groups tr input").length === 0 && document.querySelectorAll("#tracking-groups .tracking-edit-btn").length === 3), "Cancelar devuelve la fila sin tocar nada");

  // ---------- 3. comparar: tabla de medidas
  await ev(() => document.getElementById("atab-cmp").click());
  await page.waitForTimeout(400);
  ok(await ev(() => document.getElementById("compare-card").style.display === "block"), "el botón abre «Comparar jugadores»");
  const grid = () => ev(() => { const t = document.querySelector("#cmp-track-out table"); if (!t) return null; return { head: Array.from(t.querySelectorAll("th")).map((x) => x.textContent.replace(/[▲▼]/g, "").trim()), rows: Array.from(t.querySelectorAll("tbody tr")).map((r) => Array.from(r.children).map((c) => c.firstChild ? c.firstChild.textContent.trim() : "")) }; });
  let g = await grid(); console.log("GRID", JSON.stringify(g));
  ok(g && g.head.length === 4 && g.head[0] !== "" && g.head.some((x) => /Sprint \(s\)/.test(x)) && g.head.some((x) => /Tiros \(\/15\)/.test(x)), "columnas: jugador + Sprint (s) + Tiros (/15) + criterio raro (mayúsculas distintas Sprint/sprint/S se unen)");
  ok(g.rows.length === 3, "3 jugadores con datos (activos primero, el inactivo al final): " + JSON.stringify(g.rows.map((r) => r[0])));
  ok(/Luc/.test(g.rows[2][0]), "el jugador inactivo va el último");
  const col = (name) => g.head.findIndex((x) => x.includes(name));
  const ana = g.rows.find((r) => /Ana/.test(r[0])), luc = g.rows.find((r) => /Luc/.test(r[0])), bea = g.rows.find((r) => /Bea/.test(r[0]));
  ok(ana[col("Sprint")] === "3.9" || ana[col("Sprint")] === "4", "Ana: último Sprint = el más reciente (" + ana[col("Sprint")] + ")");
  ok(luc[col("Sprint")] === "4.6" && bea[col("Sprint")] === "—", "Luc Sprint 4.6; Bea sin dato = «—» (no 0)");
  ok(ana[col("Tiros")] === "9" && bea[col("Tiros")] === "11", "Tiros 9 y 11");
  // ordenar por Tiros: dos clics -> descendente primero (11, 9, sin dato al final)
  await ev(() => { Array.from(document.querySelectorAll("#cmp-track-out th")).find((x) => x.textContent.includes("Tiros")).click(); });
  g = await grid();
  ok(/Bea/.test(g.rows[0][0]) && /Ana/.test(g.rows[1][0]) && /Luc/.test(g.rows[2][0]), "ordenar por Tiros: mayor primero y sin dato al final: " + JSON.stringify(g.rows.map((r) => r[0])));
  await ev(() => { Array.from(document.querySelectorAll("#cmp-track-out th")).find((x) => x.textContent.includes("Tiros")).click(); });
  g = await grid();
  ok(/Ana/.test(g.rows[0][0]) && /Bea/.test(g.rows[1][0]) && /Luc/.test(g.rows[2][0]), "segundo clic: menor primero, el que no tiene dato sigue al final");
  // fecha concreta
  const opts = await ev(() => Array.from(document.getElementById("cmp-date").options).map((o) => o.value));
  ok(opts[0] === "" && opts.includes("2026-10-01") && opts.indexOf("2026-10-05") < opts.indexOf("2026-09-01"), "el selector de fecha: «última» + fechas de más reciente a más antigua: " + JSON.stringify(opts));
  await ev(() => { const s = document.getElementById("cmp-date"); s.value = "2026-09-01"; s.dispatchEvent(new Event("change")); });
  g = await grid();
  ok(g.rows.length === 1 && /Ana/.test(g.rows[0][0]) && g.rows[0][col("Sprint") > 0 ? 1 : 1] !== undefined, "en una fecha solo salen quienes tienen medida ese día (solo Ana el 2026-09-01): " + JSON.stringify(g));
  await ev(() => { const s = document.getElementById("cmp-date"); s.value = "2026-10-01"; s.dispatchEvent(new Event("change")); });
  g = await grid();
  ok(g.rows.length === 3 || g.rows.length === 3, "el 2026-10-01 hay 3 jugadores"); 
  ok(await ev(() => window.__x === 0 && !document.querySelector("#compare-card img")), "un criterio con HTML se ve como texto (no ejecuta)");
  await ev(() => { const s = document.getElementById("cmp-date"); s.value = ""; s.dispatchEvent(new Event("change")); });
  // export
  await ev(() => { window.__xlsx = null; document.getElementById("cmp-export-btn").click(); });
  await page.waitForFunction(() => window.__xlsx, null, { timeout: 8000 }).catch(() => {}); // Excel se carga bajo demanda
  const ex = await ev(() => ({ name: window.__xlsx, n: window.__xlsxData && window.__xlsxData.SheetNames })); console.log("EXPORT", JSON.stringify(ex));
  ok(ex.name && /\.xlsx$/.test(ex.name) && ex.n && ex.n.length === 1, "«Exportar a Excel» genera un .xlsx con una hoja: " + JSON.stringify(ex));

  // ---------- 4. radar de 2-3 jugadores
  await ev(() => document.getElementById("cmp-tab-radar").click());
  await page.waitForTimeout(200);
  ok(await ev(() => document.getElementById("cmp-radar").style.display === "block" && document.getElementById("cmp-track").style.display === "none"), "la pestaña del radar se abre");
  ok((await ev(() => document.querySelectorAll("#cmp-radar-controls select").length)) === 6, "3 jugadores + 3 fechas");
  ok(!(await ev(() => document.querySelector("#cmp-radar-out svg"))), "sin jugadores: solo la ayuda");
  await ev(() => { const s = document.getElementById("cmp-p0"); s.value = "p1"; s.dispatchEvent(new Event("change")); });
  await page.waitForTimeout(250);
  const d0 = await ev(() => Array.from(document.getElementById("cmp-d0").options).map((o) => [o.value, o.textContent]));
  ok(d0.length === 2 && d0[0][0] === "a2" && /latest|dernière|última/.test(d0[0][1]), "las fechas de Ana: la última primero y marcada: " + JSON.stringify(d0));
  await ev(() => { const s = document.getElementById("cmp-p1"); s.value = "p2"; s.dispatchEvent(new Event("change")); });
  await ev(() => { const s = document.getElementById("cmp-p2"); s.value = "p3"; s.dispatchEvent(new Event("change")); });
  await page.waitForTimeout(250);
  const rd = await ev(() => ({ polys: document.querySelectorAll("#cmp-radar-out svg polygon[fill-opacity]").length, legend: document.querySelectorAll("#cmp-radar-out .radar-legend .lg").length, rows: Array.from(document.querySelectorAll("#cmp-radar-out tbody tr")).map((r) => Array.from(r.children).map((c) => c.textContent)), hint: Array.from(document.querySelectorAll("#cmp-radar-out p.hint")).map((p) => p.textContent) }));
  console.log("RADAR", JSON.stringify(rd));
  ok(rd.polys === 2 && rd.legend === 2 && rd.rows.length === 2, "2 radares superpuestos (Ana y Luc); Bea no tiene evaluación y se avisa aparte");
  ok(rd.hint.some((t) => /Bea/.test(t)), "«sin notas todavía: Bea Sanz»");
  ok(rd.rows[0][0].includes("Ana") && parseFloat(rd.rows[0][1]) === 4 && rd.rows[1][0].includes("Luc") && parseFloat(rd.rows[1][1]) === 5, "las medias de sector son las de la evaluación elegida (Ana 4,0 y Luc 5,0 en técnica)");
  // elegir la fecha antigua de Ana
  await ev(() => { const s = document.getElementById("cmp-d0"); s.value = "a1"; s.dispatchEvent(new Event("change")); });
  const t2 = await ev(() => parseFloat(document.querySelector("#cmp-radar-out tbody tr td:nth-child(2)").textContent));
  ok(t2 === 2, "cambiar la fecha de Ana a 2026-09-20 -> técnica 2,0");
  // mismo jugador y misma evaluación dos veces: no duplica
  await ev(() => { const s = document.getElementById("cmp-p1"); s.value = "p1"; s.dispatchEvent(new Event("change")); });
  await page.waitForTimeout(200);
  await ev(() => { const s = document.getElementById("cmp-d1"); s.value = "a1"; s.dispatchEvent(new Event("change")); });
  ok((await ev(() => document.querySelectorAll("#cmp-radar-out svg polygon[fill-opacity]").length)) === 1, "la misma evaluación elegida dos veces solo se dibuja una vez");

  // ---------- 5. cerrar / cambio de equipo
  await ev(() => document.getElementById("atab-eval").click());
  ok(await ev(() => document.getElementById("compare-card").style.display === "none"), "Cerrar oculta la tarjeta");
  await ev(() => document.getElementById("atab-cmp").click()); await page.waitForTimeout(300);
  await ev(async () => { await loadPlayersIntoSelect(); });
  ok(await ev(() => document.getElementById("compare-card").style.display === "block"), "recargar jugadores (cambio de equipo) vuelve a cargar la tarjeta en la pestaña Comparar");
  await ev(() => document.getElementById("atab-eval").click());
  await ev(() => { currentTeam = null; });
  await ev(() => document.getElementById("atab-cmp").click());
  ok(await ev(() => document.getElementById("compare-card").style.display === "none" && document.getElementById("cmp-empty").offsetParent !== null), "sin equipo no se abre y se muestra el aviso en la pestaña");

  console.log("MISSING:", JSON.stringify(await ev(() => pivotI18n.missing())).slice(0, 3000));
  console.log("ERRORS:", h.errors);
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
  await h.close();
})();
