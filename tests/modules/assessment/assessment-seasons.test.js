// Comparar entre temporadas (paquete 97). Uso: node t_assessment_seasons.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("assessment", lang, { query: "?i18n_debug=1" }); const { page } = h;
  page.on("dialog", async (d) => { await d.accept(); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB;
    const cur = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
    const old = { ...cur, season: "2025-2026" }, u12 = { ...cur, team: "U12" };
    db.players = [
      { id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...cur },
      { id: "p2", first_name: "Bea", last_name: "Sanz", active: true, ...cur },
      { id: "q1", first_name: "Ana", last_name: "Perez", active: true, ...old },       // sin tilde: se une igualmente
      { id: "q2", first_name: "Cleo", last_name: "Mora", active: false, ...old },
      { id: "q3", first_name: "Dan", last_name: "Vidal", active: true, ...old },
      { id: "r1", first_name: "Eli", last_name: "<img src=x onerror=window.__x=1>", active: true, ...u12 },
      { id: "x1", first_name: "Ana", last_name: "Pérez", active: true, ...{ ...old, organization_id: "o2" } },  // OTRO club: no debe salir
    ];
    db.teams = [{ ...cur }];
    const mk = (t, i, v) => { const r = emptyRatings(); r.technique.dribble[0] = t; r.intelligence.sans_ballon[0] = i; r.personnalite.attitude[0] = v; return r; };
    db.player_assessments = [
      { id: "a1", player_id: "p1", date: "2026-10-20", ratings: mk(4, 4, 5) },
      { id: "a0", player_id: "p1", date: "2026-09-20", ratings: mk(3, 3, 4) },
      { id: "a2", player_id: "q1", date: "2026-03-01", ratings: mk(2, 3, 3) },
      { id: "a3", player_id: "q3", date: "2026-03-05", ratings: mk(5, 5, 5) },
    ];
    db.player_tracking_entries = [
      { id: "t1", player_id: "p1", criterion: "Sprint", unit: "s", date: "2026-10-01", result: 4.0 },
      { id: "t2", player_id: "q1", criterion: "sprint", unit: "S", date: "2026-02-01", result: 4.5 },
      { id: "t3", player_id: "q1", criterion: "Sprint", unit: "s", date: "2026-04-01", result: 4.4 },
      { id: "t4", player_id: "q1", criterion: "Tiros", unit: "/15", date: "2026-04-01", result: 6 },
      { id: "t5", player_id: "q3", criterion: "Sprint", unit: "s", date: "2026-04-01", result: 4.9 },
      { id: "t6", player_id: "r1", criterion: "Sprint", unit: "s", date: "2026-10-02", result: 4.1 },
    ];
    buildForm(); buildChart();
    currentOrgId = "o1"; myRole = "admin"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed";
    try { await loadTree(); } catch (e) {}
    await loadPlayersIntoSelect();
    els.playerSelect.value = "p1"; await loadHistory();
    window.__x = 0;
  });
  await page.waitForTimeout(250);
  const ev = (f, a) => page.evaluate(f, a);
  const grid = () => ev(() => { const t = document.querySelector("#cmp-track-out table"); if (!t) return null; return { head: Array.from(t.querySelectorAll("th")).map((x) => x.textContent.replace(/[▲▼]/g, "").trim()), rows: Array.from(t.querySelectorAll("tbody tr")).map((r) => Array.from(r.children).map((c) => c.firstChild ? c.firstChild.textContent.trim() : "")) }; });
  const setScope = async (v) => { await ev((x) => { const s = document.getElementById("cmp-scope"); s.value = x; s.dispatchEvent(new Event("change")); }, v); await page.waitForTimeout(250); };

  await ev(() => document.getElementById("atab-cmp").click());
  await page.waitForTimeout(400);
  const opts = await ev(() => Array.from(document.getElementById("cmp-scope").options).map((o) => [o.value, o.textContent]));
  console.log("SCOPE", JSON.stringify(opts));
  ok(opts.length === 4 && opts[0][0] === "this" && opts[1][0] === "team-all" && opts[2][0].startsWith("g:2026-2027|U12") && opts[3][0].startsWith("g:2025-2026|U10"), "«Jugadores de»: este equipo, este equipo todas las temporadas y cada otra temporada/equipo (sin el otro club)");
  ok(/\(1\)/.test(opts[2][1]) && /\(3\)/.test(opts[3][1]), "con el número de jugadores de cada grupo");
  let g = await grid();
  ok(g.rows.length === 1 && /Ana/.test(g.rows[0][0]) && !/·/.test(g.rows[0][0]), "por defecto solo este equipo/temporada (Ana tiene medida, Bea no): " + JSON.stringify(g.rows.map((r) => r[0])));
  await setScope("team-all");
  g = await grid(); console.log("GRID-all", JSON.stringify(g));
  ok(g.rows.length === 3 && g.rows.some((r) => r[0] === "Ana Pérez") && g.rows.some((r) => /Ana Perez · 2025-2026/.test(r[0])) && g.rows.some((r) => /Dan Vidal · 2025-2026/.test(r[0])), "este equipo en todas las temporadas: Ana de hoy, Ana de 2025-2026 (con la temporada) y Dan");
  const sc = g.head.findIndex((x) => /Sprint/.test(x));
  ok(g.rows.find((r) => r[0] === "Ana Pérez")[sc] === "4" && g.rows.find((r) => /Ana Perez/.test(r[0]))[sc] === "4.4", "se comparan las dos Anas: 4 s hoy vs 4.4 s (la última de la temporada pasada)");
  await setScope("g:2026-2027|U12||Mixed");
  g = await grid();
  ok(g.rows.length === 1 && /Eli/.test(g.rows[0][0]) && /U12/.test(g.rows[0][0]), "otro equipo: solo sus jugadores, con el equipo en el nombre");
  ok(await ev(() => window.__x === 0 && !document.querySelector("#compare-card img")), "HTML en un apellido se muestra como texto");
  await setScope("this");

  // radar con jugadores de dos temporadas
  await ev(() => document.getElementById("cmp-tab-radar").click());
  await page.waitForTimeout(200);
  const og = await ev(() => Array.from(document.querySelectorAll("#cmp-p0 optgroup")).map((o) => [o.label, o.children.length]));
  console.log("OPTGROUPS", JSON.stringify(og));
  ok(og.length === 3 && og[0][1] === 2 && og.some((x) => /2025-2026/.test(x[0]) && x[1] === 3) && !og.some((x) => x[1] === 7), "el selector de jugador agrupa por temporada/equipo (3 grupos)");
  await ev(async () => { for (const [i, p] of [[0, "p1"], [1, "q1"]]) { const s = document.getElementById("cmp-p" + i); s.value = p; s.dispatchEvent(new Event("change")); await new Promise((r) => setTimeout(r, 200)); } });
  await page.waitForTimeout(250);
  const rd = await ev(() => ({ polys: document.querySelectorAll("#cmp-radar-out svg polygon[fill-opacity]").length, rows: Array.from(document.querySelectorAll("#cmp-radar-out tbody tr")).map((r) => r.children[0].textContent) }));
  ok(rd.polys === 2 && rd.rows[0] === "Ana Pérez" && /Ana Perez · 2025-2026/.test(rd.rows[1]), "radar con Ana de hoy y Ana de la temporada pasada: " + JSON.stringify(rd.rows));

  // evolución
  await ev(() => document.getElementById("cmp-tab-evo").click());
  await page.waitForTimeout(400);
  const evo = await ev(() => ({ sel: document.getElementById("cmp-evo-player").value, opts: Array.from(document.getElementById("cmp-evo-player").options).map((o) => o.textContent) }));
  console.log("EVO-SEL", JSON.stringify(evo));
  ok(evo.sel !== "" && evo.opts.some((t) => /Ana/.test(t) && /2/.test(t)), "la lista une a Ana entre temporadas («2 temporadas») y viene preseleccionada la del selector de arriba");
  ok(!evo.opts.some((t) => /Ana Pérez/.test(t) && !/2/.test(t)) && evo.opts.filter((t) => /^Ana/.test(t)).length === 1, "Ana sale una sola vez (el otro club no cuenta)");
  const out = await ev(() => ({
    polys: document.querySelectorAll("#cmp-evo-out svg polygon[fill-opacity]").length,
    tables: Array.from(document.querySelectorAll("#cmp-evo-out table")).map((t) => ({ head: Array.from(t.querySelectorAll("th")).map((x) => x.textContent), rows: Array.from(t.querySelectorAll("tbody tr")).map((r) => Array.from(r.children).map((c) => c.textContent)) })),
  }));
  console.log("EVO", JSON.stringify(out));
  ok(out.polys === 2, "radar con la última evaluación de cada temporada (2 temporadas)");
  ok(out.tables.length === 3, "3 tablas: medias del radar, todas las evaluaciones, medidas por temporada");
  const all = out.tables[1];
  ok(all.rows.length === 3 && all.rows[0][0] === "2025-2026" && all.rows[2][1] === "2026-10-20", "todas las evaluaciones en orden cronológico (3): " + JSON.stringify(all.rows.map((r) => r.slice(0, 2))));
  const radarTbl = out.tables[0];
  ok(radarTbl.rows.length === 2 && radarTbl.rows[0][0] === "2026-2027" && parseFloat(radarTbl.rows[0][1]) === 4 && parseFloat(radarTbl.rows[1][1]) === 2, "el radar usa la ÚLTIMA de cada temporada (2026-10-20 = 4,0 y no la de septiembre; la pasada 2,0)");
  const tr = out.tables[2];
  const sprint = tr.rows.find((r) => /Sprint/.test(r[0])), tiros = tr.rows.find((r) => /Tiros/.test(r[0]));
  ok(tr.head.length === 4 && tr.head[1] === "2025-2026" && tr.head[2] === "2026-2027", "medidas: columnas = temporadas en orden: " + JSON.stringify(tr.head));
  ok(sprint[1] === "4.4" && sprint[2] === "4" && sprint[3] === "-0.4", "Sprint: 4.4 -> 4, variación -0.4 (se une «sprint/S» con «Sprint/s»): " + JSON.stringify(sprint));
  ok(tiros[1] === "6" && tiros[2] === "—" && tiros[3] === "—", "una medida de una sola temporada no inventa variación");
  // sin datos
  await ev(() => { const s = document.getElementById("cmp-evo-player"); s.value = Array.from(s.options).find((o) => /Bea/.test(o.textContent)).value; s.dispatchEvent(new Event("change")); });
  await page.waitForTimeout(300);
  ok(await ev(() => document.querySelectorAll("#cmp-evo-out table").length === 0 && /\S/.test(document.querySelector("#cmp-evo-out .hint").textContent)), "un jugador sin datos: mensaje, sin tablas");
  // cerrar limpia
  await ev(() => document.getElementById("atab-eval").click());
  await ev(() => document.getElementById("atab-cmp").click()); await page.waitForTimeout(400);
  ok(await ev(() => document.getElementById("cmp-scope").value === "this"), "al reabrir vuelve a «este equipo, esta temporada»");

  console.log("MISSING:", JSON.stringify(await ev(() => pivotI18n.missing())).slice(0, 200));
  console.log("ERRORS:", h.errors);
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
  await h.close();
})();
