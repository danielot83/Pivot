// Mini resumen del ejercicio (step102): campo en el formulario, bloque SUMMARY en el prompt de IA (generar y leer, con alias FR/ES),
// "Copiar mi último ejercicio", guardado y duplicado. Uso: PIVOT_ROOT=<app> node t_exercise_summary.js [en|fr|es]
const { open } = require("../../helpers/harness");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const lang = process.argv[2] || "es";
  const h = await open("exercises", lang, { query: "?i18n_debug=1" }); const { page } = h;
  await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    const db = window.__DB; const out = {};
    db["rpc:visible_exercises"] = []; db.exercise_favorites = []; db.profiles = [];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin";
    await loadExercises(); newExercise();
    out.hasField = !!document.getElementById("ex-summary");
    out.template = AI_BLOCK_TEMPLATE;
    out.maxlength = document.getElementById("ex-summary").maxLength;
    const mk = (label) => `NAME: Drill\nCATEGORY: Passing\nDIFFICULTY: 2\nOBJECTIVES:\nPasar\n${label}:\nDos filas pasan y tiran.\nSegunda frase.\nDESCRIPTION:\nLargo texto\nVARIANTS:\nUna`;
    out.parsed = ["SUMMARY", "RÉSUMÉ", "MINI RESUMEN"].map((l) => parseBlock(mk(l)).summary);
    out.noSummary = parseBlock("NAME: X\nDESCRIPTION:\nabc").summary;
    out.long = parseBlock("NAME: X\nSUMMARY:\n" + "a ".repeat(300)).summary.length;
    out.block = formatExerciseAsBlock({ number: 3, name: "N", summary: "Resumen X", description: "D" });
    applyParsedData(parseBlock(mk("SUMMARY"))); out.field = els.summary.value;
    els.name.value = "Closeout"; await saveExercise();
    out.writes = JSON.parse(JSON.stringify(window.__WRITES || []));
    out.draft = collectDraft().summary;
    return out;
  });
  ok(r.hasField && r.maxlength === 240, "campo «Mini resumen» con límite de 240");
  ok(/SUMMARY:/.test(r.template) && r.template.indexOf("SUMMARY:") < r.template.indexOf("DESCRIPTION:"), "el prompt de IA pide SUMMARY (antes de DESCRIPTION)");
  ok(/200 characters/.test(r.template), "el prompt limita el mini resumen");
  ok(r.parsed.every((x) => x === "Dos filas pasan y tiran. Segunda frase."), "se lee con SUMMARY / RÉSUMÉ / MINI RESUMEN: " + JSON.stringify(r.parsed));
  ok(r.noSummary === "", "sin SUMMARY → vacío (ejercicio antiguo o IA que no lo da)");
  ok(r.long <= 240, "máximo 240 caracteres al leer: " + r.long);
  ok(/SUMMARY:\nResumen X\nDESCRIPTION:/.test(r.block), "«Copiar mi último ejercicio» incluye SUMMARY");
  ok(r.field === "Dos filas pasan y tiran. Segunda frase.", "«Fill from AI reply» rellena el campo");
  const ins = r.writes.find((w) => w[0] === "insert" && w[1] === "exercises");
  ok(ins && ins[2].summary === "Dos filas pasan y tiran. Segunda frase.", "se guarda en la columna summary: " + JSON.stringify(ins && ins[2].summary));
  ok(r.draft === "Dos filas pasan y tiran. Segunda frase.", "el borrador automático lo recuerda");
  ok(h.errors.length === 0, "sin errores JS " + JSON.stringify(h.errors));
  if (lang !== "en") { const t = await page.evaluate(() => document.querySelector('label[for="ex-summary"]').textContent); ok(t !== "Mini summary", "etiqueta traducida: " + t); }
  await h.close(); console.log(fails ? "FALLOS: " + fails : "TODO OK"); process.exit(fails ? 1 : 0);
})();
