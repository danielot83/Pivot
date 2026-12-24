// Cambiar de club (para quien está en varios): se ve solo lo del club elegido, y al recargar se recuerda. Uso: node …/org-switcher.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { same, commonChecks, finish } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
(async () => {
  const h = await open("index", process.argv[2] || "en", { keepInit: true }), p = h.page; await p.unroute("**/login.html*"); await p.addInitScript(club, "admin");
  await p.addInitScript(() => {
    const me = __DB.memberships.find((m) => m.user_id === "u1");
    __DB.memberships.push({ ...me, id: "me2", organization_id: "o2", organizations: { ...me.organizations, id: "o2", name: "Segundo Club" } });
    __DB.players.push({ ...__DB.players[0], id: "z1", organization_id: "o2", first_name: "Zoe", last_name: "Otra", team: "Zorros" }); __DB.teams.push({ ...__DB.teams[0], id: "tz", organization_id: "o2", team: "Zorros" });
  });
  const url = p.url().replace(/[^/]*$/, "") + pagePath("roster"); await p.goto(url); await p.waitForTimeout(900);
  const now = () => p.evaluate(() => [currentOrgId, [...document.getElementById("org-switcher").options].slice(0, 2).map((o) => o.value), document.getElementById("org-switcher").value, currentTeam]);
  same(await now(), ["o1", ["o1", "o2"], "o1", (await now())[3]], "empieza en el primer club y enseña los dos");
  await p.evaluate(() => { const s = document.getElementById("org-switcher"); s.value = "o2"; s.dispatchEvent(new Event("change")); }); await p.waitForTimeout(1200);
  same(await now(), ["o2", ["o1", "o2"], "o2", "Zorros"], "al elegir el otro, la página pasa a ese club y a su equipo");
  same(await p.evaluate(() => currentRosterPlayers.map((x) => x.id)).catch((e) => e.message.slice(0, 80)), ["z1"], "y solo salen sus jugadores");
  await p.goto(url); await p.waitForTimeout(900); same((await now())[0], "o2", "al volver a entrar se recuerda");
  await commonChecks(h); await finish(h);
})();
