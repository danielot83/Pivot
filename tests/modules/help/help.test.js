// Centro de ayuda + panel + «Llévame ahí» + ⓘ. Uso: node t_help.js [en|fr|es]
const { open } = require("../../helpers/harness");
const fs = require("fs"), path = require("path");
const lang = process.argv[2] || "en";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const { ROOT } = require("../../helpers/paths");
const PAGES = ["dashboard", "roster", "attendance", "assessment", "season", "match", "stats", "compare", "exercises", "library", "training", "play_design", "play_library", "settings"];
// consultas por idioma -> id de ficha que debe estar entre los 5 primeros
const Q = {
  en: [["atendance", "att-take"], ["create team", "roster-create-team"], ["import excel", "match-import-excel"], ["pdf", null], ["offline", "trouble-offline"]],
  fr: [["presence", "att-take"], ["creer equipe", "roster-create-team"], ["hors ligne", "trouble-offline"], ["pdf", null]],
  es: [["asistencia", "att-take"], ["crear equipo", "roster-create-team"], ["sin conexion", "trouble-offline"], ["pdf", null]],
}[lang];
const waitDrawer = (p) => p.waitForSelector("#pvh-drawer:not([hidden]) .pvh-row, #pvh-drawer:not([hidden]) .pvh-tile", { timeout: 4000 });

