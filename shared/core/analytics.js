/*
 * shared/core/analytics.js
 *
 * Visit statistics (Matomo, on PlayPivot's own server, without cookies). One file for every page.
 */
// Estadísticas de visitas (Matomo, en el propio servidor de PlayPivot). Un solo archivo para todas las páginas.
var _paq = window._paq = window._paq || [];
/* tracker methods like "setCustomDimension" should be called before "trackPageView" */
_paq.push(['disableCookies']);   // sin cookies de analítica (promesa de la política de privacidad, P9)
_paq.push(['trackPageView']);
_paq.push(['enableLinkTracking']);
(function() {
  var u="//playpivot.app/analytics/matomo/";
  _paq.push(['setTrackerUrl', u+'matomo.php']);
  _paq.push(['setSiteId', '1']);
  var d=document, g=d.createElement('script'), s=d.getElementsByTagName('script')[0];
  g.async=true; g.src=u+'matomo.js'; s.parentNode.insertBefore(g,s);
})();
