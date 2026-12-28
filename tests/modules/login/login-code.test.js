// Going in needs the code from the phone, for everybody and once on each device. Closing the window leaves nobody half in.
const { open } = require("../../helpers/harness"), lang = process.argv[2] || "en";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const token = (aal) => "x." + Buffer.from(JSON.stringify({ aal, name: "ñ" })).toString("base64url") + ".x";
(async () => {
  const h = await open("login", lang, lang === "es" ? { viewport: { width: 390, height: 844 } } : {}), { page: p } = h, wait = (ms = 250) => p.waitForTimeout(ms), base = p.url().split(/[?#]/)[0];
  let went = []; p.on("request", (r) => { if (r.isNavigationRequest() && /dashboard\.html/.test(r.url())) went.push(r.url()); }); await p.route(/\/dashboard\.html/, (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.continue()));
  const fake = (ready, half, full) => p.evaluate(([ready, half, full]) => {
    let session = null; window.__out = 0; let factors = ready ? [{ id: "f", factor_type: "totp", status: "verified" }] : [];
    Object.assign(supabaseClient.auth, { getSession: async () => ({ data: { session } }), signOut: async () => { __out++; session = null; return {}; }, signInWithPassword: async () => { session = { user: { id: "u1", email: "a@b.ch" }, access_token: half }; return { data: { user: session.user, session }, error: null }; },
      mfa: { listFactors: async () => ({ data: { all: factors, totp: factors.filter((f) => f.status === "verified") }, error: null }), unenroll: async () => ({ error: null }), enroll: async () => ({ data: { id: "n", totp: { qr_code: "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg'/>", secret: "KEY", uri: "otpauth://totp/x" } }, error: null }),
        challengeAndVerify: async ({ code }) => (code === "123456" ? ((session.access_token = full), { error: null }) : { error: { status: 422 } }) } });
  }, [ready, half, full]);
  const enter = async () => { await p.fill("#email", "a@b.ch"); await p.fill("#password", "SecretoSecreto1"); await p.click("#submit-btn"); await wait(400); }, there = async (s) => !!(await p.$(s));
  await fake(true, token("aal1"), token("aal2")); await enter();
  ok(await there("#phone-code") && !(await there("#phone-code img")) && !went.length, "the right password is not enough: it asks for the numbers");
  await p.fill("#phone-code-input", "999999"); await wait(); ok(await there("#phone-code") && !went.length, "a wrong code does not go in");
  await p.click("#phone-code .no"); await wait(); ok(await p.evaluate(() => __out === 1 && els.password.value === "" && els.msg.classList.contains("error") && els.msg.textContent.length > 20) && await p.isVisible("#submit-btn") && !went.length, "closing the window logs out, and says why");
  await enter(); await p.fill("#phone-code-input", "123456"); await wait(400); ok(went.length === 1 && !(await there("#phone-code")), "with the right code it goes in");
  went = []; await p.evaluate(() => { showLoggedInState(); }); await wait(); ok(!(await there("#phone-code")), "and this device is not asked again");
  await p.goto(base + "?new=1"); await wait(400); went = []; await fake(false, token("aal1"), token("aal2")); await enter();
  ok(await there("#phone-code img") && !went.length, "the first time it helps to set the phone up"); const f = await p.evaluate(() => { const r = document.querySelector("#phone-code form").getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight + 1; }); ok(f, "it fits in the screen");
  await p.fill("#phone-code-input", "123456"); await wait(400); ok(went.length === 1, "and then it goes in");
  // Pages opened directly with a session that only has the password
  const visit = async (page, aal) => { await p.evaluate((t) => { localStorage.setItem("sb-x-auth-token", JSON.stringify({ access_token: t })); }, token(aal)); await p.goto("about:blank"); await p.goto(new URL("../" + page, base).href).catch(() => {}); await wait(500); return p.url().replace(/.*\/modules\//, "").split(/[?#]/)[0]; };
  for (const x of ["roster/roster.html", "settings/settings.html", "play-design/play_design.html"]) { ok((await visit(x, "aal1")) === "login/login.html", x + ": without the code, back to Log in"); await p.goto(base); ok((await visit(x, "aal2")) === x, "with the code, it opens"); await p.goto(base); }
  ok((await visit("legal/privacy.html", "aal1")) === "legal/privacy.html", "the legal pages stay open to everybody");
  ok(!h.errors.length, "no errors " + h.errors.join("; ").slice(0, 200)); await h.close();
  console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" ")); process.exit(1); });
