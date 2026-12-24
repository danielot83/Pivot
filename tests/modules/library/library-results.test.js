// Biblioteca de ejercicios: filtros, copiar, favoritos, borrar y cuadernos. Uso: node …/library-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("library", process.argv[2] || "en"); const { page } = h;
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB; window.__x = 0;
    const X = (id, number, name, more) => ({ id, number, name, categories: ["Passing"], material: [], objectives: [], description: "", variants: "", difficulty: 1, age: ["U12"], created_by: "u1", organization_id: "o1", visibility: "team", tags: [], language: "en", translation_group_id: "g" + id, diagram: { court_1: [{ type: "player", x: 0.5, y: 0.5, label: "1", color: "#111" }] }, ...more });
    db["rpc:visible_exercises"] = [X("a", 1, "Rondo"), X("b", 7, "Contra", { created_by: "u2", difficulty: 3, categories: ["Dribbling"], language: "es" }), X("c", 99, "<img src=x onerror=window.__x=1>", { organization_id: "o2", created_by: "u9", visibility: "community", language: "fr", age: ["U14"] })];
    db["rpc:visible_notebooks"] = [{ id: "n1", name: "Lunes", organization_id: "o1", visibility: "team" }]; db.notebook_exercises = [{ notebook_id: "n1", exercise_id: "a", position: 0 }, { notebook_id: "n1", exercise_id: "b", position: 1 }];
    db.training_exercises = [{ exercise_id: "a" }]; db.exercise_favorites = [{ user_id: "u1", exercise_id: "b" }]; db.profiles = [{ id: "u1", full_name: "Dani" }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "coach"; myOrgIds = new Set(["o1"]); await loadExercises(); await loadNotebooks(); window.__WRITES = [];
  });
  const shown = (f) => page.evaluate((f) => { els.search.value = f.search || ""; els.difficultyFilter.value = f.diff || ""; els.languageFilter.value = f.lang || ""; els.sourceFilter.value = f.source || ""; els.favoritesFilter.checked = !!f.fav; els.unusedFilter.checked = !!f.unused; return refresh().map((e) => e.id).sort().join(""); }, f);
  for (const [f, want] of [[{}, "abc"], [{ search: "ron" }, "a"], [{ diff: "3" }, "b"], [{ lang: "fr" }, "c"], [{ source: "mine" }, "a"], [{ source: "team" }, "b"], [{ source: "community" }, "c"], [{ fav: true }, "b"], [{ unused: true }, "bc"]]) same(await shown(f), want, "filtro " + JSON.stringify(f));
  await shown({});
  const pick = (id) => page.evaluate((id) => { selectExercise(id); return { href: els.detailCard.querySelector("a.btn-primary").href, btn: [...els.detailCard.querySelectorAll("button[id]")].map((b) => b.id).join(" "), canvas: document.querySelectorAll(".diagram-thumb canvas").length }; }, id);
  const mine = await pick("a"); same([mine.btn, mine.canvas], ["fav-toggle-btn pdf-export-btn duplicate-btn translate-btn delete-btn", 1], "un ejercicio propio: dibujo y todas las acciones");
  ok(/exercises\.html\?id=a$/.test(mine.href) && (await fetch(mine.href)).status === 200, "«Editar» lleva a una página que existe: " + new URL(mine.href).pathname);
  same((await pick("c")).btn, "fav-toggle-btn pdf-export-btn copy-to-mine-btn", "uno de otro club: solo favorito, PDF y copiar");
  ok(await page.evaluate(() => window.__x === 0 && !document.querySelector("img[src=x]")), "un nombre con HTML se ve como texto");
  const press = async (id) => { await page.evaluate((id) => document.getElementById(id).click(), id); await page.waitForTimeout(200); return writes(page); };
  const brief = (w) => w.map(([op, t, d]) => [op, t, d.organization_id, d.number, d.language, d.visibility, d.copied_from_id || null, "id" in d, d.translation_group_id || null]);
  same(brief(await press("copy-to-mine-btn")), [["insert", "exercises", "o1", 8, "fr", "team", "c", false, "gc"]], "copiar a mi biblioteca: en mi club, con el número siguiente y apuntando al original");
  await pick("a"); same(brief(await press("duplicate-btn")), [["insert", "exercises", "o1", 8, "en", "team", null, false, null]], "duplicar: ejercicio nuevo, sin tocar el original");
  await pick("a"); same(brief(await press("translate-btn")), [["insert", "exercises", "o1", 8, "fr", "team", null, false, "ga"]], "duplicar como traducción: otro idioma, mismo grupo");
  await pick("a"); same(await press("fav-toggle-btn"), [["insert", "exercise_favorites", { user_id: "u1", exercise_id: "a" }]], "marcar favorito");
  await pick("b"); same(await press("fav-toggle-btn"), [["delete", "exercise_favorites", null, { user_id: "u1", exercise_id: "b" }]], "quitar favorito: solo el mío");
  await pick("a"); answer = false; same(await press("delete-btn"), [], "borrar: si dices que no, nada");
  answer = true; same(await press("delete-btn"), [["delete", "exercises", null, { id: "a" }]], "borrar: solo ese ejercicio");
  // Cuadernos
  await page.evaluate(() => { openNotebook("n1"); document.querySelector('#notebook-contents-list button[data-act="down"][data-i="0"]').click(); document.getElementById("notebook-name").value = "Martes"; });
  same(await press("save-notebook-btn"), [["update", "notebooks", { name: "Martes", visibility: "team" }, { id: "n1" }], ["delete", "notebook_exercises", null, { notebook_id: "n1" }], ["insert", "notebook_exercises", [{ notebook_id: "n1", exercise_id: "b", position: 0 }, { notebook_id: "n1", exercise_id: "a", position: 1 }]]], "cuaderno: guarda el nombre y el orden nuevo");
  answer = false; same(await press("delete-notebook-btn"), [], "borrar cuaderno: si dices que no, nada");
  answer = true; same(await press("delete-notebook-btn"), [["delete", "notebooks", null, { id: "n1" }]], "borrar cuaderno: solo ese");
  await commonChecks(h); await finish(h);
})();
