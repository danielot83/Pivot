// Diálogos propios (paquete E): confirmar / preguntar / avisar, teclado, cola, traducción y un flujo real (borrar jugador). Uso: node t_dialog.js [en|fr|es]
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const L = { en: { cancel: "Cancel", del: "Delete", ok: "OK", rem: "Remove" }, fr: { cancel: "Annuler", del: "Supprimer", ok: "OK", rem: "Retirer" }, es: { cancel: "Cancelar", del: "Eliminar", ok: "Aceptar", rem: "Quitar" } }[lang];
(async () => {
  const h = await open("roster", lang, { customDialogs: true, viewport: { width: 1000, height: 800 } }); const { page } = h;
  let nativeDialogs = 0; page.on("dialog", async (d) => { nativeDialogs++; await d.dismiss(); });
  await page.waitForTimeout(300);
  const ev = (f, a) => page.evaluate(f, a);
  const visible = () => ev(() => !!document.querySelector(".pv-dialog"));
  const txt = (sel) => ev((s) => (document.querySelector(s) || {}).textContent || "", sel);

  // 1. confirm neutro: aceptar
  await ev(() => { window.__r = "pending"; pivotConfirm("Save this?").then((v) => { window.__r = v; }); });
  await page.waitForTimeout(50);
  ok(await visible(), "confirm: aparece el diálogo propio");
  ok((await txt(".pv-dialog-ok")) === L.ok && (await txt(".pv-dialog-btn:not(.pv-dialog-ok)")) === L.cancel, "confirm neutro: botones " + L.cancel + " / " + L.ok);
  ok(await ev(() => document.activeElement.classList.contains("pv-dialog-ok")), "confirm neutro: el foco está en Aceptar");
  await ev(() => document.querySelector(".pv-dialog-ok").click());
  await page.waitForTimeout(30);
  ok((await ev(() => window.__r)) === true && !(await visible()), "aceptar devuelve true y cierra");
  // 2. confirm peligroso: foco en Cancelar, rojo, Esc cancela
  await ev(() => { window.__r = "pending"; pivotConfirm("Delete this thing? This can't be undone.").then((v) => { window.__r = v; }); });
  await page.waitForTimeout(50);
  ok((await txt(".pv-dialog-ok")) === L.del && await ev(() => document.querySelector(".pv-dialog-ok").classList.contains("danger")), "peligroso: botón «" + L.del + "» en rojo");
  ok(await ev(() => document.activeElement.textContent === document.querySelectorAll(".pv-dialog-btn")[0].textContent && !document.activeElement.classList.contains("pv-dialog-ok")), "peligroso: el foco empieza en Cancelar");
  await page.keyboard.press("Escape"); await page.waitForTimeout(30);
  ok((await ev(() => window.__r)) === false && !(await visible()), "Esc cancela (false)");
  // 3. «Remove» -> botón «Quitar/Remove»
  await ev(() => { pivotConfirm('Remove "U10" (2026-2027) and all its players? This can\'t be undone.'); });
  await page.waitForTimeout(50);
  ok((await txt(".pv-dialog-ok")) === L.rem, "texto «Remove…» -> botón " + L.rem);
  await ev(() => document.querySelector(".pv-dialog-btn:not(.pv-dialog-ok)").click());
  await page.waitForTimeout(30);
  // 4. prompt: valor por defecto, Enter acepta, Esc/Cancelar devuelve null
  await ev(() => { window.__r = "pending"; pivotPrompt("New name:", "Senior").then((v) => { window.__r = v; }); });
  await page.waitForTimeout(50);
  ok((await ev(() => document.querySelector(".pv-dialog-input").value)) === "Senior" && await ev(() => document.activeElement.classList.contains("pv-dialog-input")), "prompt: valor por defecto y foco en el campo");
  await page.keyboard.type("X"); await page.keyboard.press("Enter"); await page.waitForTimeout(30);
  ok((await ev(() => window.__r)) === "X", "prompt: Enter acepta (texto sustituido por lo tecleado: «" + (await ev(() => window.__r)) + "»)");
  await ev(() => { window.__r = "pending"; pivotPrompt("Name?", "A").then((v) => { window.__r = v; }); });
  await page.waitForTimeout(50);
  await ev(() => document.querySelector(".pv-dialog-btn:not(.pv-dialog-ok)").click()); await page.waitForTimeout(30);
  ok((await ev(() => window.__r)) === null, "prompt: Cancelar devuelve null");
  // 5. alert
  await ev(() => { window.__r = "pending"; pivotAlert("Couldn't save that.").then((v) => { window.__r = "done"; }); });
  await page.waitForTimeout(50);
  ok((await ev(() => document.querySelectorAll(".pv-dialog-btn").length)) === 1, "alert: un solo botón");
  await page.keyboard.press("Enter"); await page.waitForTimeout(30);
  ok((await ev(() => window.__r)) === "done" && !(await visible()), "alert: Enter lo cierra");
  // 6. cola: dos diálogos seguidos se muestran uno tras otro
  await ev(() => { window.__q = []; pivotConfirm("A?").then((v) => window.__q.push("A" + v)); pivotConfirm("B?").then((v) => window.__q.push("B" + v)); });
  await page.waitForTimeout(50);
  ok((await ev(() => document.querySelectorAll(".pv-dialog").length)) === 1 && (await txt(".pv-dialog-msg")) === "A?", "cola: solo se ve el primero");
  await ev(() => document.querySelector(".pv-dialog-ok").click()); await page.waitForTimeout(60);
  ok((await txt(".pv-dialog-msg")) === "B?", "cola: después el segundo");
  await ev(() => document.querySelector(".pv-dialog-btn:not(.pv-dialog-ok)").click()); await page.waitForTimeout(40);
  ok(JSON.stringify(await ev(() => window.__q)) === '["Atrue","Bfalse"]', "cola: respuestas en orden " + JSON.stringify(await ev(() => window.__q)));
  // 7. Tab no se sale
  await ev(() => { pivotConfirm("Keep focus?"); }); await page.waitForTimeout(50);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  ok(await ev(() => !!document.activeElement.closest(".pv-dialog")), "Tab se queda dentro del diálogo");
  await page.keyboard.press("Escape"); await page.waitForTimeout(30);
  // 8. flujo real: borrar jugador (roster) -> Cancelar no escribe, Eliminar sí
  await ev(async () => {
    const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female", guest: false };
    db.players = [{ id: "p1", first_name: "Ana", last_name: "Pérez", jersey_number: "7", active: true, ...base }];
    window.__WRITES = [];
  });
  await ev(() => { deletePlayer({ id: "p1", first_name: "Ana", last_name: "Pérez" }); }); await page.waitForTimeout(80);
  ok((await txt(".pv-dialog-msg")).includes("Ana Pérez"), "borrar jugador: pregunta con el nombre");
  await ev(() => document.querySelector(".pv-dialog-btn:not(.pv-dialog-ok)").click()); await page.waitForTimeout(80);
  ok((await ev(() => (window.__WRITES || []).filter((w) => w[0] === "delete").length)) === 0, "borrar jugador: Cancelar no escribe nada");
  await ev(() => { deletePlayer({ id: "p1", first_name: "Ana", last_name: "Pérez" }); }); await page.waitForTimeout(80);
  await ev(() => document.querySelector(".pv-dialog-ok").click()); await page.waitForTimeout(120);
  ok((await ev(() => (window.__WRITES || []).filter((w) => w[0] === "delete").length)) === 1, "borrar jugador: aceptar escribe el delete");
  ok(nativeDialogs === 0, "no ha salido ningún diálogo nativo (" + nativeDialogs + ")");
  // 9. móvil sin desborde
  await page.setViewportSize({ width: 360, height: 640 });
  await ev(() => { pivotConfirm("Delete a very long name " + "x".repeat(200) + "?"); }); await page.waitForTimeout(60);
  ok(await ev(() => { const b = document.querySelector(".pv-dialog").getBoundingClientRect(); return b.left >= 0 && b.right <= window.innerWidth && document.documentElement.scrollWidth <= window.innerWidth + 1; }), "360 px: el diálogo cabe en pantalla");
  await h.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
