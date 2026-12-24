# PlayPivot — Mini resumen del ejercicio (para el PDF de sesión)

## ⚠️ Orden: primero el SQL, luego las páginas
1. En Supabase, ejecuta `database/step102_exercise_summary.sql` (añade la columna `exercises.summary`; segura de correr varias veces; no toca ningún ejercicio existente).
2. Después sube todo a GitHub respetando las carpetas (la caché del móvil pasa a v17).

*(Si por despiste subes las páginas antes que el SQL: el editor de ejercicios guarda igualmente todo menos el mini resumen, pero el «cuaderno completo» en PDF fallará hasta que corras el SQL.)*

## Qué cambia
- **Campo nuevo «Mini resumen»** en el editor de ejercicios (encima de «Descripción»): una o dos frases cortas, máximo 240 caracteres. Se guarda con el ejercicio, se copia al duplicar / «empezar desde uno existente», lo recuerda el borrador automático y se ve en la ficha del ejercicio en la Biblioteca.
- **El prompt de IA de creación de ejercicios lo pide:** la plantilla de «Rellenar con IA» incluye ahora un bloque `SUMMARY:` (una o dos frases, máx. 200 caracteres, antes de `DESCRIPTION:`). Al pegar la respuesta, «Rellenar desde la respuesta de la IA» lo lee (también si la IA lo escribe como RÉSUMÉ / RESUMEN / MINI RESUMEN) y lo pone en su casilla. «Copiar mi último ejercicio» también lo incluye para que la IA mantenga el estilo.
- **PDF de la sesión (columna del programa):** por cada ejercicio sale, en este orden: 1) el **mini resumen**; 2) los **puntos clave** de esa sesión (los que escribe el entrenador, con su viñeta) si los hay; 3) las **variantes** de la sesión si las hay. Ahora los puntos clave **no sustituyen** al resumen: salen los dos.
- **Ejercicios anteriores** (sin mini resumen): sale el **principio de su descripción** (en gris, 2 líneas si además hay puntos clave o variantes, 3 si no), como hasta ahora. No hay que rellenar nada para que sigan funcionando; si quieres, puedes abrir un ejercicio antiguo y escribir su mini resumen cuando te apetezca.
- Pausas, partidos y texto libre no llevan resumen.
- Ayuda actualizada (crear ejercicio, rellenar con IA, exportar sesión) en ES/FR/EN.

## Comprobación hecha
- `tools/t_exercise_summary.js` (ES/FR/EN): campo y límite, SUMMARY en el prompt, lectura con alias en 3 idiomas, límite 240 al leer, «copiar mi último ejercicio», guardado en la columna `summary`, borrador.
- `tools/t_training_pdf_form.js` y `tools/t_pdf_sheets.js` (ES/FR/EN): el resumen se imprime y no la descripción; el ejercicio antiguo usa la descripción; los puntos clave salen a la vez; márgenes, solapes y páginas pares. Revisado a ojo.
- Batería completa sin fallos nuevos (solo los antiguos conocidos).
- Nota: una sesión de 7+ ejercicios con resumen, puntos clave y variantes en **todos** ellos puede no caber en una página de programa; lo que sobra pasa a una hoja de continuación (la letra baja sola hasta 7,5 pt antes de eso).

## Archivos
Nuevo: `database/step102_exercise_summary.sql`. Modificados: `exercises.html`, `library.html`, `training.html`, `pdf-sheets.js`, `sw.js`, `i18n-fr.js`, `i18n-es.js`, `help-en.js`, `help-fr.js`, `help-es.js`, `help-index.js`. En `tools/`: `t_exercise_summary.js` (nuevo), `t_training_pdf_form.js`, `t_pdf_sheets.js`, `pdf_sheets_cases.js`, `tools/i18n_src/exercise_summary.txt`.
(Este zip incluye también lo de la entrega anterior del PDF de sesión —formulario «después de la sesión»—, por si no la habías subido.)
