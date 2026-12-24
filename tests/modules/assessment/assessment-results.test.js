// Evaluación: medias, guardar, editar, borrar y mediciones. Uso: node …/assessment-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("assessment", process.argv[2] || "en"); const { page } = h;
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.players = [{ id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...T }, { id: "p2", first_name: "Luz", last_name: "Martin", active: true, ...T }]; db.teams = [{ ...T }];
    const r = emptyRatings(); r.technique.dribble[0] = 4; r.technique.dribble[1] = 3; r.technique.tir[0] = 2;
    db.player_assessments = [{ id: "a1", player_id: "p1", organization_id: "o1", date: "2026-09-20", ratings: r, visibility: "team", language: "fr", positive_points: "Rápida", height_player: "170" }];
    db.player_tracking_entries = [{ id: "k1", player_id: "p1", organization_id: "o1", criterion: "Tiros", unit: "/15", date: "2026-10-01", result: 7 }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "coach"; currentSeason = T.season; currentTeam = T.team; currentTeamCategory = ""; currentTeamGender = T.team_gender;
    buildForm(); await loadPlayersIntoSelect(); els.playerSelect.value = "p1"; await loadHistory(); await loadTracking(); window.__WRITES = [];
  });
  same(await page.evaluate(() => { const r = emptyRatings(); const vacio = sectorAverage(r, "technique"); r.technique.dribble[0] = 5; r.technique.dribble[1] = 2; r.technique.tir[0] = 2; return [vacio, sectorAverage(r, "technique")]; }), [null, 3], "media de un sector: (5+2+2)/3, sin contar lo vacío");
  const save = async () => { await page.evaluate(() => { els.saveBtn.click(); els.saveBtn.click(); }); await page.waitForTimeout(250); return writes(page); };
  const rate = (g, i, v) => page.evaluate(([g, i, v]) => { const s = document.querySelector(`select[data-sector="technique"][data-group="${g}"][data-index="${i}"]`); s.value = v; s.dispatchEvent(new Event("change")); }, [g, i, v]);
  await page.evaluate(() => { openNew(); els.date.value = "2026-11-05"; els.positivePoints.value = " Defiende "; els.heightPlayer.value = "171"; }); await rate("dribble", 0, "5"); await rate("tir", 0, "3");
  const n = await save(); const p = n[0][2];
  same([n.length, n[0][0], n[0][1], p.player_id, p.organization_id, p.date, p.positive_points, p.negative_points, p.height_player, p.ratings.technique.dribble[0], p.ratings.technique.dribble[1], p.ratings.technique.tir[0]], [1, "insert", "player_assessments", "p1", "o1", "2026-11-05", "Defiende", null, "171", 5, null, 3], "doble clic en Guardar crea UNA evaluación con sus notas");
  answer = false; await page.evaluate(() => { openNew(); els.date.value = "2026-09-20"; }); same(await save(), [], "misma fecha que otra: avisa, y si dices que no, no guarda"); answer = true;
  // Editar
  await page.evaluate(() => openExisting("a1")); await rate("dribble", 1, "5"); const u = await save();
  same([u.length, u[0][0], u[0][2].ratings.technique.dribble.slice(0, 2), u[0][2].positive_points, u[0][2].language, u[0][2].height_player, u[0][3]], [1, "update", [4, 5], "Rápida", "fr", "170", { id: "a1" }], "editar: solo esa, y conserva lo demás");
  const del = async () => { await page.evaluate(async () => { await openExisting("a1"); await deleteAssessment(); }); return writes(page); };
  answer = false; same(await del(), [], "borrar: si dices que no, nada"); answer = true; same(await del(), [["delete", "player_assessments", null, { id: "a1" }]], "borrar: solo esa");
  // Mediciones
  const track = async (v) => { await page.evaluate((v) => { openTrackingForm(); const s = (k, x) => (document.getElementById("tracking-" + k).value = x); s("criterion", "Tiros"); s("unit", "/15"); s("date", "2026-11-01"); s("result", v); document.getElementById("save-tracking-btn").click(); }, v); await page.waitForTimeout(150); return writes(page); };
  same(await track(""), [], "medición sin resultado: no guarda");
  same(await track("0"), [["insert", "player_tracking_entries", { organization_id: "o1", player_id: "p1", criterion: "Tiros", unit: "/15", date: "2026-11-01", result: 0, evaluation: null }]], "un resultado 0 también se guarda");
  answer = false; await page.evaluate(() => deleteTrackingEntry("k1")); same(await writes(page), [], "borrar medición: si dices que no, nada"); answer = true; await page.evaluate(() => deleteTrackingEntry("k1")); same(await writes(page), [["delete", "player_tracking_entries", null, { id: "k1" }]], "borrar medición: solo esa");
  await commonChecks(h); await finish(h);
})();
