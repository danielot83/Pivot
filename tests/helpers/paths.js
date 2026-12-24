// Rutas comunes de las herramientas de prueba (tests/helpers/).
// ROOT = la carpeta de la app (la raíz del repositorio, dos niveles por encima).
// Se puede cambiar con la variable de entorno PIVOT_ROOT (por ejemplo, para probar una copia antigua).
const path = require("path"), fs = require("fs");
const ROOT = process.env.PIVOT_ROOT || path.join(__dirname, "..", "..");
// Librerías de apoyo (jspdf, xlsx): las que instala `npm install` en la raíz del repositorio.
function needLib(spec) {
  try { return require.resolve(spec); } catch (e) { throw new Error(`Falta la librería ${spec}: ejecuta "npm install" en la raíz del repositorio.`); }
}
module.exports = { ROOT, needLib };
