/* PlayPivot — Ayuda (2026-12-07)
 *
 * Una sola pieza para toda la ayuda:
 *   - Panel lateral en cada pantalla (botón "?" o tecla "?"): ayuda de ESA pantalla + buscador.
 *   - Centro de ayuda (help.html): menús que llevan a menús (tema -> módulo -> ficha), buscador,
 *     lista de "Primeros pasos" calculada con los datos reales, glosario.
 *   - «Llévame ahí»: lleva a la pantalla y va resaltando, paso a paso, el botón de cada paso.
 *   - ⓘ del glosario junto a algunos campos (p. ej. "Quién puede ver esto").
 *
 * Los textos NO están aquí: viven en help-index.js (estructura) y help-en/fr/es.js (textos; solo se
 * carga el idioma activo). Todo se genera desde helpwork/src con gen_help.py — no editar a mano.
 * Todo el contenido propio lleva data-i18n-skip: el traductor general no lo toca (ya está en su idioma).
 *
 * API pública:  PivotHelp.open(route) · close() · tour(cardId, paso) · search(texto)
 * URL:          cualquier pantalla con ?help=<ficha>[&hs=<paso>] arranca «Llévame ahí».
 *               help.html#/card/<id> · #/mod/<id> · #/area/<id> · #/gloss · #/q/<texto>
 */
