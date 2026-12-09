// PDF de sesión (training.html): el verso lleva el formulario «después de la sesión» con las mismas preguntas que la app
// (traducidas) y lo contestado marcado; el programa lleva un resumen de la descripción del ejercicio cuando no hay puntos clave.
// Uso: PIVOT_ROOT=<app> node t_training_pdf_form.js [en|fr|es]
const { open } = require("./harness");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const lang = process.argv[2] || "es";
  const h = await open("training", lang, { query: "?i18n_debug=1" }); const { page } = h;
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.players = [{ id: "p1", first_name: "Ana", last_name: "Pérez", active: true, ...base }];
    db["rpc:visible_exercises"] = [
      { id: "x1", name: "3-man weave", number: 1, categories: ["Passing"], material: ["Balls"], objectives: ["Passing"], description: "Tres jugadores corren en abanico pasando el balón sin bote hasta terminar en bandeja.", variants: "", diagram: null, difficulty: 2, language: "en", favorite: false, age: ["U12"], created_by: "u1", organization_id: "o1", visibility: "team" },
      { id: "x2", name: "Layups", number: 2, categories: ["Shooting"], material: ["Balls"], objectives: ["Finish"], description: "", variants: "", diagram: null, difficulty: 1, language: "en", favorite: false, age: ["U10"], created_by: "u1", organization_id: "o1", visibility: "team" },
    ];
    db["rpc:visible_trainings"] = []; db.profiles = [{ id: "u1", full_name: "Dani O" }];
    currentOrgId = "o1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentUserId = "u1";
    currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    await loadExerciseOptions(); await loadTeamPlayers(); await loadTrainingsList();
    newTraining(); els.title.value = "T"; els.date.value = "2026-10-05";
    addExerciseToSession("x1"); addExerciseToSession("x2");
    sessionExercises[0].fb = { verdict: "adjust", reasons: ["too_easy"], note: "" };
    sessionAnswers = { goal: "yes", energy: 4, minutes: 80, incidents: ["court"] };
    renderSessionTable();
  });
  const out = await page.evaluate(async () => {
    const texts = []; const Orig = window.jspdf.jsPDF;
    window.jspdf.jsPDF = function (...a) { const d = new Orig(...a); const tx = d.text.bind(d); d.text = (s, ...r) => { texts.push(Array.isArray(s) ? s.join("/") : String(s)); return tx(s, ...r); }; d.save = (n) => { texts.push("FILE:" + n); }; window.__lastDoc = d; return d; };
    window.jspdf.jsPDF.prototype = Orig.prototype;
    try { await exportToPdf(); } catch (e) { texts.push("EXC:" + e.message); }
    const L = { q: FB_QUESTIONS()[0].label, e: _t("Energy and attitude of the group"), v: FB_VERDICTS()[1][1].replace(/^\S+\s/, ""), ex: _t("How did each exercise go?").toUpperCase() };
    return { texts, L };
  });
  if (process.env.PDF_OUT) require("fs").writeFileSync(`${process.env.PDF_OUT}/training_form_${lang}.pdf`, Buffer.from((await page.evaluate(() => window.__lastDoc.output("datauristring"))).split(",")[1], "base64"));
  const all = out.texts.join("\n");
  ok(!/EXC:/.test(all), "sin excepciones al exportar: " + (all.match(/EXC:.*/) || [""])[0]);
  ok(all.includes(out.L.q), "pregunta rápida traducida en el PDF: " + out.L.q);
  ok(all.includes(out.L.e), "energía y actitud: " + out.L.e);
  ok(all.includes(out.L.ex), "bloque «cada ejercicio»: " + out.L.ex);
  ok(all.includes(out.L.v), "veredicto sin símbolo: " + out.L.v);
  ok(!/[✓✕]/.test(all), "sin símbolos que Helvetica no tiene");
  ok(/Tres jugadores corren/.test(all), "descripción del ejercicio en el programa (sin puntos clave)");
  ok(/3-man weave/.test(all), "nombre del ejercicio");
  if (lang !== "en") ok(!/After the session|Description, key points/.test(all), "títulos nuevos traducidos");
  ok(h.errors.length === 0, "sin errores JS " + JSON.stringify(h.errors));
  await h.close(); console.log(fails ? "FALLOS: " + fails : "TODO OK"); process.exit(fails ? 1 : 0);
})();
