// Humo de botones: abre cada página de verdad (con su arranque normal y un club de mentira), pulsa TODO lo que se puede pulsar y comprueba que
//  - no salta ningún error, ni falta ningún archivo;
//  - cada enlace lleva a una página que existe;
//  - cada botón hace algo (cambia la página, guarda, descarga, navega…) y nada lo tapa.
// Tres vueltas distintas, una por idioma: en = administrador, ordenador, dice que sí · fr = entrenador, ordenador, dice que no · es = administrador, móvil, dice que sí.
// Uso: node tests/smoke/buttons.test.js [en|fr|es] [página…]     (VER=1 enseña cada pulsación)
const fs = require("fs"), path = require("path");
const { open } = require("../helpers/harness"), { ROOT, pagePath } = require("../helpers/paths"), club = require("../helpers/full-club");
const lang = process.argv[2] || "en", only = process.argv.slice(3);
const ROUND = { en: { role: "admin", yes: true }, fr: { role: "coach", yes: false }, es: { role: "admin", yes: true, viewport: { width: 390, height: 844 } } }[lang];
const PAGES = ["dashboard", "dashboard:platform", "roster", "attendance", "assessment", "season", "training", "exercises", "library", "match", "stats", "compare", "play_design", "play_library", "settings", "help", "privacy", "legal-architecture", "module", "index", "login"];
const LIMIT = 400;
let fails = 0; const say = (c, m) => { if (!c) fails++; console.log((c ? "ok   " : "FAIL ") + m); };

