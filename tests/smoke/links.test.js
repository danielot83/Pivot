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
  if (e.isDirectory()) walk(f); else if (/\.(html|js|css|json)$/.test(e.name) && !/^package(-lock)?\.json$/.test(e.name)) files.push(f);
} })(ROOT);
let n = 0, fails = 0;
for (const f of files) {
  const s = fs.readFileSync(f, "utf8"), seen = new Set();
  const add = (u) => { u = u.split(/[?#]/)[0]; if (u && !/^(https?:|data:|mailto:|tel:|blob:|javascript:|\/\/)/i.test(u) && !/[${}<>\s+]/.test(u)) seen.add(u); };
  if (f.endsWith(".html")) for (const m of s.matchAll(/<(?:script|link|img|a|source|iframe)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of s.matchAll(/(?<!HERE \+ )["'`(](\.{1,2}\/[\w@./-]+\.(?:html|js|css|png|jpe?g|svg|ico|json|woff2?))(?=["'`)?#])/g)) add(m[1]);
  // Código que busca archivos en su propia carpeta: HERE + "archivo.js"
  for (const m of s.matchAll(/HERE \+ ["']([\w@./-]+\.\w+)["']/g)) { n++; if (!fs.existsSync(path.join(path.dirname(f), m[1]))) { fails++; console.log("FAIL", path.relative(ROOT, f), "-> HERE +", m[1]); } }
  for (const u of seen) {
    n++;
    // En JS las rutas "./x" las resuelve el navegador desde la PÁGINA; hoy todas las páginas están en la raíz.
    const base = f.endsWith(".js") ? ROOT : path.dirname(f);
    const t = u.startsWith("/") ? path.join(ROOT, u) : path.join(base, u);
    if (!fs.existsSync(t) && KNOWN_MISSING.has(path.basename(t))) { known.add(path.basename(t)); continue; }
    if (!fs.existsSync(t)) { fails++; console.log("FAIL", path.relative(ROOT, f), "->", u); }
  }
}
for (const k of known) console.log("aviso: falta", k, "(ya conocido, ver tests/helpers/known-issues.js)");
if (!fails) console.log("ok  ", `${n} enlaces propios comprobados en ${files.length} archivos`);
process.exit(fails ? 1 : 0);
