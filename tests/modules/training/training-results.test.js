// Creador de entrenos: qué se guarda al crear, editar, duplicar, pasar lista y borrar. Uso: node …/training-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("training", process.argv[2] || "en"); const { page } = h;
  let answer = true; page.on("dialog", (d) => (answer ? d.accept(d.defaultValue()) : d.dismiss()));
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const T = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
    db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...T }]; db.teams = [T]; db.profiles = [];
    const X = (id, name, categories) => ({ id, name, categories, material: ["Balls"], objectives: ["Pase"], number: 1, organization_id: "o1", visibility: "team", language: "en", created_by: "u1" });
    db["rpc:visible_exercises"] = [X("x1", "Rondo", ["Passing"]), X("x2", "Bandejas", ["Shooting"])];
    const t = { id: "t1", number: 4, date: "2026-10-01", title: "Viejo", planned_minutes: 0, coaches: ["Marc"], main_objective: "Passing", visibility: "team", language: "fr", translation_group_id: "gt1", rating: 3, comments: "Bien", ...T };
    db.trainings = [t]; db["rpc:visible_trainings"] = [t]; db.training_exercises = [{ id: "r1", training_id: "t1", exercise_id: "x1", order_index: 0, duration_minutes: 12, key_points: ["Mirar"], exercises: { name: "Rondo" } }];
    db.attendance = [{ id: "a1", training_id: "t1", player_id: "p1", status: "present" }];
    currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentSeason = T.season; currentTeam = T.team; currentTeamCategory = ""; currentTeamGender = T.team_gender; lastTreeRows = [T];
    await loadExerciseOptions(); await loadTeamPlayers(); await loadTrainingsList(); newTraining(); window.__WRITES = [];
  });
  const save = async () => { await page.evaluate(() => { const b = document.getElementById("save-training-btn"); b.click(); b.click(); }); await page.waitForTimeout(300); return writes(page); };
  const plan = (w) => w.find((x) => x[1] === "replace_training_exercises")[2];
  const row = (r) => [r.exercise_id, r.order_index, r.duration_minutes, r.is_pause, r.is_match, r.match_format, r.is_freetext, r.notes];
  // Nuevo
  await page.evaluate(() => {
    els.title.value = "Martes"; els.date.value = "2026-11-03"; els.coach1.value = " Dani "; els.planned.value = "75"; addExerciseToSession("x1"); addExerciseToSession("x2");
    sessionExercises[1].duration_minutes = 25; sessionExercises.push({ is_pause: true, name: "Pause", duration_minutes: 5 }, { is_match: true, match_format: "3v3", name: "Match", duration_minutes: 15 }, { is_freetext: true, name: " Charla ", duration_minutes: 3 }); renderSessionTable(); syncSummaryChecklists();
  });
  const n = await save(), p = n[0][2];
  same(n.filter((w) => w[1] === "trainings").map((w) => w[0]), ["insert"], "doble clic en Guardar crea UN entreno");
  same([p.organization_id, p.season, p.team, p.team_gender, p.number, p.title, p.date, p.planned_minutes, p.coaches, p.categories_summary, p.material_summary], ["o1", "2026-2027", "Senior", "Female", 5, "Martes", "2026-11-03", 75, ["Dani"], ["Passing", "Shooting"], ["Balls"]], "datos, número siguiente y resúmenes sacados de los ejercicios");
  same([/^new/.test(plan(n).p_training_id), plan(n).p_rows.map(row)], [true, [["x1", 0, 10, false, false, null, false, null], ["x2", 1, 25, false, false, null, false, null], [null, 2, 5, true, false, null, false, null], [null, 3, 15, false, true, "3v3", false, null], [null, 4, 3, false, false, null, true, "Charla"]]], "guarda el plan en orden: ejercicios, pausa, partido y texto libre");
  // Abrir y editar
  await page.evaluate(() => openTraining("t1")); await page.waitForTimeout(250); await writes(page);
  const u = await save(); same([u[0][0], u[0][1], u[0][3], u[0][2].planned_minutes, u[0][2].title, u[0][2].rating, u[0][2].comments, u[0][2].main_objective, u[0][2].language, u[0][2].translation_group_id], ["update", "trainings", { id: "t1" }, 0, "Viejo", 3, "Bien", "Passing", "fr", "gt1"], "abrir y guardar no pierde nada (ni un 0 en minutos)");
  same([plan(u).p_training_id, plan(u).p_rows.map((r) => [r.exercise_id, r.duration_minutes, r.key_points])], ["t1", [["x1", 12, ["Mirar"]]]], "ni sus ejercicios");
  // Lista
  await page.evaluate(() => document.querySelector("button.present-badge[data-player='p1']").click()); await page.waitForTimeout(150);
  same(await writes(page), [["update", "attendance", { status: "absent" }, { id: "a1" }]], "un clic en la lista cambia solo esa marca");
  // Duplicar
  await page.evaluate(() => duplicateTraining()); const d = await save();
  same([d[0][0], /^Viejo ./.test(d[0][2].title), d[0][2].rating, d[0][2].comments, "translation_group_id" in d[0][2], /^new/.test(plan(d).p_training_id), plan(d).p_rows.length], ["insert", true, null, null, false, true, 1], "duplicar: entreno nuevo, sin la valoración, el original no se toca");
  const del = async () => { await page.evaluate(async () => { await openTraining("t1"); window.__WRITES = []; await deleteTraining(); }); return writes(page); };
  answer = false; same(await del(), [], "borrar: si dices que no, nada"); answer = true; same(await del(), [["delete", "trainings", null, { id: "t1" }]], "borrar: solo ese");
  await commonChecks(h); await finish(h);
})();
