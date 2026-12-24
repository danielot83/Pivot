# PlayPivot — Estadísticas: jugador partido a partido, con % del equipo

**No hay SQL.** Sube todo a GitHub respetando las carpetas (la caché del móvil pasa a v15).

## Qué cambia
En **Estadísticas → pestaña Jugadores** hay una tarjeta nueva, **«Jugador partido a partido»**, justo debajo de «Medias de los jugadores».

- Eliges un jugador con los botones (por defecto, el máximo anotador) y ves **una fila por cada partido que ha jugado**, por orden de fecha: fecha, rival (vs / @), resultado y sus números.
- **Debajo de cada número, en gris, el % que supone del equipo en ese partido.**
  - **Puntos:** ÷ el **marcador oficial** del partido. Si el partido no tiene marcador, se usa la suma de puntos apuntados a los jugadores.
  - **Resto de estadísticas** (rebotes, asistencias, faltas, minutos, tiros…): ÷ la suma apuntada a todos los jugadores en ese partido.
- Al final, dos filas: **Total** (suma del jugador y su % sobre todos esos partidos juntos) y **Media** (media por partido y media de los % de cada partido).
- **«—»** = esa estadística no se apuntó en ese partido (no se cuenta como 0 ni entra en las medias).
- Casilla **«Mostrar % del equipo»** para ver solo los números (se recuerda en ese navegador).
- Las columnas que salen siguen lo que hayas marcado en **«Columnas ▾»** de Medias de los jugadores, y respeta el filtro «Partidos incluidos».
- Todo en ES / FR / EN. Ficha de ayuda nueva en el Centro de ayuda (Partidos → Estadísticas).

## Comprobación hecha
Prueba automática nueva `tools/t_stats_player_matches.js` (EN/FR/ES): filas por partido y orden, % con marcador oficial (30 de 60 = 50 %), % sin marcador (suma de jugadores), estadística no medida = «—», Total y Media, cambio de jugador, casilla de %, tarjeta solo en la pestaña Jugadores, sin errores de JS. Revisada a ojo en pantalla. Batería completa sin fallos nuevos (solo los antiguos conocidos: t_stats, t_en_regress*, t_shot).

## Archivos
Modificados: `stats.html`, `sw.js`, `i18n-fr.js`, `i18n-es.js`, `help-en.js`, `help-fr.js`, `help-es.js`, `help-index.js`. En `tools/`: `t_stats_player_matches.js` y las traducciones en `tools/i18n_src/stats_player_matches.txt`.
