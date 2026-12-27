// "Step by step" in the four long forms: one part at a time, nothing written is lost, going back asks only if something changed,
// "See everything at once" is remembered, and what is saved is the same as with the whole page. Use: node …/steps.test.js [en|fr|es]
const { open } = require("../helpers/harness"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en"; let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const PAGES = {
  match: { add: "#new-match-btn", area: "#match-area", save: "#save-match-btn", list: "#matches-table, #matches-empty", steps: 4, first: ["#match-info"], field: "#match-opponent", table: "matches" },
  training: { add: "#new-training-btn", area: "#training-area", save: "#save-training-btn", list: "#trainings-table, #trainings-empty", steps: 4, first: ["#session-info"], field: "#tr-title", table: "trainings" },
  assessment: { add: "#new-btn", area: "#form-area", save: "#save-btn", list: "#history-card", steps: 6, first: ["#assess-info"], field: "#date", value: "2026-11-05", table: "player_assessments" },
  play_design: { add: "#new-play-btn", area: "#play-area", save: "#save-play-btn", list: "#plays-tree", steps: 3, first: ["#tools-row1", "#court-card"], field: "#play-name", at: 1, table: "plays" },
};
(async () => {
  await Promise.all(Object.entries(PAGES).map(async ([name, P]) => {
    const h = await open(name, lang, { keepInit: true, steps: true, viewport: lang === "es" ? { width: 390, height: 844 } : undefined }), p = h.page; const asked = []; let yes = false;
    p.on("dialog", (d) => { asked.push(d.message()); (yes ? d.accept() : d.dismiss()).catch(() => {}); });
    await p.addInitScript(club, "admin"); await p.reload(); await p.waitForTimeout(1200);
    const say = (c, m) => ok(c, `${name}: ${m}`), seen = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length > 0), sel);
    const tab = async (i) => { await p.locator(".pv-step").nth(i).click(); await p.waitForTimeout(60); }, value = P.value || "Mine";
    say(!(await seen(".pv-steps")) && !(await seen(P.area + " " + P.save)) && await seen("#tsc-selected-card"), "it opens with the team and the list, without a form");
    await p.click(P.add); await p.waitForTimeout(300);
    say(await p.locator(".pv-step:visible").count() === P.steps && await seen(P.first.join(",")), "a new one starts at the first of its steps");
    say(!(await seen("#tsc-selected-card")) && !(await seen(P.list)), "the team and the list are out of the way");
    for (let i = 0; i < P.steps; i++) { await tab(i); if (!(await seen(P.save))) say(false, "Save is missing in step " + (i + 1)); if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) say(false, "step " + (i + 1) + " is wider than the screen"); }
    say(!(await p.locator(".pv-steps-next:visible").count()), "the last step has no Next");
    // every field with a name on the page is in some step
    const lost = await p.evaluate(() => { const o = []; document.querySelectorAll(".pv-by-steps input[id], .pv-by-steps select[id], .pv-by-steps textarea[id], .pv-by-steps button[id]").forEach((f) => { f.dataset.ever = ""; }); document.querySelectorAll(".pv-by-steps details").forEach((d) => { d.open = true; });
      document.querySelectorAll(".pv-step").forEach((b) => { b.click(); document.querySelectorAll("[data-ever]").forEach((f) => { if (f.getClientRects().length) delete f.dataset.ever; }); });
      window.__PIVOT_ALL_AT_ONCE = true; document.dispatchEvent(new Event("pivot-layout")); document.querySelectorAll("[data-ever]").forEach((f) => { if (f.getClientRects().length) o.push(f.id); }); window.__PIVOT_ALL_AT_ONCE = false; document.dispatchEvent(new Event("pivot-layout")); return o; });
    say(lost.filter((id) => id !== "cancel-btn").length === 0, "nothing of the whole page is missing from the steps " + lost);
    // what is written stays
    await tab(P.at || 0); await p.fill(P.field, value); await tab(P.at ? 0 : 1); await tab(P.at || 0);
    say(await p.inputValue(P.field) === value, "what is written stays when changing step");
    await p.click(".pv-steps-back", { timeout: 3000 }); await p.waitForTimeout(150);
    say(asked.length === 1 && await seen(P.save), "going back with changes asks, and No stays");
    await tab(P.at ? 0 : 2); await p.click(P.save); await p.waitForTimeout(500);
    const saved = await p.evaluate((t) => (window.__WRITES || []).filter((w) => w[0] === "insert" && w[1] === t).map((w) => w[2]), P.table);
    say(saved.length === 1 && JSON.stringify(saved[0]).includes(value), "it saves from any step, also what is not on screen");
    if (await seen(P.save)) { await p.click(".pv-steps-back", { timeout: 3000 }); await p.waitForTimeout(200); }
    say(asked.length === 1 && !(await seen(P.save)) && await seen("#tsc-selected-card"), "once saved, back to the list without questions " + asked.slice(1));
    // the whole page
    await p.click(P.add); await p.waitForTimeout(200); await p.click(".pv-steps-all"); await p.waitForTimeout(150);
    const whole = () => p.evaluate(() => !document.querySelector(".pv-step-off, .pv-away, .pv-step-idle"));
    say(await whole() && await seen("#tsc-selected-card") && !(await seen(".pv-steps")), "“See everything at once” shows the page as before");
    await p.reload(); await p.waitForTimeout(900); say(await whole(), "and it is remembered");
    await p.evaluate(() => { const s = document.querySelector(".pv-steps-again"); s.click(); }); await p.waitForTimeout(100);
    await p.click(P.add); await p.waitForTimeout(200); say(await seen(".pv-steps"), "and it can go back to step by step");
    // opening something saved and looking at every step is not a change
    if (await seen(P.save)) { yes = true; await p.click(".pv-steps-back", { timeout: 3000 }); await p.waitForTimeout(200); } asked.length = 0;
    await p.evaluate((n) => ({ match: () => openMatch("m1"), training: () => openTraining("t1"), assessment: () => { window.__DB.player_assessments[0].ratings = emptyRatings(); return openExisting("as1"); }, play_design: () => openPlay("pl1") })[n](), name); await p.waitForTimeout(400);
    for (let i = 0; i < P.steps; i++) await tab(i);
    await p.click(".pv-steps-back", { timeout: 3000 }); await p.waitForTimeout(200); say(!asked.length && !(await seen(P.save)), "only looking at a saved one: back without questions");
    say(!h.errors.length && !h.missing.length, "no errors " + h.errors.concat(h.missing));
    await h.close();
  }));
  // a match already played opens at its numbers; one to come, at its details. A part hidden in Customize takes its step away. The help finds what is in another step.
  const h = await open("match", lang, { keepInit: true, steps: true }), p = h.page;
  await p.addInitScript(club, "admin");
  await p.reload(); await p.waitForTimeout(1200);
  const now = () => p.evaluate(() => [...document.querySelectorAll(".pv-step")].findIndex((b) => b.classList.contains("on")));
  await p.evaluate(() => openMatch("m1")); await p.waitForTimeout(300); ok(await now() === 2, "a match already played opens at the result");
  ok(await p.evaluate(() => ![...document.querySelectorAll("#callup-body input")].length) && await p.evaluate(() => document.querySelectorAll("#callup-body td.editable").length > 0), "there, the table has the numbers and not the call-up");
  await p.evaluate(() => openMatch("m4")); await p.waitForTimeout(300); ok(await now() === 0, "one still to come opens at its details");
  await p.evaluate(() => { pivotShowPart(document.getElementById("add-opponent-row-btn")); }); ok(await now() === 3, "the help can show what is in another step");
  await p.evaluate(() => pivotLayoutSet("match.html", "Opponent stats", true)); await p.waitForTimeout(80);
  ok(await p.locator(".pv-step:visible").count() === 3 && await now() < 3, "hidden in Customize: its step goes away");
  await h.close();
  console.log(fails ? `${fails} FAILED` : "ALL OK"); process.exit(fails ? 1 : 0);
})();
