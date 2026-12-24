// Exportar Excel y PDF de Estadísticas (botón al final de la página).
// Uso: PIVOT_ROOT=<app> node t_stats_player_matches.js [en|fr|es]
const { open } = require("../../helpers/harness");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const lang = process.argv[2] || "es";
  const h = await open("stats", lang, { query: "?i18n_debug=1", realXlsx: true }); const { page } = h;
  const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
  await page.evaluate(async () => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
    const db = window.__DB;
    const mk = (id, date, o, ha, ts, os) => ({ id, date, opponent: o, location: "x", home_away: ha, team_score: ts, opponent_score: os, visibility: "team", ...base });
    db.matches = [mk("m1", "2026-10-03", "Alfa", "home", 60, 50), mk("m2", "2026-10-10", "Beta", "away", 45, 47), mk("m3", "2026-10-17", "Gamma", "home", 70, 50), mk("m4", "2026-10-24", "Delta", "home", null, null), mk("m5", "2026-10-31", "Eps", "home", 50, 40)];
    db.players = [["p1", "Ana", "Pérez"], ["p2", "Bea", "Gil"], ["p3", "Cleo", "Roy"]].map((n, i) => ({ id: n[0], first_name: n[1], last_name: n[2], jersey_number: String(i + 1), active: true, ...base }));
    const z = { rebounds: 0, assists: 0, fouls: 0, made_1: 0, made_2: 0, made_3: 0 };
    db.match_player_stats = [
      { match_id: "m1", player_id: "p1", ...z, points: 30, rebounds: 5, minutes: 30 },
      { match_id: "m1", player_id: "p2", ...z, points: 8, rebounds: 15, minutes: 10 },
      { match_id: "m2", player_id: "p1", ...z, points: 9, rebounds: 2, minutes: 25 },
      { match_id: "m2", player_id: "p2", ...z, points: 7, rebounds: 2, minutes: 10 },
      { match_id: "m3", player_id: "p1", ...z, points: 14, rebounds: 0, minutes: 22 },
      { match_id: "m3", player_id: "p2", ...z, points: 6, rebounds: 0, minutes: 10 },
      { match_id: "m4", player_id: "p1", ...z, points: 6, minutes: 20 },   // sin marcador oficial: la suma de jugadores
      { match_id: "m4", player_id: "p2", ...z, points: 4, minutes: 10 },
      { match_id: "m5", player_id: "p3", ...z, points: 5, rebounds: 1, minutes: 12 },   // Ana no juega en m5
    ];
    db.match_opponent_stats = []; db.trainings = []; db.events = []; db.attendance = [];
    currentOrgId = "o1"; myRole = "admin"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    await selectSeasonTeam("2026-2027", "Senior");
  });
  await page.waitForTimeout(700);
  const blocks = await page.evaluate(() => collectExportBlocks().map((b) => [b.title, b.parts.length]));
  console.log(JSON.stringify(blocks));
  ok(blocks.length >= 4, "hay bloques para exportar: " + blocks.length);
  ok(blocks[1] && blocks[1][0].length > 0, "el 2.º bloque es la lista de partidos: " + (blocks[1] || [])[0]);
  const matchRows = await page.evaluate(() => collectExportBlocks()[1].parts[0].rows);
  ok(matchRows.length === 6 && /Alfa/.test(matchRows[1][1]) && /60 - 50/.test(matchRows[1][3]), "partidos: cabecera + 5 filas, marcador 60 - 50: " + JSON.stringify(matchRows[1]));
  ok(await page.evaluate(() => document.getElementById("export-xlsx-btn") !== null && document.querySelector(".export-bar [data-menu-toggle]") !== null), "botón Exportar al final");
  // Excel
  await page.evaluate(() => document.getElementById("export-xlsx-btn").click());
  await page.waitForFunction(() => window.__xlsx, null, { timeout: 8000 }).catch(() => {});
  const x = await page.evaluate(() => ({ name: window.__xlsx, sheets: window.__xlsxData && window.__xlsxData.SheetNames }));
  console.log(JSON.stringify(x));
  ok(x.name && /\.xlsx$/.test(x.name) && /2026-2027/.test(x.name), "Excel con nombre: " + x.name);
  ok(x.sheets && x.sheets.length === blocks.length, "una hoja por bloque: " + (x.sheets || []).length + " de " + blocks.length);
  // PDF
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.evaluate(() => document.getElementById("export-pdf-btn").click())]);
  const out = "/tmp/stats_export_" + lang + ".pdf"; await dl.saveAs(out);
  const fs = require("fs"); const size = fs.statSync(out).size;
  ok(size > 3000 && /\.pdf$/.test(dl.suggestedFilename()), "PDF generado: " + dl.suggestedFilename() + " " + size + " B");
  try { const t = require("child_process").execSync("pdftotext -layout " + out + " - 2>/dev/null").toString(); ok(/Ana/.test(t) && /Alfa/.test(t), "el PDF contiene jugadoras y rivales"); fs.writeFileSync("/tmp/stats_export_" + lang + ".txt", t); } catch (e) { console.log("(sin pdftotext)"); }
  ok(errs.length === 0, "sin errores de página: " + errs.join("|"));
  console.log(fails ? "FAILED " + fails : "ALL OK " + lang);
  process.exit(fails ? 1 : 0);
})();
