// Fichas A4 apaisado a doble cara (pdf-sheets.js): genera todos los casos (descripción corta/larga, objetivos largos, 1 / 3+ diagramas,
// variantes largas, sesión con pocos / muchos ejercicios, comentarios largos…) y comprueba automáticamente:
//   - todas las páginas son A4 apaisado y cada ficha ocupa un número PAR de páginas (hoja a doble cara completa)
//   - ningún texto sale de la hoja ni se pisa con otro texto
//   - los textos clave aparecen (nombre, descripción, objetivos, ejercicios del programa…)
//   - los casos "normales" caben en 2 páginas; solo los extremos añaden páginas de continuación
// Uso: PIVOT_ROOT=.. node t_pdf_sheets.js en|fr|es
const fs = require("fs"), cp = require("child_process");
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "es";
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
(async () => {
  const h = await open("library", lang, {}); const { page } = h;
  await page.waitForTimeout(300);
  const res = await page.evaluate(require("../helpers/pdf-sheets-cases"), {});
  const PW = 841.89, PH = 595.28, dir = "/tmp/pdf_sheets_t"; fs.mkdirSync(dir, { recursive: true });
  const expectPages = { ex_short: 2, ex_long: 2, ex_objs: 2, ex_one: 2, ex_full: 2, ex_vert: 2, ex_three: 2, ex_five: 2, ex_vars: 2, ex_none: 2, se_few: 2, se_noform: 2, se_mid: 2, se_noroster: 2, se_comments: 2 };
  const mustHave = {
    ex_short: ["Pase y corte", "Dos filas. Pase y corte al aro.", "Mejorar el pase en movimiento", "Con defensor."],
    ex_objs: ["Hacer progresar el balón rápidamente mediante el pase hasta la canasta"], ex_three: ["Tres diagramas."],
    se_few: ["Ejercicio 1", "Buen trabajo general.", "Repetir el contraataque.", "Marc Dupont, Laura García", "Did you keep to the planned times?", "How did each exercise go?".toUpperCase(), "Worked", "Dos filas, pase y tiro."].filter((x) => x !== "Dos filas, pase y tiro."),
    se_noroster: ["Dos filas, pase y tiro."],
    se_many: ["Ejercicio 16 con nombre largo para comprobar el ajuste"], se_mid: ["Ejercicio 6", "Trabajar la defensa del pick and roll"],
  };
  for (const [k, v] of Object.entries(res)) {
    if (v.error) { ok(false, k + ": error " + v.error); continue; }
    const f = `${dir}/${lang}_${k}.pdf`; fs.writeFileSync(f, Buffer.from(v.uri.split(",")[1], "base64"));
    const info = cp.spawnSync("pdfinfo", ["-f", "1", "-l", "99", f]).stdout.toString();
    const sizes = [...info.matchAll(/Page\s+\d+ size:\s*([\d.]+) x ([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    ok(sizes.length === v.pages && sizes.every(([w, hh]) => Math.abs(w - PW) < 1 && Math.abs(hh - PH) < 1), `${k}: ${v.pages} páginas, todas A4 apaisado`);
    ok(v.pages % 2 === 0, `${k}: nº de páginas par (${v.pages})`);
    if (expectPages[k]) ok(v.pages === expectPages[k], `${k}: cabe en ${expectPages[k]} páginas (tiene ${v.pages})`);
    else ok(v.pages > 2, `${k}: caso extremo con páginas de continuación (${v.pages})`);
    // márgenes y solapes entre textos
    const boxes = v.rec.filter((r) => r.s.trim()).map((r) => {
      const x0 = r.al === "center" ? r.x - r.w / 2 : r.al === "right" ? r.x - r.w : r.x;
      return { p: r.p, s: r.s, x0, x1: x0 + r.w, y0: r.y - r.fs * 0.74, y1: r.y + r.fs * 0.18 };
    });
    const out = boxes.filter((b) => b.x0 < 18 || b.x1 > PW - 18 || b.y1 > PH - 6 || b.y0 < 4);
    ok(out.length === 0, `${k}: ningún texto fuera de márgenes` + (out.length ? " → " + JSON.stringify(out.slice(0, 3).map((b) => [b.p, b.s.slice(0, 30), Math.round(b.x0), Math.round(b.x1), Math.round(b.y1)])) : ""));
    const over = [];
    const byPage = {}; boxes.forEach((b) => (byPage[b.p] = byPage[b.p] || []).push(b));
    Object.values(byPage).forEach((arr) => { for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { const a = arr[i], b = arr[j]; if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1.5) over.push([a.p, a.s.slice(0, 28), b.s.slice(0, 28)]); } });
    ok(over.length === 0, `${k}: ningún texto pisa a otro` + (over.length ? " → " + JSON.stringify(over.slice(0, 3)) : ""));
    const all = v.rec.map((r) => r.s).join("\n");
    (mustHave[k] || []).forEach((t) => ok(all.includes(t) || all.replace(/\s+/g, " ").includes(t), `${k}: aparece «${t.slice(0, 40)}»`));
  }
  ok(h.errors.length === 0, "sin errores JS " + JSON.stringify(h.errors));
  await h.close();
  console.log(fails ? `FALLOS: ${fails}` : "ALL OK");
  process.exit(fails ? 1 : 0);
})();
