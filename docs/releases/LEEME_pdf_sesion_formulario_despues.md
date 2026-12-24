# PlayPivot — PDF de sesión: alineación, descripción y formulario «después de la sesión»

**No hay SQL.** Sube todo a GitHub respetando las carpetas (la caché del móvil pasa a v16).
Este zip incluye también las traducciones y la ayuda de la entrega anterior (estadísticas «jugador partido a partido»): si ya subiste aquella, no pasa nada, son ficheros más completos que los sustituyen.

## 1. Alineación del programa (recto)
La tabla del programa estaba mal centrada: tiempo y círculo con el número iban en el centro de la fila, pero el nombre del ejercicio quedaba arriba. Ahora **el nombre y el detalle van centrados en vertical con la hora y el número**.

## 2. Descripción corta en el programa
La columna de la derecha del programa pasa a llamarse «Descripción, puntos clave y variantes». Si el ejercicio de la sesión **tiene puntos clave o variantes, salen esos** (lo que quieres remarcar hoy). Si **no tiene ninguno, sale un resumen de la descripción del ejercicio** (máx. 3 líneas, con «…» si es más larga, en gris). Así la columna no queda vacía y el entrenador sabe de qué va cada ejercicio sin abrir la ficha. Las pausas, partidos y texto libre no llevan descripción.

## 3. El verso: formulario «Después de la sesión» con las mismas preguntas de la app
Arriba a la derecha del verso, en lugar de la caja de comentarios sola, hay ahora un formulario con casillas que **copia exactamente lo que se pregunta en «Post-session feedback» de la app** (mismos textos, traducidos):
- **Preguntas rápidas:** ¿respetasteis los tiempos?, ¿se alcanzó el objetivo principal?, ¿entendieron las explicaciones a la primera?, ¿se vio mejora?, intensidad.
- **Energía y actitud del grupo** (1–5), **duración real** (minutos) e **incidencias** (material, pista, pocos jugadores, retraso, lesiones, tiempo).
- **¿Cómo fue cada ejercicio?:** una fila por ejercicio con **Funcionó / Ajustar / Quitar** y, si hay que ajustarlo o quitarlo, los **motivos** numerados (demasiado fácil, demasiado difícil, explicación larga, poco tiempo, colas, falta material, no los enganchó, nivel del grupo; la leyenda va encima).
- Las estrellas de valoración pasan a la cabecera de este bloque.
- **Si la sesión ya tiene respuestas guardadas en la app, salen marcadas con una aspa naranja** (como la asistencia); si no, la hoja sale en blanco para rellenarla a mano. Lo mismo en el cuaderno completo.
- Debajo siguen **Comentarios** e **Ideas para la próxima sesión**, con líneas para escribir a mano.
- La hoja se adapta: con pocos ejercicios, las filas son más holgadas; con muchos, se compactan; si aun así no caben, los ejercicios que sobran pasan a una página de continuación (siempre par, para no descuadrar el doble cara).

**Qué hay que saber:** como el formulario ocupa sitio, a los comentarios e ideas escritos a máquina les caben unas **4–6 líneas entre los dos** en la hoja; si escribes más, lo que sobra continúa en una hoja extra (no se pierde nada).
Sobre «si se ha hecho / no se ha hecho»: en la app no existe ese estado por ejercicio (solo Funcionó / Ajustar / Quitar), y la hoja de papel copia la app para que lo que se apunta a mano sea lo mismo que se guarda. Si quieres «No se hizo» como cuarta opción, habría que añadirlo en la app (y sería un cambio de SQL): dímelo.

## Comprobación hecha
- `tools/t_pdf_sheets.js` (ES/FR/EN) con casos nuevos: sesión con formulario relleno/en blanco, sin formulario, muchos ejercicios, comentarios largos; todas A4 apaisado, páginas pares, ningún texto fuera de margen ni pisado por otro.
- `tools/t_training_pdf_form.js` (ES/FR/EN): exporta desde la pantalla real de Entrenamiento y comprueba que salen las preguntas traducidas, los veredictos y la descripción.
- Revisado a ojo en ES, FR y EN. Batería completa sin fallos nuevos (solo los antiguos conocidos).

## Archivos
Modificados: `pdf-sheets.js`, `training.html`, `sw.js`, `i18n-fr.js`, `i18n-es.js`, `help-en.js`, `help-fr.js`, `help-es.js`, `help-index.js`. En `tools/`: `t_pdf_sheets.js`, `pdf_sheets_cases.js`, `t_training_pdf_form.js` y `tools/i18n_src/pdf_session_form.txt`.
