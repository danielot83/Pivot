// Lo que entra y sale en archivos, con la página arrancada de verdad: Excel de Plantilla y Asistencia (ida y vuelta), informe de Temporada, PDFs, GIF y equipos de ejemplo.
// Uso: node tests/shared/files.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, writes } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const XLSX = require("../../shared/vendor/xlsx.full.min.js"), lang = process.argv[2] || "en";
async function start(name, query = "") {
  const h = await open("index", lang, { keepInit: true, realXlsx: true }), { page } = h; await page.unroute("**/login.html*"); await page.addInitScript(club, "admin");
  page.on("dialog", (d) => d.accept()); h.files = []; page.on("download", async (d) => h.files.push([d.suggestedFilename(), await d.path()]));
  await page.goto(page.url().replace(/[^/]*$/, "") + pagePath(name) + query); await page.waitForTimeout(700);
  await page.evaluate(async () => { const t = window.__DB.teams[0]; if (typeof currentTeamCategory !== "undefined") { currentTeamCategory = t.team_category; currentTeamGender = t.team_gender; } if (typeof filterTeamCategory !== "undefined") { filterTeamCategory = t.team_category; filterTeamGender = t.team_gender; } if (typeof selectSeasonTeam === "function") await selectSeasonTeam(t.season, t.team, t.team_category, t.team_gender); }); await page.waitForTimeout(500); await writes(page); return h;
}
const end = async (h, name) => { ok(!h.errors.length, name + ": sin errores " + h.errors.join("; ")); await h.close(); };
const click = async (page, sel, ms = 500) => { await page.evaluate((s) => document.querySelector(s).click(), sel); await page.waitForTimeout(ms); };
const sheet = (page) => page.evaluate(() => { const wb = window.__xlsxData; return wb && wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" })); });
const bytes = (page) => page.evaluate(() => XLSX.write(window.__xlsxData, { type: "base64", bookType: "xlsx" }));
const book = (rows) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "x"); return Buffer.from(XLSX.write(wb, { type: "base64", bookType: "xlsx" }), "base64"); };
const put = async (page, buffer) => { await page.setInputFiles("#import-file-input", { name: "a.xlsx", mimeType: "application/octet-stream", buffer }); await page.waitForTimeout(500); };
const confirm = async (page) => { const n = await page.evaluate(() => { const b = document.getElementById("import-target-confirm"); if (b) b.click(); return !!b; }); await page.waitForTimeout(300);
  await page.evaluate(() => { const c = document.getElementById("data-notice-check"); if (c) { c.click(); document.getElementById("data-notice-ok").click(); } }); await page.waitForTimeout(300); return n; };
