// Mueve una página a la carpeta de su módulo y corrige TODAS las rutas: las suyas, las de quienes la enlazan,
// el mapa shared/core/routes.js y la lista sin conexión de sw.js (sube tú el número de CACHE al terminar).
// Vale también para un archivo .js o .css (help.js): corrige a quienes lo cargan, pero no entra en routes.js.
// Uso (desde la raíz):  node tools/move-page.js compare.html modules/compare
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, ".."), P = path.posix;
const [file, dir] = process.argv.slice(2);
if (!file || !dir || !fs.existsSync(path.join(ROOT, file))) { console.error("Uso: node tools/move-page.js pagina.html modules/<modulo>"); process.exit(1); }
const dest = P.join(dir.split(path.sep).join("/"), file);
const isPage = file.endsWith(".html");
const pages = execFileSync("git", ["ls-files", "*.html"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter((f) => f && !/^(tests|tools|docs|database)\//.test(f) && fs.existsSync(path.join(ROOT, f)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), write = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const rel = (from, to) => { const r = P.relative(P.dirname(from), to); return r.startsWith(".") ? r : "./" + r; };
fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
execFileSync("git", ["mv", file, dest], { cwd: ROOT });
let total = 0;
for (const old of pages) {
  const now = old === file ? dest : old; let n = 0;
  // Rutas relativas entre comillas o paréntesis: "./x", "../x" (en etiquetas, estilos y JavaScript).
  const out = read(now).replace(/(["'`(])(\.{1,2}\/[\w@./-]+)(?=["'`)?#])/g, (all, q, u) => {
    const target = P.join(P.dirname(old), u), moved = target === file ? dest : target, next = rel(now, moved);
    if (next === u) return all; n++; return q + next;
  });
  const bare = out.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => new RegExp(`["'\`]${file.replace(".", "\\.")}`).test(l));
  for (const [i, l] of bare) console.log(`REVISAR A MANO ${now}:${i} (nombre suelto, sin ruta): ${l.trim().slice(0, 120)}`);
  if (n) { write(now, out); total += n; }
}
const R = "shared/core/routes.js", r = read(R); if (isPage) write(R, r.replace("  var PAGES = {\n", `  var PAGES = {\n    "${file}": "${dest}",\n`));
write("sw.js", read("sw.js").replace(`"./${file}"`, `"./${dest}"`));
console.log(`${file} -> ${dest}: ${total} rutas corregidas. Ahora: sube CACHE en sw.js y ejecuta npm run smoke.`);
