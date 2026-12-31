// The club's own data of the players (step107), the way to the personal data from "Add a player", and a failed cell goes back.
const { open } = require("../../helpers/harness"); const lang = process.argv[2] || "en";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const start = async (more) => {
    const h = await open("roster", lang, { keepInit: true, customDialogs: true }); await h.page.addInitScript(require("../../helpers/full-club"), "admin"); await h.page.addInitScript(more); await h.page.reload(); await h.page.waitForTimeout(800);
    await h.page.evaluate(() => { const old = supabaseClient.rpc.bind(supabaseClient); supabaseClient.rpc = (n, a) => { const r = old(n, a); return n === "set_player_extra" ? r.then((x) => x.error ? x : { data: !window.__NO, error: null }) : r; }; localStorage.clear(); });
    return h;
  };
  const cell = (page, i) => page.evaluate((n) => { const at = [...document.querySelectorAll("#table-head th")].findIndex((t) => t.textContent === "Name"); return at < 0 ? null : document.querySelectorAll("#players-body tr")[n].children[at].textContent; }, i);
  // Step not run: nothing new, and nothing breaks
  let h = await start(() => { window.__DOWN = "club_player_fields"; }), { page } = h;
  await page.click("#add-btn");
  ok(await page.evaluate(() => document.getElementById("own-data-add").hidden && document.getElementById("save-personal-btn").hidden && document.querySelectorAll("#players-body tr").length > 0), "without step107 the roster is as before");
  await page.fill("#f-first_name", "A"); await page.fill("#f-last_name", "B"); await page.click("#save-btn"); await page.waitForTimeout(500);
  const plain = await page.evaluate(() => (window.__WRITES || []).filter((w) => w[1] === "players")); ok(plain.length <= 1 && !JSON.stringify(plain).includes("extra"), "and saving a player does not mention it");
  await h.close();

  h = await start(() => {}); page = h.page;
  await page.evaluate(async () => { __DB.club_player_fields = [{ id: "f1", organization_id: "o1", label: "Name" }]; __DB.players.find((p) => p.id === currentRosterPlayers[0].id).extra = { f1: "<b>M</b>" }; myRole = "admin"; visibleColumns = [...visibleColumns, "x:f1"]; await loadOwnData(); await loadPlayers(); document.getElementById("save-personal-btn").hidden = false; });
  const rows = await page.evaluate(() => currentRosterPlayers.map((p) => p["x:f1"])); const i = rows.findIndex(Boolean);
  ok(await cell(page, i) === "<b>M</b>", "the club's column shows its name untranslated and the value as text");
  await page.click("#columns-btn"); ok(await page.locator(".own-data-del").count() === 1 && await page.locator("#columns-panel .own-data-new").count() === 1, "an admin can add and delete them in Columns"); await page.click("#columns-btn");
  const type = async (v) => { await page.evaluate(([n, x]) => { const at = [...document.querySelectorAll("#table-head th")].findIndex((t) => t.textContent === "Name"); const td = document.querySelectorAll("#players-body tr")[n].children[at]; td.click(); const f = td.querySelector("input"); f.value = x; f.blur(); }, [i, v]); await page.waitForTimeout(200); };
  await type("L"); const w = await page.evaluate(() => __WRITES.filter((x) => x[1] === "set_player_extra").pop());
  ok(w && w[2].p_field === "f1" && w[2].p_value === "L" && await cell(page, i) === "L", "a cell saves only its value");
  await page.evaluate(() => { window.__NO = true; }); await type("XL"); ok(await cell(page, i) === "L" && await page.evaluate(() => /error/.test(document.getElementById("msg").className)), "not saved: it says so and the old value comes back");
  await page.click("#add-btn"); await page.fill("#f-first_name", "Nora"); await page.fill("#f-last_name", "Test"); await page.fill('[id="f-x:f1"]', "S");
  await page.evaluate(() => { window.__card = null; pivotOpenPlayerCard = (id, o) => { window.__card = [id, o]; }; });
  await page.click("#save-personal-btn"); await page.waitForTimeout(500); const n = page.locator("#data-notice-check"); if (await n.count()) { await n.check(); await page.click("#data-notice-ok"); await page.waitForTimeout(500); }
  const added = await page.evaluate(() => [__WRITES.filter((x) => x[0] === "insert" && x[1] === "players"), __card]);
  ok(added[0].length === 1 && added[0][0][2].extra.f1 === "S" && added[1] && added[1][1].at === "private", "a new player: own data saved, and the card opens at the personal data " + JSON.stringify(added[1]));
  // Adding a name: the warning comes first, and saying no adds nothing
  const add = async (yes) => { await page.click("#columns-btn"); await page.click("#columns-panel .own-data-new"); await page.fill(".pv-dialog-input", "Shirt"); await page.click(".pv-dialog-ok"); await page.waitForTimeout(150); const t = await page.innerText(".pv-dialog-msg"); await page.click(yes ? ".pv-dialog-ok" : ".pv-dialog-btn >> nth=0"); await page.waitForTimeout(400); await page.evaluate(() => document.getElementById("columns-panel").classList.remove("open")); return t; };
  const names = () => page.evaluate(() => __WRITES.filter((x) => x[1] === "club_player_fields" && x[0] === "insert").length);
  ok((await add(false)).includes("Shirt") && await names() === 0, "the warning names it, and saying no adds nothing"); await add(true); ok(await names() === 1, "saying yes adds it once");
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => { openAdd(); document.getElementById("columns-panel").classList.add("open"); });
  ok(await page.evaluate(() => document.getElementById("columns-panel").getBoundingClientRect().left >= 0 && [...document.querySelectorAll("#panel input, #panel select, #panel button")].every((x) => x.getBoundingClientRect().right <= innerWidth)), "on a phone the form and the columns fit");
  ok(!h.errors.length, "no errors " + h.errors.join(" | ")); await h.close(); process.exit(fails ? 1 : 0);
})();
