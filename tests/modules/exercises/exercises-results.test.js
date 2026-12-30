// Creador de ejercicios: dibujar con el ratón, guardar, borrador, abrir uno guardado. Uso: node …/exercises-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks"), court = require("../../helpers/court"), { brief } = court;
(async () => {
  const h = await open("exercises", process.argv[2] || "en"); const { page } = h, c = court(page);
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const E = (id, number, name, more) => ({ id, number, name, categories: [], material: [], objectives: ["uno", "dos"], tags: ["t"], age: [], difficulty: 2, version: 4, created_by: "u2", organization_id: "o1", visibility: "team", language: "fr", translation_group_id: "g" + id, diagram: { court_1: [{ type: "player", x: 0.2, y: 0.2, label: "3", color: "#111" }] }, ...more });
    window.__DB["rpc:visible_exercises"] = [E("a", 5, "Viejo"), E("z", 90, "Ajeno", { organization_id: "o2", visibility: "community" })]; window.__DB.exercise_favorites = [];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "coach"; myOrgIds = new Set(["o1"]); await loadExercises(); newExercise(); showForm(false); pivotFoldSection("sec-diagram-toggle", true); window.__WRITES = [];
  });
  ok((await page.evaluate(() => els.number.value)) === "6", "número siguiente: el de MI club, no el del ejercicio ajeno (90)");
  const save = async () => { await page.evaluate(() => { const b = document.getElementById("save-ex-btn"); b.click(); b.click(); }); await page.waitForTimeout(250); return writes(page); };
  same(await save(), [], "sin nombre no guarda");
  // Dibujar
  await c.click("player", 0.3, 0.6); await c.click("ball", 0.33, 0.6); await c.click("defender", 0.7, 0.3); await c.click("cone", 0.5, 0.8); await c.drag("dribble", 0.3, 0.6, 0.4, 0.4);
  const D1 = ["player 1 @0.3,0.6", "ball @0.33,0.6", "defender 1 @0.7,0.3", "cone @0.5,0.8", "dribble 0.3,0.6>0.4,0.4"];
  same(brief(await page.evaluate(() => diagram.court_1)), D1, "el dibujo queda donde se hace clic");
  await page.evaluate(() => document.getElementById("copy-step-btn").click()); await page.waitForTimeout(100);
  same(brief(await page.evaluate(() => diagram.court_2)), ["player 1 @0.4,0.4", "ball @0.43,0.4", "defender 1 @0.7,0.3", "cone @0.5,0.8"], "copiar al siguiente: quien se movía aparece ya en su destino, con el balón");
  await c.drag("select", 0.7, 0.3, 0.6, 0.2); same(brief(await page.evaluate(() => diagram.court_2))[2], "defender 1 @0.6,0.2", "arrastrar mueve al jugador");
  await page.evaluate(() => document.getElementById("undo-btn").click()); same(brief(await page.evaluate(() => diagram.court_2))[2], "defender 1 @0.7,0.3", "deshacer devuelve al jugador a su sitio");
  // Borrador, antes de guardar
  await page.evaluate(() => { els.name.value = "Nuevo"; els.objectives.value = "A\n\n B "; els.tags.value = "x; y;"; els.language.value = "es"; els.favorite.checked = true; scheduleDraftSave(); }); await page.waitForTimeout(1700);
  ok(await page.evaluate(() => { const d = JSON.parse(localStorage.getItem(draftKey())); return d && d.name === "Nuevo" && d.diagram.court_1.length === 5; }), "guarda un borrador con el dibujo");
  const w = await save();
  same(w.map((x) => x.slice(0, 2)), [["insert", "exercises"], ["insert", "exercise_favorites"]], "doble clic en Guardar crea UN ejercicio (y su favorito)");
  const p = w[0][2]; same([p.organization_id, p.created_by, p.number, p.name, p.language, p.objectives, p.tags, Object.keys(p.diagram).filter((k) => p.diagram[k].length)], ["o1", "u1", 6, "Nuevo", "es", ["A", "B"], ["x", "y"], ["court_1", "court_2"]], "guarda los datos escritos");
  same(brief(p.diagram.court_1), D1, "guarda el dibujo tal cual"); ok(p.material.length >= 2, "añade solo el material dibujado: " + p.material.join(", "));
  ok((await page.evaluate(() => localStorage.getItem(draftKey()))) === null, "al guardar, el borrador desaparece");
  // Abrir uno guardado
  await page.evaluate(() => { openExercise("a"); els.name.value = "Viejo 2"; });
  const u = await save(); same([u.length, u[0][0], u[0][2].name, u[0][2].version, u[0][2].translation_group_id, "created_by" in u[0][2], u[0][3]], [1, "update", "Viejo 2", 5, "ga", false, { id: "a" }], "editar: solo ese, sube la versión y no cambia el autor");
  await c.click("player", 0.8, 0.8); ok(brief(await page.evaluate(() => diagram.court_1))[1].startsWith("player 1"), "el número es el primero libre (ya hay un 3)");
  same(await page.evaluate(() => { openExercise("z"); return [document.getElementById("save-ex-btn").style.display, els.name.disabled, document.getElementById("delete-ex-btn").style.display]; }), ["none", true, "none"], "el de otro club se mira pero no se edita");
  const del = async () => { await page.evaluate(() => { openExercise("a"); document.getElementById("delete-ex-btn").click(); }); await page.waitForTimeout(150); return writes(page); };
  answer = false; same(await del(), [], "borrar: si dices que no, nada"); answer = true; same(await del(), [["delete", "exercises", null, { id: "a" }]], "borrar: solo ese");
  await commonChecks(h); await finish(h);
})();
