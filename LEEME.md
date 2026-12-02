# Paquete 99 — Seguimiento «exactamente igual que Día de partido» (sustituye al 98)

Sube los 4 archivos a la raíz (`assessment.html`, `i18n.js`, `i18n-fr.js`, `i18n-es.js`). **Sin SQL.** Este paquete **sustituye al 98** (si ya subiste el 98, sube este encima: es lo mismo rehecho con el esquema de partidos).

## Cómo queda (tarjeta «Tracking / Seguimiento»)
Arriba de la tarjeta, los mismos menús que en Día de partido:
- **⬇ Exportar ▾ → Descargar plantilla de Excel**: un .xlsx con una fila por jugador activo (nombres ya puestos), una columna por prueba y una columna «Notas». Si el equipo ya tiene medidas usa **sus pruebas habituales** (con unidad: «Sprint (s)», «Tiros /15»); si no, 3 columnas de ejemplo. Lleva una hoja «Instrucciones».
- **⬆ Importar ▾**
  - **Importar tabla desde Excel**: lee la hoja de datos (salta «Instrucciones» y títulos sueltos), abre la tarjeta con la **vista previa** (emparejado de jugadores, fecha, nota; se guarda solo al pulsar Guardar).
  - **Pegar una tabla**: la tarjeta de siempre.
  - **🤖 Rellenar con IA**: abre la **tarjeta de IA** igual que en partidos: explicación, aviso de privacidad, **prompt visible** (con los nombres de tus jugadores y las pruebas del equipo), **«Copiar este prompt»**, caja **«Pega aquí la respuesta de la IA…»** y botón **«Rellenar desde la respuesta de la IA»**, que abre la vista previa. Con la guía «Qué hace esto» (sale sola la primera vez y se reabre con el enlace). Si tu IA puede crear archivos, le adjuntas la plantilla y cargas el .xlsx que te devuelva.
- El lector entiende también lo que suelen devolver las IA: tablas con `|` (markdown) y tablas dentro de un bloque de código (```).

## Otros arreglos incluidos
- `i18n.js`: los textos de ayuda (placeholders) de las cajas de texto grandes no se traducían nunca en ninguna página; ya se traducen (el contenido que escribe el usuario no se toca).
- Los paquetes 94–97 (editar/comparar/temporadas, recordar idioma, tablas centradas, barra en una línea) ya van dentro de este `assessment.html`.

## Probado
`t_assessment_bulk_help.js` (EN/FR/ES, base simulada y Excel reales): menús (se abren/cierran), plantilla (activos sin el inactivo, columnas del equipo o de ejemplo, hoja de instrucciones), importar Excel (abre la tarjeta sola, salta instrucciones, números y «8,8», «—», notas, «Max DeCaro»), Excel sin tabla / archivo no Excel, tabla markdown y bloque de código, tarjeta de IA (guía, copiar, respuesta vacía, buena, rara). Regresión: `t_assessment_bulk.js`, `t_assessment.js`, `t_assessment_edit_compare.js`, `t_assessment_seasons.js`, `t_assessment_lang.js`, `t_allpages.js` (todas las páginas) y `check_static.py` sin fallos. Revisadas capturas (menús, tarjeta de IA, barra del jugador y tablas de comparar) con los estilos reales.

## No hecho / ojo
- **«Importar desde una foto» (OCR) NO está** (elegiste dejarlo fuera: el OCR lee mal una tabla manuscrita y con la IA y foto lo hace mejor). Si lo quieres igual que partidos, es un paquete aparte.
- No probado con una IA real: el prompt está probado en contenido, no en cómo responde cada chat.
- El prompt está en inglés (como los de partidos y ejercicios); la IA conversa en tu idioma.
- Solo .xlsx/.xls. Las **notas 1–5 del radar** siguen sin importación por tabla.
- El botón «Rellenar desde una tabla» sigue también abajo y arriba (atajo de la tarjeta Jugador).
