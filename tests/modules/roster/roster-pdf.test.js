// PDF de la Plantilla con el estilo común (pdf-common.js): nombres con letras raras, marca ✓, pie "Página n de N", fuente solo cuando hace falta.
// Necesita pdftotext/pdffonts (poppler). Uso: PIVOT_ROOT=<app> node t_pdf_roster_style.js [en|fr|es]
const { open } = require("../../helpers/harness");
const { execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
async function run(lang, special) {
  const h = await open("roster", lang);
  const { page } = h;
  await page.evaluate((sp) => {
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female", guest: false };
    const P = (id, f, l, n, ready) => ({ id, first_name: f, last_name: l, jersey_number: n, category: "PG (Base)", gender: "Girl", birth_year: 2005, has_license: ready, active: ready, dues_paid: !ready, visibility: "team", ...base });
    db.players = sp ? [P("p1", "Łukasz", "Řehák-Şahin", "11", true), P("p2", "Đorđe", "Ștefănescu Ольга", "14", false)] : [P("p1", "Ana", "Pérez", "7", true), P("p2", "Müller", "Çelik", "9", false)];
    currentOrgId = "o1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female"; myRole = "admin";
    visibleColumns = COLUMN_DEFS.map((c) => c.key);
  }, special);
  await page.evaluate(() => loadPlayers()); await page.waitForTimeout(300);
  const uri = await page.evaluate(async () => {
    await pivotLoadLib("jspdf"); const Orig = window.jspdf.jsPDF; let out = null;
    window.jspdf.jsPDF = function (...a) { const d = new Orig(...a); d.save = () => { out = d.output("datauristring"); }; return d; };
    window.jspdf.jsPDF.prototype = Orig.prototype;
    await exportToPdf();
    return out;
  });
  const errors = h.errors.slice(); await h.close();
  const f = path.join(os.tmpdir(), `rs_${lang}_${special}.pdf`);
  fs.writeFileSync(f, Buffer.from(uri.split(",")[1], "base64"));
  return { text: execFileSync("pdftotext", ["-layout", f, "-"]).toString(), fonts: execFileSync("pdffonts", [f]).toString(), errors, size: fs.statSync(f).size };
}
(async () => {
  const lang = process.argv[2] || "en";
  const footer = { en: "Page 1 of 1", fr: "Page 1 sur 1", es: "Página 1 de 1" }[lang];
  const a = await run(lang, true);
  ok(/Łukasz/.test(a.text) && /Řehák-Şahin/.test(a.text) && /Đorđe/.test(a.text) && /Ștefănescu/.test(a.text) && /Ольга/.test(a.text), "nombres con letras raras salen bien");
  ok(/LiberationSans/.test(a.fonts), "con letras raras se usa la fuente completa");
  ok(a.text.includes(footer), "pie con numeración: " + footer);
  ok(!/\s'\s/.test(a.text), "sin comillas en lugar del ✓");
  ok(a.errors.length === 0, "sin errores de JS " + a.errors.join("|"));
  const b = await run(lang, false);
  ok(/Pérez/.test(b.text) && /Müller/.test(b.text) && /Çelik/.test(b.text), "nombres de Europa occidental salen bien");
  ok(!/LiberationSans/.test(b.fonts), "sin letras raras NO se incrusta la fuente (PDF pequeño): " + b.size + " bytes frente a " + a.size);
  ok(b.size < a.size, "el PDF normal pesa menos");
  console.log(fails ? "FALLOS: " + fails : "TODO OK");
})();
