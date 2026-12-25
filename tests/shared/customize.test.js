// "Customize": every part named in the list exists in its page, hiding works and is remembered, and it never locks anybody out.
const { open } = require("../helpers/harness");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const PAGES = ["dashboard", "roster", "attendance", "assessment", "season", "match", "stats", "exercises", "library", "training", "play_design", "play_library", "compare"];
(async () => {
  for (const name of PAGES) {
    const h = await open(name, lang, {}); await h.page.waitForTimeout(150);
    const lost = await h.page.evaluate(() => PIVOT_PARTS[pivotThisPage()].flatMap(([n, s]) => s.split(", ").filter((x) => !document.querySelector(x)).map((x) => `${n}: ${x}`)));
    ok(!lost.length && await h.page.evaluate(() => !!document.getElementById("customize-btn")), `${name}: button there, every part exists ${lost.join(" | ")}`);
    const twice = await h.page.evaluate(() => PIVOT_PARTS[pivotThisPage()].filter(([, s]) => document.querySelectorAll(s).length > 5).map(([n]) => n));
    ok(!twice.length, `${name}: no selector catches half the page ${twice}`);
    // everything hidden: the page still opens, and no part that saves or picks the team goes away
    const gone = await h.page.evaluate(() => { const P = PIVOT_PARTS[pivotThisPage()]; pivotLayout.hidden = { [pivotThisPage()]: P.map(([n]) => n) }; pivotLayoutApply();
      return ["#save-btn", "#save-match-btn", "#save-training-btn", "#save-play-btn", "#add-btn", "#take-att-btn", "#new-team-btn", "#msg", "#customize-btn"].filter((s) => { for (let n = document.querySelector(s); n; n = n.parentElement) { const css = document.getElementById("pivot-layout-style").sheet; if ([...css.cssRules].some((r) => n.matches(r.selectorText))) return true; } return false; }); });
    ok(!gone.length, `${name}: with everything off, the essential buttons stay ${gone}`);
    ok(!h.errors.length, `${name}: no errors ${h.errors.join(" | ")}`);
    await h.close();
  }
  const h = await open("stats", lang, {}); const { page } = h; await page.waitForTimeout(200);
  const shown = (s) => page.evaluate((x) => getComputedStyle(document.querySelector(x)).display !== "none", s);
  // a hidden tab that was open gives way to the first
  await page.evaluate(() => document.querySelector("#stab-bar [data-tab=analysis]").click());
  await page.evaluate(() => document.getElementById("customize-btn").click());
  await page.click('.cz-row [data-part="“Analysis” tab"]'); await page.waitForTimeout(150);
  ok(!(await shown("#stab-bar [data-tab=analysis]")) && await page.evaluate(() => document.querySelector("#stab-bar .active").dataset.tab === "summary"), "a hidden tab that was open gives way to the first one");
  ok(await page.evaluate(() => (window.__WRITES || []).some((w) => w[0] === "upsert" && w[1] === "user_layout")) || await page.evaluate(() => document.querySelector(".cz-state").textContent.length > 5), "it says where it was saved");
  await page.keyboard.press("Escape");
  ok(!(await page.$("#cz-overlay")), "Escape closes it");
  // menu
  await page.evaluate(() => document.getElementById("sidebar-customize-btn").click()); await page.click("#cz-simple"); await page.waitForTimeout(100);
  const links = await page.evaluate(() => [...document.querySelectorAll("#sidebar a.sidebar-link")].filter((a) => getComputedStyle(a).display !== "none").map((a) => a.href.split("/").pop()));
  ok(links.join() === "dashboard.html,roster.html,attendance.html,match.html,training.html,settings.html,help.html", "simple menu: " + links.join());
  ok(!(await shown('#sidebar [data-group="plays"]')) && await shown('#sidebar [data-group="team"]'), "an empty group loses its title");
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(200);
  ok(!(await shown('#sidebar a[href$="/season.html"]')) && !(await shown("#stab-bar [data-tab=analysis]")), "remembered after opening the page again");
  await page.evaluate(() => { localStorage.setItem("pivot_layout", JSON.stringify({ owner: "someone-else", hidden: { menu: ["roster.html"] } })); sessionStorage.clear(); });
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(300);
  ok(await shown('#sidebar a[href$="/roster.html"]'), "the choice of another person on this browser is not used");
  await page.evaluate(() => { localStorage.setItem("pivot_layout", "{damaged"); }); await page.reload({ waitUntil: "load" });
  ok(await shown('#sidebar a[href$="/roster.html"]') && !h.errors.length, "a damaged memory hides nothing " + h.errors.join(" | "));
  await h.close();
  process.exit(fails ? 1 : 0);
})();
