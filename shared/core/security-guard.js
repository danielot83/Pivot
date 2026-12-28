/*
 * shared/core/security-guard.js
 *
 * Small browser protections, loaded first on every page: hides the site when another site shows it
 * inside a frame, moves to the secure address (https), closes the session of a
 * device that has not been used for 30 days, asks for the code from the phone when it is missing (pivotHasPhoneCode), deletes local drafts on log-out, and offers pivotToday() (today's date in local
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

  // A forgotten phone or computer does not stay open for ever. This runs before the connection is created, so taking the
  // saved session away is enough. The log in page reads pivotSessionExpired to say why.
  var SEEN = "pivot_last_seen", LIMIT = 30 * 24 * 60 * 60 * 1000;
  function checkSession() {
    try {
      var keys = Object.keys(localStorage).filter(function (k) { return /^sb-.+-auth-token$/.test(k); });
      if (!keys.length) { localStorage.removeItem(SEEN); return; }
      var seen = Number(localStorage.getItem(SEEN));
      if (seen && Date.now() - seen > LIMIT) {
        keys.forEach(function (k) { localStorage.removeItem(k); }); localStorage.removeItem(SEEN);
        sessionStorage.setItem("pivot_session_expired", "1");
        return true;
      }
      localStorage.setItem(SEEN, String(Date.now()));
    } catch (e) { /* no storage: there is no saved session either */ }
  }
  checkSession();
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && checkSession()) location.reload(); });
  try {
    window.pivotSessionExpired = sessionStorage.getItem("pivot_session_expired") === "1";
    if (/login\.html$/.test(location.pathname)) sessionStorage.removeItem("pivot_session_expired");
  } catch (e) { window.pivotSessionExpired = false; }

  // Everybody gives a code from their phone when they log in (step106). Whoever is in with only the password goes back to the
  // Log in page, which asks for it. This saves an empty page; the lock is in the database.
  window.pivotHasPhoneCode = function (session) {
    try { return JSON.parse(atob(session.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal === "aal2"; } catch (e) { return false; }
  };
  try {
    var saved = Object.keys(localStorage).filter(function (k) { return /^sb-.+-auth-token$/.test(k); }).map(function (k) { return JSON.parse(localStorage.getItem(k)); })[0];
    if (saved && saved.access_token && /\/modules\/(?!login|legal|help|landing)[\w-]+\//.test(location.pathname) && !window.pivotHasPhoneCode(saved)) location.replace(location.pathname.replace(/\/modules\/.*/, "/modules/login/login.html"));
  } catch (e) { /* a session that can't be read: Supabase will say */ }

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
