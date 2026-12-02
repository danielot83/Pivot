# Paquete 94 — Evaluación: modificar lo que ya existe y comparar jugadores

Sube los 3 archivos a la raíz (`assessment.html`, `i18n-fr.js`, `i18n-es.js`). **Sin SQL.** Los textos en francés/español incluyen también los del paquete 92.

## 1. Si ya hay una evaluación, se modifica (no se duplica)
- Al crear una evaluación nueva en una **fecha en la que ese jugador ya tiene otra**, sale un aviso con el botón **«Abrirla para modificarla»**.
- Si aun así guardas, te pregunta antes («¿guardar como adicional?»); Cancelar no guarda nada.
- Arriba del formulario pone si estás en **«Nueva evaluación»** o **«Modificando la evaluación del [fecha]»**, y en la lista de evaluaciones pasadas cada fila muestra **✎ Editar**.

## 2. Suivi (medidas): modificar
- Cada medida tiene un botón **✎**: la fila pasa a campos (fecha, resultado, nota) con Guardar / Cancelar. Si mueves la medida a una fecha donde ese criterio ya tiene otra, lo rechaza.
- Al **pegar una tabla**, las medidas que ya existen ese día (mismo jugador, criterio y unidad) se **actualizan** en vez de saltarse (casilla marcada por defecto; desmarcada = se saltan como antes). Si el valor es el mismo, no se toca. El resumen lo cuenta aparte.

## 3. Comparar jugadores (botón «Comparar jugadores»)
- **Medidas del seguimiento:** una fila por jugador, una columna por criterio, con la última medida de cada uno (o la de una fecha que elijas). Clic en una cabecera para ordenar (dos clics = al revés); los que no tienen dato quedan siempre al final con «—». Fondo de barra proporcional al máximo de la columna. Botón **Exportar a Excel**.
- **Evaluaciones (radar):** hasta 3 jugadores superpuestos (cada uno con su fecha, por defecto la última), con la tabla de medias por sector y TOT.

## Probado
`t_assessment_edit_compare.js` (EN/FR/ES, con Supabase simulado): aviso de fecha repetida, abrir, confirmar/cancelar, ✎ de medidas (guardar, cancelar, choque de fecha, resultado vacío), comparación (columnas, orden, fecha concreta, Excel, HTML en nombres sin ejecutarse), radar 2–3 jugadores, cierre al cambiar de equipo. `t_assessment_bulk.js` actualizado (actualizar / saltar / sin cambios), `t_assessment.js`, `check_static.py` y `t_allpages.js` sin fallos.

## No hecho / ojo
- **Criterio y unidad de una medida no se pueden editar** (agrupan la medida); si te equivocaste, bórrala y créala.
- La tabla comparativa **no dice qué es «mejor»** (en un sprint gana el número bajo, en tiros el alto): ordenas tú.
- Solo probado con una base simulada; conviene una prueba real con un par de jugadores (editar una medida y comparar).
- Importar las notas 1–5 desde tabla/Excel y la plantilla Excel + IA siguen sin hacer (te lo propuse; tú decides).
- La ficha del jugador (Plantilla) y Comparar equipos siguen con la media antigua (ver paquete 93).
