// Paquete F: medias de la ficha del jugador (Plantilla) y de Comparar = las de Estadísticas (Presente y 0 = 0 real), y «¿Quién lo ve?» recordado.
// Caso Leti: 3 partidos jugados (uno con 2 pts, uno con fila de ceros, uno solo Presente sin fila) y un 4.º partido donde nadie anotó puntos -> 2/3 = 0,7.
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SETUP = `
  const db = window.__DB;
  const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
  db.players = [{ id: "p1", first_name: "Leti", last_name: "Spasojevic", jersey_number: "4", active: true, ...base }, { id: "p2", first_name: "Ana", last_name: "Pérez", jersey_number: "7", active: true, ...base }];
  db.teams = [{ ...base }];
  const M = (id, date) => ({ id, date, opponent: "Rival " + id, ...base });
  db.matches = [M("m1", "2026-10-03"), M("m2", "2026-10-10"), M("m3", "2026-10-17"), M("m4", "2026-10-24")];
  const S = (match_id, player_id, o) => ({ match_id, player_id, started: false, minutes: null, periods_played: null, periods_sub: null, points: 0, rebounds: 0, assists: 0, fouls: 0, made_1: 0, made_2: 0, made_3: 0, custom_stats: null, "matches.season": "2026-2027", "matches.team": "Senior", "matches.team_category": null, "matches.team_gender": "Female", ...o }); // el stub filtra por la clave literal "matches.season"
  db.match_player_stats = [
    S("m1", "p1", { points: 2, made_2: 1 }), S("m1", "p2", { points: 8, made_2: 4 }),
    S("m2", "p1", {}), S("m2", "p2", { points: 6, made_2: 3 }),
    S("m3", "p2", { points: 4, made_2: 2 }),
    S("m4", "p2", {}),
  ];
  db.attendance = [
    { match_id: "m1", player_id: "p1", status: "present" }, { match_id: "m2", player_id: "p1", status: "present" }, { match_id: "m3", player_id: "p1", status: "present" },
    { match_id: "m4", player_id: "p1", status: "absent" },
  ];
  db.match_stat_fields = [];
`;
(async () => {
  // ---- Ficha del jugador (Plantilla)
  let h = await open("roster", lang, {}); let { page } = h; await page.waitForTimeout(300);
  await page.evaluate(`(async () => { ${SETUP}
    currentOrgId = "o1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female"; myRole = "admin";
    openPlayerProfile(db.players[0]);
  })()`);
  await page.waitForTimeout(700);
  const prof = await page.evaluate(() => { const ov = document.querySelector("#pp-stats"); return ov ? ov.innerText.replace(/\s+/g, " ") : ""; });
  const foot = await page.evaluate(() => [...document.querySelectorAll("#pp-stats tfoot td")].map((t) => t.textContent.trim()));
  console.log("ficha:", JSON.stringify(foot), prof.slice(0, 200));
  ok(foot.includes("0.7"), "ficha: media de puntos 2/3 = 0.7 (no 2.0)");
  ok(/3\s*\/\s*4|^.*3\/4/.test(prof) || /3\/4/.test(prof.replace(/\s/g, "")) || /3\s*\/\s*4/.test(prof), "ficha: «partidos jugados» = 3 de 4 (cuenta el Presente sin fila)");
  await h.close();
  // ---- Comparar
  h = await open("compare", lang, {}); page = h.page; await page.waitForTimeout(300);
  await page.evaluate(`(async () => { ${SETUP}
    currentOrgId = "o1";
    await selectSeasonTeam("2026-2027", "Senior", "", "Female");
    await toggleSelected("p1"); await toggleSelected("p2");
  })()`);
  await page.waitForTimeout(700);
  const rowsTxt = await page.evaluate(() => [...document.querySelectorAll("#match-stats-body tr, tbody tr")].map((tr) => tr.innerText.replace(/\s+/g, " ")).filter((t) => /Leti|Ana/.test(t)));
  console.log("comparar:", JSON.stringify(rowsTxt));
  const leti = rowsTxt.find((t) => /Leti Spasojevic\d/.test(t)) || "";
  const ana = rowsTxt.find((t) => /Ana Pérez\d/.test(t)) || "";
  ok(/Leti Spasojevic30\.7/.test(leti), "comparar: Leti 3 partidos, 0.7 PPG (2/3), no 2.0");
  ok(/Ana Pérez36\.0/.test(ana), "comparar: Ana 3 partidos jugados (el 4.º tiene fila de ceros y no estuvo Presente: no cuenta) y 6.0 PPG");
  await h.close();
  // ---- «¿Quién lo ve?» recordado (Evaluación y Entrenamiento)
  for (const [pg, selId, key, openFn] of [["assessment", "assess-visibility", "pivot_assess_last_vis_o1", "openNew"], ["training", "tr-visibility", "pivot_training_last_vis_o1", "newTraining"]]) {
    h = await open(pg, lang, {}); page = h.page; await page.waitForTimeout(300);
    const r = await page.evaluate(async ([selId, key, openFn, pg]) => {
      const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
      db.players = [{ id: "p1", first_name: "A", last_name: "B", active: true, ...base }]; db.teams = [{ ...base }];
      currentOrgId = "o1"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed"; try { myRole = "admin"; } catch (e) {}
      if (pg === "assessment") { buildForm(); buildChart(); try { await loadTree(); } catch (e) {} await loadPlayersIntoSelect(); els.playerSelect.value = "p1"; }
      const sel = document.getElementById(selId); const out = {};
      window[openFn] ? window[openFn]() : eval(openFn + "()"); out.first = sel.value;
      sel.value = "private"; sel.dispatchEvent(new Event("change")); out.stored = localStorage.getItem(key);
      eval(openFn + "()"); out.second = sel.value;
      sel.value = "association"; sel.dispatchEvent(new Event("change")); out.storedBroad = localStorage.getItem(key);
      eval(openFn + "()"); out.third = sel.value;
      return out;
    }, [selId, key, openFn, pg]);
    console.log(pg, JSON.stringify(r));
    ok(r.first === "team", pg + ": por defecto «Todo el club»");
    ok(r.stored === "private" && r.second === "private", pg + ": tras elegir «Solo yo», la siguiente vez empieza en «Solo yo»");
    ok(r.storedBroad === null && r.third === "team", pg + ": elegir «asociación» NO se recuerda (vuelve a «Todo el club»)");
    await h.close();
  }
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
