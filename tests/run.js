// Lanza las pruebas en paralelo y da un resumen. Desde la raíz del repositorio:
//   npm run smoke                  solo humo: enlaces, sintaxis y todas las páginas en en/fr/es (~1 min)
//   npm test                       humo + todas las pruebas de módulos y de lo común
//   node tests/run.js roster       solo lo que tenga «roster» en la ruta
//   node tests/run.js match es     ídem, solo en español
// Falla si una prueba imprime FAIL, si tiene errores de JavaScript, si acaba con error o si se pasa de tiempo.
const { spawn } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const HERE = __dirname, LANGS = ["en", "fr", "es"], LIMIT = 150000;
const args = process.argv.slice(2), only = args.filter((a) => LANGS.includes(a)), words = args.filter((a) => !LANGS.includes(a));
// Estas ya recorren los tres idiomas (o ninguno) por su cuenta: se lanzan una sola vez.
const ONCE = /attendance-export|match-template|sidebar|language-switch|writes-same|old-addresses|installed-app|secure-address|smoke.(links|duplicates|security|live)\.test/;
const all = [];
const LIVE = /smoke.live\.test/;   // la web publicada: necesita red, solo con «npm run live»
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "archive") walk(f); } else if (/\.test\.js$/.test(e.name)) all.push(f); } })(HERE);
const rel = (f) => path.relative(HERE, f).split(path.sep).join("/");
const SLOW = /buttons\.test/; // el robot que pulsa todos los botones: de 4 a 6 minutos por idioma, solo si se pide («npm run buttons»)
const pick = all.filter((f) => (words.length ? words.some((w) => rel(f).includes(w)) && (!SLOW.test(f) || words.some((w) => w.includes("buttons"))) : !SLOW.test(f))).filter((f) => !LIVE.test(f) || words.some((w) => w.includes("live")));
const jobs = [];
for (const f of pick) for (const l of ONCE.test(f) ? [only[0] || "en"] : only.length ? only : LANGS) jobs.push({ name: rel(f) + (ONCE.test(f) ? "" : " " + l), cmd: process.execPath, args: [f, l] });
if (!words.length || words.includes("smoke")) jobs.push({ name: "smoke/check_static.py", cmd: process.env.PYTHON || (process.platform === "win32" ? "python" : "python3"), args: [path.join(HERE, "smoke", "check_static.py")] });
if (!jobs.length) { console.log("Ninguna prueba coincide con:", words.join(" ")); process.exit(1); }
jobs.sort((a, b) => /pages\.test|help\.test/.test(b.name) - /pages\.test|help\.test/.test(a.name)); // las largas, primero
const logs = fs.mkdtempSync(path.join(os.tmpdir(), "pivot-tests-")), bad = [], t0 = Date.now();
function run(j) {
  return new Promise((res) => {
    let out = "", late = false; const p = spawn(j.cmd, j.args);
    const timer = setTimeout(() => { late = true; p.kill("SIGKILL"); }, SLOW.test(j.name) ? 900000 : LIMIT);
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("error", (e) => (out += "\nFAIL " + e.message));
    p.on("close", (code) => {
      clearTimeout(timer);
      const why = out.split("\n").filter((l) => /^\s*FAIL\b/.test(l) || /^(ERRORS|ERR):? *\[ *['"]/.test(l));
      if (late) why.push("se ha pasado de tiempo"); else if (code && !why.length) why.push((out.match(/^.*Error: .*$/m) || ["salió con código " + code])[0]);
      const log = path.join(logs, j.name.replace(/[^\w.-]+/g, "_") + ".log"); fs.writeFileSync(log, out);
      if (why.length) bad.push({ j, why, log });
      console.log(why.length ? "✗" : "✓", j.name); res();
    });
  });
}
(async () => {
  const q = jobs.slice(), n = Math.max(1, Math.min(+process.env.JOBS || 4, os.cpus().length));
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await run(q.shift()); }));
  for (const b of bad) { console.log("\n✗ " + b.j.name + "\n   " + b.why.slice(0, 5).map((l) => l.slice(0, 220)).join("\n   ") + "\n   detalle: " + b.log); }
  console.log(`\n${jobs.length - bad.length} de ${jobs.length} pruebas bien, en ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(bad.length ? 1 : 0);
})();
