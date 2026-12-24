// Prueba de humo: abre TODAS las páginas en un idioma y comprueba que cargan sin errores de JavaScript,
// sin archivos propios que falten (404) y traducidas al idioma pedido. Uso: node tests/smoke/pages.test.js [en|fr|es]
const { open } = require("../helpers/harness");
const { KNOWN_MISSING } = require("../helpers/known-issues");
const lang = process.argv[2] || "en";
const PAGES = ("index login module dashboard roster attendance assessment season training exercises library match stats compare " +
  "play_design play_library settings help privacy privacy-archive privacy-v2026-08-15 privacy-v2026-09-17 privacy-v2026-09-17-final legal-architecture").split(" ");
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  for (const p of PAGES) {
    let h;
    try {
      h = await open(p, lang);
      await h.page.waitForTimeout(300);
      const dead = await h.page.evaluate(async () => { // enlaces a páginas propias (menús incluidos, también los que crea el JavaScript)
        const l = [...new Set([...document.querySelectorAll("a[href]")].map((a) => a.href.split("#")[0]).filter((u) => u.startsWith(location.origin)))];
        return (await Promise.all(l.map(async (u) => ((await fetch(u).catch(() => ({}))).ok ? null : new URL(u).pathname)))).filter(Boolean);
      });
      if (dead.length) h.deadLinks = dead;
      const r = await h.page.evaluate(() => ({ lang: document.documentElement.lang, i18n: !!window.pivotI18n, text: document.body.innerText.trim().length, title: document.title }));
      const bad = [];
      if (h.errors.length) bad.push("errores JS: " + h.errors.join("; "));
      const lost = h.missing.filter((m) => !KNOWN_MISSING.has(m.split("/").pop()));
      if (lost.length) bad.push("no existen: " + lost.join(", "));
      if (h.deadLinks) bad.push("enlaces rotos: " + h.deadLinks.join(", "));
      if (r.i18n && r.lang !== lang) bad.push(`idioma ${r.lang} en vez de ${lang}`);
      if (r.text < 40) bad.push("página casi vacía");
      ok(!bad.length, `${p.padEnd(20)} ${bad.join(" | ") || r.title}`);
    } catch (e) { ok(false, `${p} no abre: ${e.message.split("\n")[0]}`); }
    if (h) await h.close();
  }
  process.exit(fails ? 1 : 0);
})();
