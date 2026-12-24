// Enlaces a los textos legales: dentro de frases traducidas la frase entera es la clave del diccionario, así que si la página o los textos
// cambian de carpeta hay que cambiar también i18n-es.js / i18n-fr.js. Aquí se ve que se traducen y que llevan al documento. Uso: node …/legal-links.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok } = require("../helpers/checks");
const lang = process.argv[2] || "en";
(async () => {
  for (const [name, sel, english, target] of [
    ["login", 'span[data-i18n-html] a[href*="privacy"]', "I have read and agree", "/modules/legal/privacy.html"],
    ["privacy", 'p[data-i18n-html] a[href*="archive"]', "Exactly what you agreed", "/modules/legal/privacy-archive.html"],
    ["index", 'a[href*="privacy"]', null, "/modules/legal/privacy.html"],
  ]) {
    const { page, errors, close } = await open(name, lang); await page.waitForTimeout(300);
    const r = await page.evaluate(async (sel) => { const a = document.querySelector(sel); return a && { path: new URL(a.href).pathname, status: (await fetch(a.href)).status, text: a.parentElement.textContent.trim() }; }, sel);
    ok(r && r.path === target && r.status === 200, `${name}: el enlace lleva a ${r && r.path}`);
    if (english) ok(r && r.text.startsWith(english) === (lang === "en"), `${name}: la frase sale en ${lang}: ${r && r.text.slice(0, 45)}`);
    ok(!errors.length, name + ": sin errores " + errors); await close();
  }
  // Aviso de datos y ventana de «nuevas condiciones»: enlaces creados desde JavaScript
  const { page, close } = await open("roster", lang); await page.waitForTimeout(200);
  ok(await page.evaluate(async () => { const u = pivotUrl("privacy.html#club"), t = await (await fetch(u)).text(); return u.endsWith("/modules/legal/privacy.html#club") && t.includes('id="club"'); }), "desde un módulo, el aviso de datos lleva a su apartado");
  await close(); process.exit(ok.failed() ? 1 : 0);
})();
