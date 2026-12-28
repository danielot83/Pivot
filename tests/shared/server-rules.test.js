// The rules of .htaccess in a real Apache: the site opens, the protections arrive and http moves to https without going round in circles.
// Without Apache in this computer it only says so. Use: node …/server-rules.test.js
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), { spawnSync } = require("child_process"), { ROOT } = require("../helpers/paths");
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const MODS = "/usr/lib/apache2/modules", BIN = "/usr/sbin/apache2", PORT = 18000 + (process.pid % 2000);
const get = (p, headers = {}) => new Promise((res, rej) => http.get({ port: PORT, path: p, headers }, (r) => { r.resume(); r.on("end", () => res(r)); }).on("error", rej));
(async () => {
  if (!fs.existsSync(BIN)) { console.log("ok   Apache is not installed here: not checked"); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-")), web = path.join(dir, "web"); fs.mkdirSync(web); fs.chmodSync(dir, 0o755);
  for (const f of [".htaccess", "index.html", "sw.js", "CNAME"]) fs.copyFileSync(path.join(ROOT, f), path.join(web, f));
  fs.writeFileSync(path.join(web, ".ftp-deploy-sync-state.json"), "{}");
  const conf = path.join(dir, "a.conf");
  // AllowOverride FileInfo: the least a shared server gives. A rule that needs more would fail here too.
  fs.writeFileSync(conf, `ServerRoot "${dir}"\nServerName localhost\nListen 127.0.0.1:${PORT}\nPidFile "${dir}/pid"\nErrorLog "${dir}/err"\nUser www-data\nGroup www-data\nTypesConfig /etc/mime.types\nDocumentRoot "${web}"\n<Directory "${web}">\nAllowOverride FileInfo\nRequire all granted\n</Directory>\n`.replace(/^User/m, ["mpm_event", "authz_core", "mime", "dir", "headers", "rewrite", "filter", "deflate", "alias"].map((m) => `LoadModule ${m}_module ${MODS}/mod_${m}.so`).join("\n") + "\nUser"));
  const r = spawnSync(BIN, ["-f", conf, "-k", "start"]); ok(r.status === 0, "Apache starts " + r.stderr);
  try {
    await new Promise((f) => setTimeout(f, 500));
    const home = await get("/index.html"), h = home.headers;
    ok(home.statusCode === 200 && (await get("/sw.js")).statusCode === 200, "the site opens: " + home.statusCode);
    ok(h["x-frame-options"] === "SAMEORIGIN" && h["content-security-policy"] === "frame-ancestors 'self'" && h["x-content-type-options"] === "nosniff" && !!h["referrer-policy"], "the protections arrive");
    ok(/microphone=\(self\)/.test(h["permissions-policy"]), "the microphone still works in PlayPivot");
    ok((await get("/.ftp-deploy-sync-state.json")).statusCode === 403, "the list of published files is closed");
    ok((await get("/index.html", { "Accept-Encoding": "gzip" })).headers["content-encoding"] === "gzip" && (await get("/.git/config")).statusCode === 404, "what Infomaniak had put still works: compression, and .git closed");
    const go = await get("/CNAME", { Host: "playpivot.app" }); ok(go.statusCode === 302 && go.headers.location === "https://playpivot.app/CNAME", "http moves to https");
    ok((await get("/CNAME", { "X-Forwarded-Proto": "https" })).statusCode === 200, "a visit that already came by https is not moved again");
  } finally { spawnSync(BIN, ["-f", conf, "-k", "stop"]); await new Promise((f) => setTimeout(f, 300)); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { fails++; console.log("FAIL", e.message); }).finally(() => process.exit(fails ? 1 : 0));
