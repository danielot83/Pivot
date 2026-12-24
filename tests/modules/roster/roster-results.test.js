// Plantilla: qué se guarda y qué se borra EXACTAMENTE. Uso: node …/roster-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("roster", process.argv[2] || "en"); const { page } = h;
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(200);
  await page.evaluate(async () => {
    window.pivotEnsureDataNotice = async () => true;
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    const P = (id, first_name, last_name, jersey_number, more) => ({ id, first_name, last_name, jersey_number, birth_year: 2005, category: "", gender: "Girl", license_number: "L" + id, has_license: true, active: true, dues_paid: true, guest: false, ...T, ...more });
    db.players = [P("p1", "Ana", "Pérez", "7"), P("p2", "Luz", "Martin", "9"), P("p3", "Otro", "Equipo", "1", { team_gender: "Male" }), P("p4", "Invitada", "Suelta", "3", { guest: true }),
      P("o1", "ANA", "Gíl", "7", { season: "2025-2026" }), P("o2", "Eva", "Roca", "9", { season: "2025-2026" }), P("o3", "Mía", "Sol", "12", { season: "2025-2026" })];
    db.teams = [{ ...T }]; currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; currentSeason = T.season; currentTeam = T.team; currentTeamCategory = ""; currentTeamGender = T.team_gender;
    visibleColumns = ["last_name", "jersey_number", "has_license"]; await loadTree(); await loadPlayers(); window.__WRITES = [];
  });
  same(await page.evaluate(() => currentRosterPlayers.map((p) => p.id).sort()), ["p1", "p2"], "solo las jugadoras de este equipo, temporada y género");
  // Editar una celda
  const edit = (id, key, v) => page.evaluate(async ([id, key, v]) => {
    const p = currentRosterPlayers.find((x) => x.id === id), col = COLUMN_DEFS.find((c) => c.key === key), td = document.createElement("td"); document.body.appendChild(td); makeCellEditable(td, p, col);
    const i = td.querySelector("input,select"); if (i.type === "checkbox") i.checked = v; else i.value = v; i.blur(); await new Promise((r) => setTimeout(r, 60)); const t = td.textContent; td.remove(); return t;
  }, [id, key, v]);
  await edit("p1", "last_name", "Pérez"); same(await writes(page), [], "abrir una celda y salir sin cambios no guarda nada");
  await edit("p1", "last_name", "Gil"); same(await writes(page), [["update", "players", { last_name: "Gil" }, { id: "p1" }]], "cambiar una celda: solo ese dato de esa jugadora");
  same([await edit("p1", "jersey_number", "9"), await writes(page)], ["7", []], "un dorsal ya usado se rechaza y vuelve el anterior");
  await edit("p2", "has_license", false); same(await writes(page), [["update", "players", { has_license: false }, { id: "p2" }]], "desmarcar «Ready»");
  // Añadir (doble clic)
  const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
  await page.evaluate(() => { openAdd(); document.getElementById("f-first_name").value = " Noa "; document.getElementById("save-btn").click(); }); await page.waitForTimeout(100); same(await writes(page), [], "sin apellido no guarda");
  await page.evaluate(() => { document.getElementById("f-last_name").value = "Vidal"; document.getElementById("f-birth_year").value = "2010"; const b = document.getElementById("save-btn"); b.click(); b.click(); }); await page.waitForTimeout(250);
  const a = await writes(page); same([a.length, a[0][0], a[0][1], Object.fromEntries(["first_name", "last_name", "birth_year", "active", "has_license", "dues_paid", ...Object.keys(T)].map((k) => [k, a[0][2][k]]))], [1, "insert", "players", { first_name: "Noa", last_name: "Vidal", birth_year: 2010, active: true, has_license: false, dues_paid: false, ...T }], "doble clic en Guardar crea UNA jugadora en este equipo");
  // Copiar de otra temporada
  await page.click("#copy-season-btn"); await page.waitForSelector("#cs-go"); await page.click("#cs-go"); await page.waitForTimeout(250);
  const c = await writes(page); same([c.length, c[0][0], c[0][2].map((r) => [r.first_name, r.season, r.jersey_number, r.has_license, r.dues_paid, r.license_number, "id" in r])], [1, "insert", [["Eva", "2026-2027", null, false, false, "Lo2", false], ["Mía", "2026-2027", "12", false, false, "Lo3", false]]], "copiar de otra temporada: salta a quien ya está, no repite dorsales y empieza sin licencia ni cuota");
  // Borrar jugadora
  const del = () => page.evaluate(() => deletePlayer(currentRosterPlayers.find((p) => p.id === "p1")));
  answer = false; await del(); same(await writes(page), [], "borrar jugadora: si dices que no, nada"); answer = true; await del(); same(await writes(page), [["delete", "players", null, { id: "p1" }]], "borrar jugadora: solo esa");
  // Editar equipo
  const team = async (name, cat) => { await page.evaluate(([n, c]) => { openEditTeamDialog(); document.getElementById("edit-team-name").value = n; if (c) document.getElementById("edit-team-category").value = c; document.getElementById("edit-team-save").click(); }, [name, cat]); await page.waitForTimeout(300); return writes(page); };
  same(await team("Senior", "U16"), ["matches", "trainings", "events", "players", "teams"].map((t) => ["update", t, { team_category: "U16", team_gender: "Female" }, { ...T }]).map((w) => [w[0], w[1], w[2], { organization_id: "o1", season: T.season, team: "Senior", team_gender: "Female", team_category: null }]), "cambiar categoría: solo este equipo y temporada");
  same(await team("Junior"), ["matches", "trainings", "events", "plays", "players", "teams"].map((t) => ["update", t, { team: "Junior" }, { organization_id: "o1", team: "Senior" }]), "cambiar nombre: en todas partes, solo de este club");
  // Borrar equipo
  answer = false; await page.evaluate(() => deleteTeam("2026-2027", "Junior", "U16")); same(await writes(page), [], "borrar equipo: si dices que no, nada");
  answer = true; await page.evaluate(() => deleteTeam("2026-2027", "Junior", "U16")); await page.waitForTimeout(150);
  const scope = { organization_id: "o1", season: "2026-2027", team: "Junior", team_category: "U16", team_gender: "Female" };
  same((await writes(page)).filter((w) => w[0] === "delete"), ["players", "teams"].map((t) => ["delete", t, null, scope]), "borrar equipo: solo ese, con su temporada, categoría y género");
  await commonChecks(h); await finish(h);
})();
