// Carga una página en un idioma (sin Supabase real) y devuelve el navegador/página.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const { ROOT: defRoot, pagePath } = require("./paths");
const mime = (f) => f.endsWith(".css") ? "text/css" : f.endsWith(".js") ? "application/javascript" : f.endsWith(".html") ? "text/html" : f.endsWith(".png") ? "image/png" : "application/octet-stream";
const SUPA_STUB = `
 window.__DB = window.__DB || {};
 window.supabase = { createClient: () => ({
  auth: { getSession: async()=>({data:{session: window.__NOSESSION ? null : {user:{id:"u1"},access_token:window.__AAL1?"":"x.eyJhYWwiOiJhYWwyIn0.x"}}}), getUser: async()=>({data:{user:{id:"u1"}}}), onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}), signOut: async()=>({}) },
  storage: { from: () => ({ getPublicUrl: ()=>({data:{publicUrl:""}}), upload: async()=>({}) }) },
  rpc(name, args) { if (args !== undefined) (window.__WRITES=window.__WRITES||[]).push(["rpc", name, JSON.parse(JSON.stringify(args))]); const r = this.from("rpc:" + name); return r; },
  from(table) { const f={eq:[],is:[],in:[],neq:[]}; let range=null; let single=false;
    const b={select(){return b},order(){return b},limit(){return b},or(){return b},ilike(){return b},not(){return b},gte(){return b},lte(){return b},
      eq(c,v){f.eq.push([c,v]);return b},neq(c,v){f.neq.push([c,v]);return b},is(c,v){f.is.push([c,v]);return b},in(c,v){f.in.push([c,v]);return b},range(a,z){range=[a,z];return b},
      maybeSingle(){single=true;return b}, single(){single=true;return b},
      insert(p){(window.__WRITES=window.__WRITES||[]).push(["insert",table,JSON.parse(JSON.stringify(p===undefined?null:p))]);window.__N=(window.__N||0)+1;f.ins=(Array.isArray(p)?p:[p]).map((r,i)=>({id:"new"+window.__N+"_"+i,translation_group_id:"g"+window.__N,...r}));return b}, update(p){f.op="update";(window.__WRITES=window.__WRITES||[]).push(["update",table,JSON.parse(JSON.stringify(p)),f]);return b}, delete(){f.del=1;(window.__WRITES=window.__WRITES||[]).push(["delete",table,null,f]);return b}, upsert(p){(window.__WRITES=window.__WRITES||[]).push(["upsert",table,JSON.parse(JSON.stringify(p))]);return b},
      then(res){ if(window.__DOWN && new RegExp(window.__DOWN).test((f.op||(f.ins?"insert":f.del?"delete":"select"))+" "+table)) return res({data:null,count:null,error:{message:"Failed to fetch"}}); // __DOWN = "select match_player_stats": that query fails
        if(f.ins) return res({data: single ? f.ins[0] : f.ins, error:null}); const rows=(window.__DB[table]||[]).filter(r=>f.eq.every(([c,v])=>r[c]===v)&&f.is.every(([c,v])=>(r[c]??null)===v)&&f.in.every(([c,v])=>v.includes(r[c])));
        const st=range?range[0]:0, cap=range?range[1]-range[0]+1:1000; const out=rows.slice(st,st+Math.min(cap,1000));
        return res({data: single ? (out[0]||null) : out, error:null}); } };
    return b; } }) };`;
