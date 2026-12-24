// Lo común de los equipos (shared/navigation/team-page.js, page-common.js, sidebar.js) y los fallos que tapaban las copias. Uso: node …/team-page.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, commonChecks, finish } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en";
(async () => {
  const h = await open("index", lang, { keepInit: true }), p = h.page; let yes = true; p.on("dialog", (d) => (yes ? d.accept() : d.dismiss()));
  await p.unroute("**/login.html*"); await p.addInitScript(club, "admin"); const base = p.url().replace(/[^/]*$/, "");
  // Una consulta a una tabla puede fallar: window.__FAIL = { tabla: "delete" | "select" }
  await p.addInitScript(() => { let real; Object.defineProperty(window, "supabase", { configurable: true, get: () => real, set: (v) => { const make = v.createClient; v.createClient = (...a) => { const c = make(...a), from = c.from; c.from = function (t) { const q = from.call(c, t), del = q.delete, then = q.then; let mode = "select"; q.delete = (...x) => { mode = "delete"; return del.apply(q, x); }; q.then = (res, rej) => (window.__FAIL && window.__FAIL[t] === mode ? res({ data: null, error: { message: "fallo de prueba" } }) : then.call(q, res, rej)); return q; }; return c; }; real = v; } }); });
  const go = async (n) => { await p.goto(base + pagePath(n)); await p.waitForTimeout(700); }, msg = () => p.evaluate(() => { const m = document.getElementById("msg"); return [m.className.includes("error"), m.textContent]; });
  // Borrar un equipo, desde las 6 páginas
  for (const n of ["attendance", "roster", "match", "training", "assessment", "play_design"]) {
    await go(n); const T = n === "attendance" ? "filterTeam" : "currentTeam"; const team = await p.evaluate(T);
    yes = false; await p.evaluate(() => { __WRITES = []; document.getElementById("tsc-delete-btn").click(); }); await p.waitForTimeout(250); same(await p.evaluate(() => __WRITES.length), 0, n + ": si dices que no, no borra nada"); yes = true;
    await p.evaluate(() => { __FAIL = { teams: "delete" }; document.getElementById("tsc-delete-btn").click(); }); await p.waitForTimeout(400);
    const bad = await msg(); ok(bad[0] && bad[1].includes("fallo de prueba") && (await p.evaluate(T)) === team, n + ": si falla el último paso, lo dice y no pone «eliminado»: " + bad[1]);
    await p.evaluate(() => { __FAIL = null; __WRITES = []; document.getElementById("tsc-delete-btn").click(); }); await p.waitForTimeout(400);
    const w = await p.evaluate(() => __WRITES.filter((w) => w[0] === "delete").map((w) => { const f = Object.fromEntries(w[3].eq); return [w[1], f.organization_id, f.team]; })); same([w, (await msg())[0]], [[["players", "o1", team], ["teams", "o1", team]], false], n + ": borra las jugadoras y el equipo, solo de este club");
  }
  // Estadísticas: si falta una parte, avisa
  for (const [t, what] of [["attendance", "la asistencia"], ["match_player_stats", "las estadísticas"]]) { await p.addInitScript((t) => { window.__FAIL = { [t]: "select" }; }, t); await go("stats"); await p.evaluate(async () => { const t = __DB.teams[0]; currentTeamCategory = t.team_category; currentTeamGender = t.team_gender; await selectSeasonTeam(t.season, t.team); }); await p.waitForTimeout(300); const m = await msg(); ok(m[0] && m[1].includes("fallo de prueba"), `estadísticas: avisa si no se carga ${what}: ${m[1]}`); if (lang !== "en") ok(!m[1].includes("Couldn't"), "el aviso está traducido"); }
  await p.addInitScript(() => { window.__FAIL = null; });
  // El menú lateral: el mismo en todas, con su página marcada, el papel de la persona y su nombre
  let first; for (const n of ["compare", "dashboard", "roster", "library", "settings", "help", "privacy", "play_library"]) {
    await go(n); const r = await p.evaluate(() => ({ links: [...document.querySelectorAll("#sidebar a")].map((a) => new URL(a.href).pathname + a.textContent.trim()), on: [...document.querySelectorAll("#sidebar .active")].map((a) => a.href.split("/").pop()), role: document.getElementById("sidebar-user-role").textContent }));
    first = first || r.links; same(r.links, first, n + ": mismos enlaces en el menú"); same(r.on, ["compare", "privacy"].includes(n) ? [] : [n + ".html"], n + ": marca su página"); if (n === "compare") ok(r.role.length > 2, "comparar: el menú dice el papel de la persona: " + r.role);
  }
  await go("roster"); await commonChecks(h); await finish(h);
})();
