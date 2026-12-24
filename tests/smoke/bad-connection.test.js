// What happens when the connection fails. Two rules:
//  - no page breaks, and it tells the user;
//  - something that could not be read completely is never saved over the real data.
// Use: node tests/smoke/bad-connection.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, finish } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en", PAGES = ["dashboard", "roster", "attendance", "assessment", "season", "training", "exercises", "library", "match", "stats", "compare", "play_design", "play_library", "settings"];
(async () => {
  const h = await open("index", lang, { keepInit: true }), p = h.page, base = p.url().replace(/[^/]*$/, "");
  await p.unroute("**/login.html*"); await p.addInitScript(club, "admin");
  await p.addInitScript(() => { const t = __DB.teams[0]; localStorage.setItem("pivot-roster-last-o1", JSON.stringify({ season: t.season, team: t.team, category: t.team_category, gender: t.team_gender })); window.__DOWN = localStorage.getItem("test-fail") || ""; });
  const go = async (n, fail) => { await p.evaluate((f) => localStorage.setItem("test-fail", f || ""), fail); await p.goto(base + pagePath(n)); await p.waitForTimeout(900); };
  const err = () => p.evaluate(() => { const m = document.getElementById("msg"); return !!m && m.className.includes("error") && m.getClientRects().length > 0; });
  const fail = (f) => p.evaluate((x) => { window.__DOWN = x; window.__WRITES = []; const m = document.getElementById("msg"); if (m) { m.className = ""; } }, f);
  // 1. Everything except who you are and your club fails
  for (const n of PAGES) {
    const before = h.errors.length; await go(n, "^select (?!memberships|profiles|organizations)");
    same(h.errors.slice(before), [], n + ": no se rompe sin conexión"); if (n !== "dashboard" && n !== "settings") ok(await err(), n + ": avisa de que no ha podido cargar");
  }
  // 2. A match or a session that cannot be read completely does not open
  await go("match"); const m = await p.evaluate(() => __DB.matches[0].id);
  for (const t of ["match_player_stats", "match_opponent_stats", "attendance"]) {
    await fail("^select " + t); const r = await p.evaluate(async (id) => { currentMatchId = null; await openMatch(id); return currentMatchId; }, m); same([r, await err()], [null, true], "partido: si falla " + t + ", no se abre y avisa");
  }
  await go("training"); const t = await p.evaluate(() => __DB.trainings[0].id);
  for (const q of ["training_exercises", "attendance"]) {
    await fail("^select " + q + "$"); const r = await p.evaluate(async (id) => { currentTrainingId = null; await openTraining(id); return currentTrainingId; }, t); same([r, await err()], [null, true], "sesión: si falla " + q + ", no se abre y avisa");
  }
  // 3. A notebook whose contents cannot be read is not listed as empty
  await go("library", "^select notebook_exercises"); same(await p.evaluate(() => allNotebooks.length), 0, "biblioteca: no enseña cuadernos vacíos por error"); ok(await err(), "biblioteca: avisa");
  // 4. "Leave the club" never becomes "delete the club" because of a failed query
  await go("settings", ""); await fail("^select memberships"); await p.evaluate(() => loadDeleteAccountSection()); same(await p.evaluate(() => document.querySelectorAll('#delete-account-memberships [data-sole="true"]').length), 0, "ajustes: no ofrece borrar el club si no sabe si hay más administradores");
  await finish(h);
})();
