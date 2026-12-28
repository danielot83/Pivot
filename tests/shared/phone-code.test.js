// The code from the phone: asked only for the personal data, set up the first time, checked by Supabase, and never opened by closing the window.
const { open } = require("../helpers/harness"), lang = process.argv[2] || "en";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const fake = () => {   // Supabase, invented: the right code is 123456
  window.__M = []; window.__factors = [];
  supabaseClient.auth.mfa = {
    listFactors: async () => (window.__off ? { data: null, error: { message: "off" } } : { data: { all: __factors, totp: __factors.filter((f) => f.status === "verified") }, error: null }),
    unenroll: async (a) => { __M.push(["unenroll", a.factorId]); __factors = __factors.filter((f) => f.id !== a.factorId); return { error: null }; },
    enroll: async (a) => { __M.push(["enroll", a.issuer]); const f = { id: "f" + __M.length, factor_type: "totp", status: "unverified" }; __factors.push(f); return { data: { id: f.id, totp: { qr_code: "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'><path d='M0 0h4v4H0zM5 5h4v4H5z'/></svg>", secret: "ABCD<b>EFGH", uri: "otpauth://totp/PlayPivot:a?secret=ABCD" } }, error: null }; },
    challengeAndVerify: async (a) => { __M.push(["check", a.code]); if (window.__off) return { error: { message: "Failed to fetch", status: 0 } }; if (a.code !== "123456") return { error: { status: 422, code: "mfa_verification_failed", message: "x" } }; __factors.find((f) => f.id === a.factorId).status = "verified"; window.__fresh = true; return { data: {}, error: null }; },
  };
};
(async () => {
  const h = await open("roster", lang, lang === "es" ? { viewport: { width: 390, height: 844 } } : {}), { page: p } = h, wait = (ms = 250) => p.waitForTimeout(ms);
  await p.evaluate(fake);
  await p.evaluate(() => {
    __DB.players = [{ id: "p1", first_name: "Leti", last_name: "Prueba", active: true, organization_id: "o1", season: "2026-2027", team: "U16" }]; currentOrgId = "o1";
    __DB.player_private = [{ player_id: "p1", address: "Secret street", avs_number: null, email: null, photo: null }]; window.__accepted = false; window.__fresh = false;
    const old = supabaseClient.rpc.bind(supabaseClient);
    supabaseClient.rpc = async (n, a) => { if (!/private_data/.test(n)) return old(n, a); if (n === "accept_private_data") __accepted = true; return { data: !__accepted ? "turn_on" : __fresh && !window.__stuck ? "open" : "code", error: null }; };
  });
  const card = async () => { await p.evaluate(() => { const o = document.querySelector("#pc-close"); if (o) o.click(); pivotOpenPlayerCard("p1"); }); await wait(500); };
  const text = (s) => p.evaluate((x) => (document.querySelector(x) || {}).innerText || "", s), there = async (s) => !!(await p.$(s)), calls = (n) => p.evaluate((x) => __M.filter((m) => m[0] === x).length, n), closed = async () => !(await text("#pc-private")).includes("Secret street");
  await card(); ok(!(await there("#phone-code")) && (await text("#pc-info")).length > 0, "opening the card asks for nothing");
  // first time: the notice, and then setting the phone up
  await p.click("#pp-open"); for (const i of [0, 1]) await p.click(`#pp-notice .pc-check input >> nth=${i}`); await p.click("#pp-yes"); await wait(500);
  ok(await there("#phone-code img") && await p.evaluate(() => document.querySelector("#phone-code img").naturalWidth > 0), "after the notice, the picture to scan");
  ok(await p.evaluate(() => document.querySelector("#phone-code code").textContent === "ABCD<b>EFGH" && !document.querySelector("#phone-code code b") && document.querySelector("#phone-code .uri").href.startsWith("otpauth://")), "the key to type and the link for the same phone, as text");
  ok(await p.evaluate(() => { const f = document.querySelector("#phone-code form"), r = f.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 && f.scrollWidth <= f.clientWidth; }), "it fits in the screen");
  await p.keyboard.press("Escape"); await wait(100); ok(!(await there("#phone-code")) && await closed() && await there("#pp-code") && await there("#pc-overlay"), "Escape: still closed, and the card stays");
  await p.click("#pp-code"); await wait(); ok(await calls("unenroll") === 1 && await calls("enroll") === 2, "a set-up left half way starts again");
  await p.fill("#phone-code-input", "12345"); await p.click("#phone-code [type=submit]"); ok((await text("#phone-code .bad")).length > 5 && !(await calls("check")), "5 numbers are not sent");
  await p.fill("#phone-code-input", "999999"); await wait(); ok((await text("#phone-code .bad")).length > 5 && await closed() && await calls("check") === 1, "a wrong code opens nothing");
  await p.fill("#phone-code-input", "123 456"); await wait(400); ok(!(await there("#phone-code")) && !(await closed()), "the right code, also with a space, opens the data");
  await card(); ok(!(await closed()) && !(await there("#phone-code")), "the rest of the day it is not asked again");
  // another day
  await p.evaluate(() => { __fresh = false; __M = []; }); await card(); ok(await closed() && !(await there("#phone-code")), "the next day it is closed, and waits for the click");
  await p.click("#pp-code"); await wait(); ok(!(await there("#phone-code img")) && !(await calls("enroll")), "only the numbers, nothing to set up");
  await p.click("#phone-code .no"); ok(await closed(), "Cancel opens nothing");
  await p.evaluate(() => { window.__stuck = true; }); await p.click("#pp-code"); await wait(); await p.fill("#phone-code-input", "123456"); await wait(300); ok(await closed() && (await text("#pc-private .pc-error")).length > 5, "if the database still says no, nothing opens and it says what to do");
  await p.evaluate(() => { window.__off = true; }); await p.click("#pp-code"); await wait(); ok((await text("#phone-code .bad")).length > 5 && !(await there("#phone-code-input")), "without connection it says so"); await p.click("#phone-code .no");
  ok(!h.errors.length && !h.missing.filter((m) => !/sora-/.test(m)).length, "no errors " + h.errors.concat(h.missing)); await h.close();
  // changing the password with a code already set up
  const l = await open("login", lang), g = l.page; await g.route(/dashboard\.html/, (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.continue())); await g.evaluate(fake);
  await g.evaluate(() => { __factors = [{ id: "f1", factor_type: "totp", status: "verified" }]; window.__fresh = false; window.__saved = 0; supabaseClient.auth.updateUser = async () => (__fresh ? (__saved++, { error: null }) : { error: { code: "insufficient_aal", message: "AAL2" } }); showResetScreen("change"); });
  await g.click("#reset-password-screen .pw-btn >> nth=0"); await g.click("#save-new-password-btn"); await g.waitForTimeout(300); await g.click("#phone-code .no"); await g.waitForTimeout(100);
  ok(await g.evaluate(() => __saved === 0 && !document.getElementById("save-new-password-btn").disabled), "password: without the code it does not change");
  await g.click("#save-new-password-btn"); await g.waitForTimeout(300); await g.fill("#phone-code-input", "123456"); await g.waitForTimeout(300); ok(await g.evaluate(() => __saved === 1), "password: with the code it does");
  ok(!l.errors.length, "no errors " + l.errors); await l.close();
  console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" ")); process.exit(1); });
