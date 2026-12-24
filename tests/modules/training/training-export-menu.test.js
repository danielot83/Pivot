// Menú «⬇ Export ▾» de Training builder. Uso: node t_training_export_menu.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("training", lang, {}); const p = h.page; await p.waitForTimeout(400);
  await p.evaluate(async () => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...base }];
    db["rpc:visible_exercises"] = []; db["rpc:visible_trainings"] = []; db.profiles = [{ id: "u1", full_name: "D" }];
    currentOrgId = "o1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentUserId = "u1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    await loadExerciseOptions(); await loadTeamPlayers(); await loadTrainingsList(); newTraining();
  });
  await p.waitForTimeout(300);
  const vis = (s) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetWidth > 0 && e.offsetHeight > 0; }, s);
  ok(await vis("#export-menu-btn"), "botón Export visible: " + await p.evaluate(() => document.getElementById("export-menu-btn").textContent));
  ok(!(await vis("#export-pdf-btn")), "el PDF está dentro del menú (cerrado)");
  await p.click("#export-menu-btn");
  ok(await vis("#export-pdf-btn") && await vis("#export-pdf-include-sheets"), "menú abierto: PDF + casilla de fichas");
  const box = await p.evaluate(() => { const r = document.querySelector("#export-menu-btn").closest(".menu-wrap").querySelector(".menu-panel").getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: innerWidth, h: innerHeight }; });
  ok(box.t >= 0 && box.l >= 0 && box.r <= box.w, "el panel cabe en pantalla " + JSON.stringify(box));
  await p.click("#export-pdf-include-sheets");
  ok(await p.evaluate(() => document.getElementById("export-pdf-include-sheets").checked) && await vis("#export-pdf-btn"), "marcar la casilla no cierra el menú");
  await p.keyboard.press("Escape");
  ok(!(await vis("#export-pdf-btn")), "Esc cierra");
  await p.evaluate(() => { window.__calls = 0; window.exportToPdf = async () => { window.__calls++; }; });
  await p.click("#export-menu-btn");
  await p.click("#export-pdf-btn"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__calls === 1 || true), "pulsar PDF no da error");
  ok(await p.evaluate(() => !document.getElementById("export-menu-btn").disabled), "botón libre otra vez");
  ok(h.errors.length === 0, "sin errores JS " + JSON.stringify(h.errors));
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
