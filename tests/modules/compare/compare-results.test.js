// Comparar jugadores: los NÚMEROS salen bien (calculados a mano), los nombres con HTML no se ejecutan y los enlaces funcionan.
// Uso: node tests/modules/compare/compare-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("compare", lang); const { page } = h;
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    window.__x = 0;
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
    const inM = { "matches.season": base.season, "matches.team": base.team, "matches.team_category": null, "matches.team_gender": "Female" };
    const inT = { "trainings.season": base.season, "trainings.team": base.team, "trainings.team_category": null, "trainings.team_gender": "Female" };
    db.players = [{ id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...base }, { id: "p2", first_name: "Luc", last_name: "<img src=x onerror=window.__x=1>", active: true, ...base }];
    db.teams = [{ ...base }];
    const r = (n) => ({ technique: { dribble: [n, null, null, null] } });
    db.player_assessments = [{ player_id: "p1", date: "2026-09-20", ratings: r(4) }, { player_id: "p2", date: "2026-10-01", ratings: r(2) }];
    // Entrenos: 2 de este equipo; el tercero es del equipo masculino y no cuenta.
    db.trainings = [{ id: "t1", date: "2026-09-10", categories_summary: ["Passing", "Defense"], ...base }, { id: "t2", date: "2026-10-12", categories_summary: ["Passing"], ...base }, { id: "t3", date: "2026-10-13", categories_summary: ["Dribbling"], ...base, team_gender: "Male" }];
    db.training_exercises = [{ training_id: "t1", duration_minutes: 20 }, { training_id: "t2", duration_minutes: 30 }, { training_id: "t3", duration_minutes: 99 }];
    db.attendance = [
      { training_id: "t1", status: "present", player_id: "p1", ...inT }, { training_id: "t2", status: "coach", player_id: "p1", ...inT }, // 2 de 2: hacer de entrenador cuenta
      { training_id: "t1", status: "absent", player_id: "p2", ...inT }, { training_id: "t2", status: "late", player_id: "p2", ...inT },   // 0 de 2: llegar tarde no cuenta
      { match_id: "m3", status: "present", player_id: "p2" }, // presente en m3 sin fila de estadísticas: partido jugado con 0
    ];
    db.matches = ["m1", "m2", "m3"].map((id) => ({ id, ...base }));
    db.match_stat_fields = [{ key: "stl", label: "Steals", enabled: true, position: 1, organization_id: "o1" }];
    const S = (match_id, player_id, points, rebounds, assists, fouls, stl) => ({ match_id, player_id, points, rebounds, assists, fouls, custom_stats: { stl }, ...inM });
    db.match_player_stats = [S("m1", "p1", 10, 4, 2, 1, 2), S("m1", "p2", 5, 0, 0, 0, 0), S("m2", "p1", 20, 0, 0, 0, 0), S("m3", "p1", 6, 0, 0, 0, 0)]; // en m2 y m3 nadie anotó rebotes: no se midieron
    currentOrgId = "o1"; await loadMatchFields();
    await selectSeasonTeam("2026-2027", "Senior", "", "Female"); buildCriterionSelect();
    await toggleSelected("p1"); await toggleSelected("p2");
  });
  await page.waitForTimeout(300);
  const rows = (id) => page.evaluate((id) => [...document.querySelectorAll("#" + id + " tr")].map((tr) => [...tr.children].map((td) => td.textContent.trim())), id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const nums = await page.evaluate(() => [...document.querySelectorAll("#team-overview-grid .num")].map((e) => e.textContent));
  ok(same(nums, ["2", "50", "25", "50%"]), "resumen del equipo: 2 entrenos, 50 min, 25 de media, 50% de asistencia: " + nums);
  const cats = await page.evaluate(() => [...document.querySelectorAll("#categories-bar-chart .bar-value")].map((e) => e.textContent));
  ok(same(cats, ["2", "1"]), "categorías: 2 veces la primera, 1 la segunda, nada del otro equipo: " + cats);
  const att = (await rows("attendance-body")).map((r) => r.slice(1));
  ok(same(att, [["2", "2", "100%"], ["2", "0", "0%"]]), "asistencia por jugador: " + JSON.stringify(att));
  const st = (await rows("match-stats-body")).map((r) => r.slice(1));
  ok(same(st, [["3", "12.0", "4.0", "2.0", "1.0", "2.0"], ["2", "2.5", "0.0", "0.0", "0.0", "0.0"]]), "medias de partido (solo lo que se midió): " + JSON.stringify(st));
  const cr = (await rows("criterion-body")).map((r) => r.slice(1));
  ok(same(cr, [["4", "20.09.2026"], ["2", "01.10.2026"]]), "criterio concreto: " + JSON.stringify(cr));
  ok(await page.evaluate(() => window.__x === 0 && !document.querySelector("img[src=x]")), "un nombre con HTML se ve como texto, no se ejecuta");
  for (const t of ["matches", "assessment", "training"]) {
    await page.click(`.tab-btn[data-tab="${t}"]`);
    ok(await page.evaluate((t) => [...document.querySelectorAll("[data-tab-panel]")].every((p) => (p.offsetParent !== null) === (p.dataset.tabPanel === t)), t), "pestaña " + t);
  }
  // Ayuda: carga sus textos y sus enlaces existen
  await page.click("#help-btn"); await page.waitForSelector("#pvh-drawer:not([hidden]) .pvh-row", { timeout: 4000 }).catch(() => {});
  const links = await page.evaluate(async () => { const l = [...document.querySelectorAll('#pvh-drawer a[href*=".html"]')].map((a) => a.href); return { n: l.length, bad: (await Promise.all(l.map(async (u) => [(await fetch(u)).status, u]))).filter((x) => x[0] !== 200) }; });
  ok(links.n > 0 && !links.bad.length, "la ayuda se abre y sus enlaces existen: " + JSON.stringify(links));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  // Cerrar sesión lleva a la página de entrada
  const [req] = await Promise.all([page.waitForRequest(/login\.html/, { timeout: 4000 }).catch(() => null), page.evaluate(() => document.getElementById("logout-btn").click())]);
  const st2 = req ? await (await fetch(req.url())).status : 0;
  ok(st2 === 200, "cerrar sesión lleva a una página que existe: " + (req && new URL(req.url()).pathname));
  ok(!h.errors.length, "sin errores de JavaScript: " + h.errors.join("; "));
  await h.close(); process.exit(fails ? 1 : 0);
})();
