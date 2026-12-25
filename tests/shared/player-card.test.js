// The player card: same icon on every page with players, all the data in the window, honest when a part fails, and its PDF.
const fs = require("fs");
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const SETUP = `(() => {
  const db = window.__DB, base = { organization_id: "o1", season: "2026-2027", team: "U16", team_category: null, team_gender: "Female" };
  db.players = [{ id: "p1", first_name: "Zoë <b>x</b>", last_name: "Łuczak", jersey_number: "4", birth_year: 2011, category: "PG (Base)", active: true, has_license: true, dues_paid: false, ...base },
    { id: "p9", first_name: "Other", last_name: "Club", ...base, organization_id: "o2" }];
  db.matches = Array.from({ length: 45 }, (_, i) => ({ id: "m" + i, date: "2026-10-" + String(1 + (i % 28)).padStart(2, "0"), opponent: "Rival " + i, ...base }));
  db.match_player_stats = db.matches.map((m, i) => ({ match_id: m.id, player_id: "p1", started: i === 0, minutes: 20, points: i === 0 ? 7 : 2, rebounds: 0, assists: 0, fouls: 1, made_1: 0, made_2: 1, made_3: 0, custom_stats: null }));
  db.attendance = [{ player_id: "p1", status: "present", training_id: "t1" }, { player_id: "p1", status: "absent", training_id: "t2" }];
  db.match_stat_fields = [];
  db.player_assessments = [{ id: "a1", player_id: "p1", date: "2026-10-05", positive_points: "Good <i>pass</i>", ratings: { technique: { g: [4, 2] } } }];
  currentOrgId = "o1";
})()`;
(async () => {
  const h = await open("attendance", lang, {}); const { page } = h; await page.waitForTimeout(300);
  await page.evaluate(SETUP);
  await page.evaluate(() => { document.body.insertAdjacentHTML("beforeend", `<div id="row">${pivotPlayerName("p1", "Zoë <b>x</b>")}${pivotPlayerName(null, "Gone")}</div>`); window.__row = 0; document.getElementById("row").addEventListener("click", () => window.__row++); });
  ok(await page.evaluate(() => document.querySelectorAll("#row button svg.pc-icon").length === 1 && !document.querySelector("#row b")), "name with its icon, and a name with HTML stays text");
  const openCard = async () => { await page.evaluate(() => document.querySelector("#row .pc-open").click()); await page.waitForTimeout(900); };
  await openCard();
  const text = () => page.evaluate(() => (document.getElementById("pc-overlay") || {}).innerText || "");
  let t = await text();
  ok(await page.evaluate(() => window.__row === 0), "the click opens the card and does not reach the row");
  ok(t.includes("#4 Zoë <b>x</b> Łuczak") && t.includes("U16") && t.includes("2026-2027") && t.includes("2011"), "name, team, season and details");
  ok(/50\s*%/.test(t) && t.includes("Rival 0") && t.includes("45/45") && t.includes("Good <i>pass</i>") && t.includes("3.0"), "attendance, matches and assessment");
  ok(!(await page.evaluate(() => document.querySelector("#pc-overlay b b, #pc-overlay i"))), "nothing written by people becomes HTML");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#pc-pdf")]);
  const pdf = fs.readFileSync(await dl.path());
  ok(pdf.slice(0, 4).toString() === "%PDF" && (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length === 2, "PDF: 45 matches go on to a second page");
  ok(!/[\/<>]/.test(dl.suggestedFilename()) && dl.suggestedFilename().endsWith(".pdf"), "PDF: clean file name " + dl.suggestedFilename());
  await page.keyboard.press("Escape");
  ok(!(await text()), "Escape closes it");
  // one part fails: it says so, and there is no PDF with a hole in it
  await page.evaluate(() => { window.__DOWN = "^select player_assessments"; }); await openCard(); t = await text();
  ok(await page.evaluate(() => document.getElementById("pc-pdf").disabled && !!document.querySelector("#pc-assess .pc-note")) && !t.includes("Good <i>") && t.includes("Rival 0"), "a part that fails is announced and the PDF stays off");
  await page.click("#pc-close");
  // a player of another club does not open
  await page.evaluate(() => { window.__DOWN = ""; pivotOpenPlayerCard("p9"); }); await page.waitForTimeout(400);
  ok(!(await text()).includes("Other"), "a player of another club is not shown");
  ok(!h.errors.length, "no errors " + h.errors.join(" | "));
  await h.close();
  for (const name of ["dashboard", "roster", "training", "match", "assessment", "stats", "compare"]) {
    const g = await open(name, lang, {}); await g.page.waitForTimeout(200);
    await g.page.evaluate(SETUP); await g.page.evaluate(() => pivotOpenPlayerCard("p1")); await g.page.waitForTimeout(900);
    ok(await g.page.evaluate(() => /Rival 0/.test(document.getElementById("pc-overlay").innerText) && !document.getElementById("pc-pdf").disabled) && !g.errors.length, `${name}: the card opens complete ${g.errors.join(" | ")}`);
    await g.close();
  }
  process.exit(fails ? 1 : 0);
})();
