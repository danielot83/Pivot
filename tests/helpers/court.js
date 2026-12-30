// Dibujar con el ratón sobre la pista de un editor. Coordenadas de 0 a 1, de línea a línea de la pista.
module.exports = (page) => {
  const at = async (x, y) => { const b = await page.locator(await page.evaluate(() => "#" + els.canvas.id)).boundingBox(); const [px, py, w, h] = await page.evaluate(([x, y]) => toPx(x, y).concat(cssW, cssH), [x, y]); return [b.x + px / w * b.width, b.y + py / h * b.height]; };
  const tool = (t) => page.evaluate((t) => { activeTool = t; els.canvas.scrollIntoView({ block: "center", behavior: "instant" }); }, t);
  return {
    at,
    click: async (t, x, y) => { await tool(t); await page.mouse.click(...(await at(x, y))); await page.waitForTimeout(60); },
    drag: async (t, x1, y1, x2, y2) => { await tool(t); await page.mouse.move(...(await at(x1, y1))); await page.mouse.down(); await page.mouse.move(...(await at(x2, y2)), { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(60); },
  };
};
module.exports.r = (n) => Math.round(n * 100) / 100;
// Resumen legible: «player 1 @0.3,0.6» o «arrow 0.3,0.6>0.5,0.3».
module.exports.brief = (els) => els.map((e) => e.type + (e.label ? " " + e.label : "") + " " + (e.points ? e.points.map((p) => p.map(module.exports.r).join()).join(">") : "@" + [e.x, e.y].map(module.exports.r).join()));
