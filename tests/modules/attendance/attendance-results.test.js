// Asistencia: qué se guarda EXACTAMENTE al marcar, pasar lista, añadir una fecha o borrar un equipo. Uso: node …/attendance-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("attendance", process.argv[2] || "en"); const { page } = h;
  let answer = true; page.on("dialog", (d) => (answer ? d.accept() : d.dismiss()));
  await page.waitForTimeout(200);
  await page.evaluate(async () => {
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
    db.players = [{ id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...base }, { id: "p2", first_name: "Luc", last_name: "Martin", active: true, ...base }, { id: "p9", first_name: "Otro", last_name: "Equipo", active: true, ...base, team_gender: "Male" }];
    db.matches = [{ id: "m1", date: "2026-09-12", opponent: "Rivals", ...base }]; db.trainings = [{ id: "t1", date: "2026-09-10", title: "Tiro", ...base }]; db.events = [{ id: "e1", date: "2026-09-11", title: "Foto", ...base }];
    db.attendance = [{ id: "a1", player_id: "p1", match_id: "m1", status: "present" }];
    currentOrgId = "o1"; currentUserId = "u1"; filterSeason = "2026-2027"; filterTeam = "Senior"; filterTeamCategory = ""; filterTeamGender = "Female";
    await loadAttendanceGrid();
  });
  const cell = (e, p) => `.att-status-btn[data-event-id="${e}"][data-player-id="${p}"]`;
  const click = async (e, p) => { await page.evaluate((s) => document.querySelector(s).click(), cell(e, p)); await page.waitForTimeout(120); };
  const status = (e, p) => page.evaluate((s) => document.querySelector(s).dataset.status, cell(e, p));
  same(await page.evaluate(() => [[...document.querySelectorAll(".att-status-btn")].map((b) => b.dataset.eventId + b.dataset.playerId).join(" "), document.querySelectorAll("tbody tr").length]), ["t1p1 e1p1 m1p1 t1p2 e1p2 m1p2", 2], "fechas en orden y solo jugadoras de este equipo");
  await writes(page);
  await click("t1", "p1"); same(await writes(page), [["insert", "attendance", { organization_id: "o1", player_id: "p1", status: "present", created_by: "u1", training_id: "t1" }]], "primer clic: crea «presente» en ese entreno");
  await click("m1", "p1"); same(await writes(page), [["update", "attendance", { status: "absent" }, { id: "a1" }]], "clic en una ya marcada: cambia solo esa fila");
  for (const s of ["excused", "late", "coach", "ot"]) { await click("m1", "p1"); ok((await status("m1", "p1")) === s, "siguiente estado: " + s); }
  await writes(page); await click("m1", "p1"); same(await writes(page), [["delete", "attendance", null, { id: "a1" }]], "tras el último, se borra solo esa marca");
  // Pasar lista
  await page.click("#take-att-btn"); await page.selectOption("#ta-session", "e1"); await page.waitForTimeout(100);
  await page.click('.ta-row[data-player-id="p1"] .ta-btn[data-status="late"]'); await page.waitForTimeout(150);
  same(await writes(page), [["insert", "attendance", { organization_id: "o1", player_id: "p1", status: "late", created_by: "u1", event_id: "e1" }]], "pasar lista guarda en el evento elegido");
  await page.click("#ta-all-present"); await page.waitForTimeout(200);
  same((await writes(page)).map((w) => [w[0], w[2].player_id, w[2].status, w[2].event_id]), [["insert", "p2", "present", "e1"]], "«marcar el resto» no pisa a quien ya estaba marcado");
  await page.click("#ta-done"); ok((await status("e1", "p1")) === "late" && (await status("e1", "p2")) === "present", "al cerrar, la tabla enseña lo marcado");
  // Añadir fecha
  await page.click("#add-event-btn"); await page.click('.ev-type-btn[data-type="training"]'); await page.fill("#ev-date", "2026-11-02"); await page.fill("#ev-title", "Defensa"); await page.click("#ev-save"); await page.waitForTimeout(250);
  same(await writes(page), [["insert", "trainings", { organization_id: "o1", date: "2026-11-02", title: "Defensa", team: "Senior", season: "2026-2027", team_category: null, team_gender: "Female" }]], "añadir un entreno lo crea en este equipo y temporada");
  // Borrar equipo: solo ese equipo, temporada, categoría y género
  answer = false; await page.evaluate(() => deleteTeam("2026-2027", "Senior", "")); same(await writes(page), [], "borrar equipo: si dices que no, no toca nada");
  answer = true; await page.evaluate(() => deleteTeam("2026-2027", "Senior", "")); await page.waitForTimeout(200);
  const scope = { organization_id: "o1", season: "2026-2027", team: "Senior", team_gender: "Female", team_category: null };
  same((await writes(page)).filter((w) => w[0] === "delete").map((w) => [w[1], Object.fromEntries(Object.keys(scope).map((k) => [k, w[3][k]]))]), [["players", scope], ["teams", scope]], "borrar equipo: solo ese equipo, temporada, categoría y género");
  await commonChecks(h); await finish(h);
})();
