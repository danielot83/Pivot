// Pop-up «Añadir una idea» del feedback de entrenamiento. Uso: node t_training_ideas.js [en|fr|es]
const { open } = require("../../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("training", lang, {}); const p = h.page; await p.waitForTimeout(400);
  await p.evaluate(async () => {
    const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...base }];
    const ex = (id, name, cats) => ({ id, name, number: 1, categories: cats, material: [], objectives: [], description: "", variants: "", diagram: null, difficulty: 1, language: "en", favorite: false, age: ["U10"], created_by: "u1", organization_id: "o1", visibility: "team" });
    db["rpc:visible_exercises"] = [ex("x1", "3-man weave", ["Passing", "Fast break"]), ex("x2", "Layups", ["Shooting"]), ex("x3", "Zig zag", ["Dribble"])];
    db["rpc:visible_trainings"] = []; db.profiles = [{ id: "u1", full_name: "D" }];
    currentOrgId = "o1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentUserId = "u1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female";
    lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
    await loadExerciseOptions(); await loadTeamPlayers(); await loadTrainingsList(); newTraining();
    addExerciseToSession("x2");
  });
  await p.waitForTimeout(300);
  // el bloque de feedback está plegado: se abre
  await p.evaluate(() => { const l = document.getElementById("feedback-toggle-link"); if (l) l.click(); });
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => !!document.getElementById("add-idea-btn") && document.getElementById("add-idea-btn").offsetWidth > 0), "botón «Añadir una idea» visible: " + await p.evaluate(() => document.getElementById("add-idea-btn").textContent));
  await p.click("#add-idea-btn");
  ok(await p.evaluate(() => !!document.querySelector("#idea-overlay .idea-box")), "se abre el pop-up");
  // añadir sin nada → aviso
  await p.click("#idea-add-confirm");
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#idea-overlay .idea-err")).display !== "none"), "sin nada elegido avisa");
  // elegir tema → filtra ejercicios
  const nAll = await p.evaluate(() => document.querySelectorAll("#idea-overlay select option").length);
  await p.evaluate(() => { [...document.querySelectorAll("#idea-overlay .idea-chips")[0].children].find((b) => /Passing|Passes|Pase/.test(b.textContent)).click(); });
  const names = await p.evaluate(() => [...document.querySelectorAll("#idea-overlay select option")].map((o) => o.textContent));
  ok(names.some((n) => n === "3-man weave") && !names.some((n) => n === "Layups") && !names.some((n) => n === "Zig zag"), "el tema filtra los ejercicios: " + names.join("|"));
  ok(nAll > names.length, "antes " + nAll + " opciones, ahora " + names.length);
  await p.selectOption("#idea-overlay select", "x1");
  await p.evaluate(() => { document.querySelectorAll("#idea-overlay .idea-chips")[1].children[2].click(); }); // «Make it harder»
  await p.fill("#idea-overlay input[maxlength]", "fewer cones");
  await p.click("#idea-add-confirm");
  ok(await p.evaluate(() => !document.getElementById("idea-overlay")), "se cierra al añadir");
  const val = await p.evaluate(() => document.getElementById("tr-next").value);
  ok(/^• /.test(val) && val.includes("3-man weave") && val.includes("fewer cones"), "línea añadida: " + val);
  // segunda idea: se apila en otra línea; Esc cierra sin añadir
  await p.click("#add-idea-btn");
  await p.keyboard.press("Escape");
  ok(await p.evaluate(() => !document.getElementById("idea-overlay")), "Esc cierra el pop-up");
  await p.click("#add-idea-btn");
  await p.fill("#idea-overlay input[maxlength]", "Shooting from corners");
  await p.click("#idea-add-confirm");
  const lines = (await p.evaluate(() => document.getElementById("tr-next").value)).split("\n");
  ok(lines.length === 2 && lines[1].includes("Shooting from corners"), "segunda idea en otra línea: " + JSON.stringify(lines));
  // XSS: el nombre del ejercicio/nota va como texto
  await p.click("#add-idea-btn");
  await p.fill("#idea-overlay input[maxlength]", '<img src=x onerror="window.__xss=1">');
  await p.click("#idea-add-confirm"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !window.__xss && !document.querySelector("#tr-next img")), "sin inyección de HTML");
  // se guarda con la sesión (payload del feedback)
  await p.evaluate(() => { document.getElementById("tr-title").value = "Test"; });
  await p.evaluate(async () => { await saveTraining(); }); await p.waitForTimeout(400);
  const w = await p.evaluate(() => JSON.stringify(window.__WRITES || []));
  ok(w.includes("3-man weave") && w.includes("fewer cones"), "las ideas viajan en el guardado");
  // móvil
  await h.close();
  const m = await open("training", lang, { viewport: { width: 375, height: 700 } });
  await m.page.waitForTimeout(400);
  await m.page.evaluate(() => { document.getElementById("training-area").style.display = "block"; const f = document.getElementById("feedback-section"); f.style.display = "block"; });
  await m.page.evaluate(() => document.getElementById("add-idea-btn").click()); await m.page.waitForTimeout(300);
  const mm = await m.page.evaluate(() => { const b = document.querySelector("#idea-overlay .idea-box").getBoundingClientRect(); return { w: b.width, iw: innerWidth, sw: document.documentElement.scrollWidth }; });
  ok(mm.w <= mm.iw && mm.sw <= mm.iw + 1, "móvil: pop-up cabe (" + Math.round(mm.w) + "/" + mm.iw + ", página " + mm.sw + ")");
  ok(h.errors.length === 0 && m.errors.length === 0, "sin errores JS " + h.errors.concat(m.errors).join("|"));
  await m.close();
  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH", e.message); process.exit(2); });
