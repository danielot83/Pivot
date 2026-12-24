// Entrada: entrar, crear cuenta (con club nuevo, uniéndose a uno o sin club), pedir otra contraseña y a dónde llevan los correos. Uso: node …/login-results.test.js [en|fr|es]
const { open } = require("../../helpers/harness"), { ok, same, finish } = require("../../helpers/checks");
(async () => {
  const lang = process.argv[2] || "en", h = await open("login", lang), { page } = h, wait = (ms = 250) => page.waitForTimeout(ms), base = new URL("/", page.url()).href;
  await page.route("**/dashboard.html*", (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 204 }) : r.continue()));
  // Cuentas simuladas: se apunta todo lo que la página pide a Supabase
  const fake = () => page.evaluate(() => { window.__A = []; let bad = false; const rec = (n, out) => async (...a) => { __A.push([n, ...JSON.parse(JSON.stringify(a))]); await new Promise((r) => setTimeout(r, 40)); return out(); };
    window.__fail = (v) => (bad = v); const res = (d) => () => (bad ? { data: {}, error: { message: "Invalid login credentials" } } : { data: d(), error: null });
    Object.assign(supabaseClient.auth, { signInWithPassword: rec("in", res(() => ({ user: { id: "u1" }, session: {} }))), signUp: rec("up", res(() => ({ user: { id: "u1" }, session: window.__now ? {} : null }))), resetPasswordForEmail: rec("reset", res(() => ({}))), updateUser: rec("pass", res(() => ({}))) });
    __DB.organizations = [{ id: "o1", name: "Club A", is_active: true }, { id: "o2", name: "Club B", is_active: true }]; __DB.teams = [{ organization_id: "o2", season: "2026-2027", team: "Senior", team_category: "U16", team_gender: "Female" }]; });
  const asked = () => page.evaluate(() => { const a = __A; __A = []; return a; }), msg = () => page.evaluate(() => [els.msg.classList.contains("error"), els.msg.textContent.length > 3]);
  const toPanel = async (go) => { const [r] = await Promise.all([page.waitForRequest((r) => /dashboard\.html/.test(r.url()) && r.isNavigationRequest(), { timeout: 4000 }).catch(() => null), go()]); return r ? [new URL(r.url()).pathname, (await fetch(r.url())).status] : null; };
  const PANEL = [await page.evaluate(() => new URL(pivotUrl("dashboard.html")).pathname), 200], MAIL = base + "login.html"; await fake();
  // Entrar
  await page.click("#submit-btn"); await wait(100); same([await asked(), await msg()], [[], [true, true]], "sin correo ni contraseña avisa y no pide nada");
  await page.fill("#email", " a@b.ch "); await page.fill("#password", "secreto1"); await page.evaluate(() => __fail(true)); await page.press("#password", "Enter"); await wait();
  same([await asked(), await msg(), await page.isEnabled("#submit-btn")], [[["in", { email: "a@b.ch", password: "secreto1" }]], [true, true], true], "contraseña mala: avisa y deja probar otra vez (Intro envía una sola vez)");
  await page.evaluate(() => __fail(false)); same(await toPanel(() => page.click("#submit-btn")), PANEL, "entrar lleva al panel"); await asked();
  // Pedir otra contraseña: el correo debe llevar SIEMPRE a /login.html (es la dirección autorizada en Supabase), viva donde viva la página
  await page.click("#forgot-password-link"); await wait(); same([await asked(), await msg()], [[["reset", "a@b.ch", { redirectTo: MAIL }]], [false, true]], "pedir otra contraseña: el correo lleva a /login.html");
  same(await toPanel(() => page.evaluate(() => { document.getElementById("new-password").value = "secreto1"; document.getElementById("new-password-confirm").value = "otra1234"; const b = document.getElementById("save-new-password-btn"); b.click(); document.getElementById("new-password-confirm").value = "secreto1"; b.click(); })), PANEL, "guardar la contraseña nueva lleva al panel"); same(await asked(), [["pass", { password: "secreto1" }]], "y solo la guarda si las dos coinciden");
  // Crear cuenta
  await page.click("#toggle-link"); await wait(); await page.fill("#full_name", " Ana "); await page.fill("#club_name", "Mi Club"); await page.click("#submit-btn"); await wait(100); same([await asked(), await msg()], [[], [true, true]], "sin aceptar las condiciones no se crea la cuenta");
  const signup = async (prep) => { await page.evaluate(() => { localStorage.removeItem("pivot_pending_club_action"); localStorage.removeItem("pivot_pending_terms_accept"); if (mode === "login") setMode("signup"); document.getElementById("terms_accept_check").checked = true; }); await wait(); await prep(); await page.click("#submit-btn"); await wait(); return [(await asked())[0], await page.evaluate(() => [JSON.parse(localStorage.getItem("pivot_pending_club_action")), localStorage.getItem("pivot_pending_terms_accept") === TERMS_VERSION]), await page.evaluate(() => mode)]; };
  const pick = (v) => page.click(`input[name="club_mode"][value="${v}"]`), UP = ["up", { email: "a@b.ch", password: "secreto1", options: { data: { full_name: "Ana" }, emailRedirectTo: MAIL } }];
  same(await signup(() => pick("create")), [UP, [{ type: "create", clubName: "Mi Club" }, true], "login"], "cuenta con club nuevo: el correo de confirmación lleva a /login.html y se recuerda el club para el panel");
  same(await signup(async () => { await pick("join"); await page.selectOption("#join_org", "o2"); await wait(); await page.selectOption("#join_team", "0"); }), [UP, [{ type: "join", orgId: "o2", teamName: "Senior", teamSeason: "2026-2027" }, true], "login"], "cuenta para unirse a un equipo que existe");
  same(await signup(async () => { await pick("join"); await page.selectOption("#join_org", "o1"); await wait(); await page.selectOption("#join_team", "__new__"); await page.fill("#join_team_new_name", "Peques"); await page.selectOption("#join_team_new_category", "U8"); }).then((r) => [r[1][0].orgId, r[1][0].teamIsNew, r[1][0].teamName, r[1][0].teamCategory]), ["o1", true, "Peques", "U8"], "o pidiendo un equipo nuevo");
  same(await signup(() => pick("none")), [UP, [null, true], "login"], "o sin club");
  await page.evaluate(() => { window.__now = true; setMode("signup"); document.getElementById("terms_accept_check").checked = true; }); await wait(); same(await toPanel(() => page.click("#submit-btn")), PANEL, "si la cuenta no necesita confirmación, va directa al panel");
  // Enlaces
  const bad = await page.evaluate(async () => (await Promise.all([...document.querySelectorAll("a[href]")].map((a) => a.href).filter((u) => u.startsWith(location.origin)).map(async (u) => [(await fetch(u)).status, u]))).filter((x) => x[0] !== 200)); same(bad, [], "todos los enlaces existen");
  ok(!h.errors.length, "sin errores de JavaScript " + h.errors.join("; ")); const lost = h.missing.filter((m) => !/sora-/.test(m)); ok(!lost.length, "sin archivos que falten " + lost.join(" ")); await finish(h);
})().catch((e) => { console.log("FAIL", e.message.split("\n").slice(0, 3).join(" ")); process.exit(1); });
