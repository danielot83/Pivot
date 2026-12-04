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

  // Cabecera de los informes: nombre del club en azul marino, subtítulo naranja, raya naranja y logo arriba a la derecha.
  // Devuelve la y donde puede empezar el contenido.
  function header(doc, o) {
    var mx = o.marginX, W = o.pageW, logoSize = o.logoSize || 46;
    if (o.logo) { try { doc.addImage(o.logo, "PNG", W - mx - logoSize, 24, logoSize, logoSize); } catch (e) {} }
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor.apply(doc, COLORS.navy);
    doc.text(o.club || "PlayPivot", mx, 44);
    doc.setFontSize(11.5); doc.setTextColor.apply(doc, COLORS.accent);
    doc.text(o.subtitle || "", mx, 62);
    doc.setDrawColor.apply(doc, COLORS.accent); doc.setLineWidth(1.6);
    doc.line(mx, 72, W - mx, 72);
    return 94;
  }

  // Pie en todas las páginas: texto a la izquierda (o.left) y "Página n de N" a la derecha.
  function finish(doc, o) {
    var n = doc.getNumberOfPages(), t = window._t || function (s) { return s; };
    for (var p = 1; p <= n; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor.apply(doc, COLORS.muted);
      var lines = Array.isArray(o.left) ? o.left : (o.left ? [o.left] : []);
      lines.forEach(function (s, i) { doc.text(s, o.marginX, o.pageH - 14 - (lines.length - 1 - i) * 10); });
      doc.text(t("Page {n} of {total}", { n: p, total: n }), o.pageW - o.marginX, o.pageH - 14, { align: "right" });
    }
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

  window.PivotPdf = { COLORS: COLORS, needsUnicode: needsUnicode, prepare: prepare, header: header, finish: finish, check: check, fit: fit, columnWidths: columnWidths };
})();
