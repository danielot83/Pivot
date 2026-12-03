// Rutas comunes de las herramientas de prueba (tools/).
// ROOT = la carpeta de la app (la raíz del repositorio, un nivel por encima de tools/).
// Se puede cambiar con la variable de entorno PIVOT_ROOT (por ejemplo, para probar una copia antigua).
const path = require("path"), fs = require("fs");
const ROOT = process.env.PIVOT_ROOT || path.join(__dirname, "..");
// Librerías de apoyo (jspdf, xlsx): se buscan con require.resolve (npm install en cualquier sitio / NODE_PATH)
// y, si no están, en las rutas que usaba el entorno de trabajo original.
function findLib(spec, fallbacks) {
  try { return require.resolve(spec); } catch (e) { /* no instalada: probar fallbacks */ }
  for (const f of fallbacks || []) { if (fs.existsSync(f)) return f; }
  return null;
}
module.exports = { ROOT, findLib };
