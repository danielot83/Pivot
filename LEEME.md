# Paquete 93 — Estadísticas: las medias por jugador dividían mal

Sube los 3 archivos a la raíz. **Sin SQL.** `i18n-fr.js` / `i18n-es.js` incluyen también los textos del paquete 92 (no pasa nada si ya los tenías).

## Qué pasaba (el caso de Leti)
La media de puntos/rebotes/faltas/tiros de cada jugador solo contaba los partidos donde su fila tenía **algún dato distinto de 0**. Un partido en el que estuvo **Presente y marcó 0** (fila de ceros, o sin fila) no entraba en el divisor, aunque sí contaba en MJ. Leti: MJ 3, total 2 puntos → salía 2 / 1 = **2,0** en vez de 2 / 3 = **0,7**. Afectaba a todos los jugadores con partidos de «0» (Peter Mattai, Patrick Rossier, Daniel Ortiz, Yann Antonetti… también salían inflados); los que anotaron en todos sus partidos (Fabien, Amadou, Alberto…) salían bien.

## Cómo queda
Para cada estadística, el divisor son los partidos que el jugador **jugó** (MJ: stats o Presente/Tarde) **en los que esa estadística se anotó para alguien**. Presente y 0 = 0 real, cuenta. Un partido donde **nadie** anotó esa estadística sigue sin contar (como antes). Minutos y periodos no cambian (sin dato = sin dato). Los **totales** no cambian. Texto de ayuda de la tabla actualizado (EN/FR/ES).

## Probado
`t_stats_avg_zero.js` (EN/FR/ES): Leti (1 canasta de 2 en un partido, fila de ceros en otro, sin fila en otro, y un 4.º partido sin estadísticas de nadie) → media 0,7, total 2, rebotes/faltas 0; Ana (anota siempre) sin cambios; un jugador solo convocado (ausente) no aparece; presente sin fila = 0. Comprobación estática y recorrido de todas las páginas, limpios. La tabla de `t_stats` en inglés sale idéntica a la anterior.

## Ojo: un dato raro de Leti (no es de código)
En tus capturas Leti tiene 2 PTS (canastas de 2) = 1 y 3 PTS = 1, o sea 5 puntos, pero «PTS» total = 2. Es una incoherencia en lo guardado: en algún partido hay un triple apuntado que no está en los puntos (o puntos mal puestos). Revisa sus partidos en Día de partido. (Nico Martin y Daniel Ortiz también tienen 2 y 1 puntos más que su desglose, lo cual es normal si en algún partido no se apuntó el desglose; el de Leti es al revés y no cuadra.)

## No hecho
- La **ficha del jugador (Plantilla)** y **Comparar** siguen con el criterio antiguo (solo filas con algún dato), así que ahí la media de Leti seguiría inflada. No los toqué porque no usan la asistencia; si quieres los alineo con esta lógica.
- Las medias pueden bajar respecto a lo que veías: es lo correcto, pero conviene saberlo.