async function open(pageName, lang, opts = {}) {
  const root = opts.root || defRoot;
  const srv = http.createServer((q, r) => {
    const f = path.join(root, q.url.split("?")[0]);
    fs.readFile(f, (e, d) => {
      if (e) { r.writeHead(404); r.end(); return; }
      // Las pruebas arrancan la página a mano: se quita su init(), esté dentro del .html o en el .js de la página (tools/split-page.js)
      const own = f.endsWith(".js") && f.startsWith(path.join(root, "modules"));
      if ((f.endsWith(".html") || own) && !opts.keepInit) d = Buffer.from(d.toString().replace(/\n\s*init\(\);\s*\n/, "\n"));
      r.writeHead(200, { "Content-Type": mime(f) }); r.end(d);
    });
  }).listen(0);
  const port = srv.address().port;
  // LC_ALL: sin esto, en una máquina sin idioma configurado, las descargas con tildes salen con el nombre «download»
  const browser = await chromium.launch({ args: ["--no-sandbox"], env: { ...process.env, LC_ALL: "C.UTF-8" } });
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, locale: opts.browserLocale || "en-US", serviceWorkers: "block" }); // sin service worker: si no, se salta las librerías simuladas
  const page = await ctx.newPage();
  await page.addInitScript((l) => { try { localStorage.setItem("pivot_lang", l); } catch (e) {} }, lang);
  if (!opts.customDialogs) await page.addInitScript(() => { window.__PIVOT_NATIVE_DIALOGS = true; }); // las pruebas antiguas usan los diálogos nativos (page.on("dialog"))
  if (!opts.steps) await page.addInitScript(() => { window.__PIVOT_ALL_AT_ONCE = true; }); // la página entera, sin pasos; las pruebas de los pasos y el robot usan { steps: true }
  if (pageName === "login" || opts.noSession) await page.addInitScript(() => { window.__NOSESSION = true; });
  if (pageName !== "login") await page.route("**/login.html*", (r) => (r.request().isNavigationRequest() ? r.abort() : r.continue()));
  // Librerías externas: nada sale a internet. jspdf y xlsx son las de shared/vendor, las mismas que se publican; el resto, simuladas.
  // Supabase, analítica o cualquier otro servidor: cortado (las pruebas no deben tocar nada real).
  await page.route((u) => (u.hostname !== "localhost" || u.pathname.includes("/shared/vendor/")) && /^https?:$/.test(u.protocol), (route) => {
    const u = route.request().url();
    const js = (body) => route.fulfill({ contentType: "application/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body });
    if (!u.includes("cdn.jsdelivr.net") && !u.includes("/shared/vendor/")) return route.abort();
    if (u.includes("supabase")) return js(SUPA_STUB);
    if (/\/pdf\.(worker\.)?min\.js/.test(u)) return js(fs.readFileSync(path.join(defRoot, "shared/vendor", u.includes("worker") ? "pdf.worker.min.js" : "pdf.min.js"), "utf8")); // lee de verdad las actas inventadas
    if (u.includes("jspdf")) return js(fs.readFileSync(path.join(defRoot, "shared/vendor/jspdf.umd.min.js"), "utf8"));
    if (u.includes("xlsx") && opts.realXlsx) return js(fs.readFileSync(path.join(defRoot, "shared/vendor/xlsx.full.min.js"), "utf8") + ";(function(){var w=XLSX.writeFile;XLSX.writeFile=function(wb,name){window.__xlsx=name;window.__xlsxData=wb;};})();");
    if (u.includes("xlsx")) return js("window.XLSX={utils:{aoa_to_sheet:(a)=>({aoa:a}),book_new:()=>({SheetNames:[],Sheets:{}}),book_append_sheet(wb,ws,n){wb.SheetNames.push(n);wb.Sheets[n]=ws;},sheet_to_json(){return []}},writeFile(wb,name){window.__xlsx=name;window.__xlsxData=wb;}};");
    return js("");
  });
  const errors = [];
  const missing = []; // archivos propios que no existen (404): ruta mal escrita o archivo movido
  page.on("response", (r) => { if (r.status() === 404 && r.url().startsWith(`http://localhost:${port}/`)) missing.push(new URL(r.url()).pathname); });
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.goto(`http://localhost:${port}/${pagePath(pageName, root)}${opts.query || ""}`, { waitUntil: "domcontentloaded" });
  return { page, errors, missing, close: async () => { await browser.close(); srv.close(); } };
}
module.exports = { open };
