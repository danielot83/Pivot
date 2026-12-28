// Passwords: 12 characters at least, a random one on request, old short ones still get in, and a device not used for 30 days asks again.
const { open } = require("../helpers/harness"), lang = process.argv[2] || "en";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const h = await open("login", lang, lang === "es" ? { viewport: { width: 390, height: 844 } } : {}), { page: p } = h, wait = (ms = 250) => p.waitForTimeout(ms), base = p.url().split(/[?#]/)[0];
  let went = []; p.on("request", (r) => { if (r.isNavigationRequest() && /dashboard|settings/.test(r.url())) went.push(r.url()); });
  await p.route(/\/(dashboard|settings)\.html/, (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.continue()));
  const seen = (s) => p.evaluate((x) => { const n = document.querySelector(x); return !!n && n.getClientRects().length > 0; }, s), bad = () => p.evaluate(() => document.querySelector(".msg.error") !== null);
  const fake = () => p.evaluate(() => { window.__A = []; const say = (n) => async (a) => { __A.push([n, a.password]); return { data: { user: { id: "u1" }, session: null }, error: null }; }; Object.assign(supabaseClient.auth, { signUp: say("up"), signInWithPassword: say("in"), updateUser: say("new") }); });
  await fake();
  // the random password
  const words = await p.evaluate(() => Array.from({ length: 3000 }, () => pivotMakePassword()));
  const count = {}; words.join("").split("").forEach((c) => (count[c] = (count[c] || 0) + 1)); const n = Object.values(count);
  ok(words.every((w) => w.length === 12 && /[A-Z]/.test(w) && /[a-z]/.test(w) && /\d/.test(w) && /[!#%*+=?-]/.test(w) && !/[0O1lI]/.test(w)) && new Set(words).size === 3000, "random: 12, with capital and small letters, numbers and symbols, never twice the same");
  ok(n.length === 65 && Math.min(...n) > 400 && Math.max(...n) < 950, "every sign comes out about as often as the others " + n.length + " " + Math.min(...n) + "-" + Math.max(...n));
  // log in: no tools; an old short password still works and is offered a change
  ok(!(await seen(".pw-help")), "the log in form has no password tools");
  await p.fill("#email", "a@b.ch"); await p.fill("#password", "short1"); await p.click("#submit-btn"); await wait();
  ok(await seen("#reset-password-screen") && await seen("#later-link") && !went.length, "a short old password gets in, and is asked for a longer one");
  await p.click("#later-link"); await wait(); ok(went.length === 1 && /dashboard/.test(went[0]), "“Not now” goes to the Dashboard");
  // changing it
  await p.fill("#new-password", "elevenchars"); await p.fill("#new-password-confirm", "elevenchars"); await p.click("#save-new-password-btn"); await wait();
  ok(await bad() && !(await p.evaluate(() => __A.some((a) => a[0] === "new"))), "11 characters are not enough");
  for (const w of ["alllowercase1", "ALLCAPITALS123", "NoNumbersHere"]) { await p.fill("#new-password", w); await p.fill("#new-password-confirm", w); await p.click("#save-new-password-btn"); await wait(120); ok(await bad() && !(await p.evaluate(() => __A.some((a) => a[0] === "new"))), "Supabase would refuse it, so it is said before: " + w); }
  ok(await p.evaluate(() => pivotPasswordProblem("WithoutSymbols1") === "" && !/[^\w]/.test("WithoutSymbols1")), "a written one does not need symbols");
  await p.click("#reset-password-screen .pw-btn >> nth=0");
  const two = await p.evaluate(() => ["new-password", "new-password-confirm"].map((i) => [document.getElementById(i).value, document.getElementById(i).type]));
  ok(two[0][0].length === 12 && two[0][0] === two[1][0] && two[0][1] === "text", "“Let PlayPivot suggest one” fills both fields and shows it");
  went = []; await p.evaluate(() => { window.__K = []; window.PasswordCredential = function (o) { Object.assign(this, o); }; Object.defineProperty(navigator, "credentials", { value: { store: async (c) => { __K.push([c.id, c.password]); } }, configurable: true }); });
  await p.click("#save-new-password-btn"); await wait(); ok((await p.evaluate(() => __A.filter((a) => a[0] === "new").map((a) => a[1]).join())) === two[0][0], "and that one is saved");
  ok(JSON.stringify(await p.evaluate(() => __K)) === JSON.stringify([["a@b.ch", two[0][0]]]), "the device is asked to remember it, with the account");
  await wait(1400); ok(!went.length && await seen("#password-done") && (await p.inputValue("#done-password")) === two[0][0], "a suggested one is shown once more, without leaving the page");
  await p.click("#done-go"); await wait(); ok(went.length === 1 && /dashboard/.test(went[0]), "and then it goes in");
  // signing up
  await p.goto(base + "?x=1"); await wait(500); await p.evaluate(() => { window.__NOSESSION = true; }); await fake(); went = [];
  const start = async () => { await p.evaluate(() => { document.getElementById("auth-screen").style.display = "block"; document.getElementById("reset-password-screen").style.display = "none"; setMode("signup"); document.getElementById("terms_accept_check").checked = true; }); await p.click('input[value="none"]'); await p.fill("#email", "a@b.ch"); };
  await start(); ok(await seen("#auth-screen .pw-help") && await p.evaluate(() => els.password.autocomplete === "new-password"), "signing up has the tools, and the browser offers to remember it");
  await p.fill("#password", "short1"); await p.click("#submit-btn"); await wait(); ok(await bad() && !(await p.evaluate(() => __A.length)), "a new account cannot have a short one");
  await p.click("#auth-screen .pw-btn >> nth=0"); await p.click("#submit-btn"); await wait(); ok(await p.evaluate(() => __A.length === 1 && __A[0][1].length === 12), "the random one is accepted");
  ok(await p.evaluate(() => els.password.type === "password" && !document.querySelector(".pw-note").textContent), "back at log in, the password is hidden again");
  // Settings → Change my password
  await p.addInitScript(() => { if (/change=1/.test(location.search)) window.__NOSESSION = false; });
  await p.goto(base + "?change=1"); await wait(500); ok(await seen("#new-password") && await seen("#later-link"), "Settings: straight to the new password");
  await p.click("#later-link"); await wait(); ok(/settings\.html/.test(went[went.length - 1] || ""), "Cancel goes back to Settings");
  // 30 days
  const visit = async (days, token) => { await p.evaluate(([d, t]) => { localStorage.clear(); if (t) localStorage.setItem("sb-x-auth-token", "{}"); if (d !== null) localStorage.setItem("pivot_last_seen", String(Date.now() - d * 864e5)); }, [days, token]); await p.goto(base + "?y=" + Math.random()); await wait(400); return p.evaluate(() => [!!localStorage.getItem("sb-x-auth-token"), Number(localStorage.getItem("pivot_last_seen")) > Date.now() - 6e4, window.pivotSessionExpired]); };
  const want = async (d, t, r, m) => { const g = await visit(d, t); ok(JSON.stringify(g) === JSON.stringify(r), m + " " + JSON.stringify(g)); };
  await want(29, true, [true, true, false], "29 days: still in, and the count starts again"); await want(31, true, [false, false, true], "31 days: closed, and it says why");
  await want(null, true, [true, true, false], "the first time with this version nobody is thrown out"); await want(60, false, [false, false, false], "after logging out the old date is forgotten, so logging in again works");
  ok(!h.errors.length && !h.missing.filter((m) => !/sora-/.test(m)).length, "no errors " + h.errors.concat(h.missing)); await h.close();
  console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" ")); process.exit(1); });
