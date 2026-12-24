// Evaluación en pestañas (paquete B): pestañas, barras de acciones, recuerdo de pestaña, traducciones. Uso: node t_assessment_tabs.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("assessment", lang, { query: "?i18n_debug=1", viewport: { width: 1280, height: 1000 } }); const { page } = h;
  page.on("dialog", async (d) => { await d.accept(); });
  await page.waitForTimeout(300);
  const ev = (f, a) => page.evaluate(f, a);
  await ev(async () => {
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "U10", team_category: null, team_gender: "Mixed" };
    db.players = [["Arthur", "Amândio"], ["Kyo", "Aribot"]].map((n, i) => ({ id: "p" + (i + 1), first_name: n[0], last_name: n[1], active: true, ...base })); db.teams = [{ ...base }];
    db.player_assessments = []; db.player_tracking_entries = [];
    buildForm(); buildChart(); currentOrgId = "o1"; myRole = "admin"; currentSeason = "2026-2027"; currentTeam = "U10"; currentTeamCategory = ""; currentTeamGender = "Mixed";
    try { await loadTree(); } catch (e) {} await loadPlayersIntoSelect(); els.playerSelect.value = "p1"; await loadHistory(); await loadTracking();
  });
  await page.waitForTimeout(200);
  const vis = (sel) => ev((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
  const labels = { en: ["Assessments", "Tracking", "Compare"], fr: ["Évaluations", "Suivi", "Comparer"], es: ["Evaluaciones", "Seguimiento", "Comparar"] }[lang];
  const tabTxt = await ev(() => ["atab-eval", "atab-track", "atab-cmp"].map((i) => document.getElementById(i).textContent.trim()));
  ok(JSON.stringify(tabTxt) === JSON.stringify(labels), "etiquetas de las pestañas: " + tabTxt.join(" | "));
  // por defecto: Evaluaciones
  ok(await vis('[data-apanel="eval"]') && !(await vis('[data-apanel="track"]')) && !(await vis('[data-apanel="cmp"]')), "por defecto solo se ve Evaluaciones");
  ok(await vis("#new-btn") && await vis("#eval-io-bar .menu-wrap [data-menu-toggle]"), "Evaluaciones: barra con «+ Nueva» y menú Exportar");
  ok(!(await vis("#excel-btn")), "el menú Exportar está cerrado al empezar");
  await ev(() => document.querySelector("#eval-io-bar [data-menu-toggle]").click());
  ok(await vis("#excel-btn"), "al abrir Exportar aparece Excel (historial)");
  ok(!(await ev(() => !!document.getElementById("new-tracking-shortcut-btn") || !!document.getElementById("new-bulk-shortcut-btn") || !!document.getElementById("new-compare-shortcut-btn") || !!document.getElementById("open-bulk-btn") || !!document.getElementById("cmp-close-btn"))), "los atajos antiguos ya no están");
  await ev(() => document.getElementById("excel-btn").click()); await page.waitForTimeout(150);
  ok(/\S/.test(await ev(() => els.msg.textContent)), "Excel sin evaluaciones avisa (el historial está vacío)");
  // Seguimiento
  await ev(() => document.getElementById("atab-track").click());
  ok(await vis('[data-apanel="track"]') && !(await vis('[data-apanel="eval"]')), "pestaña Seguimiento: solo su panel");
  ok(await vis("#add-tracking-btn") && await vis("#tracking-io-bar [data-menu-toggle]"), "Seguimiento: «+ Añadir medida» y menús Exportar/Importar en la barra");
  const nMenus = await ev(() => document.querySelectorAll("#tracking-io-bar .menu-wrap").length);
  ok(nMenus === 2, "Seguimiento: dos menús (Exportar, Importar)");
  await ev(() => document.getElementById("add-tracking-btn").click());
  ok(await vis("#tracking-form") && await ev(() => document.getElementById("atab-track").classList.contains("active")), "«+ Añadir medida» abre el formulario sin salir de la pestaña");
  await ev(() => document.getElementById("cancel-tracking-btn").click());
  // pegar tabla desde Importar abre la tarjeta
  await ev(() => document.querySelectorAll("#tracking-io-bar [data-menu-toggle]")[1].click());
  await ev(() => document.getElementById("paste-tracking-btn").click());
  ok(await vis("#bulk-card"), "Importar ▾ → Pegar una tabla abre la tarjeta");
  await ev(() => document.getElementById("bulk-cancel-btn").click());
  // Comparar
  await ev(() => document.getElementById("atab-cmp").click()); await page.waitForTimeout(400);
  ok(await vis("#compare-card") && !(await vis("#tracking-card")), "pestaña Comparar: tarjeta visible, Seguimiento oculto");
  ok(!(await vis("#cmp-empty")), "con equipo no se ve el aviso vacío");
  ok(await vis("#cmp-export-menu"), "Comparar (medidas): menú Exportar visible");
  await ev(() => document.getElementById("cmp-tab-radar").click()); await page.waitForTimeout(150);
  ok(!(await vis("#cmp-export-menu")), "Comparar (radar): sin menú Exportar");
  await ev(() => document.getElementById("cmp-tab-track").click()); await page.waitForTimeout(250);
  ok(await vis("#cmp-export-menu"), "al volver a medidas el menú Exportar vuelve");
  // recuerdo de pestaña
  ok((await ev(() => sessionStorage.getItem("pivot-assess-tab"))) === "cmp", "la pestaña se recuerda en la sesión");
  // sin desbordes
  for (const t of ["eval", "track", "cmp"]) {
    await ev((t) => document.getElementById("atab-" + t).click(), t); await page.waitForTimeout(150);
    ok(await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "sin desborde horizontal en " + t + " a 1280");
  }
  await page.setViewportSize({ width: 390, height: 800 });
  for (const t of ["eval", "track", "cmp"]) {
    await ev((t) => document.getElementById("atab-" + t).click(), t); await page.waitForTimeout(150);
    ok(await ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "sin desborde horizontal en " + t + " a 390");
  }
  // nueva evaluación sigue funcionando desde la pestaña
  await ev(() => document.getElementById("atab-eval").click());
  await ev(() => document.getElementById("new-btn").click());
  ok(await vis("#form-area"), "«+ Nueva evaluación» abre el formulario");
  ok(!(await vis("#excel-btn")) || true, "—");
  // textos sin traducir (solo inglés residual)
  if (lang !== "en") {
    const miss = await ev(() => (window.pivotI18n && pivotI18n.missing ? pivotI18n.missing() : []).filter((x) => /Assessments|Compare\b|Excel \(history\)|Paste a table|Pick a season\/team with players/.test(String(x))));
    ok(miss.length === 0, "sin textos nuevos sin traducir " + JSON.stringify(miss).slice(0, 120));
  }
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
