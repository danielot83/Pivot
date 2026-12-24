// Medias por jugador: un partido en que el jugador estuvo Presente y marcó 0 (mientras otros sí anotaron) cuenta como 0 en la media.
// Caso real (Dani, 2026-12-02): Leti MJ 3, total 2 pts -> media 0,7 (no 2,0). Uso: node t_stats_avg_zero.js [en|fr|es]
const { open } = require("../../helpers/harness");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const lang = process.argv[2] || "fr";
  const h = await open("stats", lang, { query: "?i18n_debug=1" }); const { page } = h;
  await page.evaluate(async () => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" };
    const db = window.__DB;
    const mk = (id, date, o) => ({ id, date, opponent: o, location: "home", team_score: 50, opponent_score: 40, visibility: "team", ...base });
    db.matches = [mk("m1", "2026-10-03", "A"), mk("m2", "2026-10-10", "B"), mk("m3", "2026-10-17", "C"), mk("m4", "2026-10-24", "D")];
    db.players = [["p1", "Ana", "Pérez"], ["p3", "Leti", "Spasojevic"], ["p4", "Bea", "Gil"], ["p5", "Cleo", "Roy"]].map((n, i) => ({ id: n[0], first_name: n[1], last_name: n[2], jersey_number: String(i + 1), active: true, ...base }));
    const z = { rebounds: 0, assists: 0, fouls: 0, made_1: 0, made_2: 0, made_3: 0 };
    db.match_player_stats = [
      // Ana anota en m1-m3 (con rebotes y faltas); m4 sin ninguna estadística de nadie
      { match_id: "m1", player_id: "p1", points: 20, rebounds: 5, assists: 3, fouls: 2, minutes: 30, made_1: 4, made_2: 6, made_3: 2 },
      { match_id: "m2", player_id: "p1", points: 10, rebounds: 2, assists: 1, fouls: 3, minutes: 25, made_1: 2, made_2: 4, made_3: 0 },
      { match_id: "m3", player_id: "p1", points: 12, rebounds: 4, assists: 0, fouls: 1, minutes: 22, made_1: 0, made_2: 6, made_3: 0 },
      // Leti: 1 canasta de 2 en m1; m2 fila con ceros explícitos; m3 sin fila; presente en los 4 partidos
      { match_id: "m1", player_id: "p3", points: 2, ...z, made_2: 1 },
      { match_id: "m2", player_id: "p3", points: 0, ...z },
      // Bea: fila de ceros en m2 pero AUSENTE (solo convocada): no jugó
      { match_id: "m2", player_id: "p4", points: 0, ...z },
      // Cleo: jugó (con minutos) en m1; presente en m2 sin fila
      { match_id: "m1", player_id: "p5", points: 4, ...z, made_2: 2, minutes: 10 },
    ];
    db.match_opponent_stats = [];
    db.trainings = []; db.events = [];
    const att = (id, m, p, s) => ({ id, match_id: m, player_id: p, status: s });
    db.attendance = [att("a1", "m1", "p3", "present"), att("a2", "m2", "p3", "late"), att("a3", "m3", "p3", "present"), att("a4", "m4", "p3", "present"), att("a5", "m2", "p4", "absent"), att("a6", "m2", "p5", "present"), att("a7", "m1", "p1", "present")];
    currentOrgId = "o1"; myRole = "admin"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    await selectSeasonTeam("2026-2027", "Senior");
  });
  await page.waitForTimeout(600);
  const rows = await page.evaluate(() => lastPlayerRows.map((r) => ({ n: r.name, gp: r.gp, pa: r.points_avg, pt: r.points_total, ra: r.rebounds_avg, fa: r.fouls_avg, m2: r.made_2_avg, m2t: r.made_2_total, mi: r.minutes_avg })));
  console.log(JSON.stringify(rows));
  const by = (n) => rows.find((r) => r.n.startsWith(n));
  const near = (a, b) => a !== null && Math.abs(a - b) < 1e-9;
  const L = by("Leti");
  ok(L.gp === 4, "Leti: PJ 4 (presente en m1-m4)");
  ok(near(L.pa, 2 / 3), "Leti: media de puntos = 2/3 (m1 2 + m2 0 + m3 0; m4 sin estadísticas de nadie no cuenta): " + L.pa);
  ok(L.pt === 2, "Leti: total 2");
  ok(near(L.ra, 0) && near(L.fa, 0), "Leti: rebotes y faltas = 0 reales (se midieron en esos partidos): " + L.ra + "/" + L.fa);
  ok(near(L.m2, 1 / 3) && L.m2t === 1, "Leti: canastas de 2 = 1/3 por partido, total 1");
  ok(L.mi === null, "Leti: minutos sin dato siguen sin dato (no se inventan ceros)");
  const A = by("Ana");
  ok(A.gp === 3 && near(A.pa, 42 / 3), "Ana: sin cambios (3 partidos, 14,0): " + A.pa);
  ok(near(A.mi, 77 / 3), "Ana: minutos sin cambios: " + A.mi);
  ok(!by("Bea"), "Bea (fila de ceros pero ausente) no aparece: no jugó");
  const C = by("Cleo");
  ok(C.gp === 2 && near(C.pa, 2), "Cleo: m1 4 pts + m2 presente sin fila (0) = 2,0: " + C.pa);
  console.log("MISSING:", JSON.stringify(await page.evaluate(() => pivotI18n.missing())).slice(0, 300));
  console.log("ERRORS:", h.errors);
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
  await h.close();
})();
