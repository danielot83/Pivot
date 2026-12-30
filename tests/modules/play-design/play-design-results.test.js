// Diseño de jugadas: dibujar, pasos, variantes, guardar, abrir, duplicar. Uso: node …/play-design-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks"), court = require("../../helpers/court"), { brief } = court;
(async () => {
  const h = await open("play_design", process.argv[2] || "en"); const { page } = h, c = court(page);
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const step = { courtType: "half", note: "Salida", points: [{ id: "k", type: "player", x: 0.2, y: 0.2, label: "5", color: "#111" }], actions: [], branches: null };
    window.__DB.plays = [{ id: "p1", name: "Horns", organization_id: "o1", team: "U14", season: "2025-2026", category: "Attack", visibility: "team", language: "fr", translation_group_id: "g1", created_by: "u2", diagram: { steps: [step] } }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "coach"; myOrgIds = new Set(["o1"]); currentTeam = "Senior"; currentSeason = "2026-2027"; newPlay(); window.__WRITES = [];
  });
  const save = async () => { await page.evaluate(() => { const b = document.getElementById("save-play-btn"); b.click(); b.click(); }); await page.waitForTimeout(250); return writes(page); };
  same(await save(), [], "sin nombre no guarda");
  await c.click("player", 0.3, 0.6); await c.click("ball", 0.33, 0.6); await c.click("player", 0.7, 0.6); await c.drag("dribble", 0.3, 0.6, 0.4, 0.3); await c.drag("arrow", 0.7, 0.6, 0.7, 0.2);
  const st = () => page.evaluate(() => { const s = currentStep(); return { p: s.points, a: s.actions, linked: s.actions.every((a) => s.points.some((q) => q.id === a.pointId)) }; });
  let s = await st(); same([brief(s.p), brief(s.a), s.linked], [["player 1 @0.3,0.6", "ball @0.33,0.6", "player 2 @0.7,0.6"], ["dribble 0.3,0.6>0.4,0.3", "arrow 0.7,0.6>0.7,0.2"], true], "el dibujo queda donde se hace clic y cada flecha es de su jugador");
  await page.evaluate(() => document.querySelector(".add-step-btn").click()); s = await st();
  same([brief(s.p), s.a.length], [["player 1 @0.4,0.3", "ball @0.43,0.3", "player 2 @0.7,0.2"], 0], "paso nuevo: todos empiezan donde acabaron, con el balón");
  await c.drag("pass", 0.4, 0.3, 0.7, 0.2);
  await page.evaluate(() => addBranchOption(1)); s = await st(); ok(brief(s.p).includes("player 1 @0.4,0.3") && /^ball @0\.7/.test(brief(s.p).find((x) => /^ball/.test(x))), "tras un pase viaja el balón, no quien lo da: " + brief(s.p).join(" | "));
  await page.evaluate(() => { els.playName.value = "Mía"; els.playCategory.value = "Zona"; });
  const w = await save(); same(w.map((x) => x.slice(0, 2)), [["insert", "plays"]], "doble clic en Guardar crea UNA jugada");
  const p = w[0][2]; same([p.organization_id, p.created_by, p.team, p.season, p.name, p.category, p.diagram.steps.length, p.diagram.steps[1].branches.length, p.diagram.steps[0].actions.length], ["o1", "u1", "Senior", "2026-2027", "Mía", "Zona", 2, 1, 2], "guarda equipo, temporada, pasos y variante");
  // Abrir, editar, duplicar
  await page.evaluate(() => openPlay("p1")); await page.waitForTimeout(150);
  await c.click("player", 0.6, 0.6); ok(brief((await st()).p)[1].startsWith("player 1"), "el número es el primero libre (ya hay un 5)");
  const u = await save(); same([u.length, u[0][0], u[0][2].team, u[0][2].season, "created_by" in u[0][2], u[0][2].diagram.steps[0].note, u[0][3]], [1, "update", "U14", "2025-2026", false, "Salida", { id: "p1" }], "editar: solo esa, sin cambiarle equipo, temporada ni autor");
  await page.evaluate(() => startFromPlay("p1")); await page.waitForTimeout(150);
  const d = await save(); same([d.length, d[0][0], d[0][2].name, d[0][2].team], [1, "insert", "Horns (copy)", "Senior"], "partir de otra: crea una nueva en el equipo actual, la original no se toca");
  answer = false; await page.evaluate(() => deletePlay("p1")); same(await writes(page), [], "borrar: si dices que no, nada");
  answer = true; await page.evaluate(() => deletePlay("p1")); same(await writes(page), [["delete", "plays", null, { id: "p1" }]], "borrar: solo esa");
  await commonChecks(h); await finish(h);
})();
