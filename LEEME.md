# Paquete 97 — Evaluación: comparar entre temporadas

Sube `assessment.html`, `i18n-fr.js` e `i18n-es.js` a la raíz. **Sin SQL.** Los textos FR/ES incluyen también los de paquetes anteriores (no pasa nada si ya los tenías).

En «Comparar jugadores» (Evaluación):

## Jugadores de otras temporadas/equipos
- **Medidas del seguimiento**: nuevo selector **«Jugadores de»**: *este equipo, esta temporada* (por defecto), *este equipo, todas las temporadas* (p. ej. la U10 de este año junto a la del año pasado, cada jugador con su temporada en el nombre) y cada otra temporada/equipo del club (con el nº de jugadores).
- **Radar**: el selector de jugador ahora agrupa por temporada/equipo, así que puedes superponer, por ejemplo, a Ana de hoy y a Ana del año pasado (cada una con la fecha de evaluación que elijas).

## Evolución de un jugador (pestaña nueva)
Eliges un jugador (viene el que tienes seleccionado arriba) y ves:
- **Radar** con la última evaluación de cada temporada (hasta las 3 más recientes).
- Tabla con **todas** sus evaluaciones por fecha (media por sector y TOT).
- Tabla de **medidas por temporada** (la última de cada temporada) con la **Variación** entre las dos últimas temporadas que tienen valor.

## Cómo se unen las temporadas (importante)
En la base de datos, cada temporada es **una fila distinta** del jugador (como al «Copiar jugadores de otra temporada», que crea uno nuevo). Para unirlas se usa el **nombre y apellido** (sin mayúsculas ni tildes: «Perez» = «Pérez»). Si a un jugador se le escribió distinto un año (o cambió el nombre), no se enlaza. Solo cuenta el mismo club.

## Probado
`t_assessment_seasons.js` (EN/FR/ES, base simulada): selector de grupos, equipo en todas las temporadas, otro equipo, radar con jugadores de dos temporadas, evolución (última de cada temporada, orden, variación, medida de una sola temporada sin variación inventada, jugador sin datos, jugador de otro club excluido), HTML en apellidos sin ejecutarse, reapertura. Regresión: `t_assessment_edit_compare.js`, `t_assessment.js`, `t_assessment_bulk.js`, `t_assessment_lang.js` (EN/FR/ES) y `check_static.py` sin fallos.

## No hecho
- No hay forma de enlazar a mano a dos jugadores que se llamen distinto (haría falta un identificador de persona en la base, es decir SQL; si lo quieres, lo propongo aparte).
- Sin «mejor/peor»: igual que en la tabla de equipo, tú decides (en un sprint baja = mejora).
- Los datos de otras temporadas se leen con las mismas reglas de acceso que el resto; solo lo he probado con una base simulada, conviene una prueba real con un jugador que tenga datos en dos temporadas.
- Si el club tuviera más de 5.000 jugadores en total, la lista de temporadas se recortaría (no es el caso normal).
