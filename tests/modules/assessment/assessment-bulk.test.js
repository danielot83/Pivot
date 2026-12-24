// Rellenar Suivi desde una tabla pegada (assessment.html). Uso: node t_assessment_bulk.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const TSV = (rows) => rows.map((r) => r.join("\t")).join("\n");
(async () => {
  const h = await open("assessment", lang, { query: "?i18n_debug=1" }); const { page } = h;
  page.on("dialog", async (d) => { await d.accept(); });
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const db = window.__DB;
    const base = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
    const names = [["Arthur", "Amândio"], ["Kyo", "Aribot"], ["Olivia", "Bocchetti"], ["Emma", "Casserly"], ["Max", "De Caro"], ["Tidiane", "Diop"], ["Ezio", "Alba"], ["Adel", "Gähwiler"], ["Valentin", "Gannevat"], ["Lucas", "Lamirand"], ["Zoárd", "Mátai"], ["Alice", "Menoubé"], ["Amaya", "Ortiz"], ["Martin", "Paez"], ["Lucas", "Riva"], ["Daniel", "Rudin"], ["Yoris", "Tixier"], ["Marco", "Varini"]];
    db.players = names.map((n, i) => ({ id: "p" + (i + 1), first_name: n[0], last_name: n[1], active: true, ...base }));
    db.players.push({ id: "p99", first_name: "Old", last_name: "Timer", active: false, ...base });
    db.teams = [{ ...base }];
    db.player_assessments = []; db.player_tracking_entries = [];
    buildForm(); buildChart();
    currentOrgId = "o1"; myRole = "admin"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed";
    try { await loadTree(); } catch (e) {}
    await loadPlayersIntoSelect();
  });
  await page.waitForTimeout(250);
  const ev = (f, a) => page.evaluate(f, a);
  const msg = () => ev(() => els.msg.textContent);
  const writes = () => ev(() => (window.__WRITES || []).filter((w) => w[0] === "insert" && w[1] === "player_tracking_entries").map((w) => w[2]));
  const paste = async (text) => { await ev((t) => { document.getElementById("bulk-paste").value = t; document.getElementById("bulk-read-btn").click(); }, text); await page.waitForTimeout(150); };
  const summary = () => ev(() => (document.getElementById("bulk-summary") || {}).innerText || "");
  const cols = () => ev(() => bulk ? bulk.cols.map((c) => [c.criterion, c.unit, c.include]) : null);
  const matched = () => ev(() => bulk ? bulk.rows.map((r) => [r.name, r.playerId]) : null);

  // --- abrir la tarjeta
  await ev(() => document.getElementById("paste-tracking-btn").click());
  ok(await ev(() => document.getElementById("bulk-card").style.display === "block"), "la tarjeta se abre desde el botón de Tracking");
  await ev(() => { document.getElementById("bulk-cancel-btn").click(); document.getElementById("paste-tracking-btn").click(); });
  ok(await ev(() => document.getElementById("bulk-card").style.display === "block"), "y desde el atajo de arriba");

  // --- errores de entrada
  await paste("");
  console.log("MSG-empty", await msg());
  await paste("solo texto sin columnas");
  console.log("MSG-nodelim", await msg());
  await paste(TSV([["Jugador", "Tiros"], ["Arthur", "x"]]).replace("Tiros", "5"));
  console.log("MSG-nohead", await msg());
  ok(await ev(() => bulk === null), "sin cabecera válida no se carga nada");

  // --- la tabla de Dani (título suelto arriba, comas decimales, guiones, nombre suelto, DeCaro pegado)
  const dani = TSV([
    ["Evaluación U10 — Resumen general"],
    ["Jugador", "Tiros /15", "Lay-up /10", "Sin balón (s)", "Bote D (s)", "Bote I (s)"],
    ["Arthur Amândio", "1", "3", "8,3", "9,6", "10,8"],
    ["Kyo Aribot", "9", "2", "8,8", "10,2", "11,7"],
    ["Olivia Bocchetti", "4", "4", "8,2", "10,9", "13,1"],
    ["Emma Casserly", "11", "7", "7,8", "7,8", "8,7"],
    ["Max DeCaro", "7", "3", "7,9", "8,6", "9,8"],
    ["Tidiane Diop", "9", "10", "7,7", "8,7", "10,6"],
    ["Ezio", "—", "—", "7,3", "8,9", "9,2"],
    ["Adel Gähwiler", "10", "7", "7,7", "8,7", "8,6"],
    ["Valentin Gannevat", "7", "3", "7,6", "9,6", "10,4"],
    ["Lucas Lamirand", "—", "—", "7,9", "9,7", "11,0"],
    ["Zoárd Mátai", "7", "0", "7,8", "8,8", "9,2"],
    ["Alice Menoubé", "5", "1", "8,3", "10,8", "12,4"],
    ["Amaya Ortiz", "6", "4", "8,6", "9,9", "10,2"],
    ["Martin Paez", "5", "5", "8,4", "10,4", "10,4"],
    ["Lucas Riva", "—", "—", "—", "—", "—"],
    ["Daniel Rudin", "3", "0", "8,4", "12,08", "9,9"],
    ["Yoris Tixier", "5", "3", "7,4", "8,7", "9,5"],
    ["Marco Varini", "—", "—", "—", "—", "—"],
  ]);
  await ev(() => { document.getElementById("bulk-date").value = "2026-11-30"; });
  await paste(dani);
  const c = await cols();
  ok(JSON.stringify(c) === JSON.stringify([["Tiros", "/15", true], ["Lay-up", "/10", true], ["Sin balón", "s", true], ["Bote D", "s", true], ["Bote I", "s", true]]), "cabeceras -> criterio + unidad: " + JSON.stringify(c));
  const m = await matched();
  ok(m.length === 16, "16 jugadores con datos (Lucas Riva y Marco Varini sin ningún valor se descartan): " + (m && m.length));
  ok(m.every((r) => r[1]), "los 16 se emparejan solos (incluye «Ezio» suelto y «Max DeCaro» sin espacio): " + JSON.stringify(m.filter((r) => !r[1])));
  ok(m.find((r) => r[0] === "Ezio")[1] === "p7" && m.find((r) => r[0] === "Max DeCaro")[1] === "p5", "Ezio -> Ezio Alba, Max DeCaro -> Max De Caro");
  const sm = await summary();
  console.log("SUMMARY", JSON.stringify(sm));
  ok(/76/.test(sm) && /16/.test(sm), "76 medidas para 16 jugadores");
  ok(/2/.test(sm), "avisa de las 2 filas sin ningún valor");
  ok(await ev(() => !document.getElementById("bulk-save-btn").disabled), "Guardar habilitado");
  console.log("PREVIEW", JSON.stringify(await ev(() => document.getElementById("bulk-preview").innerText.replace(/\s+/g, " ").slice(0, 700))));

  // --- editar unidad y desmarcar una columna antes de guardar
  await ev(() => {
    const inputs = document.querySelectorAll("#bulk-preview table")[0].querySelectorAll("tbody tr");
    inputs[0].querySelectorAll("input[type=text]")[1].value = "tiros de 15"; inputs[0].querySelectorAll("input[type=text]")[1].dispatchEvent(new Event("input", { bubbles: true }));
    const chk = inputs[4].querySelector("input[type=checkbox]"); chk.checked = false; chk.dispatchEvent(new Event("change", { bubbles: true }));
  });
  ok(/60/.test(await summary()), "al desmarcar Bote I (16) quedan 60 medidas: " + JSON.stringify(await summary()));
  await ev(() => { const chk = document.querySelectorAll("#bulk-preview table")[0].querySelectorAll("tbody tr")[4].querySelector("input[type=checkbox]"); chk.checked = true; chk.dispatchEvent(new Event("change", { bubbles: true })); });

  // --- duplicado ya guardado en esa fecha: se salta
  await ev(() => { window.__DB.player_tracking_entries = [{ id: "e1", player_id: "p1", criterion: "TIROS", unit: "tiros de 15", date: "2026-11-30", result: 2 }, { id: "e2", player_id: "p1", criterion: "Tiros", unit: "tiros de 15", date: "2026-11-01", result: 2 }]; document.getElementById("bulk-date").dispatchEvent(new Event("change")); });
  await page.waitForTimeout(150);
  ok(/75/.test(await summary()) && /1/.test(await summary()), "una medida ya guardada ese día (otra mayúscula) se salta -> 75: " + JSON.stringify(await summary()));
  await ev(() => { window.__DB.player_tracking_entries = []; });

  // --- guardar
  await ev(() => { window.__WRITES = []; document.getElementById("bulk-note").value = "Test day"; });
  await ev(() => document.getElementById("bulk-save-btn").click());
  await page.waitForTimeout(400);
  const w = await writes();
  ok(w.length === 1 && Array.isArray(w[0]) && w[0].length === 76, "un solo insert con 76 filas: " + (w[0] && w[0].length));
  const rows = w[0] || [];
  const dr = rows.find((r) => r.player_id === "p16" && r.criterion === "Bote D");
  ok(dr && dr.result === 12.08 && dr.unit === "s" && dr.date === "2026-11-30" && dr.organization_id === "o1" && dr.evaluation === "Test day", "Daniel Rudin Bote D = 12,08 s con fecha, club y nota: " + JSON.stringify(dr));
  ok(rows.find((r) => r.player_id === "p1" && r.criterion === "Tiros").unit === "tiros de 15", "la unidad editada se guarda");
  ok(!rows.some((r) => r.player_id === "p15" || r.player_id === "p18"), "Lucas Riva y Marco Varini no se guardan");
  ok(!rows.some((r) => r.player_id === "p7" && (r.criterion === "Tiros" || r.criterion === "Lay-up")), "Ezio no tiene Tiros ni Lay-up (eran —, no ceros)");
  ok(rows.some((r) => r.player_id === "p11" && r.criterion === "Lay-up" && r.result === 0), "un 0 real (Zoárd Lay-up 0) SÍ se guarda");
  ok(await ev(() => document.getElementById("bulk-card").style.display === "none"), "la tarjeta se cierra tras guardar");
  console.log("MSG-saved", await msg());

  // --- ambigüedad (dos Lucas), nombre desconocido, celda no numérica, nombre repetido, notas por fila
  await ev(() => { document.getElementById("paste-tracking-btn").click(); window.__WRITES = []; document.getElementById("bulk-date").value = "2026-12-01"; });
  await paste(TSV([["Jugador", "Sprint (s)", "Notas"], ["Lucas", "4,5", "ojo"], ["Fulano Desconocido", "4,1", ""], ["Kyo", "3*", ""], ["Kyo Aribot", "4,0", "buena salida"], ["Kyo", "4,2", ""], ["Olivia Bocchetti", "abc", ""]]));
  const m2 = await matched();
  console.log("MATCH2", JSON.stringify(m2));
  ok(!m2.find((r) => r[0] === "Lucas")[1], "«Lucas» (hay dos) NO se adivina: queda sin jugador");
  ok(!m2.find((r) => r[0] === "Fulano Desconocido")[1], "un nombre desconocido queda sin jugador");
  ok(m2.find((r) => r[0] === "Kyo Aribot")[1] === "p2", "Kyo Aribot -> p2");
  const s2 = await summary(); console.log("SUMMARY2", JSON.stringify(s2));
  ok(/3/.test(s2) && /: 1\b/.test(s2.split("\n").filter((l) => /números|numbers|nombres|nombre|nombres|nombre|nombres/.test(l) || l.indexOf("1") > -1).join("|")), "avisa de las 3 filas sin jugador y de la celda que no es número: " + JSON.stringify(s2));
  await ev(() => { const sel = document.querySelectorAll("#bulk-preview table")[1].querySelectorAll("tbody tr")[0].querySelector("select"); sel.value = "p10"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
  await ev(() => document.getElementById("bulk-save-btn").click());
  await page.waitForTimeout(400);
  const w2 = (await writes())[0] || [];
  ok(w2.length === 2, "se guardan Lucas Lamirand (asignado a mano) y Kyo (solo la primera aparición, 4,0): " + JSON.stringify(w2.map((r) => [r.player_id, r.result, r.evaluation])));
  ok(w2.find((r) => r.player_id === "p10").evaluation === "ojo" && w2.find((r) => r.player_id === "p2").evaluation === "buena salida", "la columna «Notas» va a cada medida");
  ok(w2.every((r) => r.criterion === "Sprint" && r.unit === "s"), "Sprint (s) -> criterio Sprint, unidad s");

  // --- medidas que ya existen ese día: por defecto se ACTUALIZAN (casilla marcada); desmarcada se saltan; igual valor = sin cambios
  await ev(() => { window.__DB.player_tracking_entries = [
    { id: "e10", player_id: "p2", criterion: "Salto", unit: "cm", date: "2026-12-02", result: 28 },
    { id: "e11", player_id: "p3", criterion: "salto", unit: "CM", date: "2026-12-02", result: 31 },
    { id: "e12", player_id: "p4", criterion: "Salto", unit: "cm", date: "2026-11-20", result: 20 }]; });
  await ev(() => { document.getElementById("paste-tracking-btn").click(); window.__WRITES = []; document.getElementById("bulk-date").value = "2026-12-02"; document.getElementById("bulk-date").dispatchEvent(new Event("change")); });
  await paste(TSV([["Jugador", "Salto (cm)"], ["Kyo Aribot", "30"], ["Olivia Bocchetti", "31"], ["Emma Casserly", "33"]]));
  await page.waitForTimeout(250);
  const plan = () => ev(() => { const p = bulkPlan(); return { n: p.entries.length, u: p.updates.map((x) => [x.id, x.result]), same: p.st.same, already: p.st.already }; });
  const p1 = await plan(); console.log("PLAN-upd", JSON.stringify(p1));
  ok(await ev(() => document.getElementById("bulk-update").checked), "la casilla «actualizar las que ya existen» viene marcada");
  ok(p1.n === 1 && p1.u.length === 1 && p1.u[0][0] === "e10" && p1.u[0][1] === 30 && p1.same === 1, "Emma = nueva, Kyo 28->30 = actualizar e10, Olivia 31 (igual, otra mayúscula) = sin cambios: " + JSON.stringify(p1));
  ok(/1/.test(await summary()), "el resumen cuenta lo que se actualiza");
  await ev(() => document.getElementById("bulk-save-btn").click());
  await page.waitForTimeout(400);
  const ins1 = await writes(), upd1 = await ev(() => window.__WRITES.filter((w) => w[0] === "update" && w[1] === "player_tracking_entries").map((w) => [w[2], w[3].eq]));
  ok(ins1.length === 1 && ins1[0].length === 1 && ins1[0][0].player_id === "p4" && ins1[0][0].result === 33, "se inserta solo Emma: " + JSON.stringify(ins1));
  ok(upd1.length === 1 && upd1[0][0].result === 30 && JSON.stringify(upd1[0][1]) === JSON.stringify([["id", "e10"]]), "y se actualiza solo e10 a 30 (por id): " + JSON.stringify(upd1));
  console.log("MSG-upd", await msg());
  ok(/30|actualiz|updated|mises|modifi/i.test(await msg()) || (await msg()).length > 0, "mensaje de resultado");
  // casilla desmarcada -> se saltan
  await ev(() => { document.getElementById("paste-tracking-btn").click(); window.__WRITES = []; document.getElementById("bulk-date").value = "2026-12-02"; });
  await paste(TSV([["Jugador", "Salto (cm)"], ["Kyo Aribot", "30"], ["Emma Casserly", "33"]]));
  await ev(() => { const c = document.getElementById("bulk-update"); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
  const p2 = await plan(); console.log("PLAN-skip", JSON.stringify(p2));
  ok(p2.u.length === 0 && p2.already === 1 && p2.n === 1, "con la casilla desmarcada la existente se salta (no se actualiza): " + JSON.stringify(p2));
  await ev(() => document.getElementById("bulk-save-btn").click());
  await page.waitForTimeout(300);
  ok((await ev(() => window.__WRITES.filter((w) => w[0] === "update").length)) === 0, "y no se hace ningún update");
  await ev(() => { window.__DB.player_tracking_entries = []; });

  // --- XSS: nombre y cabecera con HTML se muestran como texto
  await ev(() => { document.getElementById("paste-tracking-btn").click(); window.__x = 0; });
  await paste(TSV([["Jugador", "<img src=x onerror=window.__x=1> (s)"], ["<img src=x onerror=window.__x=2>", "5"]]));
  await page.waitForTimeout(200);
  ok(await ev(() => window.__x === 0 && !document.querySelector("#bulk-preview img")), "HTML en nombre/cabecera no se ejecuta ni crea elementos");

  // --- cambiar de equipo cierra y vacía la tarjeta
  await ev(async () => { await loadPlayersIntoSelect(); });
  ok(await ev(() => document.getElementById("bulk-card").style.display === "none" && bulk === null), "recargar jugadores (cambio de equipo) cierra la tarjeta y vacía la vista previa");

  // --- guardar con fallo de la base: el mensaje sale y la vista previa se conserva
  await ev(() => { document.getElementById("paste-tracking-btn").click(); });
  await paste(TSV([["Jugador", "Salto (cm)"], ["Kyo Aribot", "30"]]));
  await ev(() => { const orig = supabaseClient.from.bind(supabaseClient); window.__origFrom = orig; supabaseClient.from = (t) => { const b = orig(t); if (t === "player_tracking_entries") { const ins = b.insert; b.insert = () => ({ then: (res) => res({ data: null, error: { message: "boom" } }) }); } return b; }; });
  await ev(() => document.getElementById("bulk-save-btn").click());
  await page.waitForTimeout(300);
  ok(/boom/.test(await msg()) && await ev(() => bulk !== null && !document.getElementById("bulk-save-btn").disabled), "si la base falla: se avisa, no se pierde la vista previa y se puede reintentar");
  await ev(() => { supabaseClient.from = window.__origFrom; });

  console.log("MISSING:", JSON.stringify(await ev(() => pivotI18n.missing())).slice(0, 3000));
  console.log("ERRORS:", h.errors);
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
  await h.close();
})();
