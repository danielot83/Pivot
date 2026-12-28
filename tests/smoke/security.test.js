// Smoke test of security, without a browser: reads every file that git keeps and looks for doors left open.
//  - no secret key or password in the repository;  - no page runs code from another server;  - links to other sites cannot reach back;
//  - no code made out of text (eval);  - the rules of the server are there;  - nothing private is kept in the browser.
// The database is attacked in tests/database/run.sh, and hostile texts in hostile-text.test.js. Use: node tests/smoke/security.test.js
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { ROOT } = require("../helpers/paths");
let fails = 0; const none = (list, m) => { if (list.length) { fails++; console.log("FAIL", m, "\n     " + list.slice(0, 8).join("\n     ")); } else console.log("ok  ", m); };
const files = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter((f) => f && fs.existsSync(path.join(ROOT, f)) && !/\.(png|jpe?g|webp|ico|woff2?|ttf|gif|pdf|xlsx|mp4|zip)$/i.test(f));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), text = new Map(files.map((f) => [f, read(f)]));
const find = (pick, re) => files.filter(pick).flatMap((f) => text.get(f).split("\n").flatMap((l, i) => { const m = l.match(re); return m && !/^\s*(\/\/|\*|<!--)/.test(l) ? [`${f}:${i + 1}  ${m[0].slice(0, 12)}…`] : []; }));
const ours = (f) => !/^(shared\/vendor|tests|tools|docs|database)\//.test(f), old = (f) => /privacy-v\d/.test(f), page = (f) => ours(f) && /\.html$/.test(f) && !old(f), code = (f) => ours(f) && /\.(js|html)$/.test(f) && !old(f);

// 1. Keys. The only one allowed is the public key of Supabase: its middle part says "anon".
none(find(() => true, /\bsk-[\w-]{20,}|\bsb_secret_\w{10,}|\bsbp_\w{30,}|\bgh[pousr]_\w{30,}|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/), "no secret key in any file");
none(files.filter((f) => !/^shared\/vendor/.test(f)).flatMap((f) => [...text.get(f).matchAll(/\beyJ[\w-]{10,}\.(eyJ[\w-]{10,})\.[\w-]{10,}/g)].filter((m) => { try { return JSON.parse(Buffer.from(m[1], "base64url")).role !== "anon"; } catch (e) { return true; } }).map(() => f)), "the only database key is the public one");
none(find((f) => /\.(ya?ml|js|py|sh|ts)$/.test(f) && !/^(tests|shared\/vendor|shared\/i18n)\//.test(f), /(?<![\w "'-])["']?(\w*(password|passwd|secret|api_?key))["']?\s*[:=]\s*["'][^"'\s$<{]{8,}["']/i), "no password written in the code");
none(files.filter((f) => /(^|\/)(\.env|credentials|id_rsa)|\.(pem|key|p12)$/.test(f)), "no file of passwords");
// 2. Code from outside
none(files.filter(page).filter((f) => !/http-equiv="Content-Security-Policy"/.test(text.get(f))), "every page has its list of allowed servers");
none(files.filter(page).filter((f) => { const m = text.get(f).match(/script-src([^;"]*)/); return !m || /https?:|\*|unsafe-eval|data:/.test(m[1]); }), "and only runs code from PlayPivot");
none(find(page, /<(script|iframe)[^>]*src="(https?:)?\/\//), "no script or window from another server");
none(files.filter(page).filter((f) => { const t = text.get(f), i = t.indexOf("security-guard.js"), j = t.search(/<script/); return i < 0 || t.slice(j, i).split("<script").length > 2; }), "the small protections load first");
none(find(code, /\beval\(|new Function\(|\.srcdoc\s*=|setTimeout\(\s*["'`]/), "no code made out of text");
none(files.filter(code).flatMap((f) => (text.get(f).match(/<a\b[^>]*target="_blank"[^>]*>/g) || []).filter((a) => !/noopener/.test(a)).map((a) => f + " " + a.slice(0, 80))), "links to a new tab cannot control PlayPivot");
none(find((f) => code(f) && /\.js$/.test(f), /(^|[^\w.])(alert|confirm|prompt)\(/).filter((x) => !/pivot-dialog|login\.js/.test(x)), "questions use the windows of PlayPivot");
// 3. The server and the copy for "no connection"
const rules = read(".htaccess"), want = { "no frames": "frame-ancestors 'self'", "no guessing of files": "nosniff", "closed .git": "RedirectMatch 404 /\\.git", "closed list of files": "\\.ftp-deploy", "https": "RewriteRule ^ https://" };
none(Object.keys(want).filter((k) => !rules.includes(want[k])), "the rules of the server are complete");
none(["database", "tests", "tools", "docs"].filter((d) => !read(".github/workflows/deploy-infomaniak.yml").includes(`**/${d}/**`)), "only the website is published");
none(/protocol:\s*ftps\b/.test(read(".github/workflows/deploy-infomaniak.yml")) ? [] : ["protocol"], "it is published encrypted");
none(find(code, /(local|session)Storage\.setItem\([^)]*(password|avs|address|photo)/i), "no password or personal data is kept in the browser");
// 4. The database scripts: each new table is locked, each function with special powers has its path fixed
const sql = files.filter((f) => /^database\/migrations\/.*\.sql$/.test(f)).map((f) => text.get(f)).join("\n").toLowerCase().replace(/--.*$/gm, "");
none([...new Set([...sql.matchAll(/create table (?:if not exists )?(?:public\.)?(\w+)/g)].map((m) => m[1]))].filter((t) => !new RegExp(`alter table (if exists )?(only )?(public\\.)?${t}\\s+enable row level security`).test(sql)), "every table has its lock on");
console.log(fails ? fails + " FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
