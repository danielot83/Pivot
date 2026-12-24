// Lo ejecuta el despliegue (no hace falta lanzarlo a mano). Mantiene vivas las direcciones antiguas sin ensuciar el repositorio:
//  1. Redirecciones: /compare.html -> /modules/compare/compare.html, conservando ?… y #… (favoritos, app instalada, correos).
//     Salen solas del mapa shared/core/routes.js. Son para siempre.
//  2. TEMPORAL (24.12.2026): copias de lo común en la raíz, por si un navegador guarda aún una página antigua que lo pide allí.
//     Se puede quitar COPIES a partir de febrero de 2027; el despliegue borrará entonces las copias del servidor.
// Uso: node tools/deploy/old-addresses.js [carpeta de la web]
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, "..", "..")), COPIES = true;
const src = fs.readFileSync(path.join(ROOT, "shared/core/routes.js"), "utf8");
const pages = [...src.matchAll(/^\s*"([\w-]+\.html)":\s*"([\w/-]+\.html)",?$/gm)];
for (const [, from, to] of pages) {
  if (fs.existsSync(path.join(ROOT, from))) throw new Error(from + " existe en la raíz y también en routes.js");
  fs.writeFileSync(path.join(ROOT, from), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PlayPivot</title><meta name="robots" content="noindex">
<script>location.replace("./${to}" + location.search + location.hash);</script>
<noscript><meta http-equiv="refresh" content="0; url=./${to}"></noscript></head><body><a href="./${to}">PlayPivot</a></body></html>\n`);
}
let copies = 0;
if (COPIES) for (const d of fs.readdirSync(path.join(ROOT, "shared"), { withFileTypes: true })) if (d.isDirectory())
  for (const f of fs.readdirSync(path.join(ROOT, "shared", d.name))) { const t = path.join(ROOT, f); if (f !== "routes.js" && !fs.existsSync(t)) { fs.copyFileSync(path.join(ROOT, "shared", d.name, f), t); copies++; } }
// La ayuda también estaba en la raíz (help.js carga sus textos de su propia carpeta).
if (COPIES) for (const f of fs.readdirSync(path.join(ROOT, "modules/help"))) if (/^help[\w-]*\.(js|css)$/.test(f) && !fs.existsSync(path.join(ROOT, f))) { fs.copyFileSync(path.join(ROOT, "modules/help", f), path.join(ROOT, f)); copies++; }
console.log(`${pages.length} redirecciones y ${copies} copias temporales`);
