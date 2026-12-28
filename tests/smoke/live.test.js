// Smoke test of the PUBLISHED site (playpivot.app), after each publication. It only looks: it logs in nowhere and Supabase is never called.
//  - every file is the same as in this folder;  - every address, old or new, opens without errors;
//  - the protections of the server arrive;  - http goes to https;  - internal files are closed.
// Not part of "npm run smoke", because it needs the network. Use: npm run live   (with the published version in this folder)
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { ROOT } = require("../helpers/paths");
const SITE = "https://playpivot.app/"; let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const crowd = async (list, n, job) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await job(q.shift()); })); };
// curl and not fetch: it follows the network settings of this computer, and it shows a redirection instead of following it
const curl = (...a) => { try { return execFileSync("curl", ["-s", "--retry", "2", "--max-time", "30", ...a], { maxBuffer: 1 << 26 }); } catch (e) { return Buffer.from(""); } };
const code = (u) => String(curl("-o", "/dev/null", "-w", "%{http_code} %{redirect_url}", u)).trim(), fresh = () => "?x=" + Math.random();
(async () => {
  const head = String(curl("-I", SITE + fresh())).toLowerCase();
  for (const [h, v] of [["x-frame-options", "sameorigin"], ["content-security-policy", "frame-ancestors 'self'"], ["x-content-type-options", "nosniff"], ["referrer-policy", "strict-origin"], ["permissions-policy", "microphone=(self)"], ["strict-transport-security", "max-age="]]) ok(new RegExp("^" + h + ":.*" + v.replace(/[()]/g, "\\$&"), "m").test(head), "the server sends " + h);
  for (const f of [".ftp-deploy-sync-state.json", ".git/config", ".htaccess"]) ok(/^(403|404)/.test(code(SITE + f)), f + " is closed");
  for (const f of ["database/migrations/step105_phone_code_for_personal_data.sql", "docs/CHANGES.md", "tests/run.js", "package.json", "CLAUDE.md"]) ok(/^(403|404)/.test(code(SITE + f)), f + " is not published");
  const page = "modules/help/help.html", moved = code("http://playpivot.app/" + page); ok(/^30[12] https:\/\/playpivot\.app\/modules\/help\/help\.html$/.test(moved), "http goes to https: " + moved);
  ok(/^200/.test(code(SITE + page)), "and https stays where it is");
  // The files
  const files = execFileSync("git", ["ls-files", "index.html", "sw.js", "manifest.json", "modules", "shared"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter((f) => f && !/\.(md|py|txt|sql)$/.test(f)), other = [];
  const { execFile } = require("child_process"); await crowd(files, 12, (f) => new Promise((r) => execFile("curl", ["-s", "--retry", "3", "--max-time", "40", SITE + f + fresh()], { encoding: "buffer", maxBuffer: 1 << 26 }, (e, out) => { if (e || !out.equals(fs.readFileSync(path.join(ROOT, f)))) other.push(f); r(); })));
  ok(!other.length, files.length + " files are the same as here " + other.slice(0, 5));
  // The pages, without anybody logged in
  const names = [...fs.readFileSync(path.join(ROOT, "shared/core/routes.js"), "utf8").matchAll(/^\s*"([\w-]+\.html)": "/gm)].map((m) => m[1]).concat("index.html"), bad = [], b = await chromium.launch();
  await crowd(names, 4, async (u) => {
    const c = await b.newContext({ locale: "es-ES", serviceWorkers: "block" }), p = await c.newPage(), wrong = [];
    await p.route((x) => x.hostname !== "playpivot.app", (r) => r.abort()); await p.route("**/matomo.php*", (r) => r.abort());
    // the three old legal pages still bring this library from its own server
    await p.route("**/supabase-js*/**", (r) => r.fulfill({ contentType: "application/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: 'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},from(){return this}})}' }));
    p.on("response", (r) => { if (r.status() >= 400 && !/sora-/.test(r.url())) wrong.push(r.status() + " " + r.url()); }); p.on("pageerror", (e) => wrong.push(e.message.slice(0, 100)));
    await p.goto(SITE + u, { waitUntil: "load", timeout: 30000 }).catch((e) => wrong.push(e.message.slice(0, 80))); await p.waitForTimeout(1500);
    const seen = await p.evaluate(() => [document.styleSheets.length, document.body.innerText.length]).catch(() => [0, 0]); if (seen[0] < 1 || seen[1] < 100) wrong.push("empty"); if (wrong.length) bad.push(u + " " + wrong.slice(0, 2)); await c.close();
  });
  await b.close(); ok(!bad.length, names.length + " addresses open well " + bad.join(" | "));
  console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.message.split("\n")[0]); process.exit(1); });
