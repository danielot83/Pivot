/*
 * shared/pdf/lazy-libs.js
 *
 * Downloads the heavy Excel and PDF libraries only when somebody exports or imports. Use: if (!(await
 * pivotLoadLib("xlsx"))) return;
 */
/* PlayPivot — carga las librerías pesadas (Excel y PDF) solo cuando hacen falta.
 *
 * Antes se descargaban (unos 420 KB comprimidos) en cuanto abrías Partido, Plantilla,
 * Asistencia, Evaluación o Temporada, aunque solo quisieras mirar datos. Ahora se bajan
 * la primera vez que pulsas Exportar o Importar, y se quedan cargadas hasta cerrar la página.
 *
 * Uso:  await pivotLoadLib("xlsx")   o   await pivotLoadLib("jspdf")   (y "pdfcommon" para las piezas comunes de los PDFs)
 * Devuelve la librería lista (true). Si no hay red y no se puede bajar, avisa con un mensaje
 * y devuelve false: quien llama debe parar sin hacer nada más:
 *     if (!(await pivotLoadLib("xlsx"))) return;
 */
(function () {
  var HERE = ((document.currentScript && document.currentScript.src) || "").replace(/[^\/]*$/, ""); // carpeta de este archivo (shared/pdf/)
  var LIBS = {
    xlsx: { url: HERE + "../vendor/xlsx.full.min.js", ready: function () { return !!window.XLSX; } },
    jspdf: { url: HERE + "../vendor/jspdf.umd.min.js", ready: function () { return !!(window.jspdf && window.jspdf.jsPDF); } },
    // Reads a PDF (the official match sheet). It is a module: imported, not put in the page.
    pdfread: { url: HERE + "../vendor/pdf.min.js", module: function (m) { window.pdfjsLib = m; m.GlobalWorkerOptions.workerSrc = HERE + "../vendor/pdf.worker.min.js"; }, ready: function () { return !!window.pdfjsLib; } },
    // Piezas propias de los PDFs (mismo origen): cabecera/pie comunes y, solo si hace falta, la fuente con alfabeto completo.
    pdfcommon: { url: HERE + "pdf-common.js", ready: function () { return !!window.PivotPdf; } },
    pdffont: { url: HERE + "pdf-font.js", ready: function () { return !!window.PIVOT_PDF_FONT; } },
    // Fichas A4 apaisado a doble cara (ejercicio y sesión): se carga solo al exportarlas.
    pdfsheets: { url: HERE + "pdf-sheets.js", ready: function () { return !!window.PivotSheets; } }
  };
  var inflight = {};
  // cors = true: con CORS el service worker puede guardar la copia y exportar luego sin conexión.
  // Si por lo que sea el navegador la rechaza con CORS, se reintenta sin CORS (funciona igual, solo que sin copia sin conexión).
  function inject(lib, cors) {
    if (lib.module) return import(lib.url).then(lib.module);
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = lib.url;
      if (cors) s.crossOrigin = "anonymous";
      s.onload = function () { lib.ready() ? resolve() : reject(new Error("lib not ready")); };
      s.onerror = function () { s.remove(); reject(new Error("load failed")); };
      document.head.appendChild(s);
    });
  }
  function load(lib) {
    return inject(lib, true)
      .catch(function () { return inject(lib, false); })
      .catch(function () { return new Promise(function (r) { setTimeout(r, 800); }).then(function () { return inject(lib, false); }); }); // último intento por si fue un fallo puntual de red
  }
  window.pivotLoadLib = function (name) {
    var lib = LIBS[name];
    if (!lib) return Promise.resolve(false);
    if (lib.ready()) return Promise.resolve(true);
    if (!inflight[name]) {
      inflight[name] = load(lib)
        .then(function () { return true; })
        .catch(function () { delete inflight[name]; return false; });
    }
    return inflight[name].then(function (ok) {
      if (!ok) {
        var msg = "Couldn't load the export tool. Check your connection and try again.";
        try { var t = typeof window._t === "function" ? window._t(msg) : msg;
          if (typeof window.pivotAlert === "function") window.pivotAlert(t); else window.alert(t); } catch (e) {}
      }
      return ok;
    });
  };
})();

/* Logos en los PDFs (2026-12-08): los escudos suelen venir en un cuadrado con mucho margen transparente o blanco, así que
 * el dibujo visible salía más pequeño que el de otro club. pivotTrimLogo recorta ese margen (si lo hay) y
 * pivotDrawLogo lo pinta dentro de una caja sin deformarlo. Todos los PDFs pasan por estas dos funciones. */
(function () {
  window.pivotTrimLogo = function (canvas) {
    try {
      var w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
      var d = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4, a = d[i + 3];
        if (a > 24 && !(d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return canvas.toDataURL("image/png");
      var m = Math.round(Math.max(w, h) * 0.01); x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
      var cw = x1 - x0 + 1, ch = y1 - y0 + 1;
      if (cw * ch > w * h * 0.92 || cw < w * 0.1 || ch < h * 0.1) return canvas.toDataURL("image/png"); // casi sin margen, o recorte absurdo: se deja tal cual
      var c2 = document.createElement("canvas"); c2.width = cw; c2.height = ch;
      c2.getContext("2d").drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
      return c2.toDataURL("image/png");
    } catch (e) { return canvas.toDataURL("image/png"); }
  };
  // align: "left" (x = borde izquierdo de la caja), "center" (x = centro) o "right" (x = borde derecho). La imagen se centra en la caja.
  window.pivotDrawLogo = function (doc, url, x, y, boxW, boxH, align) {
    var w = boxH, h = boxH;
    try { var p = doc.getImageProperties(url); if (p && p.width && p.height) { var ar = p.width / p.height; w = Math.min(boxW, boxH * ar); h = w / ar; } } catch (e) {}
    var bx = align === "right" ? x - boxW : align === "center" ? x - boxW / 2 : x;
    var ix = align === "right" ? x - w : align === "center" ? x - w / 2 : bx + (align === "boxcenter" ? (boxW - w) / 2 : 0);
    doc.addImage(url, "PNG", ix, y + (boxH - h) / 2, w, h);
  };
})();

// Logo of a club, ready for a PDF, or null. The file is called logo.png but holds a WEBP image, which jsPDF paints as a
// black stain: the browser opens it and it is saved again as a real PNG.
window.pivotClubLogo = async function (orgId, file) {   // file: another picture of the club, such as "teams/Name.png"
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/logos/${orgId}/${file || "logo.png"}`);
    if (!res.ok) return null;
    const bmp = URL.createObjectURL(await res.blob());
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || img.width; canvas.height = img.naturalHeight || img.height;
          canvas.getContext("2d").drawImage(img, 0, 0);
          resolve(window.pivotTrimLogo(canvas));
        } catch (e) { resolve(null); }
        URL.revokeObjectURL(bmp);
      };
      img.onerror = () => { URL.revokeObjectURL(bmp); resolve(null); };
      img.src = bmp;
    });
  } catch (e) { return null; }
};
