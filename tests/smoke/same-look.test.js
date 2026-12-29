// The common pieces (titles, buttons, cards, fields, page frame) have one look, in shared/styles/pivot.css: no page keeps its own copy,
// and on screen the title, the first margin and the main button are the same everywhere.
const fs = require("fs"), path = require("path"), { open } = require("../helpers/harness"), { ROOT } = require("../helpers/paths"), club = require("../helpers/full-club");
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "ok  " : "FAIL", m); };
const PIECES = ["body", "h1", "h1, h2, h3", "p.sub", ".btn", ".btn-primary", ".btn-secondary", ".side-card", ".team-bar-card", ".panel-card", ".card", ".list-card", ".empty-state", ".field label"];
const PAGES = ["assessment", "attendance", "compare", "exercises", "library", "match", "play_design", "play_library", "roster", "season", "settings", "stats", "training"];
(async () => {
  const dir = path.join(ROOT, "modules"), copies = [];
  for (const m of fs.readdirSync(dir)) if (!["landing", "legal", "login"].includes(m) && fs.statSync(path.join(dir, m)).isDirectory()) for (const f of fs.readdirSync(path.join(dir, m)).filter((x) => x.endsWith(".css")))
    for (const s of fs.readFileSync(path.join(dir, m, f), "utf8").matchAll(/^[ \t]*([^{}@/*\n]+?)\s*\{/gm)) if (PIECES.includes(s[1])) copies.push(f + ": " + s[1]);
  ok(!copies.length, "no page has its own copy of a common piece " + copies.join(" | "));
  for (const width of [1280, 390]) {
    const seen = {}, list = [...PAGES];
    await Promise.all([0, 1, 2].map(async () => { while (list.length) {
      const n = list.shift(), h = await open(n, "es", { keepInit: true, steps: true, viewport: { width, height: 900 } }), p = h.page;
      await p.addInitScript(club, "admin"); await p.reload(); await p.waitForTimeout(900);
      const look = await p.evaluate(() => { const t = document.querySelector("h1"), a = getComputedStyle(t), r = t.getBoundingClientRect(), help = document.getElementById("help-btn").getBoundingClientRect(), card = [...document.querySelectorAll(".team-bar-card, .side-card, .card")].find((c) => c.getClientRects().length);
        const text = document.createRange(); text.selectNode([...t.childNodes].find((x) => x.nodeType === 3 && x.data.trim())); const end = text.getBoundingClientRect();
        return { title: a.fontSize + a.fontFamily.slice(0, 6), left: document.querySelector(".layout > div:first-child h2") && innerWidth > 900 && !t.closest(".layout > div:first-child") ? "two columns" : Math.round(r.left), helpNext: help.left - end.right < 20, radius: card ? getComputedStyle(card).borderRadius : "12px", out: document.documentElement.scrollWidth > innerWidth }; });
      if (look.left === "two columns") delete look.left;
      seen[n] = look; await h.close();
    } }));
    const first = seen.roster, odd = Object.entries(seen).filter(([, l]) => Object.keys(l).some((k) => l[k] !== first[k]));
    ok(first.helpNext && !first.out && !odd.length, `same head, margin and cards at ${width} px ` + JSON.stringify(odd.concat([["roster", first]])));
  }
  console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n")[0]); process.exit(1); });
