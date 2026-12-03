# Estadísticas nuevas — pestaña «Análisis»

Sube estos 3 ficheros a la raíz del repositorio de GitHub, en un solo commit, como las otras veces. **No hay nada que ejecutar en Supabase** y no se borra nada. Cuando termine el despliegue, recarga con Ctrl+F5.

Ficheros: `stats.html`, `i18n-es.js`, `i18n-fr.js`.

## Qué verás

En Estadísticas hay una pestaña nueva, **Análisis**, entre Jugadores y Rivales, con cuatro tarjetas:

1. **De dónde vienen los puntos.** Una barra con el reparto del equipo entre tiros libres, dobles y triples (y «sin desglosar» si el marcador oficial tiene más puntos de los que suman los tiros apuntados). Debajo, lo mismo jugador por jugador. Usa solo los partidos donde se apuntaron tiros metidos (1PM/2PM/3PM).
2. **Márgenes y partidos igualados.** Margen medio cuando ganáis y cuando perdéis, récord en partidos igualados (diferencia de 5 o menos), cuántas veces ganáis o perdéis por 15 o más, récord en casa y fuera (según lo marcado en cada partido) y los últimos 5 resultados con su diferencia.
3. **Producción por minuto.** Puntos, rebotes, asistencias y faltas por 10 o por 40 minutos (botones arriba a la derecha). Solo cuentan los partidos donde se apuntaron los minutos del jugador, y solo se muestran jugadores con al menos 20 minutos apuntados: con menos, la cifra se dispara y engaña.
4. **El equipo con y sin cada jugador.** Margen medio y porcentaje de victorias en los partidos en que jugó frente a los que se perdió. Hace falta que haya al menos 3 partidos de cada tipo, con marcador final y con asistencia o estadísticas apuntadas. Es una comparación, no una prueba de que el jugador sea la causa: el rival o quién más jugó pueden explicar mucho.

Sigue las mismas reglas que el resto de la página: una estadística solo cuenta en los partidos donde alguien la apuntó (un 0 por defecto no se toma como dato), y «jugó» es tener estadísticas reales o estar Presente/Tarde.

## Lo que no hace (todavía)

- Porcentajes de tiro: la app solo guarda tiros metidos, no intentados.
- Estadísticas de los tiros del rival: la pantalla del partido no las recoge.
- Gráfico de tendencia suavizada: lo dejo para cuando veas estas tarjetas y me digas si lo echas de menos.

## Material de trabajo

`playpivot_estadisticas_material_trabajo.zip` lleva la prueba automática (`t_stats_analysis.js`) para la carpeta `tools/`. No se sube a GitHub.
