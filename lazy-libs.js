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
  var LIBS = {
    xlsx: { url: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", ready: function () { return !!window.XLSX; } },
    jspdf: { url: "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js", ready: function () { return !!(window.jspdf && window.jspdf.jsPDF); } },
    // Piezas propias de los PDFs (mismo origen): cabecera/pie comunes y, solo si hace falta, la fuente con alfabeto completo.
    pdfcommon: { url: "./pdf-common.js", ready: function () { return !!window.PivotPdf; } },
    pdffont: { url: "./pdf-font.js", ready: function () { return !!window.PIVOT_PDF_FONT; } }
  };
  var inflight = {};
  // cors = true: con CORS el service worker puede guardar la copia y exportar luego sin conexión.
  // Si por lo que sea el navegador la rechaza con CORS, se reintenta sin CORS (funciona igual, solo que sin copia sin conexión).
  function inject(lib, cors) {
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
