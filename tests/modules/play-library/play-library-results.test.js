// Biblioteca de jugadas: filtros, permisos de borrado, enlace al editor. Uso: node …/play-library-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("play_library", process.argv[2] || "en"); const { page } = h;
  const asked = []; let answer = true; page.on("dialog", (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    window.__x = 0; const D = { steps: [{ courtType: "half", points: [{ id: "a", type: "player", x: 0.4, y: 0.5, label: "1", color: "#111" }], actions: [] }] };
    const P = (id, name, team, category, visibility, org, by, language) => ({ id, name, team, category, visibility, organization_id: org, created_by: by, language, diagram: D });
    window.__DB["rpc:visible_plays"] = [P("a", "Horns", "Senior", "Offense", "team", "o1", "u1", "en"), P("b", "Zone", null, null, "team", "o1", "u2", "fr"), P("c", "Flex", "Senior", "Offense", "team", "o1", "u2", "es"), P("d", "<img src=x onerror=window.__x=1>", "U12", "Press", "community", "o2", "u9", "es")];
    window.__DB.profiles = [{ id: "u1", full_name: "Dani" }, { id: "u2", full_name: "Marc" }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "coach"; myOrgIds = new Set(["o1"]); await loadPlays();
  });
  const shown = (set) => page.evaluate((set) => { for (const k of ["search", "teamFilter", "playbookFilter", "languageFilter", "sourceFilter"]) els[k].value = set[k] || ""; return refresh().map((p) => p.id).join(""); }, set);
  for (const [set, want, name] of [[{}, "abcd", "sin filtros"], [{ search: "hor" }, "a", "texto"], [{ teamFilter: "Senior" }, "ac", "equipo"], [{ teamFilter: "__none__" }, "b", "sin equipo"], [{ playbookFilter: "Offense" }, "ac", "categoría"],
    [{ playbookFilter: "__none__" }, "b", "sin categoría"], [{ languageFilter: "es" }, "cd", "idioma"], [{ sourceFilter: "mine" }, "a", "mías"], [{ sourceFilter: "team" }, "bc", "del club"], [{ sourceFilter: "community" }, "d", "de otros clubes"], [{ teamFilter: "Senior", languageFilter: "es" }, "c", "dos a la vez"]])
    same(await shown(set), want, "filtro " + name);
  await shown({});
  const detail = async (id) => { await page.evaluate((id) => selectPlay(id), id); return page.evaluate(() => ({ del: !!document.getElementById("delete-btn"), href: els.detailCard.querySelector("a.btn-primary").href, canvas: !!document.querySelector("#preview-wrap canvas") })); };
  const mine = await detail("a"); ok(mine.del && mine.canvas, "una jugada del club: se ve el dibujo y se puede borrar");
  ok(/play_design\.html\?openPlay=a$/.test(mine.href) && (await fetch(mine.href)).status === 200, "«Abrir en Diseño de jugadas» lleva a una página que existe: " + new URL(mine.href).pathname);
  ok(!(await detail("d")).del, "una jugada de OTRO club no se puede borrar");
  ok(await page.evaluate(() => window.__x === 0 && !document.querySelector("img[src=x]")), "un nombre con HTML se ve como texto");
  await page.evaluate(() => { myRole = "viewer"; }); ok(!(await detail("a")).del, "quien solo mira no ve el botón de borrar"); await page.evaluate(() => { myRole = "coach"; });
  await writes(page); await detail("a");
  answer = false; await page.evaluate(() => document.getElementById("delete-btn").click()); await page.waitForTimeout(150);
  ok(asked.length === 1, "borrar pide confirmación"); same(await writes(page), [], "si dices que no, no borra nada");
  answer = true; await page.evaluate(() => document.getElementById("delete-btn").click()); await page.waitForTimeout(200);
  same(await writes(page), [["delete", "plays", null, { id: "a" }]], "si dices que sí, borra solo esa jugada");
  await commonChecks(h); await finish(h);
})();