(function () {
  "use strict";
  if (window.PivotHelp) return;

  var VERSION = "1";           // súbelo al regenerar los ficheros help-*.js (evita la caché)
  var LANGS = ["en", "fr", "es"];
  var HERE = ((document.currentScript && document.currentScript.src) || "").replace(/[^\/]*$/, ""); // carpeta de este archivo: sus textos están al lado
  var url = window.pivotUrl || function (p) { return "./" + p; }; // dirección de una página (shared/core/routes.js)
  var pageFile = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var isHelpPage = pageFile === "help.html";

  function detectLang() {
    var saved = null;
    try { saved = localStorage.getItem("pivot_lang"); } catch (e) {}
    if (saved && LANGS.indexOf(saved) !== -1) return saved;
    var nav = String((navigator.languages && navigator.languages[0]) || navigator.language || "en").slice(0, 2).toLowerCase();
    return LANGS.indexOf(nav) !== -1 ? nav : "en";
  }
  var lang = detectLang();

  // ------------------------------------------------------------------ utilidades
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"); }
  function plain(s) { return String(s || "").replace(/\*\*/g, ""); }
  function tpl(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }

  // ------------------------------------------------------------------ datos
  var IDX = null, TXT = null;
  var cardsById = {}, modsById = {}, areasById = {}, termsById = {};
  var docs = [];            // índice de búsqueda
  var loadWaiters = null;

  function loadScript(src, cb) {
    var s = document.createElement("script");
    s.src = src; s.async = true;
    s.onload = function () { cb(null); };
    s.onerror = function () { cb(new Error("No se pudo cargar " + src)); };
    document.head.appendChild(s);
  }
  function loadIndex(cb) {
    if (IDX) return cb(null);
    if (window.PIVOT_HELP_INDEX) { setIndex(); return cb(null); }
    loadScript(HERE + "help-index.js?v=" + VERSION, function (err) { if (err) return cb(err); setIndex(); cb(null); });
  }
  function setIndex() {
    IDX = window.PIVOT_HELP_INDEX;
    IDX.areas.forEach(function (a) { areasById[a.id] = a; a.mods = []; });
    IDX.mods.forEach(function (m) { modsById[m.id] = m; m.cards = []; if (areasById[m.area]) areasById[m.area].mods.push(m); });
    IDX.cards.forEach(function (c) { cardsById[c.id] = c; if (modsById[c.mod]) modsById[c.mod].cards.push(c); });
    IDX.terms.forEach(function (t) { termsById[t.id] = t; });
  }
  function ensureData(cb) {
    if (IDX && TXT) return cb(null);
    if (loadWaiters) { loadWaiters.push(cb); return; }
    loadWaiters = [cb];
    function done(err) { var w = loadWaiters; loadWaiters = null; w.forEach(function (f) { f(err); }); }
    loadIndex(function (err) {
      if (err) return done(err);
      var have = window.PIVOT_HELP_TXT && window.PIVOT_HELP_TXT[lang];
      if (have) { TXT = have; buildSearch(); return done(null); }
      loadScript(HERE + "help-" + lang + ".js?v=" + VERSION, function (err2) {
        if (err2) return done(err2);
        TXT = window.PIVOT_HELP_TXT && window.PIVOT_HELP_TXT[lang];
        if (!TXT) return done(new Error("help-" + lang + ".js vacío"));
        buildSearch(); done(null);
      });
    });
  }
  function T(key, vars) { var s = (TXT && TXT.ui && TXT.ui[key]) || key; return vars ? tpl(s, vars) : s; }
  function cardTxt(id) { return TXT.cards[id] || { t: id, s: "", st: [], k: "" }; }
  function modTitle(id) { return (TXT.mods[id] || [id])[0]; }
  function areaTitle(id) { return (TXT.areas[id] || [id])[0]; }

  // ------------------------------------------------------------------ buscador
  var STOP = {};
  ("a an the of to in on at for and or is are be do does how can i my me it this that with from " +
   "de la el los las un una unos unas y o en del al se que como cómo por para con mi mis es son lo " +
   "le les des du et ou je ne pas pour dans sur au aux comment est ce cet cette mon ma mes ").split(" ").forEach(function (w) { if (w) STOP[w] = 1; });

  function norm(s) {
    var x = String(s || "").toLowerCase();
    try { x = x.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {}
    return x.replace(/[^a-z0-9#+]+/g, " ").trim();
  }
  function tokens(s, dropStop) {
    var out = [], parts = norm(s).split(" ");
    for (var i = 0; i < parts.length; i++) {
      var w = parts[i];
      if (!w) continue;
      if (dropStop && STOP[w]) continue;
      if (w.length > 4 && w.charAt(w.length - 1) === "s") w = w.slice(0, -1);
      out.push(w);
    }
    return out;
  }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], best = i;
      for (j = 1; j <= b.length; j++) {
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        cur[j] = v; if (v < best) best = v;
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function matchTok(q, toks, allowFuzzy) {
    var best = 0;
    for (var i = 0; i < toks.length; i++) {
      var f = toks[i];
      if (f === q) return 1;
      if (q.length >= 3 && f.length >= 3 && (f.indexOf(q) === 0 || (f.length >= 4 && q.indexOf(f) === 0))) { if (best < 0.75) best = 0.75; }
      else if (q.length >= 4 && f.indexOf(q) !== -1) { if (best < 0.45) best = 0.45; }
      else if (allowFuzzy && q.length >= 4 && f.length >= 4) {
        var d = lev(q, f, q.length <= 6 ? 1 : 2);
        if (d <= (q.length <= 6 ? 1 : 2) && best < 0.35) best = 0.35;
      }
    }
    return best;
  }
  function buildSearch() {
    docs = [];
    IDX.cards.forEach(function (c) {
      var x = cardTxt(c.id);
      docs.push({ kind: "card", id: c.id, titleN: norm(plain(x.t)),
        title: tokens(plain(x.t)), kw: tokens(x.k), sum: tokens(plain(x.s)), steps: tokens(plain(x.st.join(" "))),
        mod: tokens(modTitle(c.mod) + " " + areaTitle((modsById[c.mod] || {}).area)) });
    });
    IDX.terms.forEach(function (t) {
      var x = TXT.terms[t.id] || { t: t.id, d: "", k: "" };
      docs.push({ kind: "term", id: t.id, titleN: norm(plain(x.t)),
        title: tokens(plain(x.t)), kw: tokens(x.k), sum: tokens(plain(x.d)), steps: [], mod: [] });
    });
  }
  function search(query) {
    var qt = tokens(query, true);
    if (!qt.length) qt = tokens(query, false);
    if (!qt.length || !docs.length) return { cards: [], terms: [] };
    var qn = norm(query), res = [];
    docs.forEach(function (d) {
      var score = 0, miss = 0;
      qt.forEach(function (q) {
        var b = Math.max(6 * matchTok(q, d.title, true), 5 * matchTok(q, d.kw, true), 2.5 * matchTok(q, d.sum, false),
                         1.2 * matchTok(q, d.steps, false), 1.5 * matchTok(q, d.mod, false));
        if (b === 0) miss++; else score += b;
      });
      if (miss === qt.length) return;
      if (miss) score *= (1 - 0.35 * miss / qt.length);
      if (qn.length >= 3 && d.titleN.indexOf(qn) !== -1) score += 8;
      if (miss === 0 && qt.length > 1) score *= 1.25;
      res.push({ d: d, s: score });
    });
    res.sort(function (a, b) { return b.s - a.s; });
    var cards = [], terms = [];
    res.forEach(function (r) { (r.d.kind === "card" ? cards : terms).push(r.d.id); });
    return { cards: cards.slice(0, 30), terms: terms.slice(0, 5) };
  }

  // ------------------------------------------------------------------ vistas
  function ctxModule() {
    for (var i = 0; i < IDX.mods.length; i++) {
      var m = IDX.mods[i];
      if (m.id !== "start" && m.id !== "trouble" && m.page === pageFile) return m;
    }
    return null;
  }
  function cardRow(id, opts) {
    var x = cardTxt(id);
    var c = cardsById[id];
    var sub = opts && opts.showMod ? '<span class="pvh-tag">' + esc(modTitle(c.mod)) + "</span> " : "";
    return '<button type="button" class="pvh-row" data-nav="card/' + esc(id) + '"><span class="pvh-row-t">' + esc(plain(x.t)) +
      '</span><span class="pvh-row-s">' + sub + esc(plain(x.s)) + '</span><span class="pvh-chev" aria-hidden="true">›</span></button>';
  }
  function termRow(id) {
    var x = TXT.terms[id];
    return '<button type="button" class="pvh-row pvh-row-term" data-nav="term/' + esc(id) + '"><span class="pvh-row-t">' + esc(plain(x.t)) +
      '</span><span class="pvh-row-s">' + esc(plain(x.d)) + '</span><span class="pvh-chev" aria-hidden="true">›</span></button>';
  }
  function countLabel(n) { return n === 1 ? T("guide1") : T("guides", { n: n }); }
  function areaCount(a) { var n = 0; a.mods.forEach(function (m) { n += m.cards.length; }); return n; }

  function areaTiles() {
    return '<div class="pvh-tiles">' + IDX.areas.map(function (a) {
      var mods = a.mods.filter(function (m) { return m.cards.length; });
      return '<button type="button" class="pvh-tile" data-nav="area/' + esc(a.id) + '"><span class="pvh-tile-ic" aria-hidden="true">' + esc(a.icon) + '</span>' +
        '<span class="pvh-tile-t">' + esc(areaTitle(a.id)) + '</span>' +
        '<span class="pvh-tile-s">' + esc((TXT.areas[a.id] || [])[1] || "") + '</span>' +
        '<span class="pvh-tile-n">' + esc(countLabel(areaCount(a))) + (mods.length > 1 ? " · " + mods.length : "") + '</span></button>';
    }).join("") + "</div>";
  }
  function crumbs(parts) {
    return '<nav class="pvh-crumbs" aria-label="breadcrumb">' + parts.map(function (p, i) {
      return p.nav && i < parts.length - 1 ? '<button type="button" class="pvh-crumb" data-nav="' + esc(p.nav) + '">' + esc(p.t) + "</button>" : '<span class="pvh-crumb-cur">' + esc(p.t) + "</span>";
    }).join('<span class="pvh-sep" aria-hidden="true">›</span>') + "</nav>";
  }

  function viewHome(ui) {
    var h = "";
    var cm = ctxModule();
    if (ui.mode === "drawer") {
      if (cm && cm.cards.length) {
        var shown = cm.cards.slice(0, 7);
        h += '<h3 class="pvh-h">' + esc(T("onThisScreen")) + ' · ' + esc(modTitle(cm.id)) + '</h3><div class="pvh-list">' + shown.map(function (c) { return cardRow(c.id); }).join("") + "</div>";
        if (cm.cards.length > shown.length) h += '<button type="button" class="pvh-more" data-nav="mod/' + esc(cm.id) + '">' + esc(T("moreOnScreen", { n: cm.cards.length })) + " ›</button>";
        var tr = IDX.cards.filter(function (c) { return c.mod === "trouble" && c.page === pageFile; });
        if (tr.length) h += '<h3 class="pvh-h">' + esc(T("troubleHere")) + '</h3><div class="pvh-list">' + tr.map(function (c) { return cardRow(c.id); }).join("") + "</div>";
      } else {
        var st = IDX.mods.filter(function (m) { return m.id === "start"; })[0];
        h += '<h3 class="pvh-h">' + esc(T("fromStart")) + '</h3><div class="pvh-list">' + st.cards.slice(0, 5).map(function (c) { return cardRow(c.id); }).join("") + "</div>";
      }
      h += '<h3 class="pvh-h">' + esc(T("browse")) + "</h3>" + areaTiles();
      h += '<button type="button" class="pvh-tile pvh-tile-wide" data-nav="gloss"><span class="pvh-tile-ic" aria-hidden="true">🔤</span><span class="pvh-tile-t">' + esc(T("glossary")) + '</span><span class="pvh-tile-s">' + esc(T("glossaryDesc")) + "</span></button>";
      h += '<p class="pvh-foot"><a href="' + url("help.html") + '" class="pvh-link">' + esc(T("openPage")) + ' ›</a><br><span class="pvh-hint">' + esc(T("shortcut")) + "</span></p>";
      return h;
    }
    // modo página (Centro de ayuda)
    h += '<section class="pvh-checklist" id="pvh-checklist" style="display:none"></section>';
    h += '<h2 class="pvh-h2">' + esc(T("browse")) + "</h2>" + areaTiles();
    h += '<h2 class="pvh-h2">' + esc(T("popular")) + '</h2><div class="pvh-list pvh-list-2">' + (IDX.popular || []).filter(function (id) { return cardsById[id]; }).map(function (id) { return cardRow(id, { showMod: true }); }).join("") + "</div>";
    h += '<button type="button" class="pvh-tile pvh-tile-wide" data-nav="gloss"><span class="pvh-tile-ic" aria-hidden="true">🔤</span><span class="pvh-tile-t">' + esc(T("glossary")) + '</span><span class="pvh-tile-s">' + esc(T("glossaryDesc")) + "</span></button>";
    return h;
  }
  function viewArea(ui, id) {
    var a = areasById[id]; if (!a) return viewHome(ui);
    var h = crumbs([{ t: T("home"), nav: "home" }, { t: areaTitle(id) }]);
    h += '<h2 class="pvh-h2">' + esc(a.icon + " " + areaTitle(id)) + '</h2><p class="pvh-lead">' + esc((TXT.areas[id] || [])[1] || "") + "</p>";
    h += '<div class="pvh-tiles pvh-tiles-mod">' + a.mods.filter(function (m) { return m.cards.length; }).map(function (m) {
      return '<button type="button" class="pvh-tile" data-nav="mod/' + esc(m.id) + '"><span class="pvh-tile-ic" aria-hidden="true">' + esc(m.icon) + '</span><span class="pvh-tile-t">' + esc(modTitle(m.id)) +
        '</span><span class="pvh-tile-s">' + esc((TXT.mods[m.id] || [])[1] || "") + '</span><span class="pvh-tile-n">' + esc(countLabel(m.cards.length)) + "</span></button>";
    }).join("") + "</div>";
    if (a.mods.length === 1 && a.mods[0].cards.length) h += '<div class="pvh-list">' + a.mods[0].cards.map(function (c) { return cardRow(c.id); }).join("") + "</div>";
    return h;
  }
  function viewMod(ui, id) {
    var m = modsById[id]; if (!m) return viewHome(ui);
    var a = areasById[m.area];
    var h = crumbs([{ t: T("home"), nav: "home" }, { t: areaTitle(a.id), nav: "area/" + a.id }, { t: modTitle(id) }]);
    h += '<h2 class="pvh-h2">' + esc(m.icon + " " + modTitle(id)) + '</h2><p class="pvh-lead">' + esc((TXT.mods[id] || [])[1] || "") + "</p>";
    h += '<div class="pvh-list">' + m.cards.map(function (c) { return cardRow(c.id); }).join("") + "</div>";
    return h;
  }
  function relChips(ids) {
    var out = ids.map(function (r) {
      if (cardsById[r]) return '<button type="button" class="pvh-chip" data-nav="card/' + esc(r) + '">' + esc(plain(cardTxt(r).t)) + "</button>";
      if (termsById[r]) return '<button type="button" class="pvh-chip pvh-chip-term" data-nav="term/' + esc(r) + '">🔤 ' + esc(plain(TXT.terms[r].t)) + "</button>";
      return "";
    }).join("");
    return out ? '<h3 class="pvh-h">' + esc(T("related")) + '</h3><div class="pvh-chips">' + out + "</div>" : "";
  }
  function viewCard(ui, id) {
    var c = cardsById[id]; if (!c) return viewHome(ui);
    var x = cardTxt(id), m = modsById[c.mod], a = areasById[m.area];
    var hasTargets = (c.go || []).some(function (g) { return !!g; });
    var h = crumbs([{ t: T("home"), nav: "home" }, { t: areaTitle(a.id), nav: "area/" + a.id }, { t: modTitle(m.id), nav: "mod/" + m.id }, { t: plain(x.t) }]);
    h += '<article class="pvh-card"><h2 class="pvh-h2">' + esc(plain(x.t)) + '</h2><p class="pvh-lead">' + fmt(x.s) + "</p>";
    h += '<div class="pvh-actions"><button type="button" class="pvh-btn pvh-btn-main" data-tour="' + esc(id) + '" title="' + esc(T("showMeHint")) + '">🎯 ' + esc(T("showMe")) + "</button>" +
         '<span class="pvh-hint">' + esc(T("stepsCount", { n: x.st.length })) + "</span></div>";
    h += '<ol class="pvh-steps">' + x.st.map(function (s, i) {
      var tg = (c.go && c.go[i]) ? ' <button type="button" class="pvh-step-go" data-tour="' + esc(id) + '" data-step="' + i + '" aria-label="' + esc(T("showMe")) + '" title="' + esc(T("showMe")) + '">🎯</button>' : "";
      return "<li>" + fmt(s) + tg + "</li>";
    }).join("") + "</ol></article>";
    h += relChips(c.rel || []);
    if (ui.mode === "page") h += '<p class="pvh-foot"><button type="button" class="pvh-link" data-nav="card/trouble-contact">' + esc(T("contact")) + " ›</button></p>";
    else h += '<p class="pvh-foot"><a class="pvh-link" href="' + url("help.html#/card/") + esc(id) + '">' + esc(T("openPage")) + " ›</a></p>";
    return h;
  }
  function viewTerm(ui, id) {
    var t = termsById[id], x = TXT.terms[id]; if (!t || !x) return viewHome(ui);
    var h = crumbs([{ t: T("home"), nav: "home" }, { t: T("glossary"), nav: "gloss" }, { t: plain(x.t) }]);
    h += '<article class="pvh-card"><h2 class="pvh-h2">🔤 ' + esc(plain(x.t)) + '</h2><p class="pvh-lead">' + fmt(x.d) + "</p></article>" + relChips(t.rel || []);
    return h;
  }
  function viewGloss(ui) {
    var h = crumbs([{ t: T("home"), nav: "home" }, { t: T("glossary") }]);
    h += '<h2 class="pvh-h2">🔤 ' + esc(T("glossary")) + '</h2><p class="pvh-lead">' + esc(T("glossaryHint")) + "</p>";
    var ids = IDX.terms.map(function (t) { return t.id; });
    ids.sort(function (a, b) { return norm(TXT.terms[a].t).localeCompare(norm(TXT.terms[b].t)); });
    h += '<div class="pvh-list">' + ids.map(termRow).join("") + "</div>";
    return h;
  }
  function viewSearch(ui, q) {
    var r = search(q), n = r.cards.length + r.terms.length;
    var h = '<h3 class="pvh-h">' + esc(n === 1 ? T("result1") : T("results", { n: n })) + "</h3>";
    if (!n) {
      h += '<p class="pvh-lead">' + esc(T("noResults")) + "</p>";
      h += '<h3 class="pvh-h">' + esc(T("popular")) + '</h3><div class="pvh-list">' + (IDX.popular || []).filter(function (id) { return cardsById[id]; }).slice(0, 5).map(function (id) { return cardRow(id, { showMod: true }); }).join("") + "</div>";
      h += '<h3 class="pvh-h">' + esc(T("browse")) + "</h3>" + areaTiles();
      return h;
    }
    h += '<div class="pvh-list">' + r.cards.map(function (id) { return cardRow(id, { showMod: true }); }).join("") + "</div>";
    if (r.terms.length) h += '<h3 class="pvh-h">' + esc(T("glossary")) + '</h3><div class="pvh-list">' + r.terms.map(termRow).join("") + "</div>";
    return h;
  }

  // ------------------------------------------------------------------ UI (panel y página comparten el mismo código)
  function UI(root, mode) {
    this.root = root; this.mode = mode; this.stack = []; this.route = "home"; this.q = "";
    this.body = null; this.input = null;
  }
  UI.prototype.build = function () {
    var self = this;
    var head = "";
    if (this.mode === "drawer") {
      head = '<div class="pvh-head"><button type="button" class="pvh-iconbtn" data-act="back" aria-label="' + esc(T("back")) + '" title="' + esc(T("back")) + '">‹</button>' +
        '<div class="pvh-title" id="pvh-title">' + esc(T("title")) + '</div>' +
        '<a class="pvh-iconbtn" href="' + url("help.html") + '" aria-label="' + esc(T("openPage")) + '" title="' + esc(T("openPage")) + '">⤢</a>' +
        '<button type="button" class="pvh-iconbtn" data-act="close" aria-label="' + esc(T("close")) + '" title="' + esc(T("close")) + '">✕</button></div>';
    } else {
      head = '<div class="pvh-hero"><h1 class="pvh-h1">' + esc(T("home")) + '</h1><p class="pvh-lead">' + esc(T("intro")) + "</p></div>";
    }
    var search = '<div class="pvh-searchwrap"><input id="' + (this.mode === "page" ? "hc-search" : "pvh-search") + '" class="pvh-search" type="search" autocomplete="off" spellcheck="false" ' +
      'placeholder="' + esc(T("search")) + '" aria-label="' + esc(T("searchLabel")) + '" /><button type="button" class="pvh-clear" data-act="clear" aria-label="' + esc(T("clear")) + '" style="display:none">✕</button></div>';
    this.root.innerHTML = head + search + '<div class="pvh-body" id="' + (this.mode === "page" ? "pvh-page-body" : "pvh-drawer-body") + '" tabindex="-1" aria-live="polite"></div>';
    this.body = this.root.querySelector(".pvh-body");
    this.input = this.root.querySelector(".pvh-search");
    this.clearBtn = this.root.querySelector(".pvh-clear");
    var timer = null;
    this.input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { self.setQuery(self.input.value); }, 60);
    });
    this.input.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && self.input.value) { e.stopPropagation(); self.input.value = ""; self.setQuery(""); }
      if (e.key === "Enter") { var first = self.body.querySelector(".pvh-row"); if (first) first.click(); }
    });
    this.root.addEventListener("click", function (e) {
      var el = e.target.closest ? e.target.closest("[data-nav],[data-act],[data-tour]") : null;
      if (!el || !self.root.contains(el)) return;
      if (el.hasAttribute("data-tour")) {
        var step = el.getAttribute("data-step");
        startTour(el.getAttribute("data-tour"), step == null ? 0 : parseInt(step, 10));
        return;
      }
      if (el.hasAttribute("data-nav")) { self.go(el.getAttribute("data-nav")); return; }
      var act = el.getAttribute("data-act");
      if (act === "back") self.back();
      else if (act === "close") closeDrawer();
      else if (act === "clear") { self.input.value = ""; self.setQuery(""); self.input.focus(); }
    });
  };
  UI.prototype.setQuery = function (q) {
    q = String(q || "").trim();
    this.q = q;
    if (this.clearBtn) this.clearBtn.style.display = q ? "" : "none";
    if (q) { this.renderRoute("q/" + q, true); }
    else this.renderRoute(this.route, true);
  };
  UI.prototype.go = function (route, noPush) {
    if (this.input && this.input.value) { this.input.value = ""; this.q = ""; if (this.clearBtn) this.clearBtn.style.display = "none"; }
    if (this.mode === "page") { setHash(route); return; }
    if (!noPush && this.route !== route) this.stack.push(this.route);
    this.route = route;
    this.renderRoute(route);
  };
  UI.prototype.back = function () {
    if (this.input && this.input.value) { this.input.value = ""; this.setQuery(""); return; }
    if (this.mode === "page") { history.back(); return; }
    this.route = this.stack.pop() || "home";
    this.renderRoute(this.route);
  };
  UI.prototype.renderRoute = function (route, fromSearch) {
    var parts = route.split("/"), kind = parts[0], rest = parts.slice(1).join("/"), h;
    if (kind === "q") h = viewSearch(this, rest);
    else if (kind === "area") h = viewArea(this, rest);
    else if (kind === "mod") h = viewMod(this, rest);
    else if (kind === "card") h = viewCard(this, rest);
    else if (kind === "term") h = viewTerm(this, rest);
    else if (kind === "gloss") h = viewGloss(this);
    else h = viewHome(this);
    this.body.innerHTML = h;
    if (!fromSearch) {
      if (this.mode === "drawer") this.body.scrollTop = 0;
      else if (!this.firstRender) { /* sin salto al cargar */ } else window.scrollTo(0, 0);
    }
    this.firstRender = true;
    if (this.mode === "drawer") {
      var back = this.root.querySelector('[data-act="back"]');
      if (back) back.style.visibility = (this.stack.length || this.q) ? "visible" : "hidden";
    }
    if (kind === "home" && this.mode === "page") renderChecklist();
    if (this.mode === "page") document.title = (kind === "card" && cardsById[rest] ? plain(cardTxt(rest).t) + " · " : "") + T("home") + " | PlayPivot";
  };

  // ------------------------------------------------------------------ Centro de ayuda (help.html)
  var pageUI = null;
  function setHash(route) {
    var want = "#/" + route;
    if (location.hash === want) { pageUI.renderRoute(route); return; }
    location.hash = want;
  }
  function routeFromHash() {
    var h = decodeURIComponent((location.hash || "").replace(/^#\/?/, ""));
    return h || "home";
  }
  function initPage() {
    var root = document.getElementById("hc-root");
    if (!root) return;
    ensureData(function (err) {
      if (err) { root.innerHTML = '<p class="pvh-lead">Help could not load. Please reload the page.</p>'; return; }
      pageUI = new UI(root, "page");
      pageUI.build();
      var go = function () {
        var r = routeFromHash();
        if (r.indexOf("q/") === 0) { pageUI.input.value = r.slice(2); pageUI.setQuery(r.slice(2)); return; }
        pageUI.input.value = ""; pageUI.q = ""; pageUI.clearBtn.style.display = "none";
        pageUI.route = r; pageUI.renderRoute(r);
      };
      window.addEventListener("hashchange", go);
      go();
    });
  }

  // ------------------------------------------------------------------ «Primeros pasos» con datos reales
  function renderChecklist() {
    var box = document.getElementById("pvh-checklist");
    if (!box) return;
    var tries = 0;
    (function wait() {
      var ready = false, client = null, org = null;
      try { client = supabaseClient; org = currentOrgId; ready = !!(client && org); } catch (e) { ready = false; }
      if (!ready) { if (tries++ < 40) return setTimeout(wait, 250); return; }
      var has = function (table) {
        return client.from(table).select("id").eq("organization_id", org).limit(1).then(function (r) { return !!(r && !r.error && r.data && r.data.length); }, function () { return false; });
      };
      Promise.all(IDX.checklist.map(function (k) { return has(k.table); })).then(function (done) {
        var n = done.filter(Boolean).length;
        var h = '<div class="pvh-cl-head"><h2 class="pvh-h2">' + esc(T("firstSteps")) + '</h2><span class="pvh-cl-n">' + esc(n === done.length ? T("firstAll") : T("firstDone", { done: n, total: done.length })) + "</span></div>" +
          '<div class="pvh-cl-bar" aria-hidden="true"><span style="width:' + Math.round(100 * n / done.length) + '%"></span></div><ul class="pvh-cl">';
        IDX.checklist.forEach(function (k, i) {
          h += '<li class="' + (done[i] ? "done" : "") + '"><span class="pvh-tick" aria-hidden="true">' + (done[i] ? "✓" : "") + "</span><span class=\"pvh-cl-t\">" + esc(TXT.checklist[k.id] || k.id) + "</span>" +
            '<span class="pvh-cl-act"><button type="button" class="pvh-chip" data-nav="card/' + esc(k.card) + '">' + esc(T("how")) + '</button><a class="pvh-chip" href="./' + esc(k.page) + '">' + esc(T("goTo", { x: modTitle((IDX.mods.filter(function (m) { return m.page === k.page && m.id !== "start" && m.id !== "trouble"; })[0] || {}).id || "") })) + "</a></span></li>";
        });
        box.innerHTML = h + "</ul>";
        box.style.display = "";
      }).catch(function () {});
    })();
  }

  // ------------------------------------------------------------------ panel lateral
  var drawer = null, drawerUI = null, lastFocus = null;
  function ensureDrawer() {
    if (drawer) return;
    drawer = document.createElement("aside");
    drawer.id = "pvh-drawer";
    drawer.className = "pvh-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "false");
    drawer.setAttribute("aria-labelledby", "pvh-title");
    drawer.setAttribute("data-i18n-skip", "");
    drawer.hidden = true;
    document.body.appendChild(drawer);
    drawerUI = new UI(drawer, "drawer");
    drawerUI.build();
  }
  function openDrawer(route) {
    if (isHelpPage) { var s = $("#hc-search"); if (s) { s.focus(); } if (route) setHash(route); return; }
    ensureData(function (err) {
      ensureDrawer();
      if (err) { drawerUI.body.innerHTML = '<p class="pvh-lead">Help could not load. Please reload the page.</p>'; }
      lastFocus = document.activeElement;
      drawer.hidden = false;
      document.documentElement.classList.add("pvh-open");
      if (!err) {
        drawerUI.stack = [];
        drawerUI.go(route || "home", true);
      }
      requestAnimationFrame(function () { drawer.classList.add("pvh-in"); });
      setTimeout(function () { try { drawerUI.input.focus({ preventScroll: true }); } catch (e) {} }, 60);
      var btn = document.getElementById("help-btn"); if (btn) btn.setAttribute("aria-expanded", "true");
    });
  }
  function closeDrawer() {
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove("pvh-in");
    document.documentElement.classList.remove("pvh-open");
    var btn = document.getElementById("help-btn"); if (btn) btn.setAttribute("aria-expanded", "false");
    setTimeout(function () { if (drawer && !drawer.classList.contains("pvh-in")) drawer.hidden = true; }, 180);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  function toggleDrawer() { if (drawer && !drawer.hidden) closeDrawer(); else openDrawer(); }

  // ------------------------------------------------------------------ «Llévame ahí»
  var tour = null;
  function startTour(id, step) {
    ensureData(function (err) {
      var c = cardsById[id];
      if (err || !c) return;
      step = step || 0;
      var target = (c.page || "").toLowerCase();
      if (target && target !== pageFile) {
        location.href = url(c.page) + "?help=" + encodeURIComponent(id) + (step ? "&hs=" + step : "");
        return;
      }
      closeDrawer();
      runTour(id, step);
    });
  }
  function isVisible(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }
  function findTarget(sel) {
    var list;
    try { list = document.querySelectorAll(sel); } catch (e) { return null; }
    var first = list[0] || null;
    for (var i = 0; i < list.length; i++) { if (isVisible(list[i])) return list[i]; }
    return first;
  }
  // Abre lo que esconde el elemento (menús desplegables, <details>, pestañas de Ajustes, barra lateral en móvil)
  function reveal(el) {
    var opened = [];
    var n = el;
    while (n && n !== document.body) {
      if (n.classList && n.classList.contains("menu-wrap") && !n.classList.contains("open")) { n.classList.add("open"); opened.push(function (x) { return function () { x.classList.remove("open"); }; }(n)); }
      if (n.tagName === "DETAILS" && !n.open) { n.open = true; }
      if (n.getAttribute && n.hasAttribute("data-stab")) {
        var tab = document.querySelector('.stab[data-tab="' + n.getAttribute("data-stab") + '"]');
        if (tab && !tab.classList.contains("active")) tab.click();
      }
      if (n.id === "sidebar" && window.innerWidth < 768 && !n.classList.contains("open")) { n.classList.add("open"); opened.push(function (x) { return function () { x.classList.remove("open"); }; }(n)); }
      n = n.parentNode;
    }
    return opened;
  }
  function runTour(id, step) {
    endTour();
    var c = cardsById[id], x = cardTxt(id);
    var ring = document.createElement("div");
    ring.className = "pvh-ring"; ring.setAttribute("data-i18n-skip", ""); ring.hidden = true;
    var pop = document.createElement("div");
    pop.className = "pvh-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", plain(x.t)); pop.setAttribute("data-i18n-skip", "");
    document.body.appendChild(ring); document.body.appendChild(pop);
    tour = { id: id, i: 0, ring: ring, pop: pop, el: null, undo: [], raf: 0, timer: 0, token: 0 };
    pop.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-t]") : null; if (!b) return;
      var a = b.getAttribute("data-t");
      if (a === "next") { if (tour.i >= x.st.length - 1) endTour(); else showStep(tour.i + 1); }
      else if (a === "prev") showStep(Math.max(0, tour.i - 1));
      else if (a === "end") endTour();
      else if (a === "guide") { var cid = tour.id; endTour(); openDrawer("card/" + cid); }
    });
    showStep(Math.min(Math.max(step, 0), x.st.length - 1));
    (function loop() { if (!tour) return; positionRing(); tour.raf = requestAnimationFrame(loop); })();
  }
  function popHtml(x, i, found, hasMark) {
    var n = x.st.length;
    return '<div class="pvh-pop-top"><span class="pvh-pop-n">' + esc(T("stepOf", { i: i + 1, n: n })) + '</span><button type="button" class="pvh-iconbtn" data-t="end" aria-label="' + esc(T("close")) + '">✕</button></div>' +
      '<p class="pvh-pop-t">' + fmt(x.st[i]) + "</p>" +
      (hasMark && !found ? '<p class="pvh-pop-warn">' + esc(T("notHere")) + "</p>" : "") +
      '<div class="pvh-pop-bar"><button type="button" class="pvh-btn" data-t="guide">📖 ' + esc(T("guide")) + '</button>' +
      '<span class="pvh-pop-sp"></span><button type="button" class="pvh-btn" data-t="prev"' + (i === 0 ? " disabled" : "") + ">‹ " + esc(T("prev")) + "</button>" +
      '<button type="button" class="pvh-btn pvh-btn-main" data-t="next">' + esc(i >= n - 1 ? T("finish") : T("next") + " ›") + "</button></div>";
  }
  function showStep(i) {
    if (!tour) return;
    var c = cardsById[tour.id], x = cardTxt(tour.id);
    tour.i = i;
    tour.undo.forEach(function (f) { try { f(); } catch (e) {} }); tour.undo = [];
    tour.el = null; tour.ring.hidden = true;
    var sel = (c.go || [])[i] || "";
    var token = ++tour.token;
    tour.pop.removeAttribute("style");
    tour.pop.innerHTML = popHtml(x, i, true, false);
    tour.pop.className = "pvh-pop pvh-pop-dock";
    if (!sel) return;
    var tries = 0;
    (function poll() {
      if (!tour || token !== tour.token) return;
      var el = findTarget(sel);
      if (el && !isVisible(el)) {
        tour.undo = tour.undo.concat(reveal(el));
        setTimeout(function () { if (tour && token === tour.token) settle(el); }, 140);
        return;
      }
      if (el) return settle(el);
      if (tries++ < 14) return (tour.timer = setTimeout(poll, 160));
      tour.pop.innerHTML = popHtml(x, i, false, true);
    })();
    function settle(el) {
      if (!tour || token !== tour.token) return;
      if (!isVisible(el)) { tour.pop.innerHTML = popHtml(x, i, false, true); return; }
      tour.el = el;
      try { el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" }); } catch (e) { el.scrollIntoView(); }
      tour.ring.hidden = false;
      tour.pop.className = "pvh-pop";
      tour.pop.innerHTML = popHtml(x, i, true, true);
    }
  }
  function positionRing() {
    if (!tour || !tour.el) return;
    var el = tour.el;
    if (!document.body.contains(el) || !isVisible(el)) { tour.ring.hidden = true; return; }
    var r = el.getBoundingClientRect(), pad = 6;
    var s = tour.ring.style;
    s.left = (r.left - pad) + "px"; s.top = (r.top - pad) + "px"; s.width = (r.width + pad * 2) + "px"; s.height = (r.height + pad * 2) + "px";
    tour.ring.hidden = false;
    var pop = tour.pop, pw = pop.offsetWidth, ph = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    if (vw < 600) {
      pop.style.left = "8px"; pop.style.right = "8px"; pop.style.width = "auto";
      var below = r.bottom + pad + 10 + ph < vh;
      pop.style.top = below ? Math.min(vh - ph - 8, r.bottom + pad + 10) + "px" : "auto";
      pop.style.bottom = below ? "auto" : "8px";
      if (!below && r.top - pad - 10 - ph > 0) { pop.style.top = (r.top - pad - 10 - ph) + "px"; pop.style.bottom = "auto"; }
      else if (!below && r.top < vh / 2) { pop.style.top = "auto"; pop.style.bottom = "8px"; }
      return;
    }
    pop.style.width = ""; pop.style.right = "auto"; pop.style.bottom = "auto";
    var top = r.bottom + pad + 12;
    if (top + ph > vh - 8) top = r.top - pad - 12 - ph;
    if (top < 8) top = Math.max(8, Math.min(vh - ph - 8, r.top + r.height / 2 - ph / 2));
    var left = Math.min(Math.max(8, r.left + r.width / 2 - pw / 2), vw - pw - 8);
    pop.style.top = top + "px"; pop.style.left = left + "px";
  }
  function endTour() {
    if (!tour) return;
    cancelAnimationFrame(tour.raf); clearTimeout(tour.timer);
    tour.undo.forEach(function (f) { try { f(); } catch (e) {} });
    if (tour.ring.parentNode) tour.ring.parentNode.removeChild(tour.ring);
    if (tour.pop.parentNode) tour.pop.parentNode.removeChild(tour.pop);
    tour = null;
  }

  // ------------------------------------------------------------------ ⓘ del glosario
  var tipPop = null;
  function attachTips() {
    if (isHelpPage) return;
    loadIndex(function (err) {
      if (err) return;
      var list = [];
      IDX.terms.forEach(function (t) { (t.tip || []).forEach(function (p) { if (p[0].toLowerCase() === pageFile) list.push({ id: t.id, sel: p[1] }); }); });
      if (!list.length) return;
      var run = function () {
        list.forEach(function (it) {
          var el = document.querySelector(it.sel);
          if (!el || el.getAttribute("data-pvh-tip")) return;
          el.setAttribute("data-pvh-tip", "1");
          var b = document.createElement("button");
          b.type = "button"; b.className = "pvh-tip"; b.textContent = "ⓘ"; b.setAttribute("data-i18n-skip", ""); b.setAttribute("data-term", it.id);
          b.setAttribute("aria-label", "?");
          // Dentro de la etiqueta del campo (si la hay) para no añadir un elemento más a la rejilla/columna del formulario.
          var lab = (el.id && document.querySelector('label[for="' + el.id + '"]')) || null;
          if (!lab) { var fld = el.closest(".field"); lab = fld && fld.querySelector(":scope > label"); }
          if (lab) lab.appendChild(b); else el.insertAdjacentElement("afterend", b);
        });
      };
      run(); setTimeout(run, 1500); setTimeout(run, 4500);
    });
  }
  function showTip(btn) {
    var id = btn.getAttribute("data-term");
    ensureData(function (err) {
      if (err || !TXT.terms[id]) return;
      hideTip();
      var x = TXT.terms[id], t = termsById[id];
      tipOpenedAt = Date.now();
      tipPop = document.createElement("div");
      tipPop.className = "pvh-tippop"; tipPop.setAttribute("data-for", id); tipPop.setAttribute("role", "tooltip"); tipPop.setAttribute("data-i18n-skip", "");
      var guide = (t.rel || []).filter(function (r) { return cardsById[r]; })[0];
      tipPop.innerHTML = '<strong>' + esc(plain(x.t)) + "</strong><p>" + fmt(x.d) + "</p>" +
        (guide ? '<button type="button" class="pvh-link" data-g="' + esc(guide) + '">' + esc(T("seeGuide")) + " ›</button>" : "");
      document.body.appendChild(tipPop);
      var r = btn.getBoundingClientRect(), pw = tipPop.offsetWidth, ph = tipPop.offsetHeight;
      var top = r.bottom + 8; if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 8);
      tipPop.style.top = top + "px"; tipPop.style.left = Math.min(Math.max(8, r.left - 20), window.innerWidth - pw - 8) + "px";
      tipPop.addEventListener("click", function (e) { var g = e.target.closest && e.target.closest("[data-g]"); if (g) { var cid = g.getAttribute("data-g"); hideTip(); openDrawer("card/" + cid); } });
    });
  }
  function hideTip() { if (tipPop && tipPop.parentNode) tipPop.parentNode.removeChild(tipPop); tipPop = null; }

  // ------------------------------------------------------------------ eventos globales
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var tip = t.closest(".pvh-tip");
    if (tip) { e.preventDefault(); e.stopPropagation(); if (tipPop && tipPop.getAttribute("data-for") === tip.getAttribute("data-term")) hideTip(); else { showTip(tip); } return; }
    if (tipPop && !t.closest(".pvh-tippop")) hideTip();
    var hb = t.closest("#help-btn");
    if (hb && !isHelpPage) { e.preventDefault(); toggleDrawer(); }
  }, true); // fase de captura: ninguna página puede tragarse el clic con stopPropagation
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (tipPop) { hideTip(); return; }
      if (tour) { endTour(); return; }
      if (drawer && !drawer.hidden) closeDrawer();
      return;
    }
    if (tour && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      var tg = e.target && e.target.tagName;
      if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
      var n = cardTxt(tour.id).st.length;
      if (e.key === "ArrowRight") { if (tour.i < n - 1) showStep(tour.i + 1); } else showStep(Math.max(0, tour.i - 1));
      return;
    }
    if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var el = e.target, tag = el && el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el && el.isContentEditable)) return;
      e.preventDefault(); toggleDrawer();
    }
  });
  var tipOpenedAt = 0;
  window.addEventListener("scroll", function (e) {
    // Solo si se desplaza la página (no un cuadro interior) y no justo al abrir el ⓘ.
    if (Date.now() - tipOpenedAt < 500) return;
    var t = e.target;
    if (t && t !== document && t !== document.documentElement && t !== document.body && t !== document.scrollingElement) return;
    hideTip();
  }, true);

  // ------------------------------------------------------------------ arranque
  function boot() {
    if (isHelpPage) { initPage(); }
    else {
      var btn = document.getElementById("help-btn");
      if (btn) { btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "pvh-drawer"); }
      var m = /[?&]help=([\w-]+)/.exec(location.search);
      if (m) {
        var hs = /[?&]hs=(\d+)/.exec(location.search);
        try {
          var clean = location.search.replace(/[?&](help|hs)=[^&]*/g, "").replace(/^&/, "?");
          history.replaceState(null, "", location.pathname + (clean === "?" ? "" : clean) + location.hash);
        } catch (e) {}
        setTimeout(function () { ensureData(function (err) { if (!err && cardsById[m[1]]) runTour(m[1], hs ? parseInt(hs[1], 10) : 0); }); }, 700);
      }
      var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 800); };
      idle(attachTips);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.PivotHelp = {
    open: openDrawer, close: closeDrawer, tour: startTour, search: function (q) { return search(q); },
    _debug: function () { return { lang: lang, page: pageFile, cards: IDX && IDX.cards.length }; }
  };
})();
