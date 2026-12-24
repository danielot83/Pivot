// «Editar equipo» (shared/navigation/edit-team.js): el cambio llega a TODAS las tablas, no mezcla equipos y no deja nada atrás. Uso: node …/edit-team.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same } = require("../helpers/checks");
const lang = process.argv[2] || "en";
const PAGES = [["roster", "current"], ["attendance", "filter"], ["training", "current"], ["assessment", "current"], ["play_design", "current"], ["match", "current"]];
// Base simulada que SÍ aplica los cambios. locked: tablas donde no hay permiso (0 filas, sin error). failOnce: tabla que da error una vez.
const base = ({ rows, locked = [], failOnce = null, missing = null }) => {
  window.__R = rows;
  const client = { storage: { from: () => ({ upload: async (p) => { (window.__UP = window.__UP || []).push(p); return {}; } }) }, from: (table) => {
    let patch = null, sel = false; const w = []; const b = {
      select() { sel = true; return b; }, update(p) { patch = p; return b; }, eq(c, v) { w.push((r) => r[c] === v); return b; }, is(c, v) { w.push((r) => (r[c] ?? null) === v); return b; }, in(c, v) { w.push((r) => v.includes(r[c])); return b; },
      then(res) {
        if (table === missing) return res({ data: null, error: { code: "PGRST205", message: "no table" } });
        if (patch && table === failOnce) { failOnce = null; return res({ data: null, error: { message: "sin conexión" } }); }
        let hit = (rows[table] || []).filter((r) => w.every((f) => f(r))); if (patch) { if (locked.includes(table)) hit = []; hit.forEach((r) => Object.assign(r, patch)); }
        res({ data: JSON.parse(JSON.stringify(hit)), error: null });
      } }; return b; } };
  window.__C = client; window.__SAVED = [];
};
const DATA = ["players", "teams", "matches", "trainings", "events", "season_objectives", "plays"];
const seed = () => {
  const T = { organization_id: "o1", season: "2026", team: "Senior", team_category: null, team_gender: "Female" }, rows = {};
  DATA.forEach((t) => { rows[t] = [{ id: t + "-mio", ...T }, { id: t + "-antes", ...T, season: "2025" }, { id: t + "-chicos", ...T, team_gender: "Male" }, { id: t + "-otro", ...T, team: "Junior" }, { id: t + "-ajeno", ...T, organization_id: "o2" }]; });
  const M = (id, more) => ({ id, organization_id: "o1", team_season: "2026", team_name: "Senior", team_category: null, team_gender: "Female", ...more });
  rows.memberships = [M("m-mio"), M("m-amplio", { team_gender: null }), M("m-otro", { team_name: "Junior" }), M("m-club", { team_season: null, team_name: null, team_gender: null }), M("m-ajeno", { organization_id: "o2" })];
  return rows;
};
(async () => {
  const h = await open("roster", lang); const { page } = h; await page.waitForTimeout(200);
  const start = async (opts = {}, team) => { await page.evaluate(`(${base})(${JSON.stringify({ rows: seed(), ...opts })})`); await page.evaluate((team) => { document.querySelector("#edit-team-cancel")?.click(); pivotOpenEditTeamDialog({ client: __C, orgId: "o1", team: team || { season: "2026", team: "Senior", category: "", gender: "Female" }, onSaved: async (t) => { __SAVED.push(t); } }); }, team); };
  const save = async (v) => { await page.evaluate((v) => { for (const k in v) document.getElementById("edit-team-" + k).value = v[k]; const b = document.getElementById("edit-team-save"); b.click(); b.click(); }, v); await page.waitForTimeout(200); };
  const state = () => page.evaluate(() => { const o = {}; for (const t in __R) o[t] = __R[t].map((r) => [r.id.split("-").pop(), r.team ?? r.team_name ?? null, r.team_category, r.team_gender].join("|")); return o; });
  const error = () => page.evaluate(() => { const e = document.getElementById("edit-team-error"); return e && e.style.display !== "none" ? e.textContent : null; });
  const untouched = JSON.stringify(await (async () => { await start(); return state(); })());
  const saved = () => page.evaluate(() => __SAVED.length);
  // Renombrar
  await save({ name: " Primera " }); let s = await state();
  for (const t of DATA) same(s[t], ["mio|Primera||Female", "antes|Primera||Female", "chicos|Primera||Male", "otro|Junior||Female", "ajeno|Senior||Female"], "renombrar: " + t);
  same(s.memberships, ["mio|Primera||Female", "amplio|Primera||", "otro|Junior||Female", "club|||", "ajeno|Senior||Female"], "renombrar: los entrenadores asignados conservan su acceso");
  same([await saved(), await page.evaluate(() => [!!document.getElementById("edit-team-name"), JSON.parse(localStorage.getItem("pivot-roster-last-o1"))])], [1, [false, { season: "2026", team: "Primera", category: "", gender: "Female" }]], "se cierra, avisa una sola vez y recuerda el equipo");
  // Categoría y género
  await start(); await save({ category: "U16", gender: "Mixed" }); s = await state();
  for (const t of DATA.filter((x) => x !== "plays")) same(s[t], ["mio|Senior|U16|Mixed", "antes|Senior||Female", "chicos|Senior||Male", "otro|Junior||Female", "ajeno|Senior||Female"], "categoría y género: " + t + ", solo esta temporada");
  same(s.memberships, ["mio|Senior|U16|Mixed", "amplio|Senior||", "otro|Junior||Female", "club|||", "ajeno|Senior||Female"], "categoría: también el entrenador asignado a ella; quien abarca todo el equipo sigue igual");
  await start(); await save({ name: "Primera", category: "U16" }); s = await state(); same(s.matches.slice(0, 3), ["mio|Primera|U16|Female", "antes|Primera||Female", "chicos|Primera||Male"], "nombre y categoría a la vez");
  // No mezclar
  await start(); await save({ name: "Junior" }); ok((await error()) && JSON.stringify(await state()) === untouched && !(await saved()), "renombrar como otro equipo que ya existe: se niega y no toca nada → " + (await error()));
  await start(); await save({ gender: "Male" }); ok((await error()) && JSON.stringify(await state()) === untouched, "cambiar al género de otro equipo que ya existe: se niega y no toca nada");
  // Sin permiso
  for (const t of ["memberships", "season_objectives"]) { await start({ locked: [t] }); await save({ name: "Primera" }); const st = await state(); ok((await error()) && st.players[0] === "mio|Senior||Female" && st.teams[0] === "mio|Senior||Female", `sin permiso en ${t}: avisa y el equipo no cambia`); }
  ok(lang === "en" || !/Only a club/.test(await error()), "el aviso sale traducido: " + (await error()));
  // Corte a medias y reintento
  for (const t of ["matches", "teams"]) { await start({ failOnce: t }); await save({ name: "Primera", category: "U16" }); ok((await error()) === "sin conexión" && !(await saved()), `fallo en ${t}: lo dice y no se cierra`); await save({}); s = await state(); ok(DATA.every((x) => s[x][1] === "antes|Primera||Female" && s[x][0] === (x === "plays" ? "mio|Primera||Female" : "mio|Primera|U16|Female")) && (await saved()) === 1, "al volver a guardar, se completa"); }
  await start({ missing: "season_objectives" }); await save({ name: "Primera" }); ok((await saved()) === 1, "si aún no existe la tabla de objetivos, funciona igual");
  // Valores fuera de la lista
  await start({}, { season: "2026", team: "Senior", category: "Veteranas", gender: "" }); await save({}); same([await saved(), JSON.stringify(await state()) === untouched, await page.evaluate(() => __SAVED[0])], [1, true, { season: "2026", team: "Senior", category: "Veteranas", gender: "" }], "guardar sin cambiar nada no cambia nada (ni género vacío ni categoría rara)");
  await start(); await save({ name: "  " }); ok(await error(), "sin nombre no guarda"); ok(!h.errors.length, "sin errores " + h.errors); await h.close();
  // En cada módulo
  const run = async ([name, pre]) => {
    const x = await open(name, lang), p = x.page; await p.waitForTimeout(300);
    const r = await p.evaluate(`(async () => {
      const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }; __DB.teams = [{ id: "t", ...T }]; __DB.season_objectives = [{ id: "o", ...T }]; __DB.memberships = [{ id: "m", organization_id: "o1", team_season: "2026-2027", team_name: "Senior", role: "coach", status: "active" }]; __DB.profiles = [];
      currentOrgId="o1"; ${pre}Season="2026-2027"; ${pre}Team="Senior"; ${pre}TeamCategory=""; ${pre}TeamGender="Female";
      try { currentUserId="u1"; } catch (e) {} try { myOrgIds=new Set(["o1"]); } catch (e) {} window.__WRITES = [];
      openEditTeamDialog(); document.getElementById("edit-team-name").value = "Primera"; document.getElementById("edit-team-category").value = "U16"; document.getElementById("edit-team-save").click();
      await new Promise((r) => setTimeout(r, 500)); const e = document.getElementById("edit-team-error");
      return [[${pre}Season, ${pre}Team, ${pre}TeamCategory, ${pre}TeamGender], [...new Set(__WRITES.filter((w) => w[0] === "update" && w[2].team === "Primera").map((w) => w[1]))].sort().join(" "), __WRITES.some((w) => w[1] === "memberships" && w[2].team_name === "Primera"), e ? e.textContent : null, document.getElementById("msg").className];
    })()`);
    same([r, x.errors], [[["2026-2027", "Primera", "U16", "Female"], "events matches players plays season_objectives teams trainings", true, null, "msg success"], []], "desde " + name + ": cambia todo y la página queda en el equipo nuevo"); await x.close();
  };
  const q = PAGES.slice(); await Promise.all([0, 1].map(async () => { while (q.length) await run(q.shift()); }));
  process.exit(ok.failed() ? 1 : 0);
})();
