// Primera mirada: lo que se ve al ENTRAR en cada página, sin tocar nada. Son fallos que no dan error y que el robot de botones no ve.
//  - ningún aviso ni ventana que nadie ha pedido;  - la página empieza arriba;
//  - con un equipo recordado: su nombre, sus jugadores y ningún «Elige un equipo»;  - nada en inglés en fr/es;  - nada se sale por el lado.
// Uso: node tests/smoke/first-look.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, finish } = require("../helpers/checks"), { pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en", PAGES = ["dashboard", "roster", "attendance", "assessment", "season", "training", "exercises", "library", "match", "stats", "compare", "play_design", "play_library", "settings", "help", "privacy"];
const WITH_TEAM = ["roster", "attendance", "assessment", "season", "training", "match", "stats", "play_design"];
(async () => {
  const h = await open("index", lang, { keepInit: true, viewport: lang === "es" ? { width: 390, height: 844 } : { width: 1280, height: 900 } }), p = h.page, base = p.url().replace(/[^/]*$/, "");
  await p.unroute("**/login.html*"); await p.addInitScript(club, "admin");
  await p.addInitScript(() => { const t = __DB.teams[0]; localStorage.setItem("pivot-roster-last-o1", JSON.stringify({ season: t.season, team: t.team, category: t.team_category, gender: t.team_gender })); });
  for (const n of PAGES) {
    await p.goto(base + pagePath(n)); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const seen = (e) => e && e.getClientRects().length > 0, main = document.querySelector(".main-content") || document.body, texts = [], w = document.createTreeWalker(main, 4); let t;
      while ((t = w.nextNode())) if (seen(t.parentElement) && !t.parentElement.closest("script,style,[data-i18n-skip]")) texts.push(t.textContent.replace(/\s+/g, " ").trim());
      return { msg: seen(document.getElementById("msg")) ? document.getElementById("msg").textContent.trim() : "", dialog: [...document.querySelectorAll("dialog[open], .pv-dialog-overlay, #terms-gate")].filter(seen).length, scroll: Math.round(scrollY), wide: document.documentElement.scrollWidth - innerWidth,
        pick: texts.filter((x) => /^(Pick|Choose) (a|your) (season|team)|^Elige (primero )?(una temporada|un equipo)|^Choisissez (d'abord )?une (saison|équipe)/i.test(x)), count: (document.getElementById("tsc-chip-players") || {}).textContent,
        english: texts.filter((x) => (x.match(/\b(the|your|with|this|from|and|then|above|female|male)\b/gi) || []).length > (x.split(" ").length < 8 ? 0 : 1)) };
    });
    same([r.msg, r.dialog, r.scroll], ["", 0, 0], n + ": al entrar no hay avisos ni ventanas, y empieza arriba"); ok(r.wide <= 0, n + ": nada se sale por el lado");
    if (WITH_TEAM.includes(n)) { same(r.pick, [], n + ": no pide elegir un equipo que ya está elegido"); if (r.count !== undefined) same(r.count, "3", n + ": cuenta bien los jugadores"); }
    if (lang !== "en") same(r.english, [], n + ": todo traducido");
  }
  await p.goto(base + pagePath("assessment")); await p.waitForTimeout(900); same(await p.evaluate(() => document.getElementById("player-select").options.length), 3, "evaluación: los jugadores ya salen al entrar");
  await p.goto(base + pagePath("play_design")); await p.waitForTimeout(700); await p.click("#new-play-btn"); await p.waitForTimeout(200); ok(await p.evaluate(() => document.getElementById("msg").className.includes("success")), "jugadas: el aviso sale al pulsar «Nueva jugada»");
  await finish(h);
})();
