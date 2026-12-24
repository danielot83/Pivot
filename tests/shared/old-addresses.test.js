// Direcciones antiguas: tras ejecutar lo mismo que el despliegue, cada página movida sigue abriendo desde su dirección vieja,
// conservando ?… y #…; y el Centro de ayuda lleva a la página nueva. Uso: node tests/shared/old-addresses.test.js
const { open } = require("../helpers/harness"), { ROOT } = require("../helpers/paths");
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const web = fs.mkdtempSync(path.join(os.tmpdir(), "pivot-web-"));
  fs.cpSync(ROOT, web, { recursive: true, filter: (f) => !/^(\.git|node_modules|tests|tools|docs|database)(\/|\\|$)/.test(path.relative(ROOT, f)) });
  console.log(execFileSync(process.execPath, [path.join(ROOT, "tools/deploy/old-addresses.js"), web], { encoding: "utf8" }).trim());
  const moved = [...fs.readFileSync(path.join(ROOT, "shared/core/routes.js"), "utf8").matchAll(/^\s*"([\w-]+\.html)": "([^"]+)"/gm)];
  const h = await open("privacy", "es", { root: web, noSession: true }), base = h.page.url().replace(/privacy\.html.*$|modules\/.*$/, "");
  await h.page.unroute("**/login.html*"); // aquí sí se visita la entrada
  for (const [, from, to] of moved) {
    await h.page.goto(base + from + "?a=1#b", { waitUntil: "domcontentloaded" }).catch(() => {}); await h.page.waitForURL("**/" + to + "*", { timeout: 4000 }).catch(() => {});
    ok(h.page.url() === base + to + "?a=1#b", `${from} -> ${h.page.url().replace(base, "/")}`);
    const css = await h.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent-deep").trim());
    ok(css !== "", `${to} carga sus estilos`);
  }
  ok(!h.missing.filter((m) => !/sora-/.test(m)).length, "sin archivos que falten: " + h.missing.join(" "));
  for (const f of ["help.js", "help.css", "help-index.js", "help-es.js"]) ok((await fetch(base + f)).status === 200, "copia temporal para páginas antiguas en caché: /" + f);
  // desde la raíz, la ayuda lleva a la carpeta del módulo
  await h.page.goto(base + "help.html", { waitUntil: "load" });
  const urls = await h.page.evaluate(() => ["compare.html?help=x", "./roster.html#y"].map((p) => pivotUrl(p)));
  for (const u of urls) ok((await fetch(u)).status === 200, "pivotUrl -> " + u.replace(base, "/"));
  await h.close(); fs.rmSync(web, { recursive: true, force: true }); process.exit(fails ? 1 : 0);
})();