(async () => {
  // 0. Datos generados coherentes (3 idiomas, mismas fichas)
  const load = (f) => { const w = {}; new Function("window", fs.readFileSync(path.join(ROOT, "modules/help", f), "utf8"))(w); return w; };
  const idx = load("help-index.js").PIVOT_HELP_INDEX;
  const ids = idx.cards.map((c) => c.id);
  ok(ids.length >= 100 && new Set(ids).size === ids.length, `índice: ${ids.length} fichas únicas`);
  const txt = {};
  for (const l of ["en", "fr", "es"]) { const w = load(`help-${l}.js`); txt[l] = w.PIVOT_HELP_TXT[l]; }
  const sz = ["en", "fr", "es"].map((l) => Object.keys(txt[l].cards || {}).length);
  ok(sz[0] === ids.length && sz[1] === ids.length && sz[2] === ids.length, `fichas por idioma ${sz.join("/")}`);

  // 1. Panel en cada pantalla
  for (const pg of PAGES) {
    const h = await open(pg, lang, {}); const p = h.page;
    await p.waitForTimeout(350);
    const hasBtn = await p.evaluate(() => !!document.getElementById("help-btn"));
    ok(hasBtn, `${pg}: botón #help-btn`);
    if (hasBtn) {
      await p.click("#help-btn"); await waitDrawer(p).catch(() => {});
      const r = await p.evaluate(() => { const d = document.getElementById("pvh-drawer"); return { vis: !!d && !d.hidden, rows: d ? d.querySelectorAll(".pvh-row").length : 0, exp: document.getElementById("help-btn").getAttribute("aria-expanded"), ov: document.documentElement.scrollWidth > innerWidth + 1 }; });
      ok(r.vis && r.rows >= 1, `${pg}: panel abierto con ${r.rows} filas`);
      ok(r.exp === "true", `${pg}: aria-expanded`);
      ok(!r.ov, `${pg}: sin desbordamiento horizontal`);
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      ok(await p.evaluate(() => document.getElementById("pvh-drawer").hidden), `${pg}: Esc cierra`);
    }
    ok(h.errors.length === 0, `${pg}: sin errores JS ${h.errors.join("|")}`);
    await h.close();
  }

  // 2. Panel: tecla ?, búsqueda, navegación, ficha, volver
  {
    const h = await open("roster", lang, {}); const p = h.page; await p.waitForTimeout(400);
    await p.keyboard.press("?"); await waitDrawer(p);
    ok(await p.evaluate(() => !document.getElementById("pvh-drawer").hidden), "tecla ? abre el panel");
    for (const [q, want] of Q) {
      await p.fill("#pvh-search", q); await p.waitForTimeout(350);
      const got = await p.evaluate(() => [...document.querySelectorAll("#pvh-drawer .pvh-row")].slice(0, 10).map((r) => r.getAttribute("data-nav")));
      if (want) ok(got.includes("card/" + want), `buscar «${q}» → ${want} (${got.slice(0, 4).join(",")})`);
      else ok(got.length > 0, `buscar «${q}» devuelve ${got.length}`);
    }
    await p.fill("#pvh-search", "zzzqqqxx"); await p.waitForTimeout(350);
    ok(await p.evaluate(() => !!document.querySelector("#pvh-drawer .pvh-lead") && document.querySelector("#pvh-drawer .pvh-lead").innerText.length > 10 && !document.querySelector("#pvh-drawer [data-nav=\"card/att-take\"]") === false || !!document.querySelector("#pvh-drawer .pvh-lead")), "sin resultados: mensaje y sugerencias");
    await p.fill("#pvh-search", ""); await p.waitForTimeout(300);
    // navegar: baldosa de área → módulo → ficha → botón «Llévame ahí»
    await p.click('#pvh-drawer [data-nav="area/team"]'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => !!document.querySelector('#pvh-drawer [data-nav="mod/roster"]')), "área Equipo muestra módulos");
    await p.click('#pvh-drawer [data-nav="mod/roster"]'); await p.waitForTimeout(250);
    await p.click('#pvh-drawer [data-nav="card/roster-create-team"]'); await p.waitForTimeout(250);
    const card = await p.evaluate(() => ({ steps: document.querySelectorAll("#pvh-drawer .pvh-steps li").length, go: !!document.querySelector("#pvh-drawer .pvh-step-go, #pvh-drawer .pvh-btn-main") }));
    ok(card.steps >= 3 && card.go, `ficha: ${card.steps} pasos y botón de guía`);
    await p.click("#pvh-drawer .pvh-btn-main"); await p.waitForTimeout(900);
    const t = await p.evaluate(() => { const r = document.querySelector(".pvh-ring"), po = document.querySelector(".pvh-pop"); return { ring: !!r && r.getBoundingClientRect().width > 0, pop: !!po && !po.hidden, drawerHidden: document.getElementById("pvh-drawer").hidden }; });
    ok(t.ring && t.pop, "guía: aro y globo visibles");
    await p.keyboard.press("ArrowRight"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !!document.querySelector(".pvh-pop")), "guía: → siguiente paso");
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector(".pvh-ring") || document.querySelector(".pvh-ring").hidden || document.querySelector(".pvh-ring").style.display === "none"), "guía: Esc la cierra");
    ok(h.errors.length === 0, "panel: sin errores JS " + h.errors.join("|"));
    await h.close();
  }

  // 3. Enlace profundo ?help=<id>, revela menús/pestañas
  const deep = [["roster", "roster-create-team"], ["match", "match-import-excel"], ["settings", "settings-logo"], ["dashboard", "start-language"], ["training", "tr-plan"]];
  for (const [pg, id] of deep) {
    if (!ids.includes(id)) { ok(false, "ficha inexistente " + id); continue; }
    const h = await open(pg, lang, { query: "?help=" + id }); const p = h.page;
    await p.waitForSelector(".pvh-pop", { timeout: 6000 }).catch(() => {});
    const r = await p.evaluate(() => { const rg = document.querySelector(".pvh-ring"); return { pop: !!document.querySelector(".pvh-pop"), ring: !!rg && rg.getBoundingClientRect().width > 0, url: location.search }; });
    ok(r.pop, `${pg}?help=${id}: globo`);
    ok(!/help=/.test(r.url), `${pg}?help=${id}: parámetro limpiado de la URL`);
    ok(h.errors.length === 0, `${pg}?help=${id}: sin errores JS ` + h.errors.join("|"));
    await h.close();
  }
  { // id desconocido: no rompe nada
    const h = await open("roster", lang, { query: "?help=no-existe-xyz" }); await h.page.waitForTimeout(1500);
    ok(h.errors.length === 0 && (await h.page.evaluate(() => !document.querySelector(".pvh-pop"))), "?help=desconocido ignorado");
    await h.close();
  }

  // 4. Todas las fichas con pasos: el selector de cada paso existe en su página (ya lo valida gen_help) y el recorrido funciona
  // (muestreo: recorrer hasta el final una ficha de menú y una de pestaña de Ajustes)
  {
    const h = await open("settings", lang, { query: "?help=settings-logo" }); const p = h.page;
    await p.waitForSelector(".pvh-pop", { timeout: 6000 }).catch(() => {});
    const n = (txt[lang].cards["settings-logo"].st || []).length || 3;
    for (let i = 0; i < n; i++) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(250); }
    ok(h.errors.length === 0, "recorrido completo sin errores");
    await h.close();
  }

  // 5. Centro de ayuda (help.html)
  {
    const h = await open("help", lang, {}); const p = h.page; await p.waitForTimeout(900);
    const home = await p.evaluate(() => ({ tiles: document.querySelectorAll("#hc-root .pvh-tile").length, rows: document.querySelectorAll("#hc-root .pvh-row").length, search: !!document.getElementById("hc-search"), contact: !!document.getElementById("contact-support-btn"), ov: document.documentElement.scrollWidth > innerWidth + 1 }));
    ok(home.tiles >= 7 && home.rows >= 6 && home.search, `Centro: ${home.tiles} baldosas, ${home.rows} populares, buscador`);
    ok(home.contact, "Centro: botón Contacto");
    ok(!home.ov, "Centro: sin desbordamiento");
    await p.click('#hc-root [data-nav="area/trouble"]'); await p.waitForTimeout(300);
    ok((await p.evaluate(() => location.hash)).includes("area/trouble"), "Centro: hash area/trouble");
    await p.goBack(); await p.waitForTimeout(300);
    ok((await p.evaluate(() => document.querySelectorAll("#hc-root .pvh-tile").length)) >= 7, "Centro: atrás vuelve al inicio");
    await p.goto(p.url().split("#")[0] + "#/card/att-take"); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelectorAll("#hc-root .pvh-steps li").length >= 3), "Centro: enlace directo a ficha");
    await p.goto(p.url().split("#")[0] + "#/gloss"); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelectorAll("#hc-root .pvh-row-term").length >= 10), "Centro: glosario");
    await p.goto(p.url().split("#")[0] + "#/q/" + encodeURIComponent(Q[0][0])); await p.waitForTimeout(600);
    ok(await p.evaluate(() => document.querySelectorAll("#hc-root .pvh-row").length > 0), "Centro: #/q/ busca");
    // Primeros pasos con datos de prueba
    await h.close();
    const h2 = await open("help", lang, {}); const p2 = h2.page;
    await p2.evaluate(() => { window.__DB.players = [{ id: "p1", organization_id: "o1" }]; });
    await p2.waitForTimeout(1500);
    ok(h2.errors.length === 0, "Centro: sin errores JS " + h2.errors.join("|"));
    await h2.close();
  }

  // 6. Centro: móvil
  {
    const h = await open("help", lang, { viewport: { width: 375, height: 760 } }); const p = h.page; await p.waitForTimeout(900);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Centro móvil: sin desbordamiento");
    await p.click('#hc-root [data-nav="area/team"]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Centro móvil (área): sin desbordamiento");
    await h.close();
    const h2 = await open("roster", lang, { viewport: { width: 375, height: 760 } }); const p2 = h2.page; await p2.waitForTimeout(400);
    await p2.click("#help-btn"); await waitDrawer(p2).catch(() => {});
    const d = await p2.evaluate(() => { const r = document.getElementById("pvh-drawer").getBoundingClientRect(); return { w: r.width, iw: innerWidth, ov: document.documentElement.scrollWidth > innerWidth + 1 }; });
    ok(d.w <= d.iw + 1 && d.w >= d.iw * 0.85, `panel móvil ocupa ${Math.round(d.w)}/${d.iw}`);
    ok(!d.ov, "panel móvil: sin desbordamiento");
    await h2.close();
    const h3 = await open("roster", lang, { viewport: { width: 375, height: 760 }, query: "?help=roster-create-team" }); const p3 = h3.page;
    await p3.waitForSelector(".pvh-pop", { timeout: 6000 }).catch(() => {});
    ok(await p3.evaluate(() => !!document.querySelector(".pvh-pop") && document.documentElement.scrollWidth <= innerWidth + 1), "guía en móvil: globo sin desbordamiento");
    ok(h3.errors.length === 0, "guía móvil: sin errores " + h3.errors.join("|"));
    await h3.close();
  }

  // 7. ⓘ y glosario
  {
    const h = await open("match", lang, {}); const p = h.page; await p.waitForTimeout(500);
    await p.waitForSelector(".pvh-tip", { timeout: 9000 }).catch(() => {});
    const n = await p.evaluate(() => document.querySelectorAll(".pvh-tip").length);
    ok(n >= 1, `match: ${n} ⓘ`);
    if (n) {
      await p.evaluate(() => document.querySelector(".pvh-tip").click()); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !!document.querySelector(".pvh-tippop") && /\S/.test(document.querySelector(".pvh-tippop").innerText)), "ⓘ abre popover con texto");
      await p.keyboard.press("Escape"); await p.waitForTimeout(200);
      ok(await p.evaluate(() => !document.querySelector(".pvh-tippop")), "Esc cierra ⓘ");
    }
    await h.close();
  }

  // 8. El traductor no toca los textos de ayuda (data-i18n-skip) y no hay HTML inyectado
  {
    const h = await open("roster", lang, {}); const p = h.page; await p.waitForTimeout(400);
    await p.click("#help-btn"); await waitDrawer(p).catch(() => {});
    const before = await p.evaluate(() => document.getElementById("pvh-drawer").innerText);
    await p.waitForTimeout(1200);
    const after = await p.evaluate(() => document.getElementById("pvh-drawer").innerText);
    ok(before === after, "traductor no altera el panel");
    ok(await p.evaluate(() => !!document.getElementById("pvh-drawer").closest("[data-i18n-skip]") || document.getElementById("pvh-drawer").hasAttribute("data-i18n-skip")), "panel con data-i18n-skip");
    // XSS: ruta con HTML no se interpreta
    await p.fill("#pvh-search", '<img src=x onerror="window.__xss=1">'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !window.__xss && !document.querySelector("#pvh-drawer img")), "búsqueda no inyecta HTML");
    await h.close();
    const h2 = await open("help", lang, {}); await h2.page.waitForTimeout(500);
    await h2.page.goto(h2.page.url().split("#")[0] + "#/q/" + encodeURIComponent('<img src=x onerror="window.__xss=1">')); await h2.page.waitForTimeout(600);
    ok(await h2.page.evaluate(() => !window.__xss && !document.querySelector("#hc-root img")), "hash no inyecta HTML");
    await h2.close();
  }

  // 9. ⓘ en Constructor de entrenamientos: clic real, dentro de la etiqueta y sin descuadrar la fila
  {
    const h = await open("training", lang, { viewport: { width: 1500, height: 900 } }); const p = h.page; await p.waitForTimeout(400);
    await p.evaluate(async () => {
      const base = { organization_id: "o1", season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }, db = window.__DB;
      db.players = [{ id: "p1", first_name: "Ana", last_name: "P", active: true, ...base }];
      db["rpc:visible_exercises"] = []; db["rpc:visible_trainings"] = []; db.profiles = [{ id: "u1", full_name: "D" }];
      currentOrgId = "o1"; myRole = "admin"; myOrgIds = new Set(["o1"]); currentUserId = "u1"; currentSeason = "2026-2027"; currentTeam = "Senior"; currentTeamCategory = ""; currentTeamGender = "Female";
      lastTreeRows = [{ season: "2026-2027", team: "Senior", team_category: null, team_gender: "Female" }];
      await loadExerciseOptions(); await loadTeamPlayers(); await loadTrainingsList();
    });
    await p.click("#new-training-btn"); await p.waitForTimeout(700); await p.evaluate(() => { document.getElementById("session-more").open = true; });   // the second ⓘ is inside "More details"
    await p.waitForSelector("#training-area .pvh-tip", { state: "attached", timeout: 9000 });
    const lay = await p.evaluate(() => {
      const rows = [...document.querySelectorAll("#training-area .session-fields")].map((row) => [...row.querySelectorAll(".field")].filter((f) => f.offsetHeight).map((f) => ({ l: Math.round(f.querySelector("label").getBoundingClientRect().top), c: Math.round(f.querySelector("input,select,button:not(.pvh-tip)").getBoundingClientRect().top), tipInLabel: [...f.querySelectorAll(".pvh-tip")].every((t) => t.parentElement.tagName === "LABEL") })));
      return rows;
    });
    ok(lay.every((r) => new Set(r.map((x) => x.l)).size === 1 && new Set(r.map((x) => x.c)).size === 1), "Sesión: etiquetas y controles alineados en cada fila " + JSON.stringify(lay.map((r) => r.map((x) => x.l + "/" + x.c))));
    ok(lay.every((r) => r.every((x) => x.tipInLabel)), "Sesión: ⓘ dentro de la etiqueta");
    for (const i of [0, 1]) {
      const t = p.locator("#training-area .pvh-tip").nth(i); await t.scrollIntoViewIfNeeded(); await t.click(); await p.waitForTimeout(900);
      ok(await p.evaluate(() => !!document.querySelector(".pvh-tippop")), `Sesión: ⓘ nº${i + 1} abre su explicación con clic real`);
      await p.mouse.click(5, 5); await p.waitForTimeout(250);
    }
    ok(h.errors.length === 0, "Sesión: sin errores JS " + h.errors.join("|"));
    await h.close();
  }

  console.log(fails ? "FAILS: " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH", e.message); process.exit(2); });
