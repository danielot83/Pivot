// Pista compartida: números solos, tarjeta al pasar por encima, mover, cambiar, deshacer, y las medidas. Uso: node …/court-editor.test.js [en|fr|es]
const { open } = require("../helpers/harness"), { ok, same, commonChecks, finish } = require("../helpers/checks"), court = require("../helpers/court"), { brief } = court;
(async () => {
  for (const name of ["exercises", "play_design"]) {
    const h = await open(name, process.argv[2] || "en"); const { page } = h, c = court(page), say = (t) => name + ": " + t;
    let asked = 0; page.on("dialog", (d) => { asked++; d.dismiss(); });
    await page.waitForTimeout(300);
    await page.evaluate((n) => { if (n === "exercises") { showForm(false); pivotFoldSection("sec-diagram-toggle", true); } else newPlay({ quiet: true }); }, name);   // quiet: the page does not slide while we click
    const els = () => page.evaluate(() => (typeof currentElements === "function" ? currentElements() : currentStep().points.concat(currentStep().actions)));
    const list = async () => brief(await els()), card = page.locator(".ce-card"), hover = async (x, y) => { await page.mouse.move(...(await c.at(x + 0.15, y + 0.12))); await page.mouse.move(...(await c.at(x, y)), { steps: 3 }); await page.waitForTimeout(420); };

    await c.click("player", 0.2, 0.3); await c.click("player", 0.5, 0.3); await c.click("player", 0.8, 0.3); await c.click("defender", 0.2, 0.6); await c.click("defender", 0.5, 0.6);
    same([await list(), asked], [["player 1 @0.2,0.3", "player 2 @0.5,0.3", "player 3 @0.8,0.3", "defender 1 @0.2,0.6", "defender 2 @0.5,0.6"], 0], say("cada clic pone el número siguiente, sin preguntar"));
    await c.drag("player", 0.8, 0.3, 0.8, 0.5); same((await list())[2], "player 3 @0.8,0.5", say("con la herramienta de atacante también se mueve uno que ya está"));

    await hover(0.5, 0.3); ok((await card.count()) === 1 && /2/.test(await card.innerText()) && !(await card.locator(".ce-chip").count()), say("al pasar por encima dice quién es"));
    await card.locator(".ce-del").click(); ok((await list()).length === 4, say("y se puede borrar ahí mismo"));
    await c.click("player", 0.5, 0.2); same((await list())[4], "player 2 @0.5,0.2", say("el siguiente usa el número que quedó libre"));
    await page.click("#undo-btn"); await page.click("#undo-btn"); same((await list())[1], "player 2 @0.5,0.3", say("deshacer devuelve lo borrado"));

    await c.click("select", 0.2, 0.3); await card.locator(".ce-chip", { hasText: "6" }).click(); same((await list())[0], "player 6 @0.2,0.3", say("un clic abre la tarjeta y cambia el número"));
    await card.locator(".ce-chip").nth(7).click(); await card.locator(".ce-colour").nth(1).click(); const first = (await els())[0]; same([first.type, first.color], ["defender", "#c9002b"], say("también el bando y el color"));
    await page.keyboard.press("Escape"); ok((await card.count()) === 0, say("Escape cierra la tarjeta"));

    // líneas: siguen al jugador, se estiran por la punta y cambian de tipo
    const line = async () => (await list()).find((x) => /^(arrow|dribble)/.test(x));
    await c.drag("arrow", 0.8, 0.5, 0.8, 0.8); await c.drag("select", 0.8, 0.5, 0.7, 0.4); same(await line(), "arrow 0.7,0.4>0.8,0.8", say("al mover al jugador, su línea sale de él"));
    await c.drag("select", 0.8, 0.8, 0.9, 0.7); same(await line(), "arrow 0.7,0.4>0.9,0.7", say("la punta se arrastra"));
    await c.click("select", 0.8, 0.55); await card.locator("select").selectOption("dribble"); same(await line(), "dribble 0.7,0.4>0.9,0.7", say("la línea cambia de tipo"));
    await page.keyboard.press("Escape"); await c.click("select", 0.35, 0.9); await page.click("#delete-element-btn"); ok(await page.evaluate(() => /\S/.test(els.msg.textContent)), say("borrar sin nada elegido lo dice"));

    // fuera de la línea, para un saque; y nunca fuera del dibujo
    await c.click("player", -0.04, 0.5); const out = (await els()).filter((e) => e.x < 0); ok(out.length === 1 && out[0].x > -0.07, say("se puede poner a alguien fuera de la línea para sacar"));

    if (name === "exercises") {
      const m = await page.evaluate(() => Object.entries(COURT_BOX).map(([k, b]) => { const [x, y] = courtToPx(k, b.w * 2, b.h * 2)(0.25, 0.75), f = courtFromPx(k, b.w * 2, b.h * 2)(x, y); return [k, b.cw / b.m, b.ch / b.m, Math.round(f.x * 100), Math.round(f.y * 100)]; }));
      same(m, [["half", 15, 14, 25, 75], ["vertical", 15, 28, 25, 75], ["full", 28, 15, 25, 75]], "las pistas miden 28 x 15 m y la media 14 x 15 m");
      // [metros desde el centro, metros desde la línea de fondo, hay línea]: Reglamento oficial FIBA 2026, artículo 2
      const rules = [[6.575, 1, 1, "triple a 0,90 m de la banda"], [0, 1.575 + 6.725, 1, "arco del triple de 6,75 m"], [2.425, 3.4, 1, "zona de 4,90 m"], [1, 5.775, 1, "tiros libres a 5,80 m"], [0, 5.775 + 1.775, 1, "semicírculo de tiros libres de 1,80 m"], [0, 1.575 + 1.275, 1, "semicírculo sin carga de 1,30 m"],
        [2.5, 1.775, 1, "primera marca de rebote"], [2.5, 2.7, 1, "zona neutra"], [2.5, 3, 1, "zona neutra hasta 3,05 m"], [2.5, 2.6, 0, "hueco antes de la zona neutra"], [2.5, 3.925, 1, "segunda marca"], [2.5, 4.825, 1, "tercera marca"], [1.775, 14, 1, "círculo central de 1,80 m"], [7.6, 8.3, 1, "línea de saque a 8,325 m"], [4, 2, 0, "suelo libre"]];
      same(await page.evaluate((rules) => {
        const cv = document.createElement("canvas"), x = setupHiDPICanvas(cv, 342, 347, 1, 8); drawCourtBackground(x, cv, "half", 342, 347);
        return rules.filter(([mx, my, on]) => { const [a, b] = courtToPx("half", 342 * 8, 347 * 8)(0.5 + mx / 15, 1 - my / 14), d = x.getImageData(a, b, 1, 1).data; return (d[0] < 180) !== !!on; }).map((r) => r[3]);
      }, rules), [], "las líneas están donde dice el reglamento de la FIBA");
      const px = await page.evaluate(async () => {
        const red = document.createElement("canvas"); red.width = red.height = 60; const x = red.getContext("2d"); x.fillStyle = "#ff0000"; x.fillRect(0, 0, 60, 60);
        window.pivotClubLogo = async (id, file) => (file === "teams/U16.png" ? red.toDataURL() : null);
        const out = []; await pivotCourtTeam({ orgId: "zz", club: "Club", team: "U16" });
        for (const k of ["half", "vertical", "full"]) { const cv = document.createElement("canvas"); document.body.append(cv); pivotDrawCourt(cv, k, [], CANVAS_SIZES[k][0]); const [a, b] = courtToPx(k, cv.width, cv.height)(0.5, k === "half" ? 0 : 0.5), d = cv.getContext("2d").getImageData(a, b, 1, 1).data; out.push(d[0] > 200 && d[1] < 60); cv.remove(); }
        await pivotCourtTeam({ orgId: "zz", club: "Club", team: "Otro" }); out.push(courtBrand.logo === null && courtBrand.name === "Club · Otro"); return out;
      });
      same(px, [true, true, true, true], "el logo del equipo sale en el centro de las tres pistas, y cambia con el equipo");
      same(await page.evaluate(() => [pivotExerciseCourt({ court_types: { court_1: "full" } }, "court_1"), pivotExerciseCourt({}, "court_4")]), ["full", "vertical"], "cada diagrama se ve en la pista que se eligió");
    }
    await commonChecks(h); if (name === "exercises") await h.close(); else await finish(h);
  }
})();
