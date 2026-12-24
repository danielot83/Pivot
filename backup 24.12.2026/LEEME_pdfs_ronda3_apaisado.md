# PlayPivot — PDFs, ronda 3: fichas A4 apaisado a doble cara

**No hay SQL.** Sube todo a GitHub respetando las carpetas (la caché del móvil pasa a v14).

## Qué cambia
Las **fichas de ejercicio** y las **fichas de sesión** pasan a **A4 horizontal (297×210 mm)** y son **dos páginas (recto y verso) para una sola hoja a doble cara**. Misma orientación, mismo logo, franja de marca fina y mismo estilo en las dos caras. No es el PDF antiguo girado: el contenido está repartido a propósito.

- **Ficha de ejercicio** — *Recto:* logo del club, número y nombre grandes, categorías y edades, dificultad (estrellas), material, objetivos principales, descripción completa y variantes. *Verso:* los diagramas, **solo los que existen**, lo más grandes posible (uno solo → casi toda la hoja; varios → se reparten según su forma: media pista, pista vertical, pista completa) y el espacio que sobra queda como **observaciones técnicas** con líneas para escribir a mano. Sin ningún diagrama: una pista vacía para dibujar a mano.
- **Ficha de sesión** — *Recto:* equipo y categoría, fecha, nº de sesión, entrenadores, duración, jugadores (y «N presentes»), **programa cronológico** (nombre, duración y minuto de inicio/fin de cada ejercicio, puntos clave y variantes), categorías trabajadas y material necesario, más una caja de notas. *Verso:* **objetivos pedagógicos completos**, lista de **asistencia** (con las presencias marcadas; sin plantilla, casillas en blanco), **comentarios** tras la sesión (con la valoración en estrellas) e **ideas para la próxima sesión**, con líneas para escribir a mano debajo del texto impreso.
- **Cuaderno de ejercicios (Biblioteca) y libro completo (Entrenamiento)**: portada apaisada con el **índice en su reverso**, y después una ficha de dos páginas por ejercicio / sesión. «PDF de esta sesión» con «Incluir las fichas de ejercicios» añade al final la ficha de cada ejercicio (también recto/verso).
- **Aviso de impresión** (ES/FR/EN) junto a los botones de exportar (Ejercicios, Biblioteca → ejercicio y cuaderno, Entrenamiento → menú Exportar y libro) y como mensaje al terminar de generar: «Imprimir en A4 horizontal, a doble cara, volteando por el borde corto» / «Conseil d'impression : A4 paysage, recto-verso, retourner sur les bords courts.»

## Cómo se adapta al contenido
- Los textos largos se parten en varias líneas; las cajas miden lo que ocupa su texto (una descripción corta no deja una caja gigante vacía).
- La letra se elige sola: la mayor que deja todo legible (de 13 a 9 pt). Si la descripción es larga y los objetivos cortos, las variantes pasan a la columna izquierda para dar más ancho a la descripción.
- Nada se encoge hasta ser ilegible: si una ficha **extremadamente larga** no cabe en dos páginas, se añade una **pareja de páginas de continuación** (siempre un número par, para no descuadrar la doble cara; la segunda página de la pareja, si hace falta, es de notas).
- Programa de sesión con muchos ejercicios: se llena la página 1 y el resto sigue en páginas de continuación con la cabecera de tabla repetida.

## Dos arreglos que vienen de regalo
- Las casillas de **Ajustes → PDF** (edad, categorías, material, objetivos, dificultad) **ahora sí se aplican** a las fichas de ejercicio (antes se guardaban pero los PDFs las ignoraban).
- Los diagramas usan el **tipo de pista que tenga guardado cada ejercicio** (media/vertical/completa). Entrenamiento ahora lee el ejercicio completo («*») para disponer de ese dato.

## Comprobación hecha
Se generaron y revisaron a ojo (en ES, FR y EN) estos casos: descripción corta, descripción larga, varios objetivos largos, un único diagrama (media pista, vertical y pista completa), tres diagramas, cinco diagramas, sin diagramas, variantes largas, ejercicio extremo (páginas extra), sesión con pocos ejercicios, con muchos, sin plantilla y con comentarios largos / extremos. La prueba automática `tools/t_pdf_sheets.js` repite esos casos y comprueba: todas las páginas A4 apaisado, número de páginas par, ningún texto fuera de margen ni pisando a otro, y que aparecen los textos clave.

## Archivos
Nuevo: `pdf-sheets.js` (el diseño de las fichas; se carga solo al exportar). Modificados: `exercises.html`, `library.html`, `training.html`, `lazy-libs.js`, `sw.js`, `i18n-fr.js`, `i18n-es.js`, `help-en.js`, `help-fr.js`, `help-es.js`, `help-index.js` (fichas de ayuda de exportar ejercicio / cuaderno / sesión actualizadas). En `tools/`: `t_pdf_sheets.js`, `pdf_sheets_cases.js`, `_pdf_sheets.js` (generan los PDFs de prueba), `t_library.js` (ahora puede volcar los PDFs) y las traducciones nuevas en `tools/i18n_src/`.

## Próximas rondas (acordadas)
2) Diseño común del resto de PDFs (partido, temporada, presencias, plantilla, evaluación, jugadas) · 3b) pasarlos a horizontal · 4) Informes enriquecidos (gráficos, parciales, QR…).
