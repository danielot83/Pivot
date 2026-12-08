# PlayPivot — PDFs, ronda 1: errores reales

**No hay SQL.** Sube todo a GitHub respetando las carpetas (la caché del móvil pasa a v13).

## Qué cambia en cada PDF
- **Ficha de sesión**: los objetivos ya no se salen de su caja (2 líneas con letra legible; si no caben enteros, el texto completo va a la página 2). La nota sale como 5 estrellas dibujadas (antes «***--»). Si hay asistencia anotada, junto a «Joueurs» sale «N presentes».
- **Ficha de ejercicio** (Ejercicios, Biblioteca y sesión): dificultad con 3 estrellas iguales; variantes numeradas 1., 2.…; no se imprimen los diagramas vacíos (si no hay ninguno dibujado se mantienen los huecos).
- **Hoja de partido** (con datos): marcador oficial grande arriba, lugar y árbitro; si un equipo está todo a cero sale «Estadísticas sin introducir» y «—» en vez de ceros; dorsal sin rellenar = «—»; columnas de marcas (Convocado/Presente/Titular) vacías no se imprimen. La hoja en blanco no cambia.
- **Balance de temporada**: las filas ya no se parten (cabecera y primeras filas juntas, la última fila no queda sola y se repite la cabecera en la página siguiente); columnas vacías ocultas (p. ej. «Sesiones objetivo»); «Thème principal de chaque séance» pasa a «Thèmes dominants des séances» con nota (suman >100 %); nota que explica el cálculo del % de minutos; los avisos de objetivos ya no se repiten en «À surveiller». Corregido un fallo: una línea salía con el estilo de la cabecera al cambiar de página.
- **Presencias**: fechas 25.08; «Ent» para entrenamiento (en ES el partido pasa a «Par»: «P» era también Presente); leyenda arriba; columnas Presente / Ausente / % por jugador y total de presentes por fecha.
- **Plantilla**: columna vacía (p. ej. Género) oculta; pie con «16 jugadores · 15 activos · 1 inactivo · 1 sin dorsal»; dorsal vacío «—».
- **Escudos**: se recorta el margen transparente/blanco y se dibuja sin deformar, así un escudo con mucho margen (p. ej. Palinzards) ya no se ve más pequeño que otro.

## Sobre las cuentas del balance
Los «165 minutos» y el «No definido 0,5 %» son coherentes: el % se calcula sobre **minutos-tema** (un ejercicio con 3 temas cuenta completo en cada uno), no sobre los 875 minutos. Ahora el PDF lo explica.

## Archivos
Páginas: `attendance.html`, `roster.html`, `match.html`, `season.html`, `training.html`, `exercises.html`, `library.html`, `play_design.html`, `assessment.html`, `pdf-common.js`, `lazy-libs.js`, `i18n-fr.js`, `i18n-es.js`, `sw.js`. En `tools/`: pruebas nuevas (`t_pdf_review_round1.js`, `t_pdf_logo.js`) y fuentes de traducción.

## Próximas rondas (acordadas)
2) Diseño común (cabeceras, pies, colores) · 3) A4 horizontal rediseñando cada hoja · 4) Informes enriquecidos (gráficos, parciales, QR…).
