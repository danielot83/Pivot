// Avisa si alguien copia código en vez de usar lo común: la misma función (de 5 líneas o más), escrita igual en dos archivos.
// shared/vendor/ no se mira: es código escrito por otros.
// Las copias de KNOWN ya existían y se explican en docs/UNUSED.md. Al juntar una, quítala de aquí. No añadas ninguna nueva: llévala a shared/.
const fs = require("fs"), path = require("path"), acorn = require("acorn"), { ROOT } = require("../helpers/paths");
const KNOWN = new Set(["loadTree", "loadMyOrganization", "loadPdfSections"]);
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "vendor") walk(f); } else if (/\.js$/.test(f) && !/i18n-|help-(en|fr|es|index)/.test(f)) files.push(f); } };
walk(path.join(ROOT, "modules")); walk(path.join(ROOT, "shared"));
const by = {};
for (const f of files) {
  const src = fs.readFileSync(f, "utf8"), tree = acorn.parse(src, { ecmaVersion: "latest", allowReturnOutsideFunction: true });
  for (const n of tree.body) if (n.type === "FunctionDeclaration") {
    const body = src.slice(n.start, n.end).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""); if (body.trim().split("\n").filter((l) => l.trim()).length < 5) continue;
    (by[body.replace(/\s+/g, " ")] = by[body.replace(/\s+/g, " ")] || { name: n.id.name, in: [] }).in.push(path.relative(ROOT, f));
  }
}
let bad = 0; const seen = new Set();
for (const d of Object.values(by)) if (d.in.length > 1) { seen.add(d.name); if (!KNOWN.has(d.name)) { bad++; console.log(`FAIL ${d.name}() está copiada en ${d.in.join(", ")}: llévala a shared/`); } }
for (const k of KNOWN) if (!seen.has(k)) { bad++; console.log(`FAIL ${k} ya no está copiada: quítala de KNOWN`); }
if (!bad) console.log(`ok   ninguna copia nueva en ${files.length} archivos`);
process.exit(bad ? 1 : 0);
