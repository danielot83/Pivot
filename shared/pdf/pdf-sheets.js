/*
 * shared/pdf/pdf-sheets.js
 *
 * Design of the exercise and session sheets (A4 landscape, two pages to print on both sides). Used by
 * the Exercise creator, the Library and Training.
 *
 * Contents of this file (search for the title):
 *   1. Sizes, colours and text helpers
 *   2. Page pieces
 *   3. Court pictures
 *   4. Exercise sheet
 *   5. Session sheet: table and form
 *   6. Session sheet: pages
 *   7. Cover and index
 */
/* PlayPivot — fichas PDF en A4 apaisado (297×210 mm), pensadas para UNA hoja impresa a doble cara.
 *
 * Cada ficha son DOS páginas apaisadas (recto + verso) con el mismo diseño y la misma marca:
 *   - Ficha de ejercicio:  recto = número, nombre, edades, categorías, dificultad, material, objetivos, descripción, variantes.
 *                          verso = diagramas grandes (solo los que existen) + espacio para observaciones técnicas.
 *   - Ficha de sesión:     recto = equipo, categoría, fecha, nº, entrenadores, duración, jugadores, programa cronológico,
 *                          categorías trabajadas y material.   verso = objetivos pedagógicos, asistencia, comentarios, ideas.
 * Todo se adapta al contenido: los textos largos se parten en varias líneas, las cajas miden lo que ocupa su texto, los diagramas
 * crecen o se reparten según cuántos haya, y si algo no cabe en dos páginas legibles se añaden páginas de continuación (siempre en
 * parejas, para no descuadrar la doble cara).
 *
 * Uso (después de cargar jsPDF y pdf-common):
 *     const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
 *     PivotSheets.exercise(doc, ejercicio, { reuseFirstPage: true, club, logo, t: _t });
 *     PivotSheets.session(doc, sesion, { club, logo, t: _t, formatDate });
 *     PivotPdf.finish(doc, PivotSheets.footer);
 */
