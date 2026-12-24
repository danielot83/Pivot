// Every text of the database carries code that tries to run (a player's name, a comment, a club…).
// It must be shown as plain text on every page, also inside the windows that the buttons open.
// Use: node tests/smoke/hostile-text.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, finish } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en", PAGES = ["dashboard", "roster", "attendance", "assessment", "season", "training", "exercises", "library", "match", "stats", "compare", "play_design", "play_library", "settings"];
(async () => {
  const h = await open("index", lang, { keepInit: true }), p = h.page, base = p.url().replace(/[^/]*$/, ""); p.on("dialog", (d) => d.accept().catch(() => {}));
  await p.unroute("**/login.html*"); await p.addInitScript(club, "admin");
  await p.addInitScript(() => {
    window.__PWN = []; const KEEP = /^(id|.*_id|season|team_season|role|status|visibility|language|courtType|type|kind|color|date|.*_at|key|scope|unit|gender|team_gender|age|month|export_language|home_away|terms_version)$/;
    const bad = (w) => `"'><img src=x onerror="__PWN.push('${w}')">`;
    const go = (o, w) => { if (!o || typeof o !== "object") return; for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === "string" && !KEEP.test(k) && !/^\d*$/.test(v)) o[k] = v + bad(w + "." + k); else if (Array.isArray(v) && typeof v[0] === "string" && k !== "age") o[k] = [...v, bad(w + "." + k)]; else go(v, Array.isArray(o) ? w : w + "." + k); } };
    for (const t of Object.keys(__DB)) go(__DB[t], t);
    const t = __DB.teams[0]; t.team = __DB.players[0].team; localStorage.setItem("pivot-roster-last-o1", JSON.stringify({ season: t.season, team: t.team, category: t.team_category, gender: t.team_gender }));
  });
  for (const n of PAGES) {
    await p.goto(base + pagePath(n)); await p.waitForTimeout(800); let clicks = 0;
    for (; clicks < 60; clicks++) if (!await p.evaluate(() => { const e = [...document.querySelectorAll("button,summary,[role=tab]")].find((x) => !x.__seen && x.offsetParent && !x.disabled && !/logout|lang/.test(x.id + x.className) && !x.closest("#pivot-lang-switch,.sidebar")); if (!e) return false; e.__seen = 1; e.click(); return true; }).catch(() => false)) break; else await p.waitForTimeout(25);
    const r = await p.evaluate(() => [[...new Set(window.__PWN)], document.querySelectorAll('img[src="x"]').length, document.body.textContent.includes("onerror=")]);
    same(r.slice(0, 2), [[], 0], `${n}: ningún texto se ejecuta (${clicks} botones)`); ok(r[2], n + ": el texto hostil estaba de verdad en la página");
  }
  await finish(h);
})();
