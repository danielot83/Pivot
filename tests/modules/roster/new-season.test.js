// A new season of a team: created from "Copy players", with its players and without touching the logo. Usage: node …/new-season.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, writes, commonChecks, finish } = require("../../helpers/checks");
(async () => {
  const h = await open("roster", process.argv[2] || "en"), { page } = h; await page.waitForTimeout(200);
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.route("**/storage/v1/object/public/logos/**", (r) => (/Senior\.png/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: PNG }) : r.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" })));
  const start = (extra) => page.evaluate(async (extra) => {
    window.pivotEnsureDataNotice = async () => true; window.__UP = [];
    supabaseClient.storage.from = () => ({ upload: async (path, blob) => { __UP.push([path, blob.type]); return {}; } });
    const now = guessSeasonOptions().current, T = { organization_id: "o1", season: now, team: "Senior", team_category: "U14", team_gender: "Female" };
    const P = (id, last_name, more) => ({ id, first_name: "Ana", last_name, jersey_number: id.slice(1), birth_year: 2012, category: "", gender: "Girl", license_number: "L" + id, has_license: true, active: true, dues_paid: true, guest: false, ...T, ...more });
    __DB.players = [P("p7", "Uno"), P("p9", "Dos"), P("p3", "Baja", { active: false }), P("p4", "Suelta", { guest: true }), ...(extra ? [P("p8", "Vieja", { season: "2020-2021" })] : [])];
    __DB.teams = [{ ...T }]; currentOrgId = "o1"; currentUserId = "u1"; myRole = "admin"; currentSeason = now; currentTeam = T.team; currentTeamCategory = "U14"; currentTeamGender = "Female";
    await loadTree(); await loadPlayers(); window.__WRITES = [];
    const y = Number(now.slice(0, 4)); return { now, next: `${y + 1}-${y + 2}` };
  }, extra);
  const { next } = await start(false);
  await page.click("#copy-season-btn");
  ok(await page.evaluate((n) => document.querySelector(".cs-ways").hidden && !document.getElementById("cs-new").hidden && document.getElementById("cs-new-season").value === n && document.getElementById("cs-new-category").value === "U14", next), "no other season: it offers to create the next one, with the same category");
  await page.selectOption("#cs-new-category", "U16"); await page.click("#cs-go"); await page.waitForTimeout(400);
  const w = await writes(page), team = w.find((x) => x[1] === "teams"), rows = (w.find((x) => x[1] === "players") || [])[2] || [];
  same([team && team[0], team && team[2]], ["upsert", { organization_id: "o1", season: next, team: "Senior", team_category: "U16", team_gender: "Female" }], "the season is created");
  same(rows.map((r) => [r.last_name, r.season, r.team_category, r.jersey_number, r.has_license, r.dues_paid]).sort(), [["Dos", next, "U16", "9", false, false], ["Uno", next, "U16", "7", false, false]], "with its active players; not the guest nor the one who left");
  same(await page.evaluate(() => [currentSeason, currentTeamCategory, __UP.length]), [next, "U16", 0], "it opens the new season, and the logo is not touched");
  await start(true); await page.click("#copy-season-btn");
  ok(await page.evaluate(() => !document.querySelector(".cs-ways").hidden && document.getElementById("cs-new").hidden), "with other seasons, both ways can be chosen");
  await page.click('[name="cs-way"][value="create"]'); await page.evaluate((n) => { __DB.players.push({ ...__DB.players[0], id: "pX", season: n }); }, next); await page.click("#cs-go"); await page.waitForTimeout(300);
  same(await writes(page), [], "a season that already has players is never mixed"); await page.click("#cs-close");
  // "New season/team" window
  const make = (sug) => page.evaluate((s) => { window.__made = promptNewTeam(supabaseClient, "o1", s); }, sug);
  await make({ team: "Senior", category: "U14", gender: "Female", seasons: [(await page.evaluate(() => guessSeasonOptions().current))] }); await page.waitForTimeout(300);
  ok(await page.evaluate((n) => !!document.querySelector("#new-team-logo-preview img") && document.getElementById("new-team-season-input").value === n && document.getElementById("new-team-category-input").value === "U14" && document.getElementById("new-team-gender-input").value === "Female", next), "a new season shows the team's logo, and comes filled in");
  await page.fill("#new-team-name-input", "Senior B"); await page.click("#new-team-create-btn"); await page.waitForTimeout(400);
  same(await page.evaluate(() => __UP), [["o1/teams/Senior%20B.png", "image/png"]], "with another name, the logo goes along");
  await page.evaluate(() => { __UP.length = 0; window.__DOWN = "teams"; }); await page.evaluate(() => pivotCreateTeam(supabaseClient, { organization_id: "o1", season: "x", team: "Senior" }));
  same(await page.evaluate(() => { window.__DOWN = null; return __UP; }), [], "if it cannot be read whether the team exists, its logo is left alone");
  await page.evaluate(() => pivotCreateTeam(supabaseClient, { organization_id: "o1", season: "2026-2027", team: "Nuevo" }));
  same(await page.evaluate(() => __UP.map((u) => u[0])), ["o1/teams/Nuevo.png"], "a really new team starts with the ball");
  await commonChecks(h); await finish(h);
})();
