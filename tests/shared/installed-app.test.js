// La app instalada en el móvil: su identidad no cambia (si cambiara, los teléfonos la verían como OTRA app), su página de arranque existe
// y, sin conexión, abre tanto por la dirección nueva como por las antiguas. Uso: node tests/shared/installed-app.test.js
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), { ROOT } = require("../helpers/paths"), { ok, same } = require("../helpers/checks");
const TYPE = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "Content-Type": TYPE[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : d); }); });
  await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(), c = await b.newContext({ locale: "es-ES" }), p = await c.newPage(); await c.route((u) => u.hostname !== "localhost", (r) => r.abort());
  await p.goto(base + "index.html"); const cdp = await c.newCDPSession(p), read = await cdp.send("Page.getAppManifest"), man = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  same([read.errors, read.manifest && read.manifest.id, new URL(man.id, new URL(man.start_url, base).origin).href], [[], base + "dashboard.html", base + "dashboard.html"], "la identidad de la app instalada es la de siempre");
  const start = new URL(man.start_url, base + "manifest.json").href, scope = new URL(man.scope, base).href;
  ok((await fetch(start)).status === 200 && start.startsWith(scope), "la página de arranque existe: " + start.replace(base, "/"));
  await p.goto(base + "modules/help/help.html"); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); // instalado: ya ha guardado la lista CORE
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 }).catch(() => {});
  srv.closeAllConnections(); srv.close(); await c.setOffline(true);
  const go = async (u) => { await p.goto(base + u, { waitUntil: "domcontentloaded" }).catch(() => {}); return [p.url().replace(base, "/"), await p.title()]; };
  same((await go("modules/dashboard/dashboard.html"))[0], "/modules/dashboard/dashboard.html", "sin conexión abre el panel"); ok(await p.evaluate(() => !!document.getElementById("cal-month-label")), "y es el panel de verdad");
  for (const [from, to] of [["dashboard.html?a=1", "/modules/dashboard/dashboard.html?a=1"], ["roster.html", "/modules/roster/roster.html"]]) { same((await go(from))[0], to, "sin conexión, la dirección antigua /" + from + " también abre"); ok(await p.evaluate(() => !!document.getElementById("sidebar")), "con su contenido"); }
  await go("modules/legal/privacy.html"); const link = await p.evaluate(() => [document.body.innerText.includes("offline"), document.querySelector("a").href]); same(link, [true, base + "modules/dashboard/dashboard.html"], "una página no guardada avisa, con enlace al panel");
  await b.close(); process.exit(ok.failed() ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n")[0]); process.exit(1); });
