// Un acta electrónica INVENTADA de Swiss Basketball (NBN23): los mismos textos en los mismos sitios que una de verdad, sin nombres reales.
// sheet({ teams: [{ name, players: [{ lic, name, n, in, five, fouls }], baskets: [[dorsal, puntos]…] }, …], …}) → { texts, pdf (bytes) }
const path = require("path"), { ROOT } = require("./paths");
module.exports = (g) => {
  const texts = [], put = (s, x, y, h = 8.2) => texts.push({ s: String(s), x, y, w: String(s).length * h * 0.56, h }), mid = (s, x, y) => { put(s, x, y); const t = texts[texts.length - 1]; t.x = x - t.w / 2; };
  g.teams.forEach((t, k) => put(t.name, k ? 363.3 : 84.1, 51.7));
  put(g.competition, 82.2, 69); put(g.date, 305.4, 69); put(g.number, 73.9, 86.2); g.referees.forEach((r, i) => put(r, [178.1, 318.5, 467.9][i], 86.2));
  for (let n = 1; n <= 160; n++) for (const b of [0, 1]) mid(n, (b ? 311.8 : 292.8) + Math.floor((n - 1) / 40) * 77.45, 128.2 + ((n - 1) % 40) * 12);
  g.teams.forEach((t, k) => {
    t.players.forEach((p, i) => {
      const y = (k ? 514.5 : 195.7) + i * 12.2; put(`(${p.lic})`, 26, y); put(p.name, 49.3, y); put(p.n, 134, y);
      if (p.in !== false) put("X", p.five ? 149.2 : 149.9, y);
      (p.fouls || []).forEach((f, j) => { put(f[0], 164.8 + j * 16.5, y); if (f[1]) put(f[1], 170.2 + j * 16.5, y + 2.4, 6.2); });
    });
    let sum = 0; t.baskets.forEach(([n, pts]) => { sum += pts; mid(n, (k ? 311.8 + 18 : 292.8 - 18) + Math.floor((sum - 1) / 40) * 77.45, 128.2 + ((sum - 1) % 40) * 12); });
    put(t.score ?? sum, 324.5, k ? 693.7 : 677.2);
  });
  const { jsPDF } = require(path.join(ROOT, "shared/vendor/jspdf.umd.min.js")), doc = new jsPDF({ unit: "pt", format: [595.92, 841.92] });
  texts.forEach((t) => { doc.setFontSize(t.h); doc.text(t.s, t.x, t.y); });
  return { texts, pdf: Buffer.from(doc.output("arraybuffer")) };
};
