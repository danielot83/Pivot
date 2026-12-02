# Paquete 92 — Evaluación de jugadores: rellenar el Seguimiento (Suivi) pegando una tabla

Sube los 3 archivos a la raíz. **Sin SQL** (usa la tabla `player_tracking_entries` del step74, la misma del botón «+ Añadir medida»).

## Cómo se usa
1. En *Evaluación de jugadores*, botón **«Rellenar el seguimiento desde una tabla»** (arriba, junto a «+ Nueva medida de seguimiento») o **«Rellenar desde una tabla»** dentro de la tarjeta Seguimiento.
2. Copia la tabla de Excel/Google Sheets y pégala. **Primera fila = nombres de columna; primera columna = jugador.** La unidad va en el nombre de la columna: «Sin balón (s)» → criterio *Sin balón*, unidad *s*; «Tiros /15» → criterio *Tiros*, unidad */15*. Una columna llamada «Notas» (o Note/Remarque…) se guarda como nota de cada medida de esa fila. Un título suelto encima de la tabla se salta.
3. Elige la **fecha** (hoy por defecto) y, si quieres, una **nota común** para todas las medidas. Pulsa **«Leer la tabla»**.
4. **Vista previa** antes de guardar: puedes corregir criterio y unidad de cada columna, desmarcar columnas, y cambiar el jugador asignado a cada fila. Un resumen te dice cuántas medidas se guardan y qué se salta.
5. **«Guardar las medidas»**: una medida fechada por jugador y columna, todas de una vez (todo o nada).

## Reglas
- Celda vacía, «—» o «-» = **sin medida** (no se guarda como 0). Un **0 real sí se guarda**.
- Lo que no es un número (p. ej. «3*») se **salta y se avisa**; nunca se inventa.
- Comas decimales válidas («8,3», «12,08»).
- Jugadores: nombre completo igual (sin tildes, en cualquier orden) o nombre parecido si hay **un único** candidato («Ezio» → Ezio Alba). Si hay duda (dos «Lucas») **no adivina**: la fila queda sin jugador y la eliges tú en el desplegable. Filas sin ningún valor (Lucas Riva, Marco Varini en tu tabla) se descartan.
- **No duplica**: si ya existe esa medida (mismo jugador + criterio + unidad + fecha) se salta y se cuenta en el resumen. Si no puede comprobarlo, no guarda.
- Límites por pegado: 300 filas, 40 columnas, 1000 medidas.
- Cambiar de equipo cierra la tarjeta.

## Probado
Con tu tabla de «Evaluación U10 — Resumen general» (con título, comas, guiones y nombres sueltos): 76 medidas para 16 jugadores, y casos de error (vacío, sin separadores, sin cabecera), dos Lucas, nombre desconocido, celda no numérica, nombre repetido, columna Notas, duplicado ya guardado, unidad editada, columna desmarcada, HTML en nombres/cabeceras (no se ejecuta), fallo de la base de datos. EN/FR/ES sin textos sin traducir. Regresión de Evaluación, comprobación estática y recorrido de todas las páginas, limpios.

## No hecho / a tener en cuenta
- **Tu segunda tabla (notas 1–5: Tiro, Lay-up, PD, At. 1c1…) no se mete aún** en las evaluaciones: elegiste solo Seguimiento. Se puede añadir con el mismo cuadro de pegado.
- Probado con una base **simulada**, no con tu Supabase real: conviene hacer una primera prueba con 2–3 jugadores.
- Un mismo jugador en dos filas: la segunda queda sin jugador (la ves en el resumen).
- Los criterios se agrupan por nombre **y unidad**: «Tiros» con «/15» no se junta con un «Tiros» antiguo con otra unidad.
- La comprobación de XSS con mi arnés contaminado no he podido repetirla en esta sesión (se perdió el material); sí hay una prueba de HTML en nombres y cabeceras.
