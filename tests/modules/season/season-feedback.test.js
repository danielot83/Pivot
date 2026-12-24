// Tarjeta «Session feedback» de Plan de temporada. Uso: node t_season_feedback.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
async function setup(h, { fbTables = true } = {}) {
  const p = h.page;
  await p.evaluate(async (fbTables) => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    const past = (d) => d; // fechas fijas en el pasado
    db.trainings = [
      { id: "t1", date: "2026-10-05", title: "Session one", main_objective: "Passing", rating: 4, planned_minutes: 90, next_training_notes: "• Work on: Passing · repeat it\nMore pace", ...base },
      { id: "t2", date: "2026-10-12", title: "Session two", main_objective: "", rating: 2, planned_minutes: 90, next_training_notes: "", ...base },
      { id: "t3", date: "2026-11-02", title: "Session <b>three</b>", main_objective: "", rating: null, planned_minutes: null, next_training_notes: "", ...base },
    ];
    db.matches = []; db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...base }];
    db.training_exercises = [
      { training_id: "t1", exercise_id: "x1", duration_minutes: 20 }, { training_id: "t2", exercise_id: "x1", duration_minutes: 20 },
      { training_id: "t2", exercise_id: "x2", duration_minutes: 30 }, { training_id: "t3", exercise_id: "x2", duration_minutes: 30 },
    ];
    db.exercises = [{ id: "x1", name: "3-man weave", categories: ["Passing"] }, { id: "x2", name: "Layups <i>x</i>", categories: ["Shooting"] }];
    db.attendance = []; db.match_player_stats = []; db.player_assessments = []; db.season_objectives = [];
    if (fbTables) {
      db.training_feedback = [
        { training_id: "t1", answers: { v: 1, times: "yes", goal: "yes", understood: "yes", improvement: "early", intensity: "right", energy: 5, minutes: 95, incidents: ["material", "late_start"] } },
        { training_id: "t2", answers: { v: 1, times: "no", goal: "partly", understood: "partly", improvement: "little", intensity: "high", energy: 3, minutes: 80, incidents: ["material"] } },
      ];
      db.training_exercise_feedback = [
        { training_id: "t1", exercise_id: "x1", position: 0, verdict: "worked", reasons: [], note: "" },
        { training_id: "t2", exercise_id: "x1", position: 0, verdict: "adjust", reasons: ["too_hard", "queues"], note: "Add a second ball <img src=x onerror=\"window.__xss=1\">" },
        { training_id: "t2", exercise_id: "x2", position: 1, verdict: "drop", reasons: ["too_hard"], note: "" },
      ];
    } else { delete db.training_feedback; delete db.training_exercise_feedback; }
    currentOrgId = "o1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    document.getElementById("season-content").style.display = "block";
    includePlanned = true;
    if (!fbTables) { const orig = supabaseClient.from.bind(supabaseClient); supabaseClient.from = (t) => { if (/^training(_exercise)?_feedback$/.test(t)) { const b = { select() { return b; }, limit() { return b; }, then(res) { return res({ data: null, error: { message: "relation does not exist" } }); } }; return b; } return orig(t); }; }
    await loadSeasonData(); renderAll();
  }, fbTables);
  await p.waitForTimeout(300);
}
const txt = (p, sel) => p.evaluate((s) => (document.querySelector(s) || {}).innerText || "", sel);
(async () => {
  let h = await open("season", lang, {}); let p = h.page; await p.waitForTimeout(400);
  await setup(h);
  ok(await p.evaluate(() => !!document.getElementById("fb-card") && document.getElementById("fb-card").offsetHeight > 0), "tarjeta visible");
  const t = await txt(p, "#fb-card");
  ok(await p.evaluate(() => document.querySelectorAll("#fb-area .stat-tile").length >= 6), "tiles de resumen");
  ok(/2\s*\/\s*3/.test(t), "2 de 3 sesiones con respuestas: " + t.slice(0, 160).replace(/\n/g, " | "));
  ok(await p.evaluate(() => document.querySelectorAll("#fb-area .fbk-q").length >= 5), "preguntas rápidas");
  ok(/3 ★/.test(t), "valoración media 3 ★ (4 y 2)");
  ok(/4 \/ 5/.test(t), "energía media 4 / 5 (5 y 3)");
  // por ejercicio: el que pide ajuste va primero
  const rows = await p.evaluate(() => [...document.querySelectorAll("#fb-area .fbk-table")[0].querySelectorAll("tbody tr")].filter((r) => !r.classList.contains("fbk-notes")).map((r) => r.children[0].textContent));
  ok(rows.length === 2, "2 ejercicios valorados: " + rows.join("|"));
  ok(/Layups/.test(rows[0]), "primero el peor valorado (descartar): " + rows[0]);
  ok(await p.evaluate(() => !!document.querySelector("#fb-area .fbk-seg.r")), "barra con tramos");
  // notas desplegables + XSS
  await p.evaluate(() => document.querySelector("#fb-area .fbk-ex-toggle").click()); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !!document.querySelector("#fb-area .fbk-notes li") && document.querySelector("#fb-area .fbk-notes li").textContent.includes("second ball")), "se despliegan las notas");
  ok(await p.evaluate(() => !window.__xss && !document.querySelector("#fb-area img")), "notas sin inyección HTML");
  ok(await p.evaluate(() => ![...document.querySelectorAll("#fb-area i")].length && !/three/.test(document.querySelector("#fb-area").innerHTML.replace(/&lt;[^]*?&gt;/g, ""))), "nombres escapados");
  // filtro
  await p.evaluate(() => document.querySelector("#fbk-filter .pill-choice:last-child").click()); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.querySelectorAll("#fb-area .fbk-table")[0].querySelectorAll("tbody tr:not(.fbk-notes)").length) === 2, "filtro «por ajustar» (ambos requieren ajuste)");
  // ideas
  ok(await p.evaluate(() => /More pace/.test(document.querySelector("#fb-area").innerText)), "ideas de la sesión 1 aparecen");
  // incidencias
  ok(await p.evaluate(() => /× 2/.test(document.querySelector("#fb-area").innerText)), "incidencia «material» ×2");
  // mes: noviembre → solo t3 → sin respuestas
  await p.evaluate(() => { period = "2026-11"; renderAll(); }); await p.waitForTimeout(150);
  ok(await p.evaluate(() => /0\s*\/\s*1/.test(document.getElementById("fb-area").innerText) || /^\s*$/.test(document.getElementById("fb-area").innerText) || document.getElementById("fb-hint").innerText.length > 0), "filtro de mes funciona: " + (await txt(p, "#fb-hint")).slice(0, 80));
  await p.evaluate(() => { period = "2026-10"; renderAll(); }); await p.waitForTimeout(150);
  ok(/2\s*\/\s*2/.test(await txt(p, "#fb-area")), "octubre: 2 de 2");
  // sin step97
  await h.close(); h = await open("season", lang, {}); p = h.page; await p.waitForTimeout(400);
  await setup(h, { fbTables: false });
  const t2 = await txt(p, "#fb-card");
  ok(/step97/.test(t2) && await p.evaluate(() => !document.querySelector("#fb-area .stat-tile")), "sin step97: aviso y sin números");
  ok(await p.evaluate(() => !!document.getElementById("themes-card") && document.getElementById("themes-card").offsetHeight > 0), "el resto de la página sigue");
  // móvil
  await h.close(); h = await open("season", lang, { viewport: { width: 390, height: 800 } }); p = h.page; await p.waitForTimeout(400);
  await setup(h);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "móvil sin desbordamiento horizontal: " + await p.evaluate(() => document.documentElement.scrollWidth));
  ok(h.errors.length === 0, "sin errores JS " + JSON.stringify(h.errors));
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK");
  process.exit(fails ? 1 : 0);
})();
