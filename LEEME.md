# Paquete 98 — Seguimiento desde una tabla: plantilla Excel, cargar Excel y ayuda de IA

Sube los 4 archivos a la raíz (`assessment.html`, `i18n.js`, `i18n-fr.js`, `i18n-es.js`). **Sin SQL.**

## Qué hay nuevo en «Rellenar el seguimiento desde una tabla»
La tarjeta ahora explica las **tres formas** de rellenarlo y trae tres botones (igual que en Día de partido):

1. **Descargar plantilla de Excel** — un .xlsx con una fila por jugador activo del equipo (nombres ya puestos), una columna por prueba y una columna «Notas». Si el equipo ya tiene medidas, las columnas son **sus pruebas habituales** (las más usadas primero, con su unidad: «Sprint (s)», «Tiros /15»); si no, 3 columnas de ejemplo. Incluye una hoja «Instrucciones».
2. **Cargar archivo Excel** — lee la primera hoja con datos (salta la de «Instrucciones» y títulos sueltos encima), la convierte en la tabla de texto —que ves en el cuadro y puedes editar— y la lee con el mismo lector de siempre: vista previa, emparejado de nombres, fecha y nota, y solo se guarda al pulsar Guardar. También sirve un Excel que te devuelva la IA.
3. **Copiar instrucción para la IA** — copia un prompt (en inglés, como los demás) que lleva **los nombres de tus jugadores** y las pruebas que el equipo ya usa; le dice a la IA que vaya paso a paso, pregunte lo que no esté claro (con opciones con letra para elegir jugador), no invente nada y devuelva solo la tabla (tabuladores, unidad en la cabecera) o el .xlsx relleno. Le das tus datos (foto, notas, otra hoja…) y pegas su respuesta, o cargas su Excel.

Además, el lector entiende ahora lo que suelen devolver las IA: **tablas con `|` (markdown)** y tablas **dentro de un bloque de código** (```), no solo lo copiado de Excel.

## Arreglo extra (todas las páginas)
Los textos de ayuda dentro de las cajas de texto grandes (placeholders de `<textarea>`, p. ej. «Pega aquí la tabla…») **no se traducían nunca** y salían en inglés; `i18n.js` ya los traduce (el contenido que escribe el usuario no se toca). Solo cambian los que tienen traducción en el diccionario.

## Probado
`t_assessment_bulk_help.js` (EN/FR/ES, base simulada, Excel reales generados con la librería): plantilla (jugadores activos, sin el inactivo; columnas del equipo o de ejemplo; hoja de instrucciones), cargar Excel (hoja de instrucciones primero, título suelto, números y «8,8», «—», notas, «Max DeCaro»), guardar, Excel sin tabla / archivo que no es Excel, tabla markdown y bloque de código, prompt con nombres y pruebas. Regresión: `t_assessment_bulk.js`, `t_assessment.js`, `t_assessment_edit_compare.js`, `t_allpages.js` (todas las páginas, EN/FR/ES) y `check_static.py` sin fallos.

## No hecho / ojo
- No he probado con una IA real: el prompt está probado en su contenido, no en cómo responde cada chat; si alguna IA devuelve otro formato, lo normal es pedirle «solo la tabla, con tabuladores».
- El prompt está en inglés (como los de ejercicios y partidos); la IA conversa en tu idioma.
- Solo se aceptan .xlsx/.xls (no .csv). Las **notas 1–5 de la evaluación** (radar) siguen sin importación por tabla: esto es solo para el Suivi.
- Un nombre que no esté en el equipo queda «sin jugador» y hay que elegirlo a mano en la vista previa (como antes).
