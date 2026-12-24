// Rutas comunes de las herramientas de prueba (tests/helpers/).
// ROOT = la carpeta de la app (la raíz del repositorio, dos niveles por encima).
// Se puede cambiar con la variable de entorno PIVOT_ROOT (por ejemplo, para probar una copia antigua).
const path = require("path"), fs = require("fs");
const ROOT = process.env.PIVOT_ROOT || path.join(__dirname, "..", "..");
// Librerías de apoyo (jspdf, xlsx): las que instala `npm install` en la raíz del repositorio.
function needLib(spec) {
  try { return require.resolve(spec); } catch (e) { throw new Error(`Falta la librería ${spec}: ejecuta "npm install" en la raíz del repositorio.`); }
}
// Ruta (desde la raíz) de una página por su nombre, según shared/core/routes.js; si no está en el mapa, en la raíz.
function pagePath(name, root = ROOT) {
  const f = name.endsWith(".html") ? name : name + ".html", r = path.join(root, "shared", "core", "routes.js");
  const m = fs.existsSync(r) && fs.readFileSync(r, "utf8").match(new RegExp(`^\\s*"${f.replace(/\./g, "\\.")}": "([^"]+)"`, "m"));
  return m ? m[1] : f;
}
module.exports = { ROOT, needLib, pagePath };
