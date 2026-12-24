# PlayPivot — prueba de humo X3 + prueba seria (5 dic 2026)

**Se sube el último** (después de lo de Supabase, si decides ejecutarlo). Es un paquete acumulado: incluye todo lo del paquete
«revisión global» y lo nuevo de hoy.

## Qué hay que subir
Todo lo de esta carpeta, respetando carpetas, al repositorio (28 archivos de la web + `database/step101…sql`).
`sw.js` sube la caché a v10 para que los navegadores recojan los cambios.

## Supabase (opcional, riesgo bajo, repetible)
`database/step101_referencias_del_mismo_club.sql` → SQL Editor → pegar → Run.
Cierra cuatro huecos bajos que solo se podían usar forzando llamadas a mano: un administrador del club A podía colgar estadísticas,
asistencia o «rivales» de un jugador/partido del club B dentro de datos del club A (no se podía LEER nada ajeno, solo ensuciar), y las
funciones de guardado en bloque eran ejecutables sin sesión (sin efecto, pero sobraba). No cambia nada del uso normal.

## Fallos de la app arreglados
1. **Entrenador fijado a un equipo veía el equipo equivocado al entrar** (Plantilla, Asistencia, Evaluación, Partido, Plan de temporada,
   Estadísticas, Entrenos y Jugadas elegían el primero por orden alfabético: un entrenador de U10 veía «Senior» vacío). Ahora arranca en su equipo.
   (`org-switcher.js` + las 8 páginas.)
2. **Panel, tablet (768 px):** el calendario ensanchaba la página y se salía por la derecha.
3. **Estadísticas, móvil:** con 20 partidos, las etiquetas del gráfico de evolución ensanchaban toda la página.
4. **legal-architecture.html:** el registro de aceptaciones de términos no cargaba nunca (consulta con una relación que no existe) y la tabla se salía en móvil.
5. **privacy-v2026-08-15.html:** dos errores de JavaScript al abrirla; **pivot-mobile.css:** la tabla de Plantilla desbordaba a 768 px.

## ⚠️ Lo importante que NO se arregla con este paquete
La carpeta `database/` del repositorio **no tiene los scripts de varias columnas y tablas que la app ya usa**: `players.guest` (step93),
`season_objectives` (step95/96), `training_feedback`, `training_exercise_feedback` y `replace_training_feedback` (step97), `data_notice_acks`
y `record_data_notice` (step98), `matches.match_number`, `matches.referee`, `match_player_stats.periods_sub` (y la versión de `replace_match_details`
que la guarda), además de step92 y step94. En tu Supabase real existen (por eso la app funciona), pero **si algún día hay que reconstruir la base
desde el repositorio, la app no arrancaría entera**. Copia a `database/` los scripts originales que ya tienes en tus zips anteriores.

Prueba de conexión Claude–GitHub
