// Fallos de la web ya conocidos y pendientes de decidir. Las pruebas de humo avisan de ellos pero no fallan.
// Al arreglar uno, quítalo de aquí para que la prueba vuelva a vigilarlo.
module.exports = {
  KNOWN_MISSING: new Set([
    // La tipografía Sora: todas las páginas la piden y los archivos nunca se subieron (404), así que los títulos salen con la letra del sistema.
    "sora-regular.woff", "sora-bold.woff",
  ]),
};
