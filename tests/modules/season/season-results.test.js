// Plan de temporada: cifras calculadas a mano y objetivos. Uso: node …/season-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("season", process.argv[2] || "en"); const { page } = h; page.on("dialog", (d) => d.accept(d.defaultValue()));
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.trainings = [["t1", "2026-10-05"], ["t2", "2026-10-12"], ["t3", "2026-11-02"], ["t4", "2099-01-10"]].map(([id, date]) => ({ id, date, title: id, main_objective: id === "t1" ? "Passing; Shooting" : "", ...T }));
    const X = (training_id, exercise_id, duration_minutes, more) => ({ training_id, exercise_id, duration_minutes, ...more });
    db.training_exercises = [X("t1", "x1", 30), X("t1", "x2", 20), X("t1", null, 10, { is_pause: true }), X("t2", null, 30, { is_match: true }), X("t2", null, 10, { is_freetext: true }), X("t3", "x1", 10), X("t4", "x1", 100)];
    db.exercises = [{ id: "x1", name: "A", categories: ["Passing"] }, { id: "x2", name: "B", categories: ["Passing", "Shooting"] }];
    db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...T }, { id: "p2", first_name: "Luz", last_name: "M", active: true, ...T }, { id: "p3", first_name: "Baja", last_name: "Z", active: false, ...T }];
    const A = (training_id, player_id, status) => ({ training_id, player_id, status });
    db.attendance = [A("t1", "p1", "present"), A("t2", "p1", "late"), A("t3", "p1", "present"), A("t1", "p2", "absent"), A("t2", "p2", "excused"), A("t3", "p2", "absent")];
    db.matches = [{ id: "m1", date: "2026-10-10", team_score: 60, opponent_score: 50, ...T }, { id: "m2", date: "2026-11-10", team_score: 40, opponent_score: 55, ...T }, { id: "m3", date: "2099-01-01", ...T }];
    db.match_player_stats = [{ match_id: "m1", player_id: "p1", periods_played: 6 }, { match_id: "m2", player_id: "p1", periods_played: 4 }, { match_id: "m1", player_id: "p2", periods_played: 2 }];
    db.player_assessments = [{ player_id: "p1", date: ymd(new Date()) }];
    const O = (id, theme, target, month) => ({ id, scope: "team", kind: "theme_time_pct", theme, target, month: month || null, active: true, ...T });
    db.season_objectives = [O("ob1", "Passing", 40), O("ob2", "Shooting", 25), O("ob3", "Passing", 60, "2026-11"), { ...O("ajeno", "Passing", 99), team: "Junior" }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; currentSeason = T.season; currentTeam = T.team; currentTeamCategory = ""; currentTeamGender = T.team_gender;
    lastTreeRows = [T]; document.getElementById("season-content").style.display = "block"; await loadSeasonData(); renderAll(); window.__WRITES = [];
  });
  const M = (per) => page.evaluate((per) => { const m = computeMetrics(per); return { ses: m.sessions, plan: m.sessionsPlanned, min: m.totalMin, pausa: m.pauseMin, sin: m.noThemeMin, temas: Object.keys(m.byTheme).sort().map((k) => `${k} ${m.byTheme[k].full} ${m.byTheme[k].sessions.size}`), suma: m.sumFull, asis: m.attPct, poca: m.lowAtt.map((p) => p.id), jug: m.matchesPlayed, v: m.wins, d: m.losses, per: m.avgPeriods, eval: m.assessedPct }; }, per);
  same(await M(""), { ses: 3, plan: 1, min: 100, pausa: 10, sin: 10, temas: ["Match 30 1", "Passing 60 2", "Shooting 20 1"], suma: 130, asis: 50, poca: ["p2"], jug: 2, v: 1, d: 1, per: 3.5, eval: 50 }, "cifras de la temporada, sin contar lo futuro (la suma incluye la pausa, que tiene su propia fila)");
  same(await M("2026-10"), { ses: 2, plan: 0, min: 90, pausa: 10, sin: 10, temas: ["Match 30 1", "Passing 50 1", "Shooting 20 1"], suma: 120, asis: 50, poca: [], jug: 1, v: 1, d: 0, per: 4, eval: 50 }, "cifras de un solo mes");
  same(await page.evaluate(() => { includePlanned = true; const m = computeMetrics(""); includePlanned = false; return [m.sessions, m.totalMin]; }), [4, 200], "con «incluir previstas» suma las futuras");
  same(await page.evaluate(() => { const m = computeMetrics(""); return objectives.map((o) => { const e = evalObjective(o, m); return [o.id, e.status, Math.round(e.actual * 10) / 10]; }); }), [["ob1", "above", 46.2], ["ob2", "missing", 15.4]], "objetivos: real contra meta, sin los de otro equipo");
  same(await page.evaluate(() => effectiveObjectives(allObjectives, "2026-11").map((o) => [o.id, o.target])), [["ob3", 60], ["ob2", 25]], "un mes con objetivo propio sustituye al de temporada; el resto se hereda");
  // Guardar
  const add = async (v) => { await page.evaluate((v) => { openForm("team"); document.getElementById("of-theme").value = THEMES.find((t) => !["Passing", "Shooting"].includes(t)); document.getElementById("of-target").value = v; const b = document.getElementById("of-save"); b.click(); b.click(); }, v); await page.waitForTimeout(200); return writes(page); };
  same(await add("101"), [], "más del 100 % no se guarda");
  same(await add("15"), [["insert", "season_objectives", { scope: "team", organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female", kind: "theme_time_pct", theme: await page.evaluate(() => THEMES.find((t) => !["Passing", "Shooting"].includes(t))), target: 15, title: null }]], "doble clic en Guardar crea UN objetivo para este equipo");
  await page.evaluate(() => { openForm("team", "ob2"); document.getElementById("of-target").value = "30"; document.getElementById("of-save").click(); }); await page.waitForTimeout(200);
  same(await writes(page), [["update", "season_objectives", { theme: "Shooting", target: 30, title: null }, { id: "ob2" }]], "editar: solo ese objetivo");
  await page.evaluate(() => objAction("delete", "ob1")); same(await writes(page), [["delete", "season_objectives", null, { id: "ob1" }]], "quitar: solo ese objetivo");
  await commonChecks(h); await finish(h);
})();
