/*
 * shared/core/routes.js
 *
 * The map of the site: which folder each page lives in. From JavaScript always link with
 * pivotUrl("roster.html?x=1"). The deployment also reads this list to keep the old addresses working,
 * so never remove an entry.
 */
// PlayPivot — dónde está cada página. ÚNICO sitio donde se apunta la carpeta de un módulo.
// En JavaScript, para enlazar a una página: pivotUrl("roster.html?x=1#y") (vale desde cualquier carpeta).
// En el HTML, rutas relativas normales: las corrige tools/move-page.js al mover un módulo.
(function () {
  var ROOT = ((document.currentScript && document.currentScript.src) || "").replace(/shared\/core\/routes\.js.*$/, "");
  // Páginas que ya viven en su módulo. Las que no salen aquí siguen en la raíz.
  var PAGES = {
    "login.html": "modules/login/login.html",
    "dashboard.html": "modules/dashboard/dashboard.html",
    "match.html": "modules/match/match.html",
    "stats.html": "modules/stats/stats.html",
    "module.html": "modules/landing/module.html",
    "privacy.html": "modules/legal/privacy.html",
    "legal-architecture.html": "modules/legal/legal-architecture.html",
    "privacy-v2026-09-17-final.html": "modules/legal/privacy-v2026-09-17-final.html",
    "privacy-v2026-09-17.html": "modules/legal/privacy-v2026-09-17.html",
    "privacy-v2026-08-15.html": "modules/legal/privacy-v2026-08-15.html",
    "privacy-archive.html": "modules/legal/privacy-archive.html",
    "help.html": "modules/help/help.html",
    "training.html": "modules/training/training.html",
    "season.html": "modules/season/season.html",
    "assessment.html": "modules/assessment/assessment.html",
    "roster.html": "modules/roster/roster.html",
    "play_design.html": "modules/play-design/play_design.html",
    "exercises.html": "modules/exercises/exercises.html",
    "library.html": "modules/library/library.html",
    "settings.html": "modules/settings/settings.html",
    "attendance.html": "modules/attendance/attendance.html",
    "play_library.html": "modules/play-library/play_library.html",
    "compare.html": "modules/compare/compare.html",
  };
  window.pivotUrl = function (page) {
    var m = /^(?:\.\/)?([^?#]*)(.*)$/.exec(String(page));
    return ROOT + (Object.prototype.hasOwnProperty.call(PAGES, m[1]) ? PAGES[m[1]] : m[1]) + m[2];
  };
})();