(function () {
  "use strict";

  // ============================================================================
  // 1. SIZES, COLOURS AND TEXT HELPERS
  // Page measures and functions that make a text fit.
  // ============================================================================
  var PW = 841.89, PH = 595.28, MX = 30, CW = PW - 2 * MX;
  var CT = 62, CB = PH - 34;   // zona de contenido (debajo de la franja de marca, encima del pie)
  var DARK = [30, 30, 30], GREY = [118, 118, 124], LINE = [208, 208, 212], ACCENT = [236, 103, 24], PALE = [253, 236, 224], BAND = [245, 245, 246];
  var FOOT = { pageW: PW, pageH: PH, marginX: MX, y: PH - 16 };

  // ---------- utilidades ----------
  function tr(o, s, v) {
    var f = (o && o.t) || window._t;
    if (f) { try { return f(s, v); } catch (e) {} }
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] !== undefined ? v[k] : m; });
  }
  function font(doc, size, style, color) { doc.setFont("helvetica", style || "normal"); doc.setFontSize(size); doc.setTextColor.apply(doc, color || DARK); }
  function list(x) {
    if (Array.isArray(x)) return x.map(function (s) { return String(s === null || s === undefined ? "" : s).trim(); }).filter(Boolean);
    if (typeof x === "string") return x.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    return [];
  }
  function fitText(doc, text, w) {
    var s = String(text === null || text === undefined ? "" : text);
    if (doc.getTextWidth(s) <= w + 0.5) return s;
    while (s.length > 1 && doc.getTextWidth(s + "…") > w) s = s.slice(0, -1);
    return s + "…";
  }
  // Texto con párrafos: [{s: línea, p: nº de párrafo, blank}] — para poder continuar en otra página sin perder los saltos.
  function wrapRich(doc, text, w, size, style) {
    font(doc, size, style);
    var out = [];
    String(text || "").replace(/\r/g, "").split("\n").forEach(function (p, pi) {
      if (!p.trim()) { if (out.length) out.push({ s: "", p: pi, blank: true }); return; }
      doc.splitTextToSize(p, Math.max(30, w)).forEach(function (l) { out.push({ s: l, p: pi }); });
    });
    while (out.length && out[out.length - 1].blank) out.pop();
    return out;
  }
  function linesH(lines, lh, from, to) {
    var h = 0; for (var i = from || 0; i < (to === undefined ? lines.length : to); i++) h += lines[i].blank ? lh * 0.5 : lh; return h;
  }
  function howMany(lines, lh, room) { // cuántas líneas (desde el principio) caben en "room"
    var h = 0, n = 0;
    while (n < lines.length) { var d = lines[n].blank ? lh * 0.5 : lh; if (h + d > room + 0.01) break; h += d; n++; }
    return n;
  }
  function restText(lines, from) {
    var groups = [], last = -1;
    for (var i = from; i < lines.length; i++) {
      if (lines[i].blank) continue;
      if (lines[i].p !== last) { groups.push([]); last = lines[i].p; }
      groups[groups.length - 1].push(lines[i].s);
    }
    return groups.map(function (g) { return g.join(" "); }).join("\n");
  }
  function drawLines(doc, lines, x, y, lh, size, style, color, from, to) {
    font(doc, size, style, color);
    var cy = y;
    for (var i = from || 0; i < (to === undefined ? lines.length : to); i++) {
      if (lines[i].blank) { cy += lh * 0.5; continue; }
      doc.text(lines[i].s, x, cy + size * 0.8);
      cy += lh;
    }
    return cy;
  }
  function star(doc, cx, cy, R, filled, color) {
    var r = R * 0.42, pts = [];
    for (var q = 0; q < 10; q++) { var a = -Math.PI / 2 + q * Math.PI / 5, rad = q % 2 === 0 ? R : r; pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
    var segs = pts.slice(1).map(function (pt, k) { return [pt[0] - pts[k][0], pt[1] - pts[k][1]]; });
    doc.setLineWidth(Math.max(0.7, R * 0.09));
    if (filled) { doc.setFillColor.apply(doc, color); doc.setDrawColor.apply(doc, color); doc.lines(segs, pts[0][0], pts[0][1], [1, 1], "FD", true); }
    else { doc.setDrawColor(190, 190, 194); doc.lines(segs, pts[0][0], pts[0][1], [1, 1], "S", true); }
  }

  // ============================================================================
  // 2. PAGE PIECES
  // Logo, title strip, cards, badges and ruled lines.
  // ============================================================================
  function logoLeft(doc, url, x, y, boxW, boxH) { // dibuja el logo pegado a la izquierda y devuelve el ancho que ocupa
    var w = boxH;
    try { var p = doc.getImageProperties(url); if (p && p.width && p.height) { w = Math.min(boxW, boxH * p.width / p.height); } } catch (e) {}
    try { if (window.pivotDrawLogo) window.pivotDrawLogo(doc, url, x, y, w, boxH, "left"); else doc.addImage(url, "PNG", x, y, w, boxH); } catch (e) { return 0; }
    return w;
  }
  function wordmark(doc, xRight, y, size) {
    font(doc, size, "bold");
    var parts = [["PlayPi", DARK], ["v", ACCENT], ["ot", DARK], [".", ACCENT]], total = 0;
    parts.forEach(function (p) { total += doc.getTextWidth(p[0]); });
    var x = xRight - total;
    parts.forEach(function (p) { doc.setTextColor.apply(doc, p[1]); doc.text(p[0], x, y); x += doc.getTextWidth(p[0]); });
    doc.setTextColor.apply(doc, DARK);
  }
  // Franja de marca, igual en recto y verso (logo + club a la izquierda, PlayPivot a la derecha, raya naranja).
  function strip(doc, o) {
    var x = MX;
    if (o.logo) { var lw = logoLeft(doc, o.logo, MX, 10, 74, 34); if (lw) x = MX + lw + 10; }
    var maxW = PW - MX - 130 - x;
    if (o.club) {
      font(doc, 11.5, "bold"); doc.text(fitText(doc, o.club, maxW), x, o.subtitle ? 25 : 31);
      if (o.subtitle) { font(doc, 9, "normal", GREY); doc.text(fitText(doc, o.subtitle, maxW), x, 38); }
    } else if (o.subtitle) { font(doc, 9.5, "normal", GREY); doc.text(fitText(doc, o.subtitle, maxW), x, 31); }
    wordmark(doc, PW - MX, 30, 12);
    doc.setDrawColor.apply(doc, ACCENT); doc.setLineWidth(1.5); doc.line(MX, 49, PW - MX, 49);
    doc.setTextColor.apply(doc, DARK);
  }
  function newPage(doc, st) {
    if (st.first) { st.first = false; } else doc.addPage("a4", "landscape");
    st.pages = (st.pages || 0) + 1;
  }
  // Caja con título; devuelve la y donde empieza el contenido.
  var HEAD = 28;
  function card(doc, o, x, y, w, h, title) {
    doc.setFillColor(255, 255, 255); doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(1);
    doc.roundedRect(x, y, w, h, 5, 5, "S");
    doc.setFillColor.apply(doc, ACCENT); doc.rect(x + 10, y + 10, 3, 11, "F");
    font(doc, 8.6, "bold", ACCENT);
    doc.text(fitText(doc, String(tr(o, title)).toUpperCase(), w - 30), x + 18, y + 19);
    doc.setTextColor.apply(doc, DARK);
    return y + HEAD;
  }
  function badge(doc, x, y, w, h, small, big) {
    doc.setFillColor.apply(doc, ACCENT); doc.roundedRect(x, y, w, h, 8, 8, "F");
    if (small) { font(doc, 7.5, "bold", [255, 255, 255]); doc.text(String(small).toUpperCase(), x + w / 2, y + 14, { align: "center" }); }
    var small_ = h < 40, fs = small_ ? 13 : 24; font(doc, fs, "bold", [255, 255, 255]);
    while (fs > 9 && doc.getTextWidth(String(big)) > w - 8) { fs -= 1; doc.setFontSize(fs); }
    doc.text(String(big), x + w / 2, small_ ? y + h / 2 + fs * 0.35 : y + h - 12, { align: "center" });
    doc.setTextColor.apply(doc, DARK);
  }
  function chips(doc, items, x, y, w, fs, draw) {
    font(doc, fs, "normal");
    var h = fs + 8, gap = 5, cx = x, cy = y, rows = 1;
    items.forEach(function (s) {
      var tw = Math.min(w, doc.getTextWidth(s) + 14);
      if (cx > x && cx + tw > x + w) { cx = x; cy += h + gap; rows++; }
      if (draw) {
        doc.setFillColor.apply(doc, PALE); doc.roundedRect(cx, cy, tw, h, h / 2, h / 2, "F");
        doc.setTextColor.apply(doc, DARK); doc.text(fitText(doc, s, tw - 14), cx + 7, cy + h / 2 + fs * 0.34);
      }
      cx += tw + gap;
    });
    return rows * h + (rows - 1) * gap;
  }
  function sec(o, key) { return !(o.sections && o.sections[key] === false); }
  function dash(doc, x, y) { font(doc, 10, "normal", GREY); doc.text("—", x, y + 8); doc.setTextColor.apply(doc, DARK); }
  function ruledRows(doc, x, y, w, n, pitch) {
    doc.setDrawColor(190, 190, 194); doc.setLineWidth(0.6);
    for (var i = 0; i < n; i++) { var ly = y + (i + 1) * pitch; doc.line(x, ly, x + w, ly); }
  }

  // ---------- páginas de continuación (siempre por parejas) ----------
  // blocks: [{ title, text }] o [{ title, bullets:[...] }]. Rellena dos columnas por página; si el número de páginas añadidas
  // es impar, añade una página de notas para que la ficha siga ocupando hojas completas.
  function flowPages(doc, o, st, head, blocks) {
    blocks = blocks.filter(function (b) { return (b.text && String(b.text).trim()) || (b.bullets && b.bullets.length); });
    if (!blocks.length) return;
    var colW = (CW - 18) / 2, fs = 10.5, lh = fs * 1.36, added = 0, col = 0, y = 0;
    function page() {
      newPage(doc, st); added++; strip(doc, o);
      font(doc, 13, "bold"); doc.text(fitText(doc, head + " — " + tr(o, "continued"), CW), MX, 76);
      col = 0; y = 92;
    }
    page();
    blocks.forEach(function (b) {
      function room(h) { // ¿cabe h más en la columna actual? si no, pasa a la siguiente columna / página
        if (y + h > CB) { col++; y = 92; if (col > 1) page(); }
      }
      room(34);
      font(doc, 8.6, "bold", ACCENT); doc.text(String(tr(o, b.title)).toUpperCase(), MX + col * (colW + 18), y + 8);
      y += 20;
      var lines;
      if (b.bullets) {
        lines = []; b.bullets.forEach(function (it, ii) { wrapRich(doc, it, colW - 16, fs).forEach(function (l, li) { lines.push({ s: l.s, first: li === 0, p: ii }); }); });
      } else lines = wrapRich(doc, b.text, colW, fs);
      for (var i = 0; i < lines.length; i++) {
        var d = lines[i].blank ? lh * 0.5 : lh;
        room(d);
        var x = MX + col * (colW + 18);
        if (!lines[i].blank) {
          if (b.bullets) { if (lines[i].first) { doc.setFillColor.apply(doc, ACCENT); doc.rect(x, y + 3, 4, 4, "F"); } font(doc, fs, "normal"); doc.text(lines[i].s, x + 12, y + fs * 0.8); }
          else { font(doc, fs, "normal"); doc.text(lines[i].s, x, y + fs * 0.8); }
        }
        y += d;
      }
      y += 12;
    });
  }
  // Si la ficha acabó con un número impar de páginas, se añade una de notas: así sigue ocupando hojas completas a doble cara.
  function padEven(doc, o, st, stripO, head) {
    if (st.pages % 2 === 0) return;
    newPage(doc, st); strip(doc, stripO);
    font(doc, 13, "bold"); doc.text(fitText(doc, head + " — " + tr(o, "Notes"), CW), MX, 76);
    var y0 = card(doc, o, MX, 90, CW, CB - 90, "Notes");
    ruledRows(doc, MX + 14, y0 - 4, CW - 28, Math.floor((CB - y0 - 14) / 24), 24);
  }

  // ============================================================================
  // 3. COURT PICTURES
  // Draws the diagrams and arranges them on the page.
  // ============================================================================

  // =====================================================================================================
  // FICHA DE EJERCICIO
  // =====================================================================================================
  function renderCourt(e, cid, type, ratio) {
    var size = CANVAS_SIZES[type] || CANVAS_SIZES.half, W = size[0], H = size[1];
    var cv = document.createElement("canvas"); cv.width = Math.round(W * ratio); cv.height = Math.round(H * ratio);
    var ctx = cv.getContext("2d"); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    var toPx = function (x, y) { return [x * W, y * H]; };
    drawCourtBackground(ctx, cv, type, W, H);
    ((e && e.diagram && e.diagram[cid]) || []).forEach(function (el) { drawDiagramElement(ctx, toPx, cv, el, 1); });
    return { url: cv.toDataURL("image/png"), ar: W / H };
  }
  // Reparte N diagramas (con sus proporciones) dentro de una región: prueba todas las formas de partirlos en filas y se queda con la
  // que da diagramas más grandes y de tamaño parecido.
  function layoutIn(R, ars, gap) {
    var n = ars.length, best = null;
    for (var m = 0; m < (1 << (n - 1)); m++) {
      var rows = [[0]];
      for (var i = 1; i < n; i++) { if (m & (1 << (i - 1))) rows.push([i]); else rows[rows.length - 1].push(i); }
      var sa = rows.map(function (r) { var s = 0; r.forEach(function (i2) { s += ars[i2]; }); return s; });
      var wl = rows.map(function (r, ri) { return (R.w - gap * (r.length - 1)) / sa[ri]; });
      var gaps = gap * (rows.length - 1), sum = 0; wl.forEach(function (v) { sum += v; });
      var hs;
      if (sum + gaps <= R.h) hs = wl.slice();
      else {
        var lo = 0, hi = R.h;
        for (var k = 0; k < 30; k++) { var mid = (lo + hi) / 2, t = 0; wl.forEach(function (v) { t += Math.min(v, mid); }); if (t + gaps <= R.h) lo = mid; else hi = mid; }
        hs = wl.map(function (v) { return Math.min(v, lo); });
      }
      var area = 0, mn = 1e9, mx = 0;
      rows.forEach(function (r, ri) { area += hs[ri] * hs[ri] * sa[ri]; mn = Math.min(mn, hs[ri]); mx = Math.max(mx, hs[ri]); });
      var score = area * Math.pow(mn / mx, 0.6);
      if (!best || score > best.score) best = { rows: rows, hs: hs, sa: sa, score: score };
    }
    var rects = [], y = R.y, maxW = 0;
    best.rows.forEach(function (r, ri) {
      var h = best.hs[ri], w = best.sa[ri] * h + gap * (r.length - 1); maxW = Math.max(maxW, w);
      var x = R.x + (R.w - w) / 2;
      r.forEach(function (idx) { var iw = ars[idx] * h; rects[idx] = { x: x, y: y, w: iw, h: h }; x += iw + gap; });
      y += h + gap;
    });
    return { rects: rects, bottom: y - gap, width: maxW, score: best.score };
  }

  // ============================================================================
  // 4. EXERCISE SHEET
  // Front: data and text. Back: large diagrams and notes.
  // ============================================================================

  function exercise(doc, e, o) {
    o = o || {}; e = e || {};
    var st = { first: !!o.reuseFirstPage, pages: 0 };
    var ageL = sec(o, "age") ? list(e.age).map(function (s) { return tr(o, s); }) : null;
    var catL = sec(o, "categories") ? list(e.categories).map(function (s) { return tr(o, s); }) : null;
    var matL = sec(o, "material") ? list(e.material).map(function (s) { return tr(o, s); }) : null;
    var objL = sec(o, "objectives") ? list(e.objectives) : null;
    var showDiff = sec(o, "difficulty");
    var name = String(e.name || "").trim(), num = String(e.number === undefined || e.number === null ? "" : e.number);
    var stripO = { logo: o.logo, club: o.club, subtitle: o.subtitle };
    var headTitle = (num ? tr(o, "Exercise") + " " + num + " · " : "") + name;
    var W = CW, gapC = 12;

    // ----- RECTO -----
    newPage(doc, st); strip(doc, stripO);
    badge(doc, MX, 62, 62, 54, tr(o, "Exercise"), num || "–");
    var nx = MX + 76, nw = W - 76, nfs = 24, nlines;
    [24, 22, 20, 18, 16].some(function (fs) { nfs = fs; font(doc, fs, "bold"); nlines = doc.splitTextToSize(name || "—", nw); return nlines.length <= 2; });
    if (nlines.length > 2) { var l2 = nlines[1]; while (l2.length > 1 && doc.getTextWidth(l2 + "…") > nw) l2 = l2.slice(0, -1); nlines = [nlines[0], l2 + "…"]; }
    var nlh = nfs * 1.12, ny = 62 + (54 - nlines.length * nlh) / 2;
    font(doc, nfs, "bold"); nlines.forEach(function (l, i) { doc.text(l, nx, ny + i * nlh + nfs * 0.82); });

    // Fila A: edades y categorías · dificultad · material (cada caja mide lo que ocupa su contenido)
    var topA = 128, boxes = [];
    var hasAC = (ageL && ageL.length) || (catL && catL.length) || ageL !== null || catL !== null;
    if (ageL !== null || catL !== null) boxes.push({ key: "ac", wt: 0.42, title: "Categories and ages" });
    if (showDiff) boxes.push({ key: "df", wt: 0.15, title: "Difficulty" });
    if (matL !== null) boxes.push({ key: "mt", wt: 0.43, title: "Material" });
    var rowAH = 0;
    if (boxes.length) {
      var totalWt = 0; boxes.forEach(function (b) { totalWt += b.wt; });
      var avW = W - gapC * (boxes.length - 1), bx = MX;
      boxes.forEach(function (b) { b.w = avW * b.wt / totalWt; b.x = bx; bx += b.w + gapC; });
      boxes.forEach(function (b) {
        var iw = b.w - 24, h = 0;
        if (b.key === "ac") {
          [[ageL, "Age"], [catL, "Category"]].forEach(function (g, gi) {
            if (g[0] === null) return;
            if (gi === 1 && ageL !== null) h += 8;
            h += 11;
            h += g[0].length ? chips(doc, g[0], 0, 0, iw, 9, false) : 12;
          });
        } else if (b.key === "df") h = 30;
        else h = matL.length ? chips(doc, matL, 0, 0, iw, 9, false) : 12;
        b.h = h; rowAH = Math.max(rowAH, h);
      });
      rowAH = Math.max(rowAH + HEAD + 12, 62);
      boxes.forEach(function (b) {
        var y0 = card(doc, o, b.x, topA, b.w, rowAH, b.title) + 2, ix = b.x + 12, iw = b.w - 24;
        if (b.key === "ac") {
          var yy = y0, first = true;
          [[ageL, "Age"], [catL, "Category"]].forEach(function (g) {
            if (g[0] === null) return;
            if (!first) yy += 8; first = false;
            font(doc, 7.5, "bold", GREY); doc.text(String(tr(o, g[1])).toUpperCase(), ix, yy + 6); yy += 11;
            if (g[0].length) yy += chips(doc, g[0], ix, yy, iw, 9, true); else { dash(doc, ix, yy); yy += 12; }
          });
        } else if (b.key === "df") {
          var d = Math.max(0, Math.min(3, parseInt(e.difficulty, 10) || 1));
          for (var k = 0; k < 3; k++) star(doc, b.x + b.w / 2 + (k - 1) * 28, y0 + 14, 11, k < d, ACCENT);
        } else {
          if (matL.length) chips(doc, matL, ix, y0, iw, 9, true); else dash(doc, ix, y0);
        }
      });
      rowAH += gapC;
    }

    // Fila B: objetivos | descripción + variantes
    var topB = topA + rowAH, HB = CB - topB;
    var varsRaw = String(e.variants || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    var varsText = varsRaw.length > 1 ? varsRaw.map(function (l, i) { return (i + 1) + ". " + l.replace(/^(\d+[.)]|[-•*])\s+/, ""); }).join("\n") : varsRaw.join("");
    var descText = String(e.description || "").trim();
    var hasObj = objL !== null;
    var wL = hasObj ? W * 0.37 : 0, wR = hasObj ? W - wL - gapC : W, xR = hasObj ? MX + wL + gapC : MX;
    var SIZES = [13, 12, 11.5, 11, 10.5, 10, 9.5, 9];
    var over = { objs: [], desc: "", vars: "" }, hasVars = !!varsText;
    // Dos disposiciones: A = objetivos a la izquierda, descripción + variantes a la derecha; B = objetivos + variantes a la izquierda,
    // descripción sola a la derecha (mejor cuando la descripción es larga y los objetivos cortos). Se elige la que deja la letra mayor.
    function build(S, layout) {
      var lh = S * 1.36, lhV = (S - 0.5) * 1.36, p = { S: S, lh: lh, lhV: lhV, layout: layout };
      var wV = layout === "B" ? wL - 24 : wR - 24;
      if (hasObj) {
        p.objs = objL.map(function (t) { return wrapRich(doc, t, wL - 24 - 16, S); });
        p.objH = HEAD + 6 + p.objs.reduce(function (a2, ls) { return a2 + linesH(ls, lh) + 7; }, 0) + 6;
      }
      p.desc = wrapRich(doc, descText, wR - 24, S);
      p.vars = wrapRich(doc, varsText, wV, S - 0.5);
      p.descH = HEAD + 4 + Math.max(2, linesH(p.desc, lh)) + 12;
      p.varsH = p.vars.length ? HEAD + 4 + linesH(p.vars, lhV) + 12 : 0;
      if (layout === "B") { p.leftNeed = p.objH + (p.varsH ? gapC + p.varsH : 0); p.rightNeed = p.descH; }
      else { p.leftNeed = hasObj ? p.objH : 0; p.rightNeed = p.descH + (p.varsH ? gapC + p.varsH : 0); }
      return p;
    }
    var layouts = hasObj && hasVars ? ["A", "B"] : ["A"], plan = null;
    for (var si = 0; si < SIZES.length && !plan; si++) {
      for (var li = 0; li < layouts.length && !plan; li++) { var cand = build(SIZES[si], layouts[li]); if (cand.leftNeed <= HB && cand.rightNeed <= HB) plan = cand; }
    }
    if (!plan) { // ni a la letra mínima cabe: se recorta con control y el resto va a páginas de continuación
      var cands = layouts.map(function (l) { return build(9, l); });
      plan = cands.reduce(function (best, c) { var sc = Math.max(0, c.leftNeed - HB) + Math.max(0, c.rightNeed - HB), sb = Math.max(0, best.leftNeed - HB) + Math.max(0, best.rightNeed - HB); return sc < sb ? c : best; }, cands[0]);
      plan.overflow = true;
      var budget = function (need, total, minShare) { return need ? Math.min(need, Math.max(total * minShare, 70)) : 0; };
      if (plan.layout === "A") {
        var vbMin = budget(plan.varsH, HB, 0.3), db = Math.min(plan.descH, HB - (vbMin ? gapC + vbMin : 0)), vb = plan.varsH ? HB - db - gapC : 0; // la descripción toma lo que necesita y las variantes el resto
        if (hasObj) { var used = HEAD + 6, keep = []; plan.objs.forEach(function (ls, i) { var h = linesH(ls, plan.lh) + 7; if (used + h + 6 <= HB) { used += h; keep.push(i); } else over.objs.push(objL[i]); }); plan.objKeep = keep; plan.objH = used + 6; }
        plan.descShown = howMany(plan.desc, plan.lh, db - HEAD - 16); plan.varsShown = vb ? howMany(plan.vars, plan.lhV, vb - HEAD - 16) : 0;
        plan.descH = Math.min(db, HEAD + 4 + Math.max(2, linesH(plan.desc, plan.lh, 0, plan.descShown)) + 12);
        plan.varsH = vb ? Math.min(vb, HEAD + 4 + linesH(plan.vars, plan.lhV, 0, plan.varsShown) + 12) : 0;
      } else {
        var vb2 = budget(plan.varsH, HB, 0.3), ob = HB - (vb2 ? gapC + vb2 : 0), used2 = HEAD + 6, keep2 = [];
        plan.objs.forEach(function (ls, i) { var h = linesH(ls, plan.lh) + 7; if (used2 + h + 6 <= ob) { used2 += h; keep2.push(i); } else over.objs.push(objL[i]); });
        plan.objKeep = keep2; plan.objH = used2 + 6;
        var vb3 = vb2 ? Math.min(vb2 + (ob - plan.objH), plan.varsH) : 0;
        plan.varsShown = vb3 ? howMany(plan.vars, plan.lhV, vb3 - HEAD - 16) : 0;
        plan.varsH = vb3 ? Math.min(vb3, HEAD + 4 + linesH(plan.vars, plan.lhV, 0, plan.varsShown) + 12) : 0;
        plan.descShown = howMany(plan.desc, plan.lh, HB - HEAD - 16);
        plan.descH = Math.min(HB, HEAD + 4 + Math.max(2, linesH(plan.desc, plan.lh, 0, plan.descShown)) + 12);
      }
      over.desc = restText(plan.desc, plan.descShown); over.vars = restText(plan.vars, plan.varsShown);
    }
    var dShown = plan.descShown === undefined ? plan.desc.length : plan.descShown, vShown = plan.varsShown === undefined ? plan.vars.length : plan.varsShown;
    var objBottom = topB;
    if (hasObj) {
      card(doc, o, MX, topB, wL, plan.objH, "Main objectives");
      var oy = topB + HEAD + 6;
      (plan.objs || []).forEach(function (ls, i) {
        if (plan.objKeep && plan.objKeep.indexOf(i) < 0) return;
        font(doc, plan.S - 1, "bold", [255, 255, 255]);
        doc.setFillColor.apply(doc, ACCENT); doc.circle(MX + 20, oy + plan.S * 0.52, 7.2, "F");
        doc.text(String(i + 1), MX + 20, oy + plan.S * 0.52 + (plan.S - 1) * 0.35, { align: "center" });
        oy = drawLines(doc, ls, MX + 36, oy, plan.lh, plan.S, "normal", DARK) + 7;
      });
      if (!objL.length) { dash(doc, MX + 14, topB + HEAD); }
      objBottom = topB + plan.objH + gapC;
    }
    card(doc, o, xR, topB, wR, plan.descH, "Description");
    if (plan.desc.length) drawLines(doc, plan.desc, xR + 12, topB + HEAD + 4, plan.lh, plan.S, "normal", DARK, 0, dShown); else dash(doc, xR + 12, topB + HEAD + 2);
    if (plan.varsH) {
      var vx = plan.layout === "B" ? MX : xR, vw = plan.layout === "B" ? wL : wR, vy = plan.layout === "B" ? objBottom : topB + plan.descH + gapC;
      card(doc, o, vx, vy, vw, plan.varsH, "Variants");
      drawLines(doc, plan.vars, vx + 12, vy + HEAD + 4, plan.lhV, plan.S - 0.5, "normal", DARK, 0, vShown);
    }
    var overflow = !!(over.objs.length || over.desc || over.vars);
    if (overflow) { font(doc, 8.5, "normal", GREY); doc.text(tr(o, "Continues on the next sheet"), MX, CB + 17); }

    // ----- VERSO -----
    newPage(doc, st); strip(doc, stripO);
    badge(doc, MX, 60, 40, 24, "", num || "–");
    font(doc, 14, "bold"); doc.text(fitText(doc, name || tr(o, "Exercise"), W - 56), MX + 52, 77);
    var ids = (typeof COURT_IDS !== "undefined" ? COURT_IDS : ["court_1", "court_2", "court_3", "court_4", "court_5"]).filter(function (cid) { return e.diagram && e.diagram[cid] && e.diagram[cid].length; });
    var items = [];
    var ratio = ids.length <= 2 ? 3 : (ids.length <= 3 ? 2.5 : 2);
    ids.forEach(function (cid) {
      var type = (e.court_types && e.court_types[cid]) || COURT_TYPES[cid] || "half";
      if (!CANVAS_SIZES[type]) type = COURT_TYPES[cid] || "half";
      var r = renderCourt(e, cid, type, ratio);
      items.push({ url: r.url, ar: r.ar, n: (typeof COURT_IDS !== "undefined" ? COURT_IDS.indexOf(cid) : 0) + 1 });
    });
    if (!items.length) { var rb = renderCourt(e, "court_1", "half", 3); items.push({ url: rb.url, ar: rb.ar, n: 0, blank: true }); }
    var vTop = 94, vH = CB - vTop, GAPD = 14, ars = items.map(function (it) { return it.ar; });
    var cRight = layoutIn({ x: MX, y: vTop, w: W - 220 - GAPD, h: vH }, ars, GAPD);
    var cBottom = layoutIn({ x: MX, y: vTop, w: W, h: vH - 150 - GAPD }, ars, GAPD);
    cRight.score *= Math.min(1, (cRight.bottom - vTop) / (vH * 0.85)); // con las notas al lado, el diagrama no debe dejar media hoja vacía debajo
    var useRight = cRight.score >= cBottom.score, L = useRight ? cRight : cBottom, notes;
    if (useRight) {
      // las filas se alinean a la izquierda y las notas ocupan todo el ancho que quede
      var minX = Math.min.apply(null, L.rects.map(function (r) { return r.x; })), shift = MX - minX;
      L.rects.forEach(function (r) { r.x += shift; });
      var maxX = Math.max.apply(null, L.rects.map(function (r) { return r.x + r.w; }));
      notes = { x: maxX + GAPD, y: vTop, w: MX + W - maxX - GAPD, h: vH };
    } else {
      notes = { x: MX, y: L.bottom + GAPD, w: W, h: vTop + vH - (L.bottom + GAPD) };
    }
    items.forEach(function (it, i) {
      var r = L.rects[i];
      doc.addImage(it.url, "PNG", r.x, r.y, r.w, r.h);
      doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(1); doc.rect(r.x, r.y, r.w, r.h);
      if (it.n) {
        doc.setFillColor.apply(doc, DARK); doc.circle(r.x + 14, r.y + r.h - 14, 9, "F");
        font(doc, 10, "bold", [255, 255, 255]); doc.text(String(it.n), r.x + 14, r.y + r.h - 10.6, { align: "center" });
        doc.setTextColor.apply(doc, DARK);
      }
    });
    var ny0 = card(doc, o, notes.x, notes.y, notes.w, notes.h, "Technical observations");
    ruledRows(doc, notes.x + 12, ny0 - 6, notes.w - 24, Math.max(1, Math.floor((notes.h - HEAD - 14) / 24)), 24);

    if (overflow) {
      flowPages(doc, o, st, headTitle, [{ title: "Main objectives", bullets: over.objs }, { title: "Description", text: over.desc }, { title: "Variants", text: over.vars }]);
      padEven(doc, o, st, stripO, headTitle);
    }
    return { pages: st.pages, overflow: overflow };
  }

  // ============================================================================
  // 5. SESSION SHEET: TABLE AND FORM
  // The plan, and the after-session form.
  // ============================================================================

  // =====================================================================================================
  // FICHA DE SESIÓN
  // =====================================================================================================
  function sessionRows(o, s) {
    var t = 0;
    return (s.exercises || []).map(function (se, i) {
      var d = parseInt(se.duration_minutes, 10) || 0, r = {
        i: i + 1, dur: d, from: t, to: t + d,
        name: se.is_pause ? tr(o, "Pause") : se.is_match ? tr(o, "Match") + " " + (se.match_format || "5v5") : String(se.name || ""),
        kp: list(se.key_points), vr: String(se.session_variants || "").trim(), free: !!se.is_freetext,
        sum: (se.exercise_id && !se.is_pause && !se.is_match && !se.is_freetext) ? String(se.summary || "").replace(/\s+/g, " ").trim() : "",
        desc: (se.exercise_id && !se.is_pause && !se.is_match && !se.is_freetext) ? String(se.description || "").replace(/\s+/g, " ").trim() : "", fb: se.fb || null,
        rated: !!(se.exercise_id && !se.is_pause && !se.is_match && !se.is_freetext),
      };
      t += d; return r;
    });
  }
  function rowGeom(doc, o, r, w, sz) { // alturas y líneas de una fila del programa para una anchura y un tamaño de letra
    var wTime = 54, wNum = 24, wName = Math.max(110, (w - wTime - wNum) * 0.36), wDet = w - wTime - wNum - wName;
    var nl = wrapRich(doc, r.name, wName - 12, sz[0], "bold");
    var det = [];
    // 1) mini resumen del ejercicio (campo propio, 1-2 frases); si el ejercicio es anterior a ese campo, el principio de su descripción (gris)
    var lead = r.sum || r.desc, cap = r.sum ? 3 : ((r.kp.length || r.vr) ? 2 : 3);
    if (lead) {
      var dl = wrapRich(doc, lead, wDet - 14, sz[1]);
      dl.slice(0, cap).forEach(function (l, li) { det.push({ s: (li === cap - 1 && dl.length > cap) ? fitText(doc, l.s + "…", wDet - 14) : l.s, bullet: false, grey: !r.sum }); });
    }
    // 2) puntos clave de esta sesión (los que escribe el entrenador) y 3) variantes
    if (r.kp.length) wrapRich(doc, r.kp.join("  ·  "), wDet - 22, sz[1]).forEach(function (l, li) { det.push({ s: l.s, bullet: li === 0, grey: false, indent: li > 0 }); });
    if (r.vr) wrapRich(doc, tr(o, "Variants") + ": " + r.vr, wDet - 14, sz[1]).forEach(function (l) { det.push({ s: l.s, bullet: false, grey: true }); });
    var h = Math.max(30, nl.length * sz[0] * 1.3, det.length * sz[1] * 1.3) + 11;
    return { h: h, nl: nl, det: det, wTime: wTime, wNum: wNum, wName: wName, wDet: wDet };
  }
  function drawRow(doc, o, r, g, x, y, sz, last) {
    var cy = y + g.h / 2;
    font(doc, 10, "bold"); doc.text(r.dur ? r.dur + " min" : "—", x + 8, cy - 1);
    font(doc, 7.8, "normal", GREY); doc.text(r.from + "'–" + r.to + "'", x + 8, cy + 9);
    doc.setFillColor.apply(doc, ACCENT); doc.circle(x + g.wTime + g.wNum / 2, cy, 8, "F");
    font(doc, 8.5, "bold", [255, 255, 255]); doc.text(String(r.i), x + g.wTime + g.wNum / 2, cy + 3, { align: "center" });
    var nx = x + g.wTime + g.wNum + 6, ny = cy - g.nl.length * sz[0] * 1.3 / 2 + sz[0] * 0.95;
    font(doc, sz[0], "bold");
    g.nl.forEach(function (l, i) { doc.text(l.s, nx, ny + i * sz[0] * 1.3); });
    var dx = nx + g.wName - 6, dy = cy - g.det.length * sz[1] * 1.3 / 2 + sz[1] * 0.95;
    g.det.forEach(function (l, i) {
      font(doc, sz[1], "normal", l.grey ? GREY : DARK);
      if (l.bullet) { doc.setFillColor.apply(doc, ACCENT); doc.rect(dx, dy + i * sz[1] * 1.3 - sz[1] * 0.55, 3, 3, "F"); }
      doc.text(l.s, dx + ((l.bullet || l.indent) ? 9 : 0), dy + i * sz[1] * 1.3);
    });
    doc.setTextColor.apply(doc, DARK);
    if (!last) { doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.6); doc.line(x + 6, y + g.h, x + g.wTime + g.wNum + g.wName + g.wDet - 6, y + g.h); }
  }
  function tableHeader(doc, o, x, y, w, g) {
    doc.setFillColor.apply(doc, BAND); doc.rect(x + 1, y, w - 2, 18, "F");
    font(doc, 7.6, "bold", GREY);
    doc.text(String(tr(o, "Time")).toUpperCase(), x + 8, y + 12.5);
    doc.text("N°", x + g.wTime + g.wNum / 2, y + 12.5, { align: "center" });
    doc.text(String(tr(o, "Exercise")).toUpperCase(), x + g.wTime + g.wNum + 6, y + 12.5);
    doc.text(String(tr(o, "Description, key points and variants")).toUpperCase(), x + g.wTime + g.wNum + g.wName, y + 12.5);
    doc.setTextColor.apply(doc, DARK);
  }

  // ----- Formulario «después de la sesión»: las mismas preguntas que la app (training.html las pasa ya traducidas en s.form) -----
  function cbox(doc, x, y, on, sz) { // casilla de sz pt con la esquina superior izquierda en (x, y); marcada = aspa naranja
    doc.setDrawColor(90, 90, 96); doc.setLineWidth(0.7); doc.rect(x, y, sz, sz);
    if (on) { doc.setDrawColor.apply(doc, ACCENT); doc.setLineWidth(1.3); doc.line(x + 1.5, y + 1.5, x + sz - 1.5, y + sz - 1.5); doc.line(x + 1.5, y + sz - 1.5, x + sz - 1.5, y + 1.5); }
  }
  // Opciones en línea con casilla; si no caben en lo que queda de línea pasan a la siguiente. Devuelve el nº de líneas.
  function optFlow(doc, x0, xMax, y, opts, isOn, fs, lh, dry) {
    var x = x0, line = 0, bs = fs - 0.6;
    opts.forEach(function (op) {
      font(doc, fs, "normal");
      var w = bs + 4 + doc.getTextWidth(op[1]) + 10;
      if (x > x0 && x + w - 10 > xMax) { x = x0; line++; }
      if (!dry) { cbox(doc, x, y + line * lh, isOn(op[0]), bs); font(doc, fs, "normal"); doc.text(op[1], x + bs + 4, y + line * lh + bs - 0.8); }
      x += w;
    });
    return line + 1;
  }
  // Preguntas rápidas + energía + minutos reales + incidencias. P = alto mínimo de fila. dry = solo medir.
  function formQuestions(doc, o, f, x, y, w, P, dry) {
    var fs = 8.6, lh = fs * 1.25, labW = w * 0.47, xMax = x + w, yy = y, ans = f.answers || {};
    function row(label, draw) {
      font(doc, fs, "normal");
      var ls = wrapRich(doc, label, labW, fs, "normal"), x0 = x + labW + 6;
      var lines = Math.max(ls.length, draw(x0, yy, true)), h = Math.max(P, lines * lh + 3);
      if (!dry) {
        font(doc, fs, "normal"); ls.forEach(function (l, i) { doc.text(l.s, x, yy + fs - 0.5 + i * lh); });
        draw(x0, yy, false);
        doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.35); doc.line(x, yy + h - 1, x + w, yy + h - 1);
      }
      yy += h;
    }
    (f.questions || []).forEach(function (q) {
      row(q.label, function (xa, ya, d) { return optFlow(doc, xa, xMax, ya, q.opts, function (v) { return ans[q.k] === v; }, fs, lh, d); });
    });
    row(f.energyLabel, function (xa, ya, d) { return optFlow(doc, xa, xMax, ya, [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]], function (v) { return String(ans.energy) === v; }, fs, lh, d); });
    row(f.minutesLabel, function (xa, ya, d) {
      if (!d) {
        font(doc, fs, "normal");
        if (ans.minutes !== undefined && ans.minutes !== null) doc.text(String(ans.minutes), xa + 3, ya + fs - 0.8);
        doc.setDrawColor(150, 150, 156); doc.setLineWidth(0.6); doc.line(xa, ya + fs + 0.4, xa + 44, ya + fs + 0.4);
        doc.text("min", xa + 48, ya + fs - 0.8);
      }
      return 1;
    });
    row(f.incidentsLabel, function (xa, ya, d) { return optFlow(doc, xa, xMax, ya, f.incidents || [], function (v) { return (ans.incidents || []).indexOf(v) >= 0; }, fs, lh, d); });
    return yy - y;
  }
  // «¿Cómo fue cada ejercicio?»: una fila por ejercicio con veredicto y, si hay que ajustarlo o quitarlo, los motivos numerados (leyenda arriba).
  function formExercises(doc, o, f, x, y, w, P, exs, dry) {
    var fs = 8.4, bs = fs - 0.6, yy = y, reasons = f.reasons || [], verdicts = f.verdicts || [];
    font(doc, 8.2, "bold", GREY);
    if (!dry) doc.text(String(f.exercisesLabel).toUpperCase(), x, yy + 8);
    yy += 13;
    var leg = tr(o, "If it needs adjusting or dropping, mark why:") + "  " + reasons.map(function (r, i) { return (i + 1) + " " + r[1]; }).join("  ·  ");
    var ll = wrapRich(doc, leg, w, 7.4, "normal");
    if (!dry) { font(doc, 7.4, "normal", GREY); ll.forEach(function (l, i) { doc.text(l.s, x, yy + 7 + i * 9.4); }); }
    yy += ll.length * 9.4 + 4;
    var vW = 0;
    font(doc, fs, "normal");
    verdicts.forEach(function (v) { vW += bs + 4 + doc.getTextWidth(v[1]) + 9; });
    // el nombre cede ancho si los textos de los veredicto son largos (p. ej. en francés), para que quepan los 8 motivos
    var nameW = Math.max(70, Math.min(150, w * 0.28, w - vW - 6 - reasons.length * (bs + 11)));
    var xv = x + nameW, xr = xv + vW + 6, slot = Math.max(bs + 11, (x + w - xr) / Math.max(1, reasons.length));
    exs.forEach(function (r) {
      if (!dry) {
        var fb = r.fb || {}, cyy = yy + (P - bs) / 2;
        font(doc, fs, "bold"); doc.text(fitText(doc, r.i + ". " + r.name, nameW - 8), x, yy + P / 2 + fs * 0.33);
        var vx = xv; font(doc, fs, "normal");
        verdicts.forEach(function (v) { cbox(doc, vx, cyy, fb.verdict === v[0], bs); font(doc, fs, "normal"); doc.text(v[1], vx + bs + 4, yy + P / 2 + fs * 0.33); vx += bs + 4 + doc.getTextWidth(v[1]) + 9; });
        reasons.forEach(function (rs, i) {
          var rx = xr + i * slot; cbox(doc, rx, cyy, (fb.reasons || []).indexOf(rs[0]) >= 0, bs);
          font(doc, 7.4, "normal", GREY); doc.text(String(i + 1), rx + bs + 2.5, yy + P / 2 + 2.6); doc.setTextColor.apply(doc, DARK);
        });
        doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.35); doc.line(x, yy + P - 0.5, x + w, yy + P - 0.5);
      }
      yy += P;
    });
    return yy - y;
  }

  // ============================================================================
  // 6. SESSION SHEET: PAGES
  // Puts the two pages together.
  // ============================================================================

  function session(doc, s, o) {
    o = o || {}; s = s || {};
    var st = { first: !!o.reuseFirstPage, pages: 0 }, W = CW, gapC = 12;
    var teamCat = [s.team_category, s.team_gender ? tr(o, s.team_gender) : ""].filter(Boolean).join(" ");
    var teamLine = [s.team, teamCat].filter(Boolean).join(" · ") || s.category || "";
    var stripO = { logo: o.logo, club: o.club, subtitle: s.season || o.subtitle || "" };
    var fmtDate = function (d) { return d ? (o.formatDate ? o.formatDate(d) : String(d)) : ""; };
    var num = String(s.number === undefined || s.number === null ? "" : s.number);
    var head = tr(o, "Training session") + (num ? " " + num : "") + (s.date ? " · " + fmtDate(s.date) : "");
    var rows = sessionRows(o, s);

    // ----- RECTO -----
    newPage(doc, st); strip(doc, stripO);
    badge(doc, MX, 62, 62, 54, tr(o, "Session"), num || "–");
    font(doc, 8.6, "bold", GREY); doc.text(String(tr(o, "Training session")).toUpperCase(), MX + 76, 76);
    var tfs = 24; font(doc, tfs, "bold");
    while (tfs > 14 && doc.getTextWidth(teamLine || "—") > W - 76) { tfs -= 1; doc.setFontSize(tfs); }
    doc.text(fitText(doc, teamLine || "—", W - 76), MX + 76, 76 + 8 + tfs * 0.9);

    // datos de la sesión
    var fy = 128, fh = 46, coaches = list(s.coaches);
    var presentN = Object.keys(s.attendance || {}).filter(function (k) { return s.attendance[k]; }).length;
    var cells = [
      { l: "Date", v: fmtDate(s.date), wt: 0.19 },
      { l: "Category", v: s.category || teamCat, wt: 0.17 },
      { l: "Duration", v: s.planned_minutes ? s.planned_minutes + " min" : "", wt: 0.13 },
      { l: "Players", v: s.players_count ? String(s.players_count) : "", extra: presentN ? tr(o, "{n} present", { n: presentN }) : "", wt: 0.17 },
      { l: "Coaches", v: coaches.join(", "), wt: 0.34 },
    ];
    doc.setFillColor(255, 255, 255); doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(1); doc.roundedRect(MX, fy, W, fh, 5, 5, "S");
    var cx = MX;
    cells.forEach(function (c, i) {
      var cw = W * c.wt;
      if (i) { doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.6); doc.line(cx, fy + 8, cx, fy + fh - 8); }
      font(doc, 7.5, "bold", GREY); doc.text(String(tr(o, c.l)).toUpperCase(), cx + 10, fy + 15);
      if (c.v) {
        var fs = 11.5; font(doc, fs, "bold");
        var ls = doc.splitTextToSize(c.v, cw - 18);
        if (ls.length > 1) { fs = 9; font(doc, fs, "bold"); ls = doc.splitTextToSize(c.v, cw - 18).slice(0, 2); }
        ls.forEach(function (l, li) { doc.text(l, cx + 10, fy + 30 + li * fs * 1.15); });
        if (c.extra && ls.length === 1) { var vw = doc.getTextWidth(c.v); font(doc, 8.5, "normal", GREY); doc.text(c.extra, cx + 10 + vw + 6, fy + 30); }
      } else { doc.setDrawColor(170, 170, 176); doc.setLineWidth(0.7); doc.line(cx + 10, fy + 34, cx + cw - 12, fy + 34); }
      doc.setTextColor.apply(doc, DARK);
      cx += cw;
    });

    // programa + categorías/material
    var topB = fy + fh + gapC, HB = CB - topB;
    var wP = W * 0.675, wS = W - wP - gapC, xS = MX + wP + gapC;
    var cats = list(s.categories_summary).map(function (x) { return tr(o, x); }), mats = list(s.material_summary).map(function (x) { return tr(o, x); });
    var pad = 8, tw = wP - 2 * pad;
    var PS = [[10.5, 9], [10, 8.5], [9.5, 8], [9, 7.5]], chosen = null, total = 0;
    rows.forEach(function (r) { total += r.dur; });
    var FOOTER_H = 26, TH = 18;
    var availRows = HB - HEAD - TH - FOOTER_H - 6;
    var blank = rows.length < 5 ? Math.min(3, 5 - rows.length) : 0;
    for (var pi = 0; pi < PS.length && !chosen; pi++) {
      var gs = rows.map(function (r) { return rowGeom(doc, o, r, tw, PS[pi]); }), sum = 0;
      gs.forEach(function (g) { sum += g.h; });
      if (sum <= availRows) chosen = { sz: PS[pi], gs: gs, n: rows.length, sum: sum };
    }
    var restRows = [];
    if (!chosen) { // no cabe todo ni a la letra mínima: lo que sobra continúa en páginas aparte
      var szm = PS[PS.length - 1], gs2 = rows.map(function (r) { return rowGeom(doc, o, r, tw, szm); }), acc = 0, n2 = 0;
      while (n2 < gs2.length && acc + gs2[n2].h <= availRows) { acc += gs2[n2].h; n2++; }
      n2 = Math.max(1, n2); acc = 0; for (var q = 0; q < n2; q++) acc += gs2[q].h;
      chosen = { sz: szm, gs: gs2.slice(0, n2), n: n2, sum: acc }; restRows = rows.slice(n2);
    }
    var blankH = 0;
    if (!restRows.length && blank) { blankH = Math.min(blank * 28, Math.max(0, availRows - chosen.sum)); blank = Math.floor(blankH / 28); blankH = blank * 28; } else blank = 0;
    var progH = HEAD + TH + chosen.sum + blankH + FOOTER_H + 6;
    var y0 = card(doc, o, MX, topB, wP, progH, "Training program");
    var g0 = chosen.gs.length ? chosen.gs[0] : rowGeom(doc, o, { name: "", kp: [], vr: "" }, tw, chosen.sz);
    tableHeader(doc, o, MX + pad, y0, tw, g0);
    var ty = y0 + TH + 2;
    for (var ri = 0; ri < chosen.n; ri++) { drawRow(doc, o, rows[ri], chosen.gs[ri], MX + pad, ty, chosen.sz, ri === chosen.n - 1 && !blank); ty += chosen.gs[ri].h; }
    for (var bi = 0; bi < blank; bi++) { doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.6); doc.line(MX + pad + 6, ty + 28, MX + pad + tw - 6, ty + 28); ty += 28; }
    // total
    var planned = parseInt(s.planned_minutes, 10) || 0, tl = tr(o, "Total") + ": " + total + " min";
    font(doc, 10, "bold"); doc.text(tl, MX + pad + 8, ty + 17);
    if (planned) { var twd = doc.getTextWidth(tl); font(doc, 9, "normal", total > planned ? ACCENT : GREY); doc.text("(" + tr(o, "planned") + ": " + planned + " min)", MX + pad + 8 + twd + 8, ty + 17); }
    if (restRows.length) { font(doc, 8.5, "normal", GREY); doc.text(tr(o, "Continues on the next sheet"), MX + wP - pad - 4, ty + 17, { align: "right" }); }
    doc.setTextColor.apply(doc, DARK);

    // columna derecha: categorías y material
    var sy = topB, sIn = wS - 24;
    [[cats, "Categories worked"], [mats, "Material needed"]].forEach(function (g) {
      var h = HEAD + 4 + (g[0].length ? chips(doc, g[0], 0, 0, sIn, 9, false) : 12) + 12;
      var yy = card(doc, o, xS, sy, wS, h, g[1]) + 2;
      if (g[0].length) chips(doc, g[0], xS + 12, yy, sIn, 9, true); else dash(doc, xS + 12, yy);
      sy += h + gapC;
    });
    if (topB + progH - sy >= 90) { // hueco libre en la columna: una caja de notas rayada para apuntar durante la sesión
      var nh = topB + progH - sy, ny2 = card(doc, o, xS, sy, wS, nh, "Notes");
      ruledRows(doc, xS + 12, ny2 - 6, wS - 24, Math.floor((nh - HEAD - 8) / 22), 22);
    }

    // ----- VERSO -----
    newPage(doc, st); strip(doc, stripO);
    badge(doc, MX, 60, 40, 24, "", num || "–");
    font(doc, 14, "bold"); doc.text(fitText(doc, [teamLine, fmtDate(s.date)].filter(Boolean).join(" · ") || tr(o, "Training session"), W - 56), MX + 52, 77);
    var vTop = 94, vH = CB - vTop, wl = W * 0.385, wr = W - wl - gapC, xr = MX + wl + gapC;
    var objs = list(s.objectives_summary);
    // asistencia
    var pl = s.teamPlayersList || [], att = s.attendance || {};
    var nBlank = pl.length ? 0 : Math.max(10, Math.min(22, parseInt(s.players_count, 10) || 14));
    var nAtt = pl.length || nBlank, attRows = Math.ceil(nAtt / 2);
    var pitchA = 15.5;
    // letra de los objetivos: la mayor con la que objetivos + asistencia caben en la columna
    var OS = [11.5, 11, 10.5, 10, 9.5, 9], op = null, overObjs = [];
    function attH(p) { return HEAD + 6 + attRows * p + 10; }
    for (var oi = 0; oi < OS.length && !op; oi++) {
      var lhO = OS[oi] * 1.36, wrapped = objs.map(function (t) { return wrapRich(doc, t, wl - 24 - 14, OS[oi]); });
      var need = HEAD + 6 + wrapped.reduce(function (a, ls) { return a + linesH(ls, lhO) + 6; }, 0) + 8;
      if (!objs.length) need = HEAD + 4 * 20 + 10; // sin objetivos escritos: cuatro líneas para apuntarlos a mano
      if (need + gapC + attH(pitchA) <= vH) op = { S: OS[oi], lh: lhO, w: wrapped, h: need };
    }
    if (!op) { // muchos objetivos: se asegura la asistencia a la altura mínima y lo que no cabe pasa a continuación
      var S3 = 9, lh3 = S3 * 1.36, wr3 = objs.map(function (t) { return wrapRich(doc, t, wl - 24 - 14, S3); });
      pitchA = 12.5;
      var room = vH - gapC - attH(pitchA), usedH = HEAD + 6, keepN = 0;
      wr3.forEach(function (ls) { var h = linesH(ls, lh3) + 6; if (usedH + h + 8 <= room) { usedH += h; keepN++; } });
      overObjs = objs.slice(keepN);
      op = { S: S3, lh: lh3, w: wr3.slice(0, keepN), h: usedH + 8 };
    }
    card(doc, o, MX, vTop, wl, op.h, "Pedagogical objectives");
    var oy = vTop + HEAD + 6;
    if (!objs.length) ruledRows(doc, MX + 14, vTop + HEAD - 4, wl - 28, 4, 20);
    op.w.forEach(function (ls) {
      doc.setFillColor.apply(doc, ACCENT); doc.rect(MX + 14, oy + op.S * 0.3, 5, 5, "F");
      oy = drawLines(doc, ls, MX + 28, oy, op.lh, op.S, "normal", DARK) + 6;
    });
    pitchA = Math.max(pitchA, Math.min(22, (vH - op.h - gapC - HEAD - 16) / Math.max(1, attRows)));
    var aTop = vTop + op.h + gapC, aH = attH(pitchA);
    var ay = card(doc, o, MX, aTop, wl, aH, "Attendance") + 6;
    var colA = (wl - 24) / 2, fsA = Math.min(10, pitchA - 4.5);
    for (var ai = 0; ai < nAtt; ai++) {
      var col = ai % 2, rr = Math.floor(ai / 2), ax = MX + 12 + col * colA, ayy = ay + rr * pitchA;
      doc.setDrawColor(90, 90, 96); doc.setLineWidth(0.7); doc.rect(ax, ayy + 1.5, 8.5, 8.5);
      if (pl.length) {
        var p = pl[ai];
        if (att[p.id]) { doc.setDrawColor.apply(doc, ACCENT); doc.setLineWidth(1.3); doc.line(ax + 1.5, ayy + 3, ax + 7, ayy + 8.5); doc.line(ax + 1.5, ayy + 8.5, ax + 7, ayy + 3); }
        font(doc, fsA, "normal"); doc.text(fitText(doc, (p.first_name || "") + " " + (p.last_name || ""), colA - 20), ax + 13, ayy + 9.2);
      } else { doc.setDrawColor(190, 190, 194); doc.setLineWidth(0.6); doc.line(ax + 13, ayy + 10, ax + colA - 10, ayy + 10); }
    }
    if (!pl.length) { font(doc, 7.5, "normal", GREY); }
    // formulario «después de la sesión» (las preguntas de la app) arriba a la derecha; comentarios e ideas ocupan lo que queda
    var f = s.form || null, rated = f ? rows.filter(function (r) { return r.rated; }) : [], formH = 0, formP = 16, shownEx = rated, overEx = [], gapF = f ? gapC : 0;
    if (f) {
      var budget = vH - 2 * gapC - (2 * (HEAD + 12) + 5.2 * 13.5), FPS = [16, 15, 14, 13, 12], found = false, wIn = wr - 24;
      function hFor(P, list) {
        var h = HEAD + 4 + formQuestions(doc, o, f, 0, 0, wIn, P, true);
        if (list.length) h += 8 + formExercises(doc, o, f, 0, 0, wIn, P, list, true);
        return h + 6;
      }
      for (var fi = 0; fi < FPS.length && !found; fi++) { formP = FPS[fi]; if (hFor(formP, rated) <= budget) found = true; }
      if (!found) { // muchos ejercicios: los que no caben pasan a una página de continuación
        var kEx = rated.length;
        while (kEx > 0 && hFor(formP, rated.slice(0, kEx)) > budget) kEx--;
        shownEx = rated.slice(0, kEx); overEx = rated.slice(kEx);
      }
      formH = hFor(formP, shownEx);
      var fy0 = card(doc, o, xr, vTop, wr, formH, "After the session") + 2;
      var rating0 = parseInt(s.rating, 10) || 0;
      for (var k0 = 0; k0 < 5; k0++) star(doc, xr + wr - 20 - (4 - k0) * 17, vTop + 15, 6.5, k0 < rating0, ACCENT);
      var qh = formQuestions(doc, o, f, xr + 12, fy0, wIn, formP, false);
      if (shownEx.length) formExercises(doc, o, f, xr + 12, fy0 + qh + 8, wIn, formP, shownEx, false);
      if (overEx.length) { font(doc, 7.6, "normal", GREY); doc.text(tr(o, "Continues on the next sheet"), xr + wr - 14, vTop + formH - 5, { align: "right" }); doc.setTextColor.apply(doc, DARK); }
    }
    var hTop = vTop + formH + gapF, hArea = vH - formH - gapF;
    // comentarios + ideas, a mano: el texto impreso va sobre las líneas y debajo sigue habiendo líneas libres
    var cmt = wrapRich(doc, String(s.comments || "").trim(), wr - 28, 10.5), nxt = wrapRich(doc, String(s.next_training_notes || "").trim(), wr - 28, 10.5);
    var PITCH = [20, 18, 16, 14.5, 13.5], pitch = PITCH[PITCH.length - 1], rowsTot = 0, mf = 3;
    for (var mfi = 0; mfi < 2; mfi++) { // primero con 3 líneas libres tras cada texto; si no cabe, con 1 antes de pasar a continuación
      mf = mfi ? 1 : 3;
      for (var pk = 0; pk < PITCH.length; pk++) {
        var rt = Math.floor((hArea - gapC - 2 * (HEAD + 12)) / PITCH[pk]);
        pitch = PITCH[pk]; rowsTot = rt;
        if (cmt.length + nxt.length + 2 * mf <= rt) break;
      }
      if (cmt.length + nxt.length + 2 * mf <= rowsTot) break;
    }
    var cRows, nRows, over2 = { c: "", n: "" };
    if (cmt.length + nxt.length + 2 * mf <= rowsTot) {
      var spare = rowsTot - cmt.length - nxt.length, extraC = Math.round(spare * 0.55);
      cRows = cmt.length + extraC; nRows = rowsTot - cRows;
    } else { // incluso a la mínima separación no caben: se reparte según lo escrito y el resto continúa en páginas aparte
      cRows = Math.min(Math.max(mf, rowsTot - mf), Math.max(mf, Math.round(rowsTot * cmt.length / Math.max(1, cmt.length + nxt.length)))); nRows = Math.max(1, rowsTot - cRows);
      if (cmt.length > cRows) over2.c = restText(cmt, cRows);
      if (nxt.length > nRows) over2.n = restText(nxt, nRows);
    }
    var cH = HEAD + 12 + cRows * pitch, nH = HEAD + 12 + nRows * pitch;
    function handCard(y, h, title, lines, nRowsX, withStars) {
      var iy = card(doc, o, xr, y, wr, h, title);
      if (withStars) {
        var rating = parseInt(s.rating, 10) || 0;
        for (var k = 0; k < 5; k++) star(doc, xr + wr - 20 - (4 - k) * 17, y + 15, 6.5, k < rating, ACCENT);
      }
      var rowsY = iy + 4;
      ruledRows(doc, xr + 12, rowsY - 2, wr - 24, nRowsX, pitch);
      var shown = Math.min(lines.length, nRowsX);
      font(doc, Math.min(10.5, pitch - 3.5), "normal");
      for (var li = 0; li < shown; li++) if (!lines[li].blank) doc.text(lines[li].s, xr + 14, rowsY - 2 + (li + 1) * pitch - 4);
    }
    handCard(hTop, cH, f ? "Comments" : "After session: comments", cmt, cRows, !f);
    handCard(hTop + cH + gapC, nH, "Ideas for next session", nxt, nRows, false);

    // ----- CONTINUACIÓN (si hace falta) -----
    var extras = !!(restRows.length || overEx.length || overObjs.length || over2.c || over2.n);
    if (extras) {
      var added = 0;
      if (restRows.length) {
        var szc = PS[1], remaining = restRows.slice(), wFull = W - 2 * pad;
        while (remaining.length) {
          newPage(doc, st); added++; strip(doc, stripO);
          font(doc, 13, "bold"); doc.text(fitText(doc, head + " — " + tr(o, "continued"), W), MX, 76);
          var yc = card(doc, o, MX, 90, W, CB - 90, "Training program");
          var gcs = remaining.map(function (r) { return rowGeom(doc, o, r, wFull, szc); });
          tableHeader(doc, o, MX + pad, yc, wFull, gcs[0]);
          var yr = yc + TH + 2, k2 = 0;
          while (k2 < remaining.length && yr + gcs[k2].h <= CB - 12) { drawRow(doc, o, remaining[k2], gcs[k2], MX + pad, yr, szc, k2 === remaining.length - 1); yr += gcs[k2].h; k2++; }
          if (!k2) { drawRow(doc, o, remaining[0], gcs[0], MX + pad, yr, szc, true); k2 = 1; }
          remaining = remaining.slice(k2);
        }
      }
      if (overEx.length) {
        newPage(doc, st); added++; strip(doc, stripO);
        font(doc, 13, "bold"); doc.text(fitText(doc, head + " — " + tr(o, "continued"), W), MX, 76);
        var hx = card(doc, o, MX, 90, W, CB - 90, "After the session") + 2;
        formExercises(doc, o, f, MX + 14, hx, W - 28, Math.min(20, (CB - hx - 70) / Math.max(1, overEx.length)), overEx, false);
      }
      var blocks = [{ title: "Pedagogical objectives", bullets: overObjs }, { title: "After session: comments", text: over2.c }, { title: "Ideas for next session", text: over2.n }];
      flowPages(doc, o, st, head, blocks);
      padEven(doc, o, st, stripO, head);
    }
    return { pages: st.pages, overflow: extras };
  }

  // ============================================================================
  // 7. COVER AND INDEX
  // First page of a notebook or of the whole training book.
  // ============================================================================

  // ---------- portada apaisada (cuadernos y libros) + índice en el reverso ----------
  // c = { title, subtitle, detail, items: [{ n, label }], itemsTitle }. Con items, el reverso de la portada es el índice
  // (así la portada ocupa una hoja completa a doble cara y la primera ficha empieza en una hoja nueva).
  function cover(doc, c, o) {
    o = o || {}; var st = { first: !!o.reuseFirstPage, pages: 0 };
    newPage(doc, st);
    var cx = PW / 2;
    if (o.logo) { try { window.pivotDrawLogo(doc, o.logo, cx, 70, 190, 120, "center"); } catch (e) {} }
    font(doc, 13, "bold", GREY); doc.text(fitText(doc, o.club || "PlayPivot", PW - 2 * MX), cx, 230, { align: "center" });
    var fs = 34; font(doc, fs, "bold");
    while (fs > 18 && doc.getTextWidth(c.title || "") > PW - 2 * MX - 40) { fs -= 1; doc.setFontSize(fs); }
    doc.text(c.title || "", cx, 275, { align: "center" });
    doc.setFillColor.apply(doc, ACCENT); doc.rect(cx - 30, 292, 60, 3, "F");
    if (c.subtitle) { font(doc, 16, "normal", GREY); doc.text(fitText(doc, c.subtitle, PW - 2 * MX - 40), cx, 322, { align: "center" }); }
    if (c.detail) { font(doc, 12, "normal", GREY); doc.text(fitText(doc, c.detail, PW - 2 * MX - 40), cx, 346, { align: "center" }); }
    wordmark(doc, cx + 38, PH - 44, 12);
    doc.setTextColor.apply(doc, DARK);
    var items = (c.items || []).filter(function (it) { return it && (it.label || it.n); });
    if (!items.length) return { pages: 1 };
    // índice: dos columnas por página; si no cabe, sigue en más páginas (el total de la portada se mantiene par)
    var stripO = { logo: o.logo, club: o.club, subtitle: o.subtitle };
    var colW = (CW - 18) / 2, rowH = 19, per = Math.floor((CB - 98) / rowH), perPage = per * 2, idx = 0, cpages = 0;
    while (idx < items.length || cpages === 0) {
      newPage(doc, st); cpages++; strip(doc, stripO);
      font(doc, 14, "bold"); doc.text(String(tr(o, c.itemsTitle || "Contents")), MX, 76);
      var slice = items.slice(idx, idx + perPage);
      slice.forEach(function (it, i) {
        var col = Math.floor(i / per), r = i % per, x = MX + col * (colW + 18), y = 92 + r * rowH;
        doc.setFillColor.apply(doc, ACCENT); doc.roundedRect(x, y + 1, 26, 15, 4, 4, "F");
        font(doc, 9, "bold", [255, 255, 255]); doc.text(String(it.n === undefined || it.n === null ? "" : it.n), x + 13, y + 11.6, { align: "center" });
        font(doc, 10.5, "normal"); doc.text(fitText(doc, it.label || "", colW - 36), x + 34, y + 12);
        doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.5); doc.line(x + 34, y + rowH - 1, x + colW, y + rowH - 1);
      });
      idx += perPage;
      if (idx >= items.length) break;
    }
    if (cpages % 2 === 0) { // 1 portada + índice par = total impar: se añade una página de notas para cerrar la hoja
      newPage(doc, st); strip(doc, stripO);
      font(doc, 14, "bold"); doc.text(String(tr(o, "Notes")), MX, 76);
      var yn = card(doc, o, MX, 90, CW, CB - 90, "Notes");
      ruledRows(doc, MX + 14, yn - 4, CW - 28, Math.floor((CB - yn - 14) / 24), 24);
    }
    return { pages: st.pages };
  }

  function printTip(t) { return (t || window._t || function (s) { return s; })("Print tip: A4 landscape, double-sided, flip on the short edge."); }

  window.PivotSheets = { exercise: exercise, session: session, cover: cover, printTip: printTip, footer: FOOT, pageW: PW, pageH: PH };
})();
