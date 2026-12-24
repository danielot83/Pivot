/*
 * shared/pdf/pdf-common.js
 *
 * Common parts of the PDFs: colours, header, footer with page number, fonts for special letters, tick
 * marks and column widths.
 *
 * Contents of this file (search for the title):
 *   1. Colours and fonts
 *   2. Header and footer
 *   3. Sheets, tables and text
 */
/* PlayPivot — piezas comunes de los PDFs (colores, cabecera, pie con número de página, fuente, marca ✓, anchos de columna).
 *
 * Se carga bajo demanda, después de jsPDF:
 *     if (!(await pivotLoadLib("jspdf")) || !(await pivotLoadLib("pdfcommon"))) return;
 *     const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
 *     await PivotPdf.prepare(doc, [textos que van a salir...]);   // fuente con alfabeto completo SOLO si hace falta
 *     let y = PivotPdf.header(doc, { club, subtitle, logo, pageW, marginX });
 *     ... contenido ...
 *     PivotPdf.finish(doc, { pageW, pageH, marginX, left: "Generado por PlayPivot el ..." });
 */
(function () {

  // ============================================================================
  // 1. COLOURS AND FONTS
  // The larger font is loaded only when a text needs it.
  // ============================================================================
  var COLORS = {
    accent: [236, 103, 24],   // naranja de la marca (--accent)
    navy: [8, 0, 38],         // azul marino (--navy)
    ink: [26, 26, 26],
    muted: [130, 130, 136],
    line: [225, 225, 225],
    zebra: [250, 250, 250]
  };
  // Lo que Helvetica estándar (WinAnsi) sí sabe escribir. Todo lo demás necesita la fuente completa.
  var WIN = /^[ -~ -ÿŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™\s]*$/;
  var CHECKS = /[✓✔]/g;   // la marca ✓ no es una letra: se dibuja (check) y no cuenta para elegir fuente

  function needsUnicode(strings) {
    for (var i = 0; i < (strings || []).length; i++) {
      var s = strings[i];
      if (s === null || s === undefined) continue;
      if (!WIN.test(String(s).replace(CHECKS, ""))) return true;
    }
    return false;
  }

  // Si algún texto lleva letras que Helvetica no tiene, carga Liberation Sans y hace que todas las llamadas
  // doc.setFont("helvetica", ...) del resto del código usen esa fuente (mismas medidas, así que no se mueve nada).
  async function prepare(doc, strings) {
    if (!needsUnicode(strings)) return false;
    if (!window.PIVOT_PDF_FONT && !(await window.pivotLoadLib("pdffont"))) return false;
    var F = window.PIVOT_PDF_FONT;
    if (!F) return false;
    doc.addFileToVFS("LiberationSans-Regular.ttf", F.regular);
    doc.addFont("LiberationSans-Regular.ttf", "LiberationSans", "normal");
    doc.addFileToVFS("LiberationSans-Bold.ttf", F.bold);
    doc.addFont("LiberationSans-Bold.ttf", "LiberationSans", "bold");
    var orig = doc.setFont.bind(doc);
    doc.setFont = function (name, style) {
      if (!name || String(name).toLowerCase() === "helvetica") {
        var st = String(style || "normal").toLowerCase();
        return orig("LiberationSans", st.indexOf("bold") >= 0 ? "bold" : "normal");
      }
      return orig(name, style);
    };
    doc.setFont("helvetica", "normal");
    return true;
  }

  // ============================================================================
  // 2. HEADER AND FOOTER
  // Same look on every page.
  // ============================================================================

  // Dibuja una imagen dentro de la caja (ancho máx. boxW × alto máx. boxH) sin deformarla; right = x del borde derecho.
  function logo(doc, dataUrl, right, y, boxW, boxH) {
    if (window.pivotDrawLogo) return window.pivotDrawLogo(doc, dataUrl, right, y, boxW, boxH, "right");
    doc.addImage(dataUrl, "PNG", right - boxH, y, boxH, boxH);
  }

  // Cabecera de los informes: nombre del club en azul marino, subtítulo naranja, raya naranja y logo arriba a la derecha.
  // Devuelve la y donde puede empezar el contenido.
  function header(doc, o) {
    var mx = o.marginX, W = o.pageW, logoSize = o.logoSize || 46;
    // Logo dentro de una caja (alto 46, ancho hasta 2× el alto) respetando su proporción y alineado a la derecha:
    // un escudo cuadrado mide como siempre; un logo apaisado ya no queda diminuto dentro de un cuadrado.
    if (o.logo) { try { logo(doc, o.logo, W - mx, 24, logoSize * 2, logoSize); } catch (e) {} }
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor.apply(doc, COLORS.navy);
    doc.text(o.club || "PlayPivot", mx, 44);
    doc.setFontSize(11.5); doc.setTextColor.apply(doc, COLORS.accent);
    doc.text(o.subtitle || "", mx, 62);
    doc.setDrawColor.apply(doc, COLORS.accent); doc.setLineWidth(1.6);
    doc.line(mx, 72, W - mx, 72);
    return 94;
  }

  // Pie en todas las páginas: texto a la izquierda (o.left) y "Página n de N" a la derecha.
  // Opciones para fichas con diseño propio: o.y / o.marginX pueden ser un número o una función (nº de página) -> número;
  // o.from = primera página que lleva número (por ejemplo 2 para saltarse una portada; el total sigue contando todas).
  function finish(doc, o) {
    var n = doc.getNumberOfPages(), t = window._t || function (s) { return s; };
    var val = function (v, p, d) { return typeof v === "function" ? v(p) : (v === undefined ? d : v); };
    for (var p = o.from || 1; p <= n; p++) {
      doc.setPage(p);
      var by = val(o.y, p, o.pageH - 14), mx = val(o.marginX, p, 36);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor.apply(doc, COLORS.muted);
      var lines = Array.isArray(o.left) ? o.left : (o.left ? [o.left] : []);
      lines.forEach(function (s, i) { doc.text(s, mx, by - (lines.length - 1 - i) * 10); });
      doc.text(t("Page {n} of {total}", { n: p, total: n }), o.pageW - mx, by, { align: "right" });
    }
  }

  // ============================================================================
  // 3. SHEETS, TABLES AND TEXT
  // Column widths and texts that fit.
  // ============================================================================

  // Fichas con diseño propio (ejercicio 496,8×720, etc.): dibuja la ficha tal cual en una hoja A4, escalada sin deformar
  // y centrada, con un pequeño margen de seguridad para imprimir. Hay que llamar a sheetEnd(doc) al terminar la ficha.
  // Devuelve { s, x(v), y(v) } para pasar coordenadas de la ficha a coordenadas de la hoja (por ejemplo, para el pie).
  function sheetBegin(doc, W, H) {
    var pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
    var s = Math.min(pw / W, ph / H) * 0.97, ox = (pw - W * s) / 2, oy = (ph - H * s) / 2;
    doc.saveGraphicsState();
    doc.setCurrentTransformationMatrix(new doc.Matrix(s, 0, 0, s, ox, ph * (1 - s) - oy));
    return { s: s, ox: ox, oy: oy, x: function (v) { return ox + v * s; }, y: function (v) { return oy + v * s; } };
  }
  function sheetEnd(doc) { doc.restoreGraphicsState(); }

  // Todos los textos (cadenas) que hay dentro de un objeto/lista, para decidir si hace falta la fuente completa.
  function collectStrings(x, out, depth) {
    out = out || []; depth = depth || 0;
    if (x === null || x === undefined || depth > 6) return out;
    if (typeof x === "string") { out.push(x); return out; }
    if (Array.isArray(x)) { for (var i = 0; i < x.length && i < 5000; i++) collectStrings(x[i], out, depth + 1); return out; }
    if (typeof x === "object") { Object.keys(x).forEach(function (k) { if (k !== "diagram") collectStrings(x[k], out, depth + 1); }); }
    return out;
  }

  // Marca ✓ dibujada con dos líneas (sale igual en cualquier fuente). (x, y) = inicio y línea base del texto, size = cuerpo del texto.
  function check(doc, x, y, size) {
    var s = size * 0.62, x0 = x + 0.5, y0 = y - s * 0.45;
    doc.setLineWidth(Math.max(0.8, size * 0.12)); doc.setLineCap && doc.setLineCap("round");
    doc.line(x0, y0, x0 + s * 0.38, y0 + s * 0.42);
    doc.line(x0 + s * 0.38, y0 + s * 0.42, x0 + s * 1.05, y - s * 1.05);
  }

  // Recorta un texto con "…" para que quepa en maxW (con la fuente y tamaño ya puestos en doc).
  function fit(doc, text, maxW) {
    var s = String(text === null || text === undefined ? "" : text);
    if (doc.getTextWidth(s) <= maxW) return s;
    while (s.length > 1 && doc.getTextWidth(s + "…") > maxW) s = s.slice(0, -1);
    return s + "…";
  }

  // Ancho de cada columna según su contenido (cabecera incluida), repartido para llenar contentW sin salirse.
  // headers y rows (matriz de textos) ya como van a salir; hace falta tener puesta la fuente normal del cuerpo.
  function columnWidths(doc, headers, rows, contentW, pad) {
    pad = pad === undefined ? 12 : pad;
    var w = headers.map(function (h, i) {
      var m = doc.getTextWidth(String(h));
      rows.forEach(function (r) { m = Math.max(m, doc.getTextWidth(String(r[i] === null || r[i] === undefined ? "" : r[i]))); });
      return m + pad;
    });
    var sum = w.reduce(function (a, b) { return a + b; }, 0);
    if (sum <= contentW) { var extra = (contentW - sum) / w.length; return w.map(function (x) { return x + extra; }); }
    return w.map(function (x) { return x * contentW / sum; });
  }

  window.PivotPdf = { COLORS: COLORS, needsUnicode: needsUnicode, prepare: prepare, header: header, logo: logo, finish: finish, check: check, fit: fit, columnWidths: columnWidths, sheetBegin: sheetBegin, sheetEnd: sheetEnd, collectStrings: collectStrings };
})();
