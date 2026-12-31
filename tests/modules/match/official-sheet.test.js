// Partido oficial: el lector del acta, la función «basketplan» de Supabase (con una web de mentira) y cómo se rellena el partido. Todo inventado.
// Uso: node …/official-sheet.test.js [en|fr|es]
const fs = require("fs"), path = require("path"), { ROOT } = require("../../helpers/paths");
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks"), sheet = require("../../helpers/match-sheet");
(async () => {
  const lang = process.argv[2] || "en";
  const five = (l) => l.map(([lic, name, n, more]) => ({ lic, name, n, ...more }));
  const game = (more) => ({ number: "26-01234", date: "05/12/2026", competition: "U16F TEST 26/27", referees: ["SIFFLET, A.", "CARTON, B."], teams: [
    { name: "CLUB TEST U16F", players: five([["101", "(CAP) PÉREZ, A.", 7, { five: true, fouls: ["P2", "P"] }], ["102", "MARTIN, L.", 9, { five: true, fouls: ["T1"] }], ["103", "RUIZ, E.", 11, { five: true }], ["104", "NOVA, Z.", 2, { five: true }], ["105", "BANC, I.", 5, { five: true }], ["106", "SOLO, M.", 6, { in: false }]]),
      baskets: [[7, 3], [2, 2], [9, 1], [9, 1], [7, 2], ...Array(16).fill([11, 2]), [7, 1]] },
    { name: "RIVALES U16F", players: five([["901", "SECRETO, X.", 2, { five: true, fouls: ["P"] }], ["902", "OCULTO, Y.", 41, { five: true }], ["903", "TRES, T.", 8, { five: true }], ["904", "CUATRO, C.", 10, { five: true }], ["905", "CINCO, D.", 12, { five: true }]]), baskets: [[2, 2], [41, 3], [2, 1], [8, 2]] }], ...more });

  // ---- La función de Supabase
  const F = await import("data:text/javascript," + encodeURIComponent(fs.readFileSync(path.join(ROOT, "database/functions/basketplan.ts"), "utf8")));
  const row = (id, name, more) => `<PersonGameRow playerId="${id}" playerName="${name}" isStartLineup="false" ${more}/>`;
  const xml = `<basketplan><gameOverView><GameOverView gameDate="2026-12-05 14:00" homeTeamName="Rivales &amp; Co" guestTeamName="Club Test U16F" homeResult="8" guestResult="42" leagueName="U16F Test" locationLabel="Sala (Lausanne)" referee_1Name="Sifflet Anna" referee_1Mail="secreto@example.org" referee_1LicenceNumber="055555"><homeTeamRows>${row(1, "Secreto Xavi", 'playerNrThisGame="2" points="3"')}</homeTeamRows><guestTeamRows>${row(2, "Pérez Ana", 'playerNrThisGame="7" points="6"')}${row(3, "Nova Zoe", 'points="2"')}</guestTeamRows></GameOverView></gameOverView><title><String>Spiel:26-01234</String></title></basketplan>`;
  const html = (pdf) => `<a href="showPerson.do?personId=2" class="x">Pérez Ana</a></td><td class="y">\n 800101 \n</td><a href="showPerson.do?personId=3">Nova Zoe</a></td><td>800104</td><a href="${pdf}">Scoresheet</a>`;
  const asked = [], site = (o = {}) => async (url, opts) => {
    asked.push(url);
    if (url.includes("is_platform_controller")) return new Response(JSON.stringify(o.who ?? true));
    if (url.endsWith(".pdf")) return o.noPdf ? new Response("", { status: 404 }) : new Response(new Uint8Array([37, 80, 68, 70]));
    return new Response(url.includes("xmlView") ? o.xml ?? xml : html(o.pdf ?? "/basketplan_static/scoresheets/26_27/U16/1_ab.pdf"), { status: o.status || 200 });
  };
  const ask = async (body, o, headers = { authorization: "Bearer x", apikey: "k" }) => { asked.length = 0; const r = await F.handle(new Request("https://x/f", { method: "POST", headers: { origin: "https://playpivot.app", ...headers }, body: JSON.stringify(body) }), { SUPABASE_URL: "https://db" }, site(o)); return [r.status, await r.json()]; };
  same([(await ask({ game: "5" }, {}, {}))[0], (await ask({ game: "5" }, { who: false }))[0], asked.length], [401, 403, 1], "función: sin sesión o sin permiso no contesta ni visita Basketplan");
  same([(await ask({ game: "5&x=1" }))[0], (await ask({ game: "https://evil.ch" }))[0], (await ask({}))[0], asked.length], [400, 400, 400, 1], "función: solo acepta un número de partido");
  const [st, good] = await ask({ game: "777" });
  same([st, asked.slice(1)], [200, ["https://www.basketplan.ch/showGameOverview.do?gameId=777&xmlView=true", "https://www.basketplan.ch/showGameOverview.do?gameId=777", "https://www.basketplan.ch/basketplan_static/scoresheets/26_27/U16/1_ab.pdf"]], "función: pide ese partido y su acta, y nada más");
  ok(!JSON.stringify(good).includes("secreto@") && !JSON.stringify(good).includes("055555") && good.pdf === "JVBERg==", "función: sin correos ni licencias de los árbitros; el acta va dentro");
  same([good.game.number, good.game.date, good.game.sides[0].name, good.game.sides[1].players.map((p) => [p.licence, p.number, p.points, p.rebounds])], ["26-01234", "2026-12-05", "Rivales & Co", [["800101", "7", 6, null], ["800104", null, 2, null]]], "función: licencias y puntos; lo que nadie apuntó queda vacío, no a cero");
  same([(await ask({ game: "1" }, { xml: "<nada/>" }))[0], (await ask({ game: "1" }, { status: 500 }))[0], (await ask({ game: "1" }, { noPdf: true }))[1].pdf, (await ask({ game: "1" }, { pdf: "/basketplan_static/scoresheets/../../x.pdf" }))[1].pdf, asked.length], [404, 502, null, null, 3], "función: partido que no existe, web caída, sin acta y dirección rara");

  // ---- La página
  const h = await open("match", lang, {}), { page } = h; let answer = true, dialogs = 0; page.on("dialog", (d) => { dialogs++; answer ? d.accept() : d.dismiss(); });
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: "U16", team_gender: "Female" }, db = window.__DB;
    const P = (id, first_name, last_name, jersey_number, license_number) => ({ id, first_name, last_name, jersey_number, license_number, active: true, ...T });
    db.players = [P("p1", "Ana", "Pérez", "70", "800101"), P("p2", "Lucie", "Martin", "9", null), P("p3", "Eva", "Ruiz", "11", "800.103"), P("p5", "Inès", "Banc", "5", null), P("p6", "Mia", "Solo", "6", null), P("p7", "Lea", "Fuera", "2", null)];
    db.match_stat_fields = [{ id: "f1", organization_id: "o1", key: "steals", label: "Steals", enabled: true, position: 0 }]; db.matches = []; db["rpc:visible_matches"] = db.matches;
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentSeason = T.season; currentTeam = T.team; currentTeamCategory = "U16"; currentTeamGender = T.team_gender;
    await loadMatchFields(); renderTableHeads(); await loadTeamPlayers(); await loadMatchesList(); window.__WRITES = [];
  });
  const click = async (id, ms = 150) => { await page.evaluate((id) => document.getElementById(id).click(), id); await page.waitForTimeout(ms); };
  const seen = (id) => page.evaluate((id) => document.getElementById(id).offsetParent !== null, id);
  const result = () => page.evaluate(() => document.getElementById("official-result").textContent.replace(/\s+/g, " ").trim());
  const upload = async (bytes) => { const turn = await page.evaluate(() => officialTurn); await page.setInputFiles("#official-pdf-input", { name: "acta.pdf", mimeType: "application/pdf", buffer: bytes }); await page.waitForFunction((n) => officialTurn > n && !document.getElementById("official-pdf-btn").disabled, turn, { timeout: 15000 }); await page.waitForTimeout(150); };
  const own = () => page.evaluate(() => Object.fromEntries(Object.entries(statsByPlayer).map(([id, s]) => [id, [s.called_up, s.started, s.points, s.made_1, s.made_2, s.made_3, s.fouls]])));
  const form = () => page.evaluate(() => [els.matchDate.value, els.matchOpponent.value, els.matchHomeAway.value, els.matchComments.value, els.matchTeamScore.value, els.matchOpponentScore.value]);

  await click("new-match-btn");
  same([await seen("kind-own-btn"), await seen("official-box"), await page.getAttribute("#kind-own-btn", "aria-pressed")], [true, false, "true"], "partido nuevo: pregunta el tipo, y de entrada es sin acta, como siempre");
  await click("kind-official-btn"); same([await seen("official-pdf-btn"), await seen("official-link")], [true, false], "oficial: cualquiera puede usar el PDF; el enlace, solo la cuenta de la plataforma");

  const real = sheet(game());
  same(await page.evaluate((t) => pivotSheetFromTexts(t).sides.map((s) => [s.score, s.players.map((p) => [p.name, p.number, p.started, p.fouls, p.points, p.made_1, p.made_2, p.made_3])]), real.texts), [
    [42, [["PÉREZ, A.", "7", true, 2, 6, 1, 1, 1], ["MARTIN, L.", "9", true, 1, 2, 2, 0, 0], ["RUIZ, E.", "11", true, 0, 32, 0, 16, 0], ["NOVA, Z.", "2", true, 0, 2, 0, 1, 0], ["BANC, I.", "5", true, 0, 0, 0, 0, 0], ["SOLO, M.", "6", false, 0, 0, 0, 0, 0]]],
    [8, [["SECRETO, X.", "2", true, 1, 3, 1, 1, 0], ["OCULTO, Y.", "41", true, 0, 3, 0, 0, 1], ["TRES, T.", "8", true, 0, 2, 0, 1, 0], ["CUATRO, C.", "10", true, 0, 0, 0, 0, 0], ["CINCO, D.", "12", true, 0, 0, 0, 0, 0]]]], "acta: canastas de 1, 2 y 3, faltas y quinteto, también con los dorsales 2 y 41 junto a los números impresos");
  await upload(real.pdf);
  same(await form(), ["2026-12-05", "Rivales U16F", "home", "U16F TEST 26/27 · 26-01234", "42", "8"], "PDF: fecha, rival, casa, competición y resultado");
  same(await own(), { p1: [true, true, 6, 1, 1, 1, 2], p2: [true, true, 2, 2, 0, 0, 1], p3: [true, true, 32, 0, 16, 0, 0], p5: [true, true, 0, 0, 0, 0, 0], p6: [true, false, 0, 0, 0, 0, 0], p7: [false, false, 0, 0, 0, 0, 0] }, "PDF: cada jugadora con lo suyo, por licencia o por nombre; el dorsal solo no basta (la 2 del acta no es Lea)");
  const said = await result(); ok(said.includes("NOVA, Z.") && !/SECRETO|OCULTO/.test(said) && /5\D+6/.test(said), "avisa de quién no está en la plantilla: " + said);
  ok(!/SECRETO|OCULTO|TRES, T/i.test(await page.evaluate(() => JSON.stringify([opponentStats, document.getElementById("match-area").innerHTML]))), "de las rivales no queda ningún nombre");
  same(await writes(page), [], "todavía no se ha guardado nada");
  await click("save-match-btn", 400); const w = await writes(page), saved = w.find((x) => x[1] === "replace_match_details")[2];
  same([w.find((x) => x[1] === "matches")[2].comments, saved.p_player_rows.length, saved.p_opponent_rows.map((r) => [r.player_name, r.jersey_number, r.points])], ["U16F TEST 26/27 · 26-01234", 5, [["#2", "2", 3], ["#41", "41", 3], ["#8", "8", 2], ["#10", "10", 0], ["#12", "12", 0]]], "guardar: el partido entero, y las rivales solo con su dorsal");

  // Con cosas ya escritas pregunta antes; decir que no lo deja como estaba
  dialogs = 0; answer = false; const before = await own(); await page.evaluate(() => { statsByPlayer.p1.points = 99; }); await upload(real.pdf);
  same([dialogs, (await own()).p1[2]], [1, 99], "con números puestos pregunta, y con «no» no toca nada"); answer = true;
  await page.evaluate(() => { statsByPlayer.p1.rebounds = 7; }); await upload(real.pdf); same([await own(), await page.evaluate(() => statsByPlayer.p1.rebounds)], [before, 7], "con «sí» pone los oficiales y conserva lo que el acta no dice (rebotes)");

  // Lo que no es un acta, un acta que no cuadra y un equipo que no se reconoce
  await click("new-match-btn"); same([await seen("official-box"), await result()], [false, ""], "otro partido nuevo empieza limpio"); await click("kind-official-btn");
  await upload(Buffer.from("esto no es un PDF")); ok(await page.evaluate(() => document.getElementById("msg").className.includes("error") && !els.matchOpponent.value), "un archivo que no es un acta: lo dice y no toca el partido");
  const wrong = game(); wrong.teams[0].score = 50; await upload(sheet(wrong).pdf); ok(await page.evaluate(() => document.querySelectorAll("#official-result li").length) === 2, "si los puntos no suman el resultado, avisa: " + await result());
  await click("new-match-btn"); await click("kind-official-btn"); await page.evaluate(() => { window.__P = teamPlayers; teamPlayers = teamPlayers.slice(0, 1); }); await upload(real.pdf);
  same(await page.evaluate(() => [...document.querySelectorAll("#official-result button")].map((b) => b.textContent)), ["CLUB TEST U16F", "RIVALES U16F"], "si casi no conoce a nadie, pregunta cuál es tu equipo");
  await page.evaluate(() => document.querySelectorAll("#official-result button")[1].click()); await page.waitForTimeout(150); same((await form()).slice(1, 3).concat((await form()).slice(4)), ["Club Test U16F", "away", "8", "42"], "y con la visitante, el partido es fuera y el marcador se da la vuelta");
  await page.evaluate(() => { teamPlayers = window.__P; });

  // El enlace
  await page.evaluate(() => { isPlatformController = true; window.__CALLS = []; supabaseClient.functions = { invoke: async (n, o) => { __CALLS.push([n, o.body]); await new Promise((r) => setTimeout(r, 60)); return window.__ANSWER; } }; });
  await click("new-match-btn"); await click("kind-official-btn"); ok(await seen("official-link"), "la cuenta de la plataforma ve el enlace");
  await click("official-read-btn"); same(await page.evaluate(() => __CALLS.length), 0, "sin un enlace de Basketplan no se pide nada");
  const web = { ...good.game, sides: [good.game.sides[1], good.game.sides[0]].map((s, i) => ({ ...s, score: i ? 8 : 42 })) };
  web.sides[0].players[0] = { ...web.sides[0].players[0], minutes: 21, steals: 4, rebounds: 5 };
  await page.evaluate(([game, pdf]) => { window.__ANSWER = { data: { game, pdf }, error: null }; els.matchComments.value = ""; }, [web, real.pdf.toString("base64")]);
  await page.fill("#official-link", "https://www.basketplan.ch/showGameOverview.do?gameId=777"); await page.evaluate(() => { const b = document.getElementById("official-read-btn"); b.click(); b.click(); }); await page.waitForFunction(() => document.querySelector("#official-result strong"), null, { timeout: 15000 });
  same(await page.evaluate(() => [__CALLS, statsByPlayer.p1.minutes, statsByPlayer.p1.rebounds, statsByPlayer.p1.custom_stats, statsByPlayer.p1.made_3, statsByPlayer.p1.fouls, els.matchLocation.value, els.matchReferee.value]), [[["basketplan", { game: "777" }]], 21, 5, { steals: 4 }, 1, 2, "Sala (Lausanne)", "Sifflet Anna"], "enlace: una sola petición; se juntan la web (minutos, rebotes, robos) y el acta (triples, faltas)");
  await page.evaluate(() => { const g = window.__ANSWER.data.game; window.__ANSWER = { data: { game: { ...g, sides: g.sides.map((s) => ({ ...s, score: null, players: [] })) }, pdf: null }, error: null }; }); await click("new-match-btn"); await click("kind-official-btn"); await page.fill("#official-link", "777777"); await click("official-read-btn", 300);
  await page.evaluate(() => document.querySelector("#official-result button").click()); await page.waitForTimeout(150); same([(await form()).slice(4), (await form())[0]], [["", ""], "2026-12-05"], "un partido que aún no se ha jugado: solo los datos, sin 0 – 0");
  await page.evaluate(() => { window.__ANSWER = { data: null, error: { context: new Response('{"error":"not_found"}') } }; }); await click("official-read-btn", 300); ok(await page.evaluate(() => document.getElementById("msg").className.includes("error") && !document.getElementById("official-read-btn").disabled), "un partido que no existe: lo dice y deja probar otra vez");
  await commonChecks(h); await finish(h);
})();
