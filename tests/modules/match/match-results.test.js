// Día de partido: qué se guarda al crear, editar, contar en directo, pasar lista, importar y borrar; y qué números salen. Uso: node …/match-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const lang = process.argv[2] || "en", h = await open("match", lang, { realXlsx: true }); const { page } = h;
  let answer = true, texts = []; page.on("dialog", (d) => (d.type() === "prompt" ? d.accept(texts.shift() || "") : answer ? d.accept() : d.dismiss()));
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    const P = (id, first_name, last_name, jersey_number, more) => ({ id, first_name, last_name, jersey_number, active: true, ...T, ...more });
    db.players = [P("p1", "Ana", "Pérez", "7"), P("p2", "Luc", "Martin", "9"), P("p3", "Eva", "Ruiz", "11"), P("g1", "Olga", "Antigua", "5", { active: false }), P("x1", "Otra", "Categoría", "1", { team_category: "U10" })];
    db.teams = [T]; db.profiles = []; db.match_stat_fields = [{ id: "f1", organization_id: "o1", key: "steals", label: "Steals", enabled: true, position: 0 }];
    const M = (id, date, opponent, a, b, more) => ({ id, date, opponent, location: "Pabellón", comments: "", team_score: a, opponent_score: b, visibility: "team", home_away: "home", ...T, ...more });
    db.matches = [M("m1", "2026-10-03", "Rivals", 70, 65, { match_number: 4, referee: "Ref", coaches: ["Marc", "Lea"], home_away: "away", comments: "Final", visibility: "association", language: "fr", translation_group_id: "gm1" }),
      M("m2", "2026-10-10", "Lions", 50, 61), M("m3", "2026-10-17", "Tigers", 55, 55), M("m4", "2026-10-24", null, null, null, { location: null }), M("m9", "2026-10-25", "Pequeños", 1, 0, { team_category: "U10" }), M("m8", "2026-10-26", "Ajeno", 9, 8, { organization_id: "o2", visibility: "association" })];
    db["rpc:visible_matches"] = db.matches;
    const S = (match_id, player_id, o) => ({ id: "s" + match_id + player_id, match_id, player_id, called_up: true, started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {}, ...o });
    db.match_player_stats = [S("m1", "p1", { started: true, minutes: 30, points: 20, rebounds: 5, assists: 2, fouls: 3, periods_played: 4, periods_sub: 1, made_2: 7, made_3: 2, custom_stats: { steals: 4 } }), S("m1", "g1", { points: 6, made_2: 3 }), S("m2", "p1", { points: 11, rebounds: 4 }), S("m9", "p1", { points: 99 })];
    db.match_opponent_stats = [{ id: "op1", match_id: "m1", organization_id: "o1", created_at: "x", player_name: "Bob", jersey_number: "4", started: true, minutes: 12, points: 8, rebounds: 1, assists: 0, fouls: 2, periods_played: 3, periods_sub: null, made_1: 0, made_2: 4, made_3: 0, custom_stats: { steals: 1 } }];
    db.attendance = [{ id: "a1", match_id: "m1", player_id: "p1", status: "present" }, { id: "a2", match_id: "m1", player_id: "p2", status: "coach" }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentSeason = T.season; currentTeam = T.team; currentTeamCategory = ""; currentTeamGender = T.team_gender;
    visibleCallupColumns = callupColumnDefs().map((c) => c.key); visibleOpponentColumns = opponentColumnDefs().map((c) => c.key); localStorage.setItem("pivot_match_columns", JSON.stringify(visibleCallupColumns)); localStorage.setItem("pivot_match_opponent_columns", JSON.stringify(visibleOpponentColumns));
    await loadMatchFields(); visibleCallupColumns = callupColumnDefs().map((c) => c.key); visibleOpponentColumns = opponentColumnDefs().map((c) => c.key); renderTableHeads();
    await loadTeamPlayers(); await loadMatchesList(); await loadSeasonSummary(); window.__WRITES = [];
  });
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const click = async (id) => { await page.evaluate((id) => document.getElementById(id).click(), id); await wait(); };
  const save = async () => { await page.evaluate(() => { const b = document.getElementById("save-match-btn"); b.click(); b.click(); }); await wait(300); return writes(page); };
  const details = (w) => (w.find((x) => x[1] === "replace_match_details") || [])[2];
  const openM = async (id) => { await page.evaluate((id) => openMatch(id), id); await wait(); await writes(page); };
  const cell = async (sel, v) => { await page.evaluate(([s, v]) => { const td = document.querySelector(s); td.click(); const i = td.querySelector("input"); i.value = v; i.blur(); }, [sel, v]); };
  const own = (p, f) => `#match-area td[data-player="${p}"][data-field="${f}"]`, rival = (i, f) => `#match-area td[data-opp="${i}"][data-field="${f}"]`;
  const msg = () => page.evaluate(() => document.getElementById("msg").className);

  // Lista y resumen de temporada
  same(await page.evaluate(() => [...els.matchesCard.querySelectorAll("tr[data-match-id]")].map((r) => [r.dataset.matchId, r.children[4].textContent, r.children[3].firstElementChild.className.split(" ").pop()])),
    [["m1", "70 – 65", "present-yes"], ["m2", "50 – 61", "present-no"], ["m3", "55 – 55", "present-other"], ["m4", "—", "present-unknown"], ["m8", "9 – 8", "present-yes"]], "lista: mis partidos de este equipo con marcador y resultado, y los compartidos; no los de otra categoría");
  same(await page.evaluate(() => [...els.summaryBody.children].map((r) => [...r.children].map((c) => c.textContent))), [["7", "Ana Pérez", "2", "15.5", "4.5", "1.0", "1.5", "4.0"]], "resumen de temporada: medias por partido; la columna propia, solo sobre los partidos con dato");

  // Partido nuevo
  await click("new-match-btn");
  await page.evaluate(() => { els.matchDate.value = "2026-11-07"; els.matchOpponent.value = " Bulls "; els.matchLocation.value = "Hall B"; els.matchHomeAway.value = "away"; els.matchNumber.value = "12"; els.matchReferee.value = " Zoe "; els.matchCoach1.value = " Dani "; els.matchCoach3.value = "Lea"; els.matchTeamScore.value = "0"; els.matchOpponentScore.value = "3"; els.matchComments.value = "Copa"; els.matchVisibility.value = "association"; els.matchLanguage.value = "es"; });
  await cell(own("p1", "made_1"), "2"); await cell(own("p1", "made_2"), "3"); await cell(own("p1", "made_3"), "1"); await cell(own("p1", "minutes"), "18"); await cell('#match-area td[data-player="p2"][data-custom="steals"]', "2");
  await page.evaluate(() => { const c = document.querySelector('#match-area input[data-player="p1"][data-field="called_up"]'); c.checked = true; c.dispatchEvent(new Event("change")); });
  await click("add-opponent-row-btn"); await cell(rival(0, "player_name"), " Tom "); await cell(rival(0, "jersey_number"), "00"); await cell(rival(0, "made_2"), "4"); await click("add-opponent-row-btn");
  same(await page.evaluate(() => [els.callupTotalRow, els.opponentTotalRow].map((r) => [...r.children].map((c) => c.textContent).join("|"))), await page.evaluate(() => { const row = (cols, v) => cols.map((c) => (c.key === "player" ? "TOTAL" : c.key in v ? String(v[c.key]) : ["called_up", "present", "started", "number"].includes(c.key) ? "" : c.custom ? String(v.custom || 0) : "0")).join("|"); return [row(orderedVisibleCallupColumns(), { points: 11, minutes: 18, made_1: 2, made_2: 3, made_3: 1, custom: 2 }), row(orderedVisibleOpponentColumns(), { points: 8, made_2: 4 }) + "|"]; }), "totales: los puntos salen de las canastas (2×1 + 3×2 + 1×3 = 11) y cada columna suma lo suyo");
  const n = await save();
  same(n.filter((w) => w[1] === "matches"), [["insert", "matches", { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female", date: "2026-11-07", opponent: "Bulls", location: "Hall B", comments: "Copa", home_away: "away", match_number: 12, referee: "Zoe", coaches: ["Dani", "Lea"], team_score: 0, opponent_score: 3, visibility: "association", language: "es" }]], "doble clic en Guardar crea UN partido, con todos sus datos (y un 0 es un 0)");
  const Z = { called_up: false, started: false, minutes: null, points: 0, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 0, made_3: 0, custom_stats: {} };
  same([/^new/.test(details(n).p_match_id), details(n).p_organization_id, details(n).p_player_rows, details(n).p_opponent_rows], [true, "o1", [{ player_id: "p1", ...Z, called_up: true, minutes: 18, points: 11, made_1: 2, made_2: 3, made_3: 1 }, { player_id: "p2", ...Z, custom_stats: { steals: 2 } }], [{ player_name: "Tom", jersey_number: "00", started: false, minutes: null, points: 8, rebounds: 0, assists: 0, fouls: 0, periods_played: null, periods_sub: null, made_1: 0, made_2: 4, made_3: 0, custom_stats: {} }]], "guarda solo a quien tiene algo apuntado, y del rival solo filas con nombre");
  ok(/success/.test(await msg()), "avisa de que está guardado");
  same((await save()).map((w) => w[0] + " " + w[1]), ["update matches", "rpc replace_match_details"], "guardar otra vez actualiza el mismo partido, no crea otro");

  // Abrir y guardar sin tocar nada: no se pierde nada
  await openM("m1"); const u = await save(), m = u[0];
  same([m[0], m[3], m[2].date, m[2].opponent, m[2].match_number, m[2].referee, m[2].coaches, m[2].home_away, m[2].comments, m[2].team_score, m[2].opponent_score, m[2].visibility, m[2].language, m[2].translation_group_id], ["update", { id: "m1" }, "2026-10-03", "Rivals", 4, "Ref", ["Marc", "Lea"], "away", "Final", 70, 65, "association", "fr", "gm1"], "abrir y guardar conserva los datos del partido");
  same(details(u), { p_match_id: "m1", p_organization_id: "o1", p_player_rows: [{ player_id: "p1", ...Z, called_up: true, started: true, minutes: 30, points: 20, rebounds: 5, assists: 2, fouls: 3, periods_played: 4, periods_sub: 1, made_2: 7, made_3: 2, custom_stats: { steals: 4 } }, { player_id: "g1", ...Z, called_up: true, points: 6, made_2: 3 }], p_opponent_rows: [{ player_name: "Bob", jersey_number: "4", started: true, minutes: 12, points: 8, rebounds: 1, assists: 0, fouls: 2, periods_played: 3, periods_sub: null, made_1: 0, made_2: 4, made_3: 0, custom_stats: { steals: 1 } }] }, "y las estadísticas, incluidas las de quien ya no está en la plantilla");

  // Presencia: el mismo ciclo que Asistencia
  await openM("m1"); const badge = async (p) => { await page.evaluate((p) => document.querySelector(`button.present-badge[data-player="${p}"]`).click(), p); await wait(120); return writes(page); };
  same([await badge("p1"), await badge("p3")], [[["update", "attendance", { status: "absent" }, { id: "a1" }]], [["insert", "attendance", { organization_id: "o1", player_id: "p3", status: "present", created_by: "u1", match_id: "m1" }]]], "un clic cambia solo esa marca; sin marca, la crea");
  await page.evaluate(() => { document.querySelector('button.present-badge[data-player="p2"]').dataset.status = "ot"; }); same(await badge("p2"), [["delete", "attendance", null, { id: "a2" }]], "al final del ciclo se borra la marca");

  // Cuadrícula de periodos
  await openM("m1"); await click("periods-grid-btn");
  await page.evaluate(() => { const c = (p, i) => document.querySelector(`#pg-table tr[data-pid="${p}"] .pg-cell[data-i="${i}"]`).click(); c("p1", 0); c("p1", 1); c("p1", 2); c("p1", 2); c("g1", 0); document.getElementById("pg-apply").click(); });
  same(await page.evaluate(() => ["p1", "g1", "p2"].map((p) => [statsByPlayer[p].periods_played, statsByPlayer[p].periods_sub])), [[2, 1], [1, null], [null, null]], "cuadrícula: X = periodo jugado, ● = entra de cambio");

  // Contador en directo
  await openM("m2"); await click("live-btn");
  await page.evaluate(() => { const q = (s) => document.querySelector("#lv-overlay " + s).click(), act = (a) => q(`[data-act="${a}"]`); q('.lv-p[data-pid="p3"]'); act("made_3"); act("made_2"); act("rebounds"); act("fouls"); q("#lv-undo"); q('.lv-p[data-pid="p1"]'); act("made_1"); });
  const draft = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("pivot-live-o1-m2")); return [d.log.length, d.stats.p3.points]; }); await click("lv-done");
  same([draft, await page.evaluate(() => [["p3", "p1"].map((p) => { const s = statsByPlayer[p]; return [s.called_up, s.points, s.made_1, s.made_2, s.made_3, s.rebounds, s.fouls]; }), localStorage.getItem("pivot-live-o1-m2")])], [[4, 5], [[[true, 5, 0, 1, 1, 1, 0], [true, 12, 1, 0, 0, 4, 0]], null]], "contador: suma, deshace, convoca solo, guarda borrador y lo borra al terminar");
  await click("live-btn"); await page.evaluate(() => { document.querySelector('#lv-overlay .lv-p[data-pid="p2"]').click(); document.querySelector('#lv-overlay [data-act="made_2"]').click(); }); await page.keyboard.press("Escape"); await openM("m2");
  const lost = await page.evaluate(() => statsByPlayer.p2.points); await click("live-btn"); same([lost, await page.evaluate(() => statsByPlayer.p2.points)], [0, 2], "si se cierra a medias, al volver recupera lo contado"); await click("lv-done");

  // Invitado para un partido
  await openM("m1"); texts = ["Nora", "Invitada", "77"]; await page.evaluate(() => { window.pivotEnsureDataNotice = async () => true; }); await click("add-own-player-btn"); await wait(300);
  same(await writes(page), [["insert", "players", { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female", first_name: "Nora", last_name: "Invitada", jersey_number: "77", active: false, guest: true }]], "jugadora invitada: se crea fuera de la plantilla normal");
  ok(details(await save()).p_player_rows.some((r) => /^new/.test(r.player_id) && r.called_up), "y queda convocada en este partido");

  // Importar: suma a lo que había, marca presencias y solo rellena lo vacío
  await openM("m1"); await page.evaluate(() => { window.__imp = importParsedStatsIntoMatch([{ player_id: "p1", points: 25 }, { player_id: "p3", points: 4, custom_stats: { steals: 1 } }], [{ player_name: "bob", points: 10 }, { player_name: "Max", points: 2 }], { date: "2026-10-04", opponent: "NO", referee: "NO", comments: "NO", team_score: 1 }, ["Desconocida"]); }); await wait();
  await click("match-target-confirm"); await wait(300); const im = await writes(page), d = details(im);
  same([d.p_match_id, d.p_player_rows.map((r) => [r.player_id, r.points, r.rebounds, r.started, r.called_up, r.custom_stats]), d.p_opponent_rows.map((r) => [r.player_name, r.points, r.fouls])], ["m1", [["p1", 25, 5, true, true, { steals: 4 }], ["g1", 6, 0, false, true, {}], ["p3", 4, undefined, false, true, { steals: 1 }]].map((r) => r.map((x) => (x === undefined ? null : x))), [["Bob", 10, 2], ["Max", 2, undefined]].map((r) => r.map((x) => (x === undefined ? null : x)))], "importar cambia lo que trae el archivo y respeta el resto (el rival se reconoce aunque cambie la mayúscula)");
  same(im.filter((w) => w[1] !== "replace_match_details"), [["update", "attendance", { status: "present" }, { id: "a1" }], ["insert", "attendance", [{ organization_id: "o1", player_id: "p3", status: "present", created_by: "u1", match_id: "m1" }]], ["update", "matches", { date: "2026-10-04" }, { id: "m1" }]], "presentes quienes están en el archivo, sin tocar a quien hizo de entrenador; de los datos generales solo cambia la fecha");
  ok(/Desconocida/.test(await page.evaluate(() => document.getElementById("msg").textContent)), "avisa de quien no está en la plantilla");
  await click("new-match-btn"); await click("import-stats-btn"); ok(await page.evaluate(() => !!document.getElementById("save-first-confirm")), "con un partido sin guardar, pide guardarlo antes"); await click("save-first-cancel");

  // Añadir o quitar una columna propia con cosas sin guardar: no se pierde nada (antes se volvía a leer el partido)
  const addCol = async (who, label) => { await page.evaluate(([w, l]) => { document.getElementById(w + "-add-field-input").value = l; document.getElementById(w + "-add-field-btn").click(); }, [who, label]); await wait(); return writes(page); };
  const typed = () => page.evaluate(() => [els.matchReferee.value, els.matchTeamScore.value, statsByPlayer.p2.points, opponentStats[0].points, document.querySelector('#match-area td[data-player="p2"][data-field="points"]').textContent, document.querySelector('#match-area td[data-opp="0"][data-field="points"]').textContent, document.getElementById("msg").className.includes("error")]);
  await openM("m1"); await page.evaluate(() => { els.matchReferee.value = "Sin guardar"; els.matchTeamScore.value = "88"; }); await cell(own("p2", "points"), "9"); await cell(rival(0, "points"), "33");
  const T9 = ["Sin guardar", "88", 9, 33, "9", "33", false];
  same([await addCol("callup", "Pérdidas de balón"), await typed()], [[["insert", "match_stat_fields", { organization_id: "o1", key: "perdidas_de_balon", label: "Pérdidas de balón", position: 1 }]], T9], "añadir una columna propia no borra lo que aún no se ha guardado");
  same([(await addCol("opponent", "Tapones")).length, await typed()], [1, T9], "tampoco desde la tabla del rival");
  for (const who of ["callup", "opponent"]) { await page.evaluate((w) => [...document.querySelectorAll(`#${w}-columns-panel button`)].find((b) => b.textContent === "✕").click(), who); await wait(); same([await writes(page), await typed()], [[["delete", "match_stat_fields", null, { id: "f1" }]], T9], "ni al quitar una columna (" + who + ")"); }
  await page.evaluate(() => { els.matchArea.classList.remove("open"); currentMatchId = null; statsByPlayer = {}; opponentStats = []; hideMessage(); }); same([(await addCol("callup", "Otra")).length, await page.evaluate(() => document.getElementById("msg").className.includes("error"))], [1, false], "sin ningún partido abierto también se puede añadir, sin aviso de error");
  ok(await page.evaluate(() => els.summaryHead.querySelectorAll("th").length === els.summaryBody.firstElementChild.children.length), "el resumen de temporada tiene tantas celdas como columnas");

  // Cada partido nuevo, su cuadrícula y su borrador del contador
  const grid = async (tap) => { await click("periods-grid-btn"); const v = await page.evaluate((tap) => { const c = () => document.querySelector('#pg-table tr[data-pid="p1"] .pg-cell'); if (tap) c().click(); const t = c().textContent; document.getElementById(tap ? "pg-apply" : "pg-cancel").click(); return t; }, tap); await wait(50); return v; };
  await click("new-match-btn"); const g1 = await grid(true); await click("new-match-btn"); const g2 = await grid(false);
  await grid(true); await click("live-btn"); await page.evaluate(() => { document.querySelector('#lv-overlay .lv-p[data-pid="p1"]').click(); document.querySelector('#lv-overlay [data-act="made_2"]').click(); }); await page.keyboard.press("Escape"); await save(); const g3 = await grid(false);
  const keys = await page.evaluate(() => [localStorage.getItem("pivot-live-o1-new"), !!localStorage.getItem("pivot-live-o1-" + currentMatchId)]); await click("new-match-btn");
  same([g1, g2, g3, await grid(false), keys], ["X", "", "X", "", [null, true]], "un partido nuevo empieza con la cuadrícula vacía; al guardarlo conserva la suya y su borrador, y no pasan al siguiente");

  // Partido ajeno, borrar
  await openM("m8"); same(await page.evaluate(() => [document.getElementById("save-match-btn").style.display, document.getElementById("delete-match-btn").style.display, els.matchOpponent.disabled, document.querySelector("button.present-badge[data-player]").disabled]), ["none", "none", true, true], "un partido de otro club se ve pero no se puede tocar");
  await openM("m2"); answer = false; await click("delete-match-btn"); same(await writes(page), [], "borrar pide confirmación"); answer = true; await click("delete-match-btn"); same(await writes(page), [["delete", "matches", null, { id: "m2" }]], "y borra solo ese partido");

  // Salidas
  await openM("m1"); for (const [id, re] of [["export-pdf-btn", /Rivals_2026-10-03\.pdf$/], ["export-blank-pdf-btn", /\.pdf$/]]) { const [f] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }).catch(() => null), page.evaluate((id) => document.getElementById(id).click(), id)]); ok(f && re.test(f.suggestedFilename()) && require("fs").statSync(await f.path()).size > 3000, "PDF: " + (f && f.suggestedFilename())); }
  await page.evaluate(() => buildMatchExcelTemplate()); ok(/\.xlsx$/.test(await page.evaluate(() => window.__xlsx || "")), "plantilla de Excel");
  await commonChecks(h); await finish(h);
})().catch((e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" ")); process.exit(1); });
