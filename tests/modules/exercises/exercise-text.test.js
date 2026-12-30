// Texto libre en el diagrama del Creador de ejercicios. Uso: node t_exercise_text.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("exercises", lang, {}); const p = h.page; await p.waitForTimeout(500); await p.evaluate(() => { showForm(false); pivotFoldSection("sec-diagram-toggle", true); });
  const answers = ["Press the ball!"]; let asked = [];
  p.on("dialog", async (d) => { asked.push(d.message()); if (answers.length) await d.accept(answers.shift()); else await d.dismiss(); });
  // la herramienta existe y está traducida
  const label = await p.evaluate(() => (document.querySelector('.tool-btn[data-tool="text"]') || {}).textContent);
  ok(!!label, "botón de texto libre: " + label);
  if (lang !== "en") ok(label !== "Free text", "botón traducido");
  await p.evaluate(() => { document.getElementById("new-exercise-btn") && document.getElementById("new-exercise-btn").click(); });
  await p.click('.tool-btn[data-tool="text"]');
  const box = await p.locator("#court-canvas").boundingBox();
  await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3); await p.waitForTimeout(300);
  let els = await p.evaluate(() => JSON.parse(JSON.stringify(currentElements())));
  ok(els.length === 1 && els[0].type === "text" && els[0].text === "Press the ball!", "texto colocado: " + JSON.stringify(els));
  ok(asked.length === 1, "pregunta una vez: " + asked[0]);
  // se dibuja (pinta píxeles en la zona del texto)
  const painted = await p.evaluate(() => { const c = document.getElementById("court-canvas"), x = c.getContext("2d"); const r = window.devicePixelRatio || 1; const d = x.getImageData(Math.round(c.width * 0.5) - 20, Math.round(c.height * 0.3) - 6, 40, 12).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 80) dark++; return dark; });
  ok(painted > 10, "el texto se pinta en el lienzo (" + painted + " píxeles oscuros)");
  // clic en vacío con la herramienta cancelada → nada
  await p.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.6); await p.waitForTimeout(300);
  els = await p.evaluate(() => currentElements().length);
  ok(els === 1, "cancelar el diálogo no añade nada");
  // seleccionar y arrastrar
  await p.click('.tool-btn[data-tool="select"]');
  await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !!courtEditor.selected() && courtEditor.selected().type === "text"), "se selecciona haciendo clic en su caja");
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 5 }); await p.mouse.up();
  const pos = await p.evaluate(() => ({ x: currentElements()[0].x, y: currentElements()[0].y }));
  ok(Math.abs(pos.x - 0.4) < 0.06 && Math.abs(pos.y - 0.5) < 0.05, "se arrastra: " + JSON.stringify(pos));
  // un clic abre su tarjeta, y ahí se cambia
  await p.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5); await p.fill(".ce-card input", "Edited text"); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  ok((await p.evaluate(() => currentElements()[0].text)) === "Edited text", "se edita en su tarjeta");
  // guardado: el payload conserva el texto (JSON del diagrama)
  const json = await p.evaluate(() => JSON.stringify(diagram));
  ok(json.includes("Edited text") && json.includes('"type":"text"'), "el diagrama guardado incluye el texto");
  // copiar al siguiente diagrama: el texto se copia tal cual
  await p.click("#copy-step-btn").catch(() => {}); await p.waitForTimeout(400);
  const nextHas = await p.evaluate(() => Object.values(diagram).some((arr, i) => i > 0 && (arr || []).some((e) => e.type === "text" && e.text === "Edited text")));
  ok(nextHas, "«Copiar al siguiente diagrama» copia el texto");
  // borrar
  await p.evaluate(() => { currentStep = COURT_IDS[0]; });
  // texto largo se parte en líneas y no desborda
  const lines = await p.evaluate(() => diagramTextLines("This is a very long note that must wrap onto several lines nicely").length);
  ok(lines >= 3 && lines <= 4, "texto largo en " + lines + " líneas");
  // borrar con el botón
  await p.evaluate(() => { const a = currentElements(); courtEditor.select(a.find((e) => e.type === "text")); });
  const before = await p.evaluate(() => currentElements().length);
  await p.click("#delete-element-btn"); await p.waitForTimeout(200);
  ok((await p.evaluate(() => currentElements().length)) === before - 1, "se borra con «Delete element»");
  ok(h.errors.length === 0, "sin errores JS " + h.errors.join("|"));
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH", e.message); process.exit(2); });
