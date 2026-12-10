# Estadísticas: nuevo nombre y exportar a Excel / PDF (sw v21)

**Nombre:** «Estadísticas de partido» pasa a llamarse **«Estadísticas»** (en el menú lateral de todas las páginas, en el título de la página y en la pestaña del navegador; también «Statistics» / «Statistiques»).

**Exportar (al final de la página):** botón **⬇ Exportar ▾** con **Excel** y **PDF**, igual que en Plantilla, Asistencia o Partido. Exporta TODO lo del equipo y los partidos elegidos, tal como se ve en pantalla (mismas tablas y cifras):
- Resumen del equipo, lista de partidos (fecha, rival, local/visitante, marcador, resultado), medias de los jugadores, asistencia, equilibrio de minutos, comparar jugadores, de dónde vienen los puntos, márgenes, producción por minuto, equipo con y sin cada jugador y por rival.
- Excel: una hoja por bloque. PDF: A4 apaisado, con logo del club, cabecera y «Página n de N».
- No se incluyen los gráficos ni «Jugador partido a partido» (depende del jugador elegido).
- Los archivos siguen el idioma elegido y se llaman «Equipo_Temporada_estadisticas».

## Cómo subirlo
Copia el contenido de este zip en la raíz del repositorio (respetando carpetas, `tools/` incluida), sustituye los archivos y recarga con Ctrl+Shift+R. Sin SQL.

Archivos: `stats.html`, las páginas con el menú lateral (cambio del nombre), `i18n-fr.js`, `i18n-es.js`, `sw.js` (v21), `tools/t_stats_export.js` (test).
Nota: las dos versiones archivadas de la política de privacidad (`privacy-v2026-09-17*.html`) no se tocan.
