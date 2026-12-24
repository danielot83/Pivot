// Prueba de humo sin navegador: todo archivo propio al que apunta la web (src, href, "./algo.js", lista de sw.js…) existe.
// Es la red de seguridad para mover archivos de carpeta. Uso: node tests/smoke/links.test.js
const fs = require("fs"), path = require("path");
const { ROOT } = require("../helpers/paths");
const SKIP = new Set(["tests", "tools", "docs", "database", "node_modules", ".git", ".github"]);
const { KNOWN_MISSING } = require("../helpers/known-issues");
const files = []; const known = new Set();
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (d === ROOT && SKIP.has(e.name)) continue;
  const f = path.join(d, e.name);
  if (f === path.join(ROOT, "shared", "vendor")) continue; // code written by others
  if (e.isDirectory()) walk(f); else if (/\.(html|js|css|json)$/.test(e.name) && !/^package(-lock)?\.json$/.test(e.name)) files.push(f);
} })(ROOT);
let n = 0, fails = 0;
for (const f of files) {
  let s = fs.readFileSync(f, "utf8"); const seen = new Set();
  const add = (u) => { u = u.split(/[?#]/)[0]; if (u && !/^(https?:|data:|mailto:|tel:|blob:|javascript:|\/\/)/i.test(u) && !/[${}<>\s+]/.test(u)) seen.add(u); };
  if (f.endsWith(".html")) for (const m of s.matchAll(/<(?:script|link|img|a|source|iframe)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of s.matchAll(/(?<!HERE \+ )["'`(](\.{1,2}\/[\w@./-]+\.(?:html|js|css|png|jpe?g|svg|ico|json|woff2?))(?=["'`)?#])/g)) add(m[1]);
  // Código que busca archivos en su propia carpeta: HERE + "archivo.js"
  for (const m of s.matchAll(/HERE \+ ["']([\w@./-]+\.\w+)["']/g)) { n++; if (!fs.existsSync(path.join(path.dirname(f), m[1]))) { fails++; console.log("FAIL", path.relative(ROOT, f), "-> HERE +", m[1]); } }
  if (/[\\/]?help\.js$|shared/.test(path.relative(ROOT, f)) && f.endsWith(".js") && !/i18n-|[\\/]?i18n\.js/.test(f))
    for (const m of s.matchAll(/^(?!\s*(?:\/\/|\*|\/\*)).*?["'`]\.\/[\w-]+\.html/gm)) if (!/window\.pivotUrl/.test(m[0])) { fails++; console.log("FAIL", path.relative(ROOT, f), "-> usa pivotUrl():", m[0].trim().slice(-90)); }
  if (/i18n-\w+\.js$/.test(f)) seen.forEach((u) => { if (u.endsWith(".html")) seen.delete(u); }); // enlaces dentro de textos traducidos: son relativos a la página que los muestra (tests/shared/legal-links.test.js)
  for (const u of seen) {
    n++;
    // En JS las rutas "./x" las resuelve el navegador desde la PÁGINA, que puede estar en cualquier carpeta: solo valen como
    // reserva para páginas antiguas en caché (… : "./x") y en los diccionarios. Lo normal es pivotUrl("x.html") o HERE + "x.js".
    // El .js de una página (tools/split-page.js) sí sabe dónde está: en la carpeta de su página.
    const base = f.endsWith(".js") && !path.relative(ROOT, f).startsWith("modules") ? ROOT : path.dirname(f);
    const t = u.startsWith("/") ? path.join(ROOT, u) : path.join(base, u);
    if (!fs.existsSync(t) && KNOWN_MISSING.has(path.basename(t))) { known.add(path.basename(t)); continue; }
    if (!fs.existsSync(t)) { fails++; console.log("FAIL", path.relative(ROOT, f), "->", u); }
  }
}
for (const k of known) console.log("aviso: falta", k, "(ya conocido, ver tests/helpers/known-issues.js)");
// Mapa de páginas: cada una existe en su carpeta y ya no está en la raíz.
for (const m of fs.readFileSync(path.join(ROOT, "shared/core/routes.js"), "utf8").matchAll(/^\s*"([\w-]+\.html)": "([^"]+)"/gm)) {
  n++; if (!fs.existsSync(path.join(ROOT, m[2])) || fs.existsSync(path.join(ROOT, m[1]))) { fails++; console.log("FAIL routes.js:", m[1], "->", m[2]); }
}
// Sin conexión: de cada página guardada en sw.js, su código y su diseño también están guardados.
const core = new Set([...fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]));
for (const pg of core) if (pg.endsWith(".html")) for (const m of fs.readFileSync(path.join(ROOT, pg), "utf8").matchAll(/<(?:script src|link rel="stylesheet" href)="(\.[^"?]+)/g)) {
  n++; const t = path.posix.join(path.posix.dirname(pg), m[1]); if (!core.has(t)) { fails++; console.log("FAIL sw.js: falta en CORE", t, "(lo usa " + pg + ")"); }
}
if (!fails) console.log("ok  ", `${n} enlaces propios comprobados en ${files.length} archivos`);
process.exit(fails ? 1 : 0);
