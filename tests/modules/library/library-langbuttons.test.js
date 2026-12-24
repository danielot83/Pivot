// Con el filtro de idioma en uno solo, cada fila agrupada enseña igualmente los botones EN/FR/ES.
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "fr";
(async () => {
  const h = await open("library", lang, {}); const { page } = h;
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB;
    const base = { number: 1, categories: ["Passing"], material: [], objectives: [], description: "", variants: "", diagram: null, difficulty: 2, age: [], created_by: "u1", organization_id: "o1", visibility: "team", tags: [] };
    db["rpc:visible_exercises"] = [
      { ...base, id: "a-en", name: "Cheetahs", language: "en", translation_group_id: "g1" },
      { ...base, id: "a-fr", name: "Guepards", language: "fr", translation_group_id: "g1" },
      { ...base, id: "a-es", name: "Guepardos", language: "es", translation_group_id: "g1" },
      { ...base, id: "b-en", name: "Solo EN", language: "en", translation_group_id: "g2" },
      { ...base, id: "c-fr", name: "Solo FR", language: "fr", translation_group_id: "g3" },
    ];
    db["rpc:visible_notebooks"] = []; db.notebook_exercises = []; db.training_exercises = []; db.exercise_favorites = []; db.profiles = [];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; myOrgIds = new Set(["o1"]);
    await loadExercises();
  });
  const rows = async () => page.evaluate(() => Array.from(document.querySelectorAll("#list-card .list-row, .list-row")).map((r) => r.querySelector(".name").textContent.trim() + " [" + Array.from(r.querySelectorAll(".lang-cycle-btn, .lang-pill-single")).map((b) => b.textContent.trim() + (b.classList.contains("active") ? "*" : "")).join(",") + "]"));
  let ok = true; const eq = (l, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { ok = false; console.log("FAIL", l, g, "!=", w); } };
  await page.evaluate(() => { els.languageFilter.value = "fr"; refresh(); });
  eq("fr", (await rows()).sort(), ["Guepards [EN,FR*,ES]", "Solo FR [FR]"]);
  await page.evaluate(() => document.querySelector('.lang-cycle-btn[data-id="a-es"]').click()); await page.waitForTimeout(150);
  eq("click ES", (await rows()).sort(), ["Guepardos [EN,FR,ES*]", "Solo FR [FR]"]);
  await page.evaluate(() => { els.languageFilter.value = "es"; selectedId = null; refresh(); });
  eq("es", await rows(), ["Guepardos [EN,FR,ES*]"]);
  await page.evaluate(() => { els.languageFilter.value = ""; selectedId = null; refresh(); });
  eq("all", (await rows()).sort(), ["Cheetahs [EN*,FR,ES]", "Solo EN [EN]", "Solo FR [FR]"]);
  // Selector de idioma de arriba (chips)
  await page.evaluate(() => { els.languageFilter.value = ""; selectedId = null; refresh(); });
  const chips = async () => page.evaluate(() => Array.from(document.querySelectorAll("#lang-chips .chip-lang")).map((c) => c.dataset.lang + (c.classList.contains("on") ? "*" : "")).join(","));
  eq("chips all", await chips(), ",*,en,fr,es".replace(",*", "*").replace("*,en", "*,en"));
  await page.evaluate(() => document.querySelector('#lang-chips .chip-lang[data-lang="es"]').click()); await page.waitForTimeout(150);
  eq("chip es", await chips(), ",en,fr,es*");
  eq("chip es rows", (await rows()).sort(), ["Guepardos [EN,FR,ES*]"]);
  // con el detalle abierto en francés, al elegir inglés se abre la versión inglesa
  await page.evaluate(() => { els.languageFilter.value = "fr"; els.languageFilter.dispatchEvent(new Event("change")); selectExercise("a-fr"); });
  await page.evaluate(() => document.querySelector('#lang-chips .chip-lang[data-lang="en"]').click()); await page.waitForTimeout(200);
  eq("detail follows", await page.evaluate(() => selectedId), "a-en");
  eq("chip en rows", (await rows()).sort(), ["Cheetahs [EN*,FR,ES]", "Solo EN [EN]"]);
  console.log(ok ? "ALL OK " + lang : "FAILED " + lang);
  await h.close?.();
  process.exit(ok ? 0 : 1);
})();
