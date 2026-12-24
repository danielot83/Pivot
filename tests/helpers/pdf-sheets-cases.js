// Casos de prueba de las fichas A4 apaisado (pdf-sheets.js). Se ejecuta DENTRO de la página (page.evaluate) y devuelve, por caso,
// el PDF (data URI), el nº de páginas y los textos dibujados con su posición (para comprobar solapes y márgenes).
// Uso: page.evaluate(require("../helpers/pdf-sheets-cases"), { only: "ex_short" })
module.exports = async function (opts) {
  const only = (opts && opts.only) || "";

    await pivotLoadLib("jspdf"); await pivotLoadLib("pdfcommon"); await pivotLoadLib("pdfsheets");
    const { jsPDF } = window.jspdf;
    const out = {};
    const long = (n, base) => Array.from({ length: n }, (_, i) => base + " " + (i + 1)).join(" ");
    const mk = (id, dg) => { // un diagrama de ejemplo con jugadores y flechas
      const els = [
        { type: "player", x: 0.3, y: 0.7, label: "1" }, { type: "player", x: 0.6, y: 0.6, label: "2" }, { type: "defender", x: 0.45, y: 0.4, label: "X1" },
        { type: "ball", x: 0.32, y: 0.66 }, { type: "arrow", x1: 0.3, y1: 0.7, x2: 0.5, y2: 0.45, color: "#c9002b" }, { type: "pass", x1: 0.3, y1: 0.7, x2: 0.6, y2: 0.6, color: "#1560bd" },
        { type: "cone", x: 0.8, y: 0.8 }, { type: "text", x: 0.2, y: 0.2, text: "Ex " + id },
      ];
      return els;
    };
    const dg = (ids) => { const d = {}; ids.forEach((id) => (d[id] = mk(id))); return d; };
    const shortObj = ["Mejorar el pase en movimiento", "Lectura del defensor"];
    const longObjs = [
      "Desarrollar la velocidad de reacción y de transición hacia el contraataque, manteniendo la calidad técnica del pase bajo presión defensiva",
      "Identificar rápidamente al compañero disponible más cercano y comunicar con la voz antes de recibir el balón en carrera",
      "Hacer progresar el balón rápidamente mediante el pase hasta la canasta, respetando los carriles y el espaciado entre los tres jugadores",
      "Respetar los pasillos y controlar la calidad de los pases en movimiento, evitando botes innecesarios y manteniendo la cabeza levantada",
      "Introducir y automatizar la parada en un tiempo seguida de pivotes con ambos pies, con una base baja y equilibrada",
    ];
    const base = { number: 12, name: "Contraataque 3 contra 2 con continuación y lectura", age: ["U12", "U14"], categories: ["Passing", "Fast break"], material: ["Balls", "Cones"], difficulty: 2 };
    const ex = {
      ex_short: { ...base, name: "Pase y corte", objectives: shortObj, description: "Dos filas. Pase y corte al aro.", variants: "Con defensor.", diagram: dg(["court_1"]) },
      ex_long: { ...base, objectives: shortObj, description: long(8, "Los jugadores se colocan en tres filas y salen en tránsito pasando el balón sin botar hasta la canasta contraria, donde finalizan; después vuelven"), variants: "1. Añadir un defensor.\n2. Hacerlo a una mano.", diagram: dg(["court_1", "court_2"]) },
      ex_objs: { ...base, objectives: longObjs, description: "Tres filas, pase y corte. Se repite desde el otro lado.", variants: "Con defensor.", diagram: dg(["court_1"]) },
      ex_one: { ...base, objectives: shortObj, description: "Un solo diagrama grande.", variants: "", diagram: dg(["court_1"]) },
      ex_full: { ...base, objectives: shortObj, description: "Pista completa.", variants: "", diagram: dg(["court_5"]) },
      ex_vert: { ...base, objectives: shortObj, description: "Pista vertical.", variants: "", diagram: dg(["court_4"]) },
      ex_three: { ...base, objectives: shortObj, description: "Tres diagramas.", variants: "Con defensor.", diagram: dg(["court_1", "court_2", "court_3"]) },
      ex_five: { ...base, objectives: shortObj, description: "Cinco diagramas.", variants: "Con defensor.", diagram: dg(["court_1", "court_2", "court_3", "court_4", "court_5"]) },
      ex_vars: { ...base, objectives: shortObj, description: "Descripción media de varias líneas para ver el equilibrio. " + long(30, "palabra"), variants: Array.from({ length: 6 }, (_, i) => "Variante número " + (i + 1) + ": " + long(7, "texto largo de la variante")).join("\n"), diagram: dg(["court_1", "court_2"]) },
      ex_none: { ...base, objectives: shortObj, description: "Sin diagramas dibujados.", variants: "", diagram: {} },
      ex_huge: { ...base, objectives: longObjs.concat(longObjs), description: long(260, "descripcion enorme muy larga con varias palabras"), variants: Array.from({ length: 14 }, (_, i) => "Variante " + (i + 1) + ": " + long(25, "texto")).join("\n"), diagram: dg(["court_1", "court_2", "court_3"]) },
    };
    const players = Array.from({ length: 16 }, (_, i) => ({ id: "p" + i, first_name: ["Ana", "Luc", "Marta", "Иван", "Elena", "Jordi"][i % 6], last_name: ["Pérez", "Martin", "Fernández López", "Oliveira", "Ruiz", "García"][i % 6] }));
    const att = {}; players.forEach((p, i) => (att[p.id] = i % 4 !== 0));
    const sx = (n, kp, vr) => Array.from({ length: n }, (_, i) => ({ name: i === 2 ? "Pausa" : "Ejercicio " + (i + 1) + (i % 2 ? " con nombre largo para comprobar el ajuste" : ""), is_pause: i === 2, duration_minutes: 5 + (i % 4) * 5, key_points: kp ? ["Pasar rápido", "Cabeza arriba", "Comunicar"] : [], session_variants: vr ? "Añadir defensor y limitar los botes a uno" : "", exercise_id: i === 2 ? null : "e" + i, description: i % 2 ? long(40, "descripción larga del ejercicio") : "Dos filas, pase y tiro.", summary: i % 3 === 0 ? "Mini resumen: dos filas pasan y tiran, luego rotan al otro lado." : "", fb: i === 0 ? { verdict: "worked", reasons: [] } : i === 1 ? { verdict: "adjust", reasons: ["too_easy", "queues"] } : i === 3 ? { verdict: "drop", reasons: ["not_engaging"] } : null }));
    const mkForm = (answers) => ({ answers, questions: [
      { k: "times", label: "Did you keep to the planned times?", opts: [["yes", "Yes"], ["mostly", "Mostly"], ["no", "No"]] },
      { k: "goal", label: "Did you reach the main objective of the session?", opts: [["yes", "Yes"], ["partly", "In part"], ["no", "No"]] },
      { k: "understood", label: "Did they understand the explanations the first time?", opts: [["yes", "Yes"], ["partly", "In part"], ["no", "No"]] },
      { k: "improvement", label: "Did you see improvement in what you were working on?", opts: [["yes", "Yes"], ["little", "A little"], ["no", "No"], ["early", "Too early to say"]] },
      { k: "intensity", label: "Intensity", opts: [["low", "Low"], ["right", "Right"], ["high", "High"]] }],
      energyLabel: "Energy and attitude of the group", minutesLabel: "Actual length (minutes)", incidentsLabel: "Incidents",
      incidents: [["material", "Material"], ["court", "Court / space"], ["few_players", "Few players"], ["late_start", "Late start"], ["injuries", "Injuries"], ["weather", "Weather"]],
      exercisesLabel: "How did each exercise go?", verdicts: [["worked", "Worked"], ["adjust", "Adjust"], ["drop", "Drop"]],
      reasons: [["too_easy", "Too easy"], ["too_hard", "Too hard"], ["long_explanation", "Long explanation"], ["too_little_time", "Too little time"], ["queues", "Long queues"], ["no_material", "Missing material"], ["not_engaging", "Didn't engage them"], ["group_level", "Group level"]] });
    const filled = mkForm({ times: "mostly", goal: "yes", understood: "partly", improvement: "little", intensity: "right", energy: 4, minutes: 80, incidents: ["court", "late_start"] }), blankF = mkForm({});
    const sbase = { date: "2026-10-05", number: 14, category: "U18", planned_minutes: 90, players_count: 16, coaches: ["Marc Dupont", "Laura García"], team: "Eagles", team_category: "U18", team_gender: "Female", season: "2026-2027", teamPlayersList: players, attendance: att, rating: 3 };
    const se = {
      se_few: { ...sbase, form: filled, exercises: sx(3, true, false), categories_summary: ["Passing", "Fast break"], material_summary: ["Balls", "Cones"], objectives_summary: ["Mejorar el pase en movimiento", "Lectura del defensor"], comments: "Buen trabajo general.", next_training_notes: "Repetir el contraataque." },
      se_many: { ...sbase, form: blankF, planned_minutes: 120, exercises: sx(16, true, true), categories_summary: ["Passing", "Fast break", "Shooting", "Defense"], material_summary: ["Balls", "Cones", "Hoops"], objectives_summary: longObjs, comments: "Buen trabajo general. " + long(20, "texto"), next_training_notes: "Repetir el contraataque." },
      se_comments: { ...sbase, form: filled, exercises: sx(6, true, true), categories_summary: ["Passing"], material_summary: ["Balls"], objectives_summary: longObjs, comments: long(3, "comentario largo después de la sesión sobre lo que ha pasado"), next_training_notes: long(2, "idea para la próxima sesión") },
      se_extreme: { ...sbase, form: blankF, exercises: sx(10, true, true), categories_summary: ["Passing"], material_summary: ["Balls"], objectives_summary: longObjs, comments: long(220, "comentario muy largo después de la sesión sobre lo que ha pasado"), next_training_notes: long(120, "idea para la próxima sesión muy larga") },
      se_noform: { ...sbase, exercises: sx(4, true, false), categories_summary: ["Passing"], material_summary: ["Balls"], objectives_summary: ["Pasar"], comments: "x", next_training_notes: "y" },
      se_mid: { ...sbase, form: blankF, exercises: sx(6, true, true), categories_summary: ["Passing", "Shooting"], material_summary: ["Balls", "Cones"], objectives_summary: shortObj.concat(["Trabajar la defensa del pick and roll"]), comments: "El grupo se mostró concentrado pero faltó intensidad en la segunda mitad.", next_training_notes: "Más 1c1." },
      se_noroster: { ...sbase, form: blankF, teamPlayersList: [], attendance: {}, exercises: sx(5, false, false), categories_summary: [], material_summary: [], objectives_summary: [], comments: "", next_training_notes: "" },
      se_huge: { ...sbase, form: blankF, exercises: sx(40, true, true), categories_summary: ["Passing"], material_summary: ["Balls"], objectives_summary: longObjs.concat(longObjs, longObjs), comments: long(500, "comentario"), next_training_notes: long(400, "idea") },
    };
    const club = "Club Baloncesto Ejemplo de Ginebra", logo = null;
    const gen = async (key, fn, data) => {
      if (only && key !== only) return;
      const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
      const rec = []; const tx = doc.text.bind(doc);
      doc.text = (s, x, y, o2) => { const str = Array.isArray(s) ? s.join(" ") : String(s); rec.push({ p: doc.internal.getCurrentPageInfo().pageNumber, s: str, x, y, al: (o2 && o2.align) || "left", fs: doc.getFontSize(), w: doc.getTextWidth(str) }); return tx(s, x, y, o2); };
      try { await PivotPdf.prepare(doc, PivotPdf.collectStrings(data).concat([club])); fn(doc); PivotPdf.finish(doc, PivotSheets.footer); out[key] = { pages: doc.getNumberOfPages(), uri: doc.output("datauristring"), rec }; }
      catch (e) { out[key] = { error: e.message + " " + (e.stack || "").split("\n").slice(0, 3).join("|") }; }
    };
    const o0 = { reuseFirstPage: true, club, subtitle: "Eagles · U18 Female", t: window._t, formatDate: (d) => d };
    for (const k of Object.keys(ex)) await gen(k, (doc) => PivotSheets.exercise(doc, ex[k], o0), ex[k]);
    for (const k of Object.keys(se)) await gen(k, (doc) => PivotSheets.session(doc, se[k], o0), se[k]);
    return out;

};
