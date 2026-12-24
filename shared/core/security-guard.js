/*
 * shared/core/security-guard.js
 *
 * Small browser protections, loaded first on every page: hides the site when another site shows it
 * inside a frame, moves to the secure address (https), deletes local drafts on log-out, and offers pivotToday() (today's date in local
 * time).
 */
// PlayPivot — pequeñas defensas del lado del navegador (se carga en <head>, antes que nada).
// 1) Anti-clickjacking: si alguien mete la web dentro de un <iframe> en otro sitio, se oculta.
//    (La defensa completa es la cabecera HTTP frame-ancestors / X-Frame-Options del servidor;
//    esto cubre el caso de que el servidor no la envíe.)
// 2) Al cerrar sesión se borran los borradores locales (ejercicio sin guardar, contador en
//    directo) para que en un ordenador compartido la siguiente persona no los vea.
(function () {
  // The server also answers on http://, where somebody on the same wifi could read or change the page.
  if (location.protocol === "http:" && /(^|\.)playpivot\.app$/.test(location.hostname)) { location.replace("https:" + location.href.slice(5)); return; }
  try {
    if (window.top !== window.self) {
      document.documentElement.style.display = "none";
      try { window.top.location = window.self.location; } catch (e) { /* sandbox: se queda oculto */ }
    }
  } catch (e) { document.documentElement.style.display = "none"; }

  function clearVolatile() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (/^(pivot_ex_draft_|pivot-live-)/.test(k)) localStorage.removeItem(k);
      });
      sessionStorage.removeItem("pivot_ex_sections");
    } catch (e) { /* sin almacenamiento: nada que borrar */ }
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("#logout-btn, .sidebar-logout-btn");
    if (b) clearVolatile();
  }, true);
})();

// Fecha de HOY en hora local, formato AAAA-MM-DD. (new Date().toISOString() da la fecha en UTC:
// entre las 00:00 y las 02:00 en España saldría el día anterior.)
window.pivotToday = function () {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
