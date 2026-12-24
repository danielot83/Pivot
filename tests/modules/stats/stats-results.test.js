// Estadísticas: los números de la pantalla contra las cuentas hechas a mano con el club de mentira (tests/helpers/full-club.js). Uso: node …/stats-results.test.js [en|fr|es]
// Partidos: m1 70–60 (Ana 8, Luz 4) y m2 50–61 (Ana 12, Eva 8). Cada una: 20 min, 3 rebotes, 1 de uno, 2 de dos y 1 triple por partido.
const { open } = require("../../helpers/harness"), { ok, same, commonChecks, finish } = require("../../helpers/checks"), { pagePath } = require("../../helpers/paths"), club = require("../../helpers/full-club");
(async () => {
  const h = await open("index", process.argv[2] || "en", { keepInit: true }), p = h.page; await p.unroute("**/login.html*"); await p.addInitScript(club, "admin");
  await p.goto(p.url().replace(/[^/]*$/, "") + pagePath("stats")); await p.waitForTimeout(700);
  await p.evaluate(async () => { const t = __DB.teams[0]; currentTeamCategory = t.team_category; currentTeamGender = t.team_gender; await selectSeasonTeam(t.season, t.team); }); await p.waitForTimeout(400);
  const rows = (id) => p.evaluate((id) => [...document.querySelectorAll(`#${id} tbody tr`)].map((r) => [...r.cells].map((c) => c.textContent.trim())), id), nums = (id) => p.evaluate((id) => (document.getElementById(id).innerText.match(/[+-]?\d+(\.\d+)?/g) || []), id);
  const rec = await nums("team-record-area"); same([rec.slice(0, 2), ["60.0", "60.5", "-0.5"].every((v) => rec.includes(v)), rec.includes("16.0") && rec.includes("40.0")], [["1", "1"], true, true], "equipo: 1 ganado, 1 perdido; 60,0 a favor, 60,5 en contra; 16 puntos y 40 minutos anotados por partido");
  same((await rows("player-table")).map((r) => [r[0], r[2], r[3], r[4], r[5]]), [["7", "2", "2", "10.0", "3.0"], ["11", "1", "1", "8.0", "3.0"], ["9", "1", "1", "4.0", "3.0"]], "jugadoras: partidos, titular, puntos y rebotes por partido, de más a menos puntos");
  same((await rows("att-table")).map((r) => r.slice(1).map((c) => (c.match(/\d+\/\d+$/) || [])[0])), [["2/2", "1/1", "3/3"], ["0/2", "0/1", "0/3"], ["0/2", "0/1", "0/3"]], "asistencia: llegar tarde cuenta; los días sin lista, no");
  await p.evaluate(() => { pmmPlayerId = "p1"; }); const pm = await rows("pmm-area"); ok(/^811%$/.test(pm[0][3]) && /^1224%$/.test(pm[1][3]) && pm[2].includes("2017%") && pm[3].includes("1018%"), "partido a partido: 8 de 70 (11%), 12 de 50 (24%), y el total sobre los 120 puntos: " + pm.map((r) => r.slice(0, 4)));
  same((await rows("an-points-area")).map((r) => r.slice(1, 5)), [["16", "2 (13%)", "8 (50%)", "6 (38%)"], ["8", "1 (13%)", "4 (50%)", "3 (38%)"], ["8", "1 (13%)", "4 (50%)", "3 (38%)"]], "de dónde salen los puntos");
  same((await rows("an-rate-area")).map((r) => r.slice(1, 3)), [["40", "5.0"], ["20", "4.0"], ["20", "2.0"]], "puntos por cada 10 minutos");
  same((await rows("opponent-table")).map((r) => r.slice(1, 8)), [["1", "1", "0", "0", "70.0", "60.0", "+10.0"], ["1", "0", "1", "0", "50.0", "61.0", "-11.0"]], "rivales");
  await commonChecks(h); await finish(h);
})();
