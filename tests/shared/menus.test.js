// Menús Exportar/Importar con nombres fijos (paquete C). Uso: node t_menus_standard.js [en|fr|es]
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const T = {
  en: { exp: "⬇ Export ▾", imp: "⬆ Import ▾", pdf: "PDF", excel: "Excel", from: "From Excel", photo: "From a photo", ai: "Fill with AI", tpl: "Excel template", blank: "Blank sheet (PDF)", paste: "Paste a table" },
  fr: { exp: "⬇ Exporter ▾", imp: "⬆ Importer ▾", pdf: "PDF", excel: "Excel", from: "Depuis Excel", photo: "Depuis une photo", ai: "Remplir avec l'IA", tpl: "Modèle Excel", blank: "Feuille vierge (PDF)", paste: "Coller un tableau" },
  es: { exp: "⬇ Exportar ▾", imp: "⬆ Importar ▾", pdf: "PDF", excel: "Excel", from: "Desde Excel", photo: "Desde una foto", ai: "Rellenar con IA", tpl: "Plantilla Excel", blank: "Hoja en blanco (PDF)", paste: "Pegar una tabla" },
}[lang];
const norm = (s) => s.replace(/\s+/g, " ").replace(/[’]/g, "'").trim();
(async () => {
  // menu -> [textos de los ítems] por página; el orden de los menús siempre Exportar, Importar
  const spec = {
    roster: [[T.exp, [T.excel, T.pdf]], [T.imp, [T.from]]],
    attendance: [[T.exp, [T.excel, T.pdf]], [T.imp, [T.from]]],
    match: [[T.exp, [T.pdf, T.blank, T.tpl]], [T.imp, [T.from, T.photo, T.ai]]],
    season: [[T.exp, [T.pdf, T.excel]]],
  };
  for (const page of Object.keys(spec)) {
    const h = await open(page, lang, {}); await h.page.waitForTimeout(300);
    const got = await h.page.evaluate(() => [...document.querySelectorAll(".menu-wrap")].map((w) => [w.querySelector("[data-menu-toggle]").textContent, [...w.querySelectorAll(".menu-panel button.menu-item")].map((b) => b.textContent)]));
    const g = got.map(([t, items]) => [norm(t), items.map(norm)]);
    ok(g.length === spec[page].length, `${page}: ${g.length} menús (${g.map((x) => x[0]).join(" · ")})`);
    spec[page].forEach(([t, items], i) => {
      ok(g[i] && g[i][0] === t, `${page}: menú ${i + 1} = ${t}`);
      ok(g[i] && JSON.stringify(g[i][1]) === JSON.stringify(items), `${page}: ítems ${JSON.stringify(g[i] && g[i][1])}`);
    });
    await h.close();
  }
  // Seguimiento (Evaluación)
  const h = await open("assessment", lang, {}); await h.page.waitForTimeout(300);
  const g2 = await h.page.evaluate(() => [...document.querySelectorAll("#tracking-io-bar .menu-wrap")].map((w) => [w.querySelector("[data-menu-toggle]").textContent, [...w.querySelectorAll(".menu-panel button.menu-item")].map((b) => b.textContent)]));
  const n2 = g2.map(([t, items]) => [norm(t), items.map(norm)]);
  ok(n2[0] && n2[0][0] === T.exp && JSON.stringify(n2[0][1]) === JSON.stringify([T.tpl]), "Seguimiento: Exportar → " + JSON.stringify(n2[0] && n2[0][1]));
  ok(n2[1] && n2[1][0] === T.imp && JSON.stringify(n2[1][1]) === JSON.stringify([T.from, T.paste, T.ai]), "Seguimiento: Importar → " + JSON.stringify(n2[1] && n2[1][1]));
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
