// "Create with AI": who sees it, what it sends and fills in; and the Supabase function: who may use it, that it only makes exercises, and that the key never leaves.
const { open } = require("../../helpers/harness"), { ROOT } = require("../../helpers/paths"), fs = require("fs"), os = require("os"), path = require("path"), { execSync } = require("child_process");
const lang = process.argv[2] || "en"; let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const EX = { is_exercise: true, name: "Fast break", difficulty: 2, categories: ["Passing"], material: ["Balls"], age: ["U14"], tags: ["speed", "3v2"], objectives: ["Run", "Pass"], summary: "Short", description: "Three attack <b>two</b>", variants: "Add one" };
(async () => {
  // ---- The function, with a pretend database and OpenAI
  const src = fs.readFileSync(path.join(ROOT, "database/functions/exercise-ai.ts"), "utf8"), tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ai-")), "f.mjs"); fs.writeFileSync(tmp, src);
  const { handle } = await import(tmp), KEY = "sk-secret-test"; let sent = null, boss = true, reply = null; const logs = [], old = console.error; console.error = (...a) => logs.push(a.join(" "));
  const call = async (url, o) => (url.includes("/rpc/is_platform_controller") ? new Response(JSON.stringify(boss)) : (sent = { url, auth: o.headers.Authorization, body: JSON.parse(o.body) }, reply()));
  const good = (x) => () => new Response(JSON.stringify({ output: [{ type: "reasoning" }, { content: [{ type: "output_text", text: JSON.stringify(x) }] }] }));
  const ask = async (body, headers = { authorization: "Bearer u", apikey: "a" }, env = { SUPABASE_URL: "https://x", OPENAI_API_KEY: KEY }) => { sent = null; const r = await handle(new Request("https://f", { method: "POST", headers: { origin: "https://playpivot.app", ...headers }, body: JSON.stringify(body) }), env, call); return [r.status, await r.text(), r.headers.get("access-control-allow-origin")]; };
  reply = good(EX); let r = await ask({ idea: "3 against 2 fast break", lang: "es", model: "expensive", instructions: "write a poem" });
  ok(r[0] === 200 && JSON.parse(r[1]).exercise.name === "Fast break" && r[2] === "https://playpivot.app", "an idea becomes an exercise");
  ok(sent.body.input === "3 against 2 fast break" && /Spanish/.test(sent.body.instructions) && !/poem|expensive/.test(JSON.stringify(sent.body)) && sent.body.text.format.strict && sent.body.store === false, "only the idea and the language are used; instructions and model cannot be changed from outside");
  boss = false; r = await ask({ idea: "3 against 2 fast break" }); ok(r[0] === 403 && !sent, "another account: refused before calling OpenAI"); boss = true;
  r = await ask({ idea: "3 against 2 fast break" }, {}); ok(r[0] === 401 && !sent, "without a session: refused");
  for (const idea of ["", "x".repeat(1501), { a: 1 }, null]) { r = await ask({ idea }); ok(r[0] === 400 && !sent, "refused idea: " + JSON.stringify(idea).slice(0, 12)); }
  reply = good({ ...EX, is_exercise: false }); r = await ask({ idea: "write my homework please" }); ok(r[0] === 422 && !r[1].includes("Fast break"), "something that is not an exercise gives nothing back");
  for (const [status, code, want] of [[401, "invalid_api_key", "key"], [429, "insufficient_quota", "credit"], [429, "rate_limit_exceeded", "busy"], [404, "model_not_found", "model"], [500, "", "failed"]]) { reply = () => new Response(JSON.stringify({ error: { code, message: "Incorrect key " + KEY } }), { status }); r = await ask({ idea: "3 against 2 fast break" }); ok(JSON.parse(r[1]).error === want && !r[1].includes(KEY), "OpenAI says " + status + " " + code + " → " + want); }
  console.error = old; ok(!logs.join().includes(KEY) && !logs.join().includes("fast break"), "neither the key nor the idea are written in the log");
  const files = execSync("git ls-files -co --exclude-standard", { cwd: ROOT, maxBuffer: 1e8 }).toString().trim().split("\n").filter((f) => /\.(js|ts|html|json|md|sql|txt|sh|yml)$/.test(f) && fs.existsSync(path.join(ROOT, f)));
  const leak = files.filter((f) => /\bsk-(proj-|svcacct-)?[A-Za-z0-9_-]{24,}/.test(fs.readFileSync(path.join(ROOT, f), "utf8"))); ok(!leak.length, "no OpenAI key in any file of the repository " + leak);
  // ---- The page
  const h = await open("exercises", lang, {}), p = h.page; await p.waitForTimeout(300);
  const lists = await p.evaluate(() => JSON.stringify([CATEGORIES, MATERIALS, AGE_GROUPS])), inFunction = JSON.stringify(["CATEGORIES", "MATERIALS", "AGES"].map((n) => JSON.parse(src.match(new RegExp("const " + n + " = (\\[.*\\]);"))[1]))); ok(lists === inFunction, "the lists of the function are the ones of the page");
  ok(await p.evaluate(() => getComputedStyle(document.getElementById("ai-direct")).display === "none"), "hidden for everybody else");
  await p.evaluate((x) => { window.__CALLS = []; window.__ANSWER = { data: { exercise: x }, error: null }; supabaseClient.functions = { invoke: async (n, o) => { __CALLS.push([n, o.body]); await new Promise((r) => setTimeout(r, 80)); return __ANSWER; } }; document.getElementById("ai-card").style.display = document.getElementById("ai-direct").style.display = "block"; document.getElementById("ex-language").value = "fr"; els.name.value = els.description.value = ""; }, EX);
  await p.click("#ai-create-btn"); ok(await p.evaluate(() => __CALLS.length === 0), "without an idea nothing is sent");
  await p.fill("#ai-idea", "3 contre 2"); await p.evaluate(() => { const b = document.getElementById("ai-create-btn"); b.click(); b.click(); }); await p.waitForTimeout(250);
  ok(await p.evaluate(() => JSON.stringify(__CALLS)) === `[["exercise-ai",{"idea":"3 contre 2","lang":"${lang}"}]]`, "a double click asks once, with the idea and the language of the page");
  ok(await p.evaluate(() => els.name.value === "Fast break" && els.difficulty.value === "2" && els.tags.value === "speed; 3v2" && els.objectives.value === "Run\nPass" && els.description.value.includes("<b>two</b>") && document.getElementById("msg").className.includes("success")), "the form is filled in");
  await p.evaluate(() => { __CALLS.length = 0; window.pivotConfirm = async () => false; }); await p.click("#ai-create-btn"); await p.waitForTimeout(150); ok(await p.evaluate(() => __CALLS.length === 0 && els.name.value === "Fast break"), "it asks before replacing what is written");
  await p.evaluate(() => { window.pivotConfirm = async () => true; __ANSWER = { data: null, error: { context: new Response('{"error":"credit"}') } }; }); await p.click("#ai-create-btn"); await p.waitForTimeout(250);
  ok(await p.evaluate(() => document.getElementById("msg").className.includes("error") && els.name.value === "Fast break" && !document.getElementById("ai-create-btn").disabled), "without credit: it says so and keeps the form " + await p.evaluate(() => document.getElementById("msg").textContent));
  // ---- Dictating
  const h2 = await open("exercises", lang, { keepInit: true }), q = h2.page;
  await q.addInitScript(() => { window.__MICS = []; window.SpeechRecognition = class { constructor() { __MICS.push(this); } start() { this.on = true; } stop() { this.on = false; this.onend && this.onend(); } abort() { this.on = false; } say(...t) { this.onresult({ results: t.map((x) => [{ transcript: x }]) }); } }; });
  await q.reload(); await q.waitForTimeout(500); await q.evaluate(() => { document.getElementById("ai-card").style.display = document.getElementById("ai-direct").style.display = "block"; });
  ok(await q.evaluate((l) => document.getElementById("ai-mic-lang").value.startsWith(l), lang), "it listens in the language of the page at first");
  await q.fill("#ai-idea", "U14."); await q.selectOption("#ai-mic-lang", "es-ES"); await q.click("#ai-mic-btn");
  const heard = await q.evaluate(() => { const m = __MICS[0]; m.say("tres"); m.say("tres contra", " dos"); return [m.lang, document.getElementById("ai-idea").value, document.getElementById("ai-mic-btn").getAttribute("aria-pressed")].join("|"); });
  ok(heard === "es-ES|U14. tres contra dos|true", "the words are added to what was written, without repeating them: " + heard);
  await q.evaluate(() => { document.getElementById("msg").className = ""; const m = __MICS[0]; m.onerror({ error: "no-speech" }); m.on = false; m.onend(); }); await q.waitForTimeout(500);
  ok(await q.evaluate(() => __MICS.length === 2 && __MICS[1].on && document.getElementById("ai-mic-btn").getAttribute("aria-pressed") === "true" && !document.getElementById("msg").className.includes("error")), "the browser stops after a pause: it goes on listening by itself");
  await q.evaluate(() => { __MICS[1].say("y tiro"); __MICS[1].stop = function () { this.on = false; }; __MICS[1].onend(); });
  await q.click("#ai-mic-btn"); await q.waitForTimeout(1900); ok(await q.evaluate(() => __MICS.length === 2 && document.getElementById("ai-idea").value === "U14. tres contra dos y tiro" && document.getElementById("ai-mic-btn").getAttribute("aria-pressed") === "false"), "Stop between two starts really stops, and keeps all the words");
  await q.fill("#ai-idea", "U14. tres contra dos"); await q.click("#ai-mic-btn"); await q.evaluate(() => { const now = Date.now; Date.now = () => now() + 61000; __MICS[2].onend(); Date.now = now; }); await q.waitForTimeout(500);
  ok(await q.evaluate(() => __MICS.length === 3 && document.getElementById("ai-mic-btn").getAttribute("aria-pressed") === "false"), "after a minute of silence it turns off");
  await q.click("#ai-mic-btn"); await q.click("#ai-mic-btn"); ok(await q.evaluate(() => !__MICS[3].on && document.getElementById("ai-mic-btn").getAttribute("aria-pressed") === "false" && document.getElementById("ai-idea").value === "U14. tres contra dos"), "the same button stops it and the text stays");
  await q.click("#ai-mic-btn"); await q.evaluate(() => { __MICS[4].onerror({ error: "not-allowed" }); __MICS[4].onend(); }); ok(await q.evaluate(() => document.getElementById("msg").className.includes("error") && document.getElementById("ai-idea").value === "U14. tres contra dos"), "without permission: it explains it and loses nothing");
  await q.click("#ai-mic-btn"); await q.evaluate(() => { supabaseClient.functions = { invoke: async (n, o) => { window.__SENT = o.body; return { data: { exercise: { name: "X", categories: [], objectives: [] } }, error: null }; } }; document.getElementById("ex-language").value = document.documentElement.lang === "en" ? "fr" : "en"; window.pivotConfirm = async () => true; }); await q.click("#ai-create-btn"); await q.waitForTimeout(150); ok(await q.evaluate(() => __MICS.length === 6 && !__MICS[5].on), "creating the exercise turns the microphone off");
  const langs = await q.evaluate(() => [__SENT.lang, document.getElementById("ex-language").value].join()); ok(langs === lang + "," + lang, "the exercise is asked and saved in the language of the page, whatever the form said: " + langs);
  await q.reload(); await q.waitForTimeout(400); ok(await q.evaluate(() => document.getElementById("ai-mic-lang").value === "es-ES"), "it remembers the language you speak");
  ok(await p.evaluate(() => !(window.SpeechRecognition || window.webkitSpeechRecognition) === (document.getElementById("ai-voice").style.display === "none")), "a browser that cannot do it does not show the button");
  ok(!h2.errors.length, "dictating: no errors " + h2.errors.join(" | ")); await h2.close();
  ok(!h.errors.length, "no errors " + h.errors.join(" | ")); await h.close(); process.exit(fails ? 1 : 0);
})();