// Dentro de la página: siguiente cosa sin pulsar, con prioridad para la ventana que esté encima.
const look = ({ seen, before, want }) => {
  // Menú o panel lateral cerrado: está fuera de la pantalla hasta que se abre con su botón
  const shut = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).position === "fixed") { const r = n.getBoundingClientRect(); return r.right <= 1 || r.left >= innerWidth - 1; } return false; };
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && (!e.checkVisibility || e.checkVisibility()) && s.visibility !== "hidden" && +s.opacity > 0.05 && s.pointerEvents !== "none" && !shut(e); };
  const txt = (e) => (e.innerText || e.title || e.getAttribute("aria-label") || (e.type === "checkbox" || e.type === "radio" ? (e.closest("label") || e.parentElement).innerText : e.value) || "").replace(/\s+/g, " ").replace(/\d+/g, "#").trim().slice(0, 28);
  const name = (e) => { if (e.id) return "#" + e.id; const box = e.closest("[id]"), c = typeof e.className === "string" ? e.className.trim().split(/\s+/).filter((x) => x && !/^(on|active|selected|sel|open|x|dot)$/.test(x)) : []; return (box ? "#" + box.id + " " : "") + e.tagName.toLowerCase() + c.map((x) => "." + x).join("") + " «" + txt(e) + "»"; };
  // Botones, enlaces, casillas, desplegables y cualquier otra cosa con la «manita» del ratón
  const TAGS = 'button, a[href], summary, select, [role="button"], input[type="checkbox"], input[type="radio"], [onclick]', cur = (e) => getComputedStyle(e).cursor;
  const row = (e) => e && e.children.length > 2 && [...e.children].every((c) => c.tagName === "SPAN" && !c.children.length); // una fila de estrellas: cada estrella es un botón
  const hand = (e) => cur(e) === "pointer" && !row(e) && (row(e.parentElement) || !(e.parentElement && cur(e.parentElement) === "pointer")) && !e.closest(TAGS) && !/^(LABEL|INPUT|OPTION)$/.test(e.tagName);
  const all = [...document.body.querySelectorAll("*")].filter((e) => (e.matches(TAGS) || hand(e)) && !e.disabled && vis(e) && !(e.closest("#pvh-drawer") && !/✕/.test(e.textContent))); // el panel de ayuda es igual en todas: se recorre en la página de Ayuda y en help.test
  const z = (e) => { let m = 0; for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.position !== "static" && +s.zIndex) m = Math.max(m, +s.zIndex); } return m; };
  const close = /close|cancel|✕|×|logout|cerrar|annuler|fermer|Escape/i, keys = new Set(); let best = null;
  for (const e of all) {
    const key = name(e); if (keys.has(key)) continue; keys.add(key);
    if (want ? key !== want : seen[key]) continue;
    const r = z(e) * 10 + (close.test(key) ? 0 : before && !before.includes(key) ? 7 : 5); // primero la ventana de encima y lo que acaba de aparecer; cerrar, lo último
    if (!best || r > best.r) best = { e, key, r };
  }
  const out = { keys: [...keys] }; if (!best) return out;
  const e = best.e; document.querySelectorAll("[data-crawl]").forEach((x) => x.removeAttribute("data-crawl")); e.setAttribute("data-crawl", "1"); e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  const b = [...e.getClientRects()].find((r) => r.width > 2 && r.height > 2) || e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, at = document.elementFromPoint(x, y);
  const covered = at && !(e === at || e.contains(at) || at.contains(e) || (at.closest("label") && at.closest("label").contains(e)));
  return { ...out, t: { key: best.key, sel: e.tagName === "SELECT" ? [...e.options].filter((o) => !o.disabled && !o.selected).map((o) => o.value).slice(-1)[0] ?? null : undefined, off: !at, covered, by: covered ? name(at) : "", href: e.tagName === "A" ? e.getAttribute("href") : null, on: /(^| )(on|active|selected|sel)( |$)/.test(e.className) || e.getAttribute("aria-pressed") === "true" || e.checked === true, x, y } };
};
const watch = () => {
  window.__ACT = 0; window.__ERR = [];
  const hit = () => { window.__ACT++; };
  const go = () => { new MutationObserver((l) => { if (l.some((m) => m.attributeName !== "data-crawl")) hit(); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); };
  document.documentElement ? go() : document.addEventListener("readystatechange", go, { once: true });
  for (const ev of ["focusin", "scroll", "change", "input"]) document.addEventListener(ev, hit, true);
  window.addEventListener("unhandledrejection", (e) => window.__ERR.push("promesa: " + String((e.reason && e.reason.message) || e.reason).slice(0, 160)));
  const oe = console.error; console.error = (...a) => { window.__ERR.push("consola: " + a.map((x) => (x && x.message) || String(x)).join(" ").slice(0, 160)); oe.apply(console, a); };
  for (const k of ["click"]) { const o = HTMLInputElement.prototype[k]; HTMLInputElement.prototype[k] = function () { if (this.type === "file") hit(); return o.apply(this, arguments); }; }
  const p = window.print; window.print = () => hit(); try { navigator.clipboard.writeText = async () => hit(); } catch (e) {}
};

async function crawl(spec) {
  const [name, extra] = spec.split(":"), role = extra || ROUND.role;
  const seen = {}, bad = [], nav = new Set(); const dead = [], gone = {}; let n = 0;
  const h = await open("index", lang, { keepInit: true, customDialogs: true, realXlsx: true, steps: true, viewport: ROUND.viewport, noSession: name === "login" }), { page } = h;
  await page.unroute("**/login.html*"); await page.addInitScript(club, role); await page.addInitScript(watch);
  const base = page.url().replace(/[^/]*$/, ""), url = base + pagePath(name) + (name === "module" ? "?m=roster" : "");
  let left = 0, down = 0, free = true;
  page.on("dialog", (d) => { left++; (ROUND.yes ? d.accept() : d.dismiss()).catch(() => {}); });
  page.on("download", () => down++); page.on("popup", (p) => { left++; p.close().catch(() => {}); });
  await page.route((u) => u.port === new URL(base).port, (r) => { // los enlaces no se siguen: se apunta adónde van y se comprueba que existe
    if (free || !r.request().isNavigationRequest()) return r.fallback();
    const f = decodeURIComponent(new URL(r.request().url()).pathname); left++; nav.add(f);
    if (!fs.existsSync(path.join(ROOT, f))) bad.push("lleva a una página que no existe: " + f);
    return r.fulfill({ status: 204 });
  });
  const reopen = async () => { free = true; await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(600); free = false; const e = await page.evaluate(() => window.__ERR); if (e.length) bad.push("al abrir: " + e.join(" / ")); };
  const state = () => page.evaluate(() => ({ act: window.__ACT, w: (window.__WRITES || []).length, err: window.__ERR.length, u: location.href, y: scrollY })), did = (a, b) => a.act !== b.act || a.w !== b.w || a.u !== b.u || a.y !== b.y;
  const parent = {}, tried = {}; let last = null, before = null, fresh = true; // parent: qué pulsación hizo aparecer cada cosa
  const find = async (want) => { const r = await page.evaluate(look, { seen, before, want }); for (const k of r.keys) if (!(k in parent)) parent[k] = last; if (!want) before = r.keys; return r.t; };
  const press = async (t) => {
    const e0 = h.errors.length, l0 = left, d0 = down, s0 = await state();
    if (t.sel === undefined) { // si algo se está deslizando (el menú del móvil), se espera a que esté quieto, como haría una persona
      const c = () => page.evaluate(() => { const e = document.querySelector("[data-crawl]"); if (!e) return null; const b = [...e.getClientRects()].find((r) => r.width > 2 && r.height > 2) || e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      let a = await c(); for (let i = 0; i < 15; i++) { await page.waitForTimeout(40); const b = await c(); if (String(a) === String(b)) break; a = b; }
      await page.mouse.click(...(a || [t.x, t.y]));
    }
    else if (t.sel !== null) await page.locator("select[data-crawl]").selectOption(t.sel); else return true; // desplegable: se elige otra opción (si la hay)
    await page.waitForTimeout(60); let s1 = await state();
    if (!did(s0, s1) && l0 === left && d0 === down) { await page.waitForTimeout(400); s1 = await state(); }
    for (const e of h.errors.slice(e0)) bad.push(`${t.key} → error: ${e}`);
    if (s1.err > s0.err) bad.push(`${t.key} → ${(await page.evaluate((k) => window.__ERR.slice(k), s0.err)).join(" / ")}`);
    if (/hamburger|close-btn/.test(t.key)) await page.waitForTimeout(350); // el menú del móvil se desliza
    last = t.key; return did(s0, s1) || left !== l0 || down !== d0;
  };
  // Vuelve a lo que quedó sin pulsar porque se cerró su menú o su ventana: página nueva y el mismo camino que lo hizo aparecer.
  const goBack = async (key) => {
    const way = []; for (let k = parent[key]; k && way.length < 12; k = parent[k]) way.unshift(k);
    await reopen(); last = null; before = null; const now = await find(key); if (now && !now.covered && !now.off) return now;
    for (const k of way) { const t = await find(k); if (!t || t.covered || t.off) return null; await press(t); await page.waitForTimeout(350); }
    return find(key);
  };
  await reopen();
  while (n < LIMIT) {
    let t = await find();
    if (!t || t.covered) {
      if (t) { await page.keyboard.press("Escape"); await page.waitForTimeout(250); t = await find(); }
      if (!t || t.covered) {
        const k = Object.keys(parent).find((k) => !seen[k] && !tried[k]); if (!k) break;
        tried[k] = 1; t = await goBack(k); if (!t || t.off) continue;
        if (t.covered) { // la guía que se abre sola la primera vez: se cierra con su propio botón
          await page.evaluate(([x, y]) => { let o = document.elementFromPoint(x, y); o = (o && o.closest("#msg")) || o; if (o && o.id === "msg") return o.click(); while (o && getComputedStyle(o).position !== "fixed") o = o.parentElement; const b = o && [...o.querySelectorAll("button")].filter((b) => /close|cancel/i.test(b.id + b.className) || /✕|×|got it|entendido|compris/i.test(b.textContent)).pop(); if (b) b.click(); }, [t.x, t.y]);
          await page.waitForTimeout(150); t = await find(k); if (!t || t.off) continue;
        }
        if (t.covered) { seen[k] = 1; dead.push(k + " tapado por " + t.by); continue; }
      }
    }
    seen[t.key] = 1; if (t.off || (t.href && /^(mailto:|tel:|https?:)/.test(t.href))) continue; // fuera de la pantalla (panel cerrado) o fuera de la web
    n++; let moved = await press(t);
    if (!moved) { await page.waitForTimeout(300); const again = await find(t.key); if (again && !again.covered && !again.off) moved = await press(again);
      else if (!again && (gone[t.key] = (gone[t.key] || 0) + 1) < 4) { n--; delete seen[t.key]; delete tried[t.key]; continue; } } // se cerró su menú justo antes de pulsarlo: se vuelve a abrir y se pulsa
    if (process.env.VER) console.log("   ", t.key, moved ? "" : t.on ? "(ya estaba elegido)" : "← nada");
    if (!moved && !t.on) dead.push(t.key + " no hace nada");
  }
  const rest = Object.keys(parent).filter((k) => !seen[k]); if (rest.length && process.env.VER) console.log("    sin alcanzar:", rest.join(" | "));
  for (const e of h.errors) if (!bad.some((b) => b.includes(e))) bad.push("error: " + e);
  const lost = h.missing.filter((m) => !/sora-(regular|bold)\.woff$/.test(m)); if (lost.length) bad.push("no existen: " + [...new Set(lost)].join(", "));
  if (n >= LIMIT) console.log("     " + spec + ": llegó al límite de pulsaciones"); await h.close();
  const L = [...new Set(bad)].concat([...new Set(dead)]);
  say(!L.length && n > 0, `${spec.padEnd(20)} ${n} botones y enlaces pulsados, ${nav.size} destinos${L.length ? "\n       " + L.slice(0, 25).join("\n       ") : ""}`);
}
(async () => {
  const q = (only.length ? only : PAGES).slice();
  await Promise.all([0, 1, 2].map(async () => { while (q.length) { const p = q.shift(); try { await crawl(p); } catch (e) { say(false, p + " " + e.message.split("\n")[0]); } } }));
  process.exit(fails ? 1 : 0);
})();
