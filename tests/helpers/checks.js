// Piezas para las pruebas de resultados de cada módulo.
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
ok.failed = () => fails;
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? "" : `\n     sale     ${JSON.stringify(a)}\n     esperado ${JSON.stringify(b)}`));
// Lo escrito en la base simulada desde la última vez: [operación, tabla, datos, filtros]. Los filtros dicen QUÉ filas toca.
const writes = (page) => page.evaluate(() => {
  const w = (window.__WRITES || []).map(([op, table, data, f]) => {
    const d = data && JSON.parse(JSON.stringify(data)); if (d && d.updated_at) delete d.updated_at;
    if (op === "insert") return [op, table, d];
    const where = {}; ["eq", "is", "in", "neq"].forEach((k) => ((f && f[k]) || []).forEach(([c, v]) => { where[(k === "eq" || k === "is" ? "" : k + ":") + c] = v; }));
    return [op, table, d, where];
  });
  window.__WRITES = []; return w;
});
// Lo que toda página debe cumplir viva en la carpeta que viva: la ayuda abre, sus enlaces existen, cerrar sesión lleva a la entrada.
async function commonChecks(h) {
  const { page } = h;
  await page.evaluate(() => document.getElementById("help-btn").click());
  await page.waitForSelector("#pvh-drawer:not([hidden]) .pvh-row", { timeout: 5000 }).catch(() => {});
  const links = await page.evaluate(async () => { const l = [...document.querySelectorAll('#pvh-drawer a[href*=".html"]')].map((a) => a.href); return { n: l.length, bad: (await Promise.all(l.map(async (u) => [(await fetch(u)).status, u]))).filter((x) => x[0] !== 200) }; });
  ok(links.n > 0 && !links.bad.length, "la ayuda se abre y sus enlaces existen " + JSON.stringify(links.bad));
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  const [req] = await Promise.all([page.waitForRequest((r) => /login\.html/.test(r.url()) && r.isNavigationRequest(), { timeout: 4000 }).catch(() => null), page.evaluate(() => document.getElementById("logout-btn").click())]);
  ok(req && (await fetch(req.url())).status === 200, "cerrar sesión lleva a una página que existe: " + (req && new URL(req.url()).pathname));
  ok(!h.errors.length, "sin errores de JavaScript " + h.errors.join("; "));
  const lost = h.missing.filter((m) => !/sora-(regular|bold)\.woff$/.test(m)); ok(!lost.length, "sin archivos que falten " + lost.join(" "));
}
const finish = async (h) => { await h.close(); process.exit(fails ? 1 : 0); };
module.exports = { ok, same, writes, commonChecks, finish };
