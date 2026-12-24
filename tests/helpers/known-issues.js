// Fallos de la web ya conocidos y pendientes de decidir. Las pruebas de humo avisan de ellos pero no fallan.
// Al arreglar uno, quítalo de aquí para que la prueba vuelva a vigilarlo.
module.exports = {
  KNOWN_MISSING: new Set([
    // Solo las versiones antiguas de privacidad, que no se tocan, piden la letra Sora por su dirección vieja. El resto usa shared/fonts/.
    "sora-regular.woff", "sora-bold.woff",
  ]),
};
