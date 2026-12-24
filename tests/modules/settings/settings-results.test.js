// Ajustes: cada acción toca solo la fila que debe, y quien no es admin no puede cambiar nada. Uso: node …/settings-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
const setup = (page, role) => page.evaluate(async (role) => {
  const db = window.__DB, org = { name: "Club Test", is_active: true };
  db.profiles = [{ id: "u1", full_name: "Dani", email: "d@x.ch", is_platform_controller: false }, { id: "u2", full_name: "Luc", email: "l@x.ch" }];
  db.memberships = [{ id: "m1", user_id: "u1", organization_id: "o1", role, status: "active", team_season: null, team_name: null, organizations: org, profiles: { full_name: "Dani" } }, { id: "m2", user_id: "u2", organization_id: "o1", role: "coach", status: "active", team_season: null, team_name: null, organizations: org, profiles: { full_name: "Luc" } }];
  db.exercises = [{ id: "e1", visibility: "team", organization_id: "o1" }, { id: "e2", visibility: "private", organization_id: "o1" }, { id: "e3", visibility: "community", organization_id: "o2" }];
  db.organizations = [{ id: "o1", export_language: "fr", pdf_sections: { age: false } }]; db["rpc:get_platform_admin_contact"] = [{ id: "u9" }];
  for (const t of ["plays", "matches", "trainings", "player_assessments", "players", "teams", "club_association_members"]) db[t] = [];
  await init(); window.__WRITES = [];
}, role);
(async () => {
  const lang = process.argv[2] || "en";
  const h = await open("settings", lang); const { page } = h;
  let answers = []; page.on("dialog", (d) => ((answers.length ? answers.shift() : true) ? d.accept() : d.dismiss()));
  await setup(page, "admin"); await page.waitForTimeout(400);
  same(await page.evaluate(() => [document.getElementById("export-language-select").value, document.getElementById("pdf-section-age").checked, document.getElementById("pdf-section-material").checked]), ["fr", false, true], "carga lo guardado: idioma y secciones del PDF");
  ok(/\b2\b/.test(await page.evaluate(() => document.querySelector('.sharing-bulk-card[data-table="exercises"] .sharing-status').textContent)), "cuenta solo los ejercicios de este club (2)");
  const act = async (fn, want, name) => { await page.evaluate(fn); await page.waitForTimeout(150); same(await writes(page), want, name); };
  await act(() => setTeamScope("m2", "2026-2027", "Senior", "", "Female"), [["update", "memberships", { team_season: "2026-2027", team_name: "Senior", team_category: null, team_gender: "Female" }, { id: "m2" }]], "limitar a un equipo: solo esa persona");
  await act(() => changeRole("m2", "admin", null), [["update", "memberships", { role: "admin" }, { id: "m2" }]], "cambiar rol: solo esa persona");
  await act(() => changeStatus("m2", "blocked", null), [["update", "memberships", { status: "blocked" }, { id: "m2" }]], "bloquear: solo esa persona");
  answers = [false]; await act(() => removeMember("m2", document.createElement("div")), [], "quitar a alguien: si dices que no, nada");
  await act(() => removeMember("m2", document.createElement("div")), [["delete", "memberships", null, { id: "m2" }]], "quitar a alguien: solo esa persona");
  const bulk = () => { const c = document.querySelector('.sharing-bulk-card[data-table="exercises"]'); c.querySelector(".bulk-visibility-select").value = "private"; c.querySelector(".apply-bulk-btn").click(); };
  answers = [false]; await act(bulk, [], "compartir en bloque: si dices que no, nada");
  await act(bulk, [["update", "exercises", { visibility: "private" }, { organization_id: "o1" }]], "compartir en bloque: solo este club");
  await act(() => { const s = document.getElementById("export-language-select"); s.value = "es"; s.dispatchEvent(new Event("change")); }, [["update", "organizations", { export_language: "es" }, { id: "o1" }]], "idioma de exportación: solo este club");
  await act(() => { const c = document.getElementById("pdf-section-age"); c.checked = true; c.dispatchEvent(new Event("change")); }, [["update", "organizations", { pdf_sections: { age: true, categories: true, material: true, objectives: true, difficulty: true } }, { id: "o1" }]], "secciones del PDF");
  // Borrar el club: dos confirmaciones
  const del = () => document.querySelector("#delete-account-memberships button[data-id]").click();
  answers = [true, false]; await act(del, [], "borrar el club: si dices que no a la segunda pregunta, nada");
  for (const t of ["sharing", "exports", "account", "club"]) { await page.click(`#stab-bar .stab[data-tab="${t}"]`); ok(await page.evaluate((t) => [...document.querySelectorAll(".card[data-stab]")].every((c) => c.classList.contains("stab-off") === (c.dataset.stab !== t)) && location.hash === "#" + t, t), "pestaña " + t); }
  await commonChecks(h); await h.close();
  // Entrenador: ve, pero no cambia
  const c = await open("settings", lang); await setup(c.page, "coach"); await c.page.waitForTimeout(400);
  same(await c.page.evaluate(() => [...document.querySelectorAll("#logo-card input, .sharing-bulk-card select, .sharing-bulk-card button, #associations-card button, #export-language-card select, #pdf-sections-card input")].filter((e) => !e.disabled).map((e) => e.id || e.className)), [], "un entrenador ve los ajustes del club pero no puede cambiarlos");
  const open_ = await c.page.evaluate(() => document.querySelectorAll("#members-list select:not(:disabled), #members-list button:not(:disabled)").length);
  const all = await c.page.evaluate(() => document.querySelectorAll("#members-list select, #members-list button").length);
  ok(all >= 8 && !open_, `un entrenador ve la lista de miembros con sus ${all} controles bloqueados (activos: ${open_})`);
  ok((await c.page.evaluate(() => Math.max(...[...document.querySelectorAll(".card")].map((x) => x.querySelectorAll(".role-lock-note").length)))) === 1, "el aviso del candado sale una sola vez por tarjeta");
  await finish(c);
})();