(async () => {
  ok(XLSX.version.split(".")[1] >= 20, "Excel: librería sin los fallos conocidos de la 0.18.5 (" + XLSX.version + ")");
  // Plantilla: exportar y volver a importar el mismo archivo devuelve los mismos datos
  let h = await start("roster"), p = h.page;
  await p.evaluate(() => { localStorage.setItem("pivot_roster_columns", JSON.stringify(COLUMN_DEFS.map((c) => c.key))); visibleColumns = COLUMN_DEFS.map((c) => c.key); }); // con todas las columnas a la vista
  await click(p, "#export-btn"); const x = await sheet(p); ok(x && x[0].flat().includes("Ana") && x[0].flat().includes("Pérez"), "plantilla: el Excel trae a las jugadoras");
  const again = Buffer.from(await bytes(p), "base64"); await put(p, again); ok(await confirm(p), "plantilla: el Excel exportado se puede volver a importar");
  const back = (await writes(p)).filter((w) => w[1] === "players").flatMap((w) => w[2] || []); same(back.map((r) => [r.first_name, r.last_name, r.jersey_number, r.birth_year, r.gender, r.has_license, r.dues_paid, r.team, r.team_category, r.team_gender]), [["Ana", "Pérez", "7", 2010, "Girl", true, true, "Senior", "U16", "Female"], ["Luz", "Martin", "9", 2010, "Girl", true, true, "Senior", "U16", "Female"], ["Eva", "Ruiz", "11", 2010, "Girl", true, true, "Senior", "U16", "Female"]], "plantilla: ida y vuelta sin perder nada");
  await put(p, book([["Nom", "Prénom", "N°", "Licence"], ["Dupont", "Lea", 8, 123], ["", "", "", ""]])); await confirm(p); same((await writes(p)).filter((w) => w[1] === "players").flatMap((w) => w[2]).map((r) => [r.first_name, r.last_name, r.jersey_number]), [["Lea", "Dupont", "8"]], "plantilla: cabeceras en francés, sin filas vacías");
  await put(p, book([["Color"], ["azul"]])); ok(!(await confirm(p)) && /error/.test(await p.evaluate(() => document.getElementById("msg").className)), "plantilla: un Excel sin nombres avisa y no guarda");
  await click(p, "#export-pdf-btn", 1500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "plantilla: PDF");
  await click(p, "#new-team-btn"); await p.evaluate(() => { document.getElementById("new-team-name-input").value = " Alevin "; const c = document.getElementById("new-team-category-input"); if (c.options) c.value = c.options[c.options.length - 1].value; else c.value = "U12"; document.getElementById("new-team-gender-input").value = "Mixed"; document.getElementById("new-team-create-btn").click(); }); await p.waitForTimeout(500);
  const nt = (await writes(p)).filter((w) => w[1] === "teams"); same(nt.map((w) => [w[0], w[2].organization_id, w[2].team, w[2].team_gender]), [["upsert", "o1", "Alevin", "Mixed"]], "plantilla: crear un equipo sin jugadoras " + JSON.stringify(nt)); await end(h, "plantilla");
  // Asistencia
  h = await start("attendance"); p = h.page; await click(p, "#export-excel-btn"); const a = await sheet(p); ok(a && /Ana/.test(a[0].flat().join()), "asistencia: el Excel trae a las jugadoras");
  await put(p, Buffer.from(await bytes(p), "base64")); const q = await confirm(p); same([q, (await writes(p)).filter((w) => w[1] === "players").flatMap((w) => w[2] || []).map((r) => r.first_name + " " + r.last_name)], [true, ["Ana Pérez", "Luz Martin", "Eva Ruiz"]], "asistencia: el Excel exportado se puede volver a importar");
  await put(p, book([["Nombre"], ["Lola García Paz"]])); await confirm(p); same((await writes(p)).filter((w) => w[1] === "players").flatMap((w) => w[2]).map((r) => [r.first_name, r.last_name]), [["Lola", "García Paz"]], "asistencia: importar nombres");
  await click(p, "#export-pdf-btn", 1500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "asistencia: PDF");
  await end(h, "asistencia");
  // Temporada, entreno, cuaderno, evaluación, ejercicio, jugada
  h = await start("season"); p = h.page; const ids = await p.evaluate(() => [...document.querySelectorAll("#report-card .menu-panel button")].map((b) => b.id)); for (const i of ids) await click(p, "#" + i, 1200);
  const r = await sheet(p); ok(r && r.length === 5 && /Passing|Passe|Pase/.test(JSON.stringify(r)) && h.files.some((f) => /\.pdf$/.test(f[0])), "temporada: informe en Excel (5 hojas) y PDF " + JSON.stringify([ids, r && r.length, h.files.map((f) => f[0])])); await end(h, "temporada");
  h = await start("training"); p = h.page; await click(p, "#export-book-btn", 2500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "entrenos: libro entero en PDF"); await end(h, "entrenos");
  h = await start("library"); p = h.page; await p.evaluate(() => openNotebook("n1")).catch(() => {}); await p.waitForTimeout(400); await p.evaluate(() => exportNotebookPdf()); await p.waitForTimeout(1500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "biblioteca: cuaderno en PDF"); await end(h, "biblioteca");
  h = await start("exercises", "?id=x1"); p = h.page; same(await p.evaluate(() => document.getElementById("ex-name").value), "Rondo", "ejercicios: ?id= abre ese ejercicio"); await click(p, "#pdf-ex-btn", 1500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "ejercicios: PDF"); await end(h, "ejercicios");
  h = await start("play_design", "?openPlay=pl1"); p = h.page; same(await p.evaluate(() => [currentPlayId, steps.length]), ["pl1", 2], "jugadas: ?openPlay= abre esa jugada"); await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => /export-pdf/.test(b.id)).click()); await p.waitForTimeout(1500); ok(h.files.some((f) => /\.pdf$/.test(f[0])), "jugadas: PDF"); await end(h, "jugadas");
  // Equipos de ejemplo: se cargan sin duplicar y se quitan sin tocar nada más
  for (const name of ["match", "training", "assessment", "compare"]) {
    h = await start(name); p = h.page; const org = (w) => w.every((x) => (x[0] === "insert" ? x[2].every((r) => r.organization_id === "o1" && r.team === "Chicago Bulls") : x[3].organization_id === "o1" && x[3].team === "Chicago Bulls" && !!x[3].season));
    await p.evaluate(() => loadExampleTeam("bulls96")); await p.waitForTimeout(400);
    if (name !== "training") same(await p.evaluate(() => [currentTeam, currentTeamCategory || "", currentTeamGender || ""]), ["Chicago Bulls", "", ""], name + ": al cargarlo queda elegido, sin la categoría del equipo anterior"); const w = (await writes(p)).filter((x) => x[1] === "players"); ok(w.length === 2 && w[0][0] === "delete" && w[1][0] === "insert" && org(w), name + ": cargar el equipo de ejemplo " + JSON.stringify(w.map((x) => [x[0], x[3]])));
    await p.evaluate(() => removeExampleTeam("bulls96")); await p.waitForTimeout(400); const d = (await writes(p)).filter((x) => x[1] === "players"); ok(d.length > 0 && d.every((x) => x[0] === "delete") && org(d), name + ": quitar el equipo de ejemplo " + JSON.stringify(d)); await end(h, name + " ejemplo");
  }
  process.exit(ok.failed() ? 1 : 0);
})();
