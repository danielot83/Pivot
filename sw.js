/* PlayPivot service worker — "abrir sin conexión".
   Estrategia: red primero (así siempre ves la versión nueva si hay internet) y,
   si falla la red, la última copia guardada. Solo se guardan ficheros de la propia
   app (y la librería de los textos legales antiguos, de cdn.jsdelivr.net). Los datos (Supabase) NUNCA se guardan:
   sin conexión la app abre, pero no carga ni guarda datos hasta volver la red. */
const CACHE = "playpivot-shell-v64"; // v23: los módulos empiezan a mudarse a modules/ (compare) y routes.js; v22: lo común pasa a la carpeta shared/; v21: «Estadísticas de partido» pasa a llamarse «Estadísticas» y se puede exportar a Excel/PDF (stats.html, menú lateral, i18n); v20: el selector de idioma de la biblioteca pasa a la barra de botones (junto a «Nuevo cuaderno»); v19: selector de idioma (chips Todo/EN/FR/ES); v18: la fila de la biblioteca enseña los botones EN/FR/ES aunque el filtro de idioma esté puesto (library.html); v17: mini resumen del ejercicio (exercises.html, library.html, training.html, pdf-sheets.js); v16: ficha de sesión con formulario «después de la sesión» y descripción en el programa; v15: estadísticas, jugador partido a partido (stats.html); v14: fichas PDF A4 apaisado a doble cara (pdf-sheets.js); v13: PDFs revisados (logo recortado, presencias, partido, balance, plantilla); v12: texto libre, vídeo, feedback; v11: ayuda nueva (help.js/help.css/help-index.js/help-en|fr|es.js); v10: equipo fijado del entrenador, calendario y gráfico en móvil; v9: fecha de hoy en hora local (security-guard.js) y cabecera/pie homogéneos; v8: añade pdf-common.js (piezas comunes de los PDFs); v7: lazy-libs.js (Excel/PDF bajo demanda)
const CORE = ["./modules/dashboard/dashboard.html", "./modules/dashboard/dashboard.css", "./modules/dashboard/dashboard.js", "./modules/roster/roster.html", "./modules/roster/roster.css", "./modules/roster/roster.js", "./modules/attendance/attendance.html", "./modules/attendance/attendance.css", "./modules/attendance/attendance.js", "./modules/training/training.html", "./modules/training/training.css", "./modules/training/training.js", "./modules/match/match.html", "./modules/match/match.css", "./modules/match/match.js",
  "./modules/stats/stats.html", "./modules/stats/stats.css", "./modules/stats/stats.js", "./modules/exercises/exercises.html", "./modules/exercises/exercises.css", "./modules/exercises/exercises.js", "./modules/library/library.html", "./modules/library/library.css", "./modules/library/library.js", "./modules/play-design/play_design.html", "./modules/play-design/play_design.css", "./modules/play-design/play_design.js", "./modules/play-library/play_library.html", "./modules/play-library/play_library.css", "./modules/play-library/play_library.js", "./modules/assessment/assessment.html", "./modules/assessment/assessment.css", "./modules/assessment/assessment.js",
  "./modules/settings/settings.html", "./modules/settings/settings.css", "./modules/settings/settings.js", "./modules/compare/compare.html", "./modules/compare/compare.css", "./modules/compare/compare.js", "./modules/season/season.html", "./modules/season/season.css", "./modules/season/season.js", "./modules/help/help.html", "./modules/help/help-page.css", "./modules/help/help-page.js", "./modules/help/help.js", "./modules/help/help.css", "./modules/help/help-index.js", "./modules/help/help-en.js", "./modules/help/help-fr.js", "./modules/help/help-es.js", "./shared/styles/pivot.css", "./shared/styles/layout.css", "./shared/fonts/sora-400.woff2", "./shared/fonts/sora-700.woff2", "./shared/core/pivot-dialog.js", "./shared/styles/team-bar.css", "./shared/styles/pivot-mobile.css", "./shared/i18n/i18n.js", "./shared/i18n/i18n-fr.js",
  "./shared/i18n/i18n-es.js", "./shared/navigation/menu-dropdown.js", "./shared/navigation/modules-grid.js", "./shared/navigation/org-switcher.js", "./shared/navigation/sidebar-widgets.js", "./shared/navigation/team-tree.js", "./shared/navigation/edit-team.js", "./shared/navigation/team-page.js", "./shared/navigation/steps.js", "./shared/player-card/player-card.js", "./shared/player-card/player-card.css", "./shared/player-card/player-private.js", "./shared/customize/customize.js", "./shared/customize/customize.css", "./shared/navigation/sidebar.js", "./shared/core/page-common.js", "./shared/basketball/assessment-criteria.js",
  "./modules/match/official-sheet.js", "./shared/basketball/court-diagram.js", "./shared/basketball/court-editor.js", "./shared/basketball/court-editor.css", "./shared/basketball/exercise-categories.js", "./shared/core/terms-version.js", "./shared/core/password.js", "./shared/core/ai.js", "./shared/core/phone-code.js", "./shared/core/data-notice.js", "./shared/core/security-guard.js", "./shared/core/routes.js", "./shared/core/analytics.js", "./shared/core/sw-register.js", "./shared/basketball/example-data.js", "./shared/vendor/supabase.js", "./shared/vendor/jspdf.umd.min.js", "./shared/vendor/xlsx.full.min.js", "./shared/vendor/gif.js", "./shared/vendor/gif.worker.js", "./shared/pdf/lazy-libs.js", "./shared/pdf/pdf-common.js", "./shared/pdf/pdf-sheets.js", "./shared/basketball/stat-measured.js", "./manifest.json", "./shared/images/favicon-192.png",
  "./shared/images/favicon-32.png", "./shared/images/playpivot-logo.png", "./shared/images/playpivot-logo-negativo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.allSettled(CORE.map((u) => c.add(new Request(u, { cache: "reload" }))));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("playpivot-shell-")).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const ours = url.origin === self.location.origin;
  if (!ours && url.hostname !== "cdn.jsdelivr.net") return; // Supabase y demás: directo a la red
  // Solo ficheros estáticos de la app; nunca el rastreo de Matomo (cada visita tiene URL distinta y
  // llenaría la caché) ni nada que no sea html/js/css/imagen/json.
  if (ours && (url.pathname.indexOf("/analytics/") !== -1 || !/\.(?:html|js|css|png|jpe?g|webp|svg|ico|json|woff2?)$/i.test(url.pathname) && url.pathname !== "/" && !url.pathname.endsWith("/"))) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      // Código y diseño propios: preguntar siempre al servidor si han cambiado (si no, contesta «igual» y no se descargan). Sin esto, el navegador
      // podría juntar una página nueva con su código antiguo durante horas.
      const res = await fetch(ours && /\.(?:js|css)$/i.test(url.pathname) ? new Request(req, { cache: "no-cache" }) : req);
      if (res && res.ok && (res.type === "basic" || res.type === "cors")) c.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") {
        // Dirección antigua (/dashboard.html, que es la que abre la app ya instalada): ir a la carpeta donde vive ahora.
        const file = url.pathname.split("/").pop(), old = new URL(file, self.registration.scope).pathname === url.pathname;
        const now = old && file && CORE.find((u) => u.endsWith("/" + file) && u.startsWith("./modules/"));
        if (now) return Response.redirect(new URL(now, self.registration.scope).href + url.search, 302);
        return new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>PlayPivot</title><body style='font-family:system-ui;padding:40px;text-align:center'><h2>You're offline</h2><p>This page was not saved on this device yet. Open it once with internet and it will be available offline next time.</p><p><a href='" + new URL("modules/dashboard/dashboard.html", self.registration.scope).href + "'>Dashboard</a></p>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      return Response.error();
    }
  })());
});
