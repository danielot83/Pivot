# Paquete 96 — Evaluación: tablas de comparar centradas y barra del jugador en una línea

Sube `assessment.html` a la raíz. **Sin SQL, sin cambios de traducción.**

## 1. Tablas de «Comparar jugadores» centradas
Los números (de la tabla de medidas y de la de medias del radar) ahora quedan **centrados bajo su cabecera**; antes iban pegados a la derecha de columnas muy anchas. El nombre del jugador sigue a la izquierda.

## 2. Barra del jugador en una sola línea
Selector de jugador + «+ Nueva medición de seguimiento» + «Rellenar el seguimiento desde una tabla» + «Comparar jugadores» + «+ Nueva evaluación» caben ahora en una fila (botones algo más compactos). Si la ventana es estrecha (móvil, tablet, ventana pequeña) pasan a otra línea como antes, para no desbordar.

## Probado
Medido en español con un nombre largo («Arthur Amândio Lhopitallier»): una línea cuando la tarjeta tiene ≥ 920 px, envuelve por debajo. Captura revisada de las dos tablas. `t_assessment_edit_compare.js` (EN/FR), `t_assessment.js` y `check_static.py` sin fallos.

## No hecho
- Con la barra en una línea, el selector queda más estrecho (~150 px): el nombre largo se ve cortado en el selector cerrado (se lee entero al abrirlo). Si prefieres verlo entero, hay que quitar un botón o acortar sus textos.
- (3) **Comparar entre temporadas: no hecho todavía**, a la espera de que me digas cómo lo quieres.
