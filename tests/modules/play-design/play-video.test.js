// Vídeo para el móvil + GIF de Diseño de jugadas. Uso: node t_play_video.js [en|fr|es]
// El GIF solo se prueba si PIVOT_GIFJS_DIR apunta a node_modules/gif.js/dist (con gif.js y gif.worker.js).
const { open } = require("../../helpers/harness");
const fs = require("fs"), cp = require("child_process");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const G = process.env.PIVOT_GIFJS_DIR;
(async () => {
  const h = await open("play_design", lang, { keepInit: true }); const p = h.page;
  if (G) {
    await p.addScriptTag({ content: fs.readFileSync(G + "/gif.js", "utf8") });
    await p.route("**/gif.worker.js", (r) => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(G + "/gif.worker.js", "utf8") }));
  }
  await p.waitForTimeout(1200);
  const label = await p.evaluate(() => document.getElementById("download-video-btn") && document.getElementById("download-video-btn").textContent);
  ok(!!label, "botón de vídeo: " + label);
  if (lang !== "en") ok(!/Download video/.test(label), "botón traducido");
  await p.evaluate(() => {
    steps = [{ courtType: "half", note: "", points: [{ id: "a", type: "player", x: .3, y: .6, label: "1", color: "#141414" }, { id: "b", type: "ball", x: .32, y: .58, color: "#141414" }], actions: [{ type: "arrow", points: [[.3, .6], [.6, .3]], color: "#141414", pointId: "a" }], branches: null },
      { courtType: "half", note: "", points: [{ id: "a", type: "player", x: .6, y: .3, label: "1", color: "#141414" }], actions: [{ type: "pass", points: [[.6, .3], [.8, .7]], color: "#141414" }], branches: null }];
    currentStepIndex = 0; buildStepTabs(); resizeCanvasForStep(); render();
  });
  // vídeo
  let dl = p.waitForEvent("download", { timeout: 120000 });
  await p.click("#download-video-btn");
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.getElementById("download-video-btn").disabled), "mientras graba el botón está desactivado");
  const d = await dl; const f = "/tmp/t_play_video." + d.suggestedFilename().split(".").pop(); await d.saveAs(f);
  ok(/\.(mp4|webm)$/.test(d.suggestedFilename()) && fs.statSync(f).size > 5000, "vídeo descargado: " + d.suggestedFilename() + " " + fs.statSync(f).size + " bytes");
  try {
    const out = cp.execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 ${f}`).toString().trim();
    ok(parseFloat(out) > 2.5, "duración del vídeo " + out + " s");
  } catch (e) { console.log("(ffprobe no disponible)"); }
  await p.waitForTimeout(500);
  ok(!(await p.evaluate(() => document.getElementById("download-video-btn").disabled)), "botón activo otra vez");
  ok(await p.evaluate(() => !animating && !gifBusy), "estado libre tras grabar");
  // sin MediaRecorder: avisa y no se rompe
  await p.evaluate(() => { window.__MR = window.MediaRecorder; window.MediaRecorder = undefined; });
  await p.click("#download-video-btn"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => /Chrome|Safari/.test(document.getElementById("msg").textContent)), "sin MediaRecorder: mensaje claro");
  await p.evaluate(() => { window.MediaRecorder = window.__MR; });
  // GIF (opcional)
  if (G) {
    dl = p.waitForEvent("download", { timeout: 120000 });
    await p.click("#download-gif-btn");
    const g = await dl; const gf = "/tmp/t_play_video.gif"; await g.saveAs(gf);
    const b = fs.readFileSync(gf);
    ok(b.slice(0, 6).toString() === "GIF89a", "GIF válido");
    let frames = 0, delays = new Set(), loop = false;
    for (let i = 0; i < b.length - 8; i++) { if (b[i] === 0x21 && b[i + 1] === 0xF9 && b[i + 2] === 4) { frames++; delays.add(b.readUInt16LE(i + 4)); } if (b.slice(i, i + 11).toString() === "NETSCAPE2.0") loop = true; }
    ok(frames >= 10, "GIF con " + frames + " fotogramas");
    ok(loop, "GIF en bucle");
    ok([...delays].some((x) => x >= 40), "pausa al final de cada paso " + [...delays].join(","));
  }
  ok(h.errors.length === 0, "sin errores JS " + h.errors.join("|"));
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH", e.message); process.exit(2); });
