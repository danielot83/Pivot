// El aviso flotante de abajo (#msg) no se queda para siempre: el bueno y corto se va solo; el error espera a que lo cierres (toque o Esc). Uso: node …/notices.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, commonChecks, finish } = require("../helpers/checks");
(async () => {
  const h = await open("play_design", process.argv[2] || "en", { viewport: { width: 390, height: 844 } }), p = h.page;
  const seen = () => p.evaluate(() => getComputedStyle(document.getElementById("msg")).display !== "none"), show = (t, k) => p.evaluate(([t, k]) => showMessage(t, k), [t, k]);
  await show("Guardado", "success"); await p.waitForTimeout(300); ok(await seen(), "el aviso se ve"); await p.waitForTimeout(8200); ok(!await seen(), "a los 8 segundos se va solo");
  await show("Mal", "error"); await p.waitForTimeout(8500); ok(await seen(), "un error se queda"); await p.click("#msg"); ok(!await seen(), "se cierra al tocarlo");
  await show("Mal", "error"); await p.waitForTimeout(100); await p.keyboard.press("Escape"); ok(!await seen(), "se cierra con Esc");
  await commonChecks(h); await finish(h);
})();
