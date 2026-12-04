# PDFs, paquete 1 — piezas comunes + PDF de la Plantilla

Sube estos 7 ficheros a la raíz del repositorio de GitHub, **todos juntos en un solo commit**. No hay SQL ni nada que borrar. Después, Ctrl+F5.

## Qué cambia

**Piezas comunes (nuevas, `pdf-common.js` y `pdf-font.js`).** Es el estilo único de todos los PDFs: cabecera con el nombre del club en azul marino, subtítulo y raya en naranja, logo arriba a la derecha, y pie con «Página n de N». Los siguientes PDFs irán usándolo uno a uno; en este paquete solo lo usa la Plantilla.

**PDF de la Plantilla** (único PDF que cambia ahora):
- Los nombres con letras como Ł, Ř, Ş, Ș, Đ o en cirílico/griego ya salen bien (antes se perdían o salían cambiados). Para eso se usa la fuente Liberation Sans (licencia libre, mismas medidas que Helvetica). **Solo se descarga cuando algún texto la necesita** (unos 115 KB); si no, el PDF sale como siempre y no pesa más.
- La marca ✓ (Listo, Activo, Cotización) ya sale como un ✓ dibujado; antes salía como una comilla.
- Ninguna columna se sale del margen derecho: los anchos se ajustan al contenido y un texto muy largo se corta con «…».
- Cabecera como el resto de informes y pie con «Página 1 de 1».
- Sigue siendo A4 horizontal y una sola página.

Los demás PDFs no cambian en este paquete.

## Material de trabajo

`playpivot_pdf1_material_trabajo.zip` lleva la prueba `t_pdf_roster_style.js` para `tools/` (necesita poppler: `pdftotext` y `pdffonts`). No se sube a GitHub.
