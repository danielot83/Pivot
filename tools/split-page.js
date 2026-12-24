// Separa una página en tres archivos de su misma carpeta: contenido (.html), diseño (.css) y código (.js). No cambia ni una línea de lo que saca
// (salvo las rutas url(…) del diseño si va a otra carpeta). Los <script> de una sola línea se quedan donde están.
//  - <style>…</style>          -> x.css, enlazado en el mismo sitio (el orden de los estilos importa)
//  - el <script> de la página  -> x.js, cargado en el mismo sitio (el orden de los scripts importa)
//  - el bloque de Matomo, igual en todas las páginas -> shared/core/analytics.js
// Añade x.css y x.js a la lista sin conexión de sw.js (sube tú el número de CACHE). Uso: node tools/split-page.js modules/compare/compare.html
// Si los nombres x.css / x.js ya están ocupados, di otro (sin extensión): node tools/split-page.js modules/help/help.html modules/help/help-page
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
const page = process.argv[2], P = path.posix, stop = (m) => { console.error(m); process.exit(1); };
if (!page || !/^(modules\/[\w-]+\/[\w-]+|index)\.html$/.test(page) || !fs.existsSync(path.join(ROOT, page))) stop("Uso: node tools/split-page.js modules/<modulo>/<pagina>.html");
const at = (f) => path.join(ROOT, f), base = process.argv[3] || page.replace(/\.html$/, ""), css = base + ".css", js = base + ".js";
const rel = (from, to) => { const r = P.relative(P.dirname(from), to); return r.startsWith(".") ? r : "./" + r; };
for (const f of [css, js]) if (fs.existsSync(at(f))) stop(f + " ya existe: no lo piso");
let html = fs.readFileSync(at(page), "utf8");
const take = (re, what) => { const all = [...html.matchAll(re)]; if (all.length !== 1) stop(`${page}: esperaba 1 ${what} y hay ${all.length}; sepáralo a mano`); return all[0]; };
const swap = (block, tag) => { html = html.slice(0, block.index) + tag + html.slice(block.index + block[0].length); };
const matomo = [...html.matchAll(/<script>((?:(?!<\/script>)[\s\S])*matomo\.js(?:(?!<\/script>)[\s\S])*)<\/script>/g)];
const plain = (s) => s.replace(/^\s*(\/\*.*\*\/|\/\/.*)$/gm, "").replace(/\s+\/\/ .*$/gm, "").replace(/\s+/g, " ").trim();
if (matomo.length === 1) {
  if (!plain(fs.readFileSync(at("shared/core/analytics.js"), "utf8")).endsWith(plain(matomo[0][1]))) stop(page + ": su bloque de Matomo no es como shared/core/analytics.js");
  swap(matomo[0], '<script src="../../shared/core/analytics.js"></script>');
}
const style = take(/<style>\n?([\s\S]*?)<\/style>/g, "<style>"); swap(style, `<link rel="stylesheet" href="${rel(page, css)}" />`);
const design = P.dirname(css) === P.dirname(page) ? style[1] : style[1].replace(/url\("(\.{1,2}\/[^"]+)"\)/g, (_, u) => `url("${rel(css, P.join(P.dirname(page), u))}")`);
// Dos bloques de código seguidos (sin nada entre medias) son uno solo.
html = html.replace(/(<script>\n(?:(?!<\/script>)[\s\S])*)<\/script>\s*<script>\n/g, "$1\n");
const code = take(/<script>\n([\s\S]*?)<\/script>/g, "<script>"); swap(code, `<script src="${rel(page, js)}"></script>`);
fs.writeFileSync(at(css), design); fs.writeFileSync(at(js), code[1]); fs.writeFileSync(at(page), html);
const sw = fs.readFileSync(at("sw.js"), "utf8"), entry = `"./${page}"`;
if (sw.includes(entry)) fs.writeFileSync(at("sw.js"), sw.replace(entry, `${entry}, "./${css}", "./${js}"`));
const lines = (s) => s.split("\n").length; console.log(`${page}: contenido ${lines(html)} líneas, diseño ${lines(style[1])}, código ${lines(code[1])}. Ahora: sube CACHE en sw.js y ejecuta npm test.`);
