# Ayuda rehecha: Centro de ayuda + panel en cada pantalla (2026-12-07)

**Sin SQL.** Descomprime y sube todo a GitHub (main) tal cual; el despliegue FTP ya ignora `tools/` y los `.md`.

## Qué cambia
- **Centro de ayuda (`help.html`)**: inicio con buscador, 7 temas (Empezar, Mi equipo, Partidos, Entrenamiento, Jugadas, Club y cuenta, ¿Algo no funciona?), lo más preguntado, glosario y **Primeros pasos** automático (se tacha solo según lo que ya hayas creado: equipo, ejercicio, entrenamiento, asistencia, partido).
- **Botón «?» en cada pantalla** → panel lateral con las guías de ESA pantalla + buscador + «¿Algo no funciona aquí?». Atajo: tecla `?`.
- **106 fichas cortas** (tarea → pasos) en EN/FR/ES, actualizadas con lo nuevo (importar con IA, contador en directo, comparador, Modo pista, cuadernos, etc.).
- **«Llévame ahí»**: cada ficha tiene un botón que abre la pantalla correspondiente y va señalando cada paso (abre solo los menús y pestañas necesarios). Flechas ←/→ y Esc.
- **Buscador instantáneo**: tolera acentos, plurales y erratas; entiende sinónimos («pasar lista», «asistencia», «sin conexión»…).
- **Glosario + ⓘ**: 12 términos (círculos de compartir, objetivo principal, convocado, OT…) con un ⓘ junto al texto en las pantallas.
- Se quitan las cajas de ayuda antiguas de las 14 pantallas.
- `sw.js` incluye los archivos nuevos (la caché sube sola).

## Corrección (misma entrega)
- Constructor de entrenamientos: los ⓘ ya no descuadran la fila de «Detalles de la sesión» (van dentro de la etiqueta del campo) y todos los campos de esa fila quedan a la misma altura.
- Los ⓘ responden al clic aunque la pantalla tenga sus propios manejadores de clic.

## Archivos
Nuevos: `help.js`, `help.css`, `help-index.js`, `help-en.js`, `help-fr.js`, `help-es.js`.
Modificados: `help.html`, `sw.js` y las 14 pantallas (dashboard, roster, attendance, assessment, season, match, stats, compare, exercises, library, training, play_design, play_library, settings).

## Cómo editar la ayuda
Los textos viven en `tools/helpwork/src/*.txt` (un bloque por ficha, EN/FR/ES juntos). Después:
`python3 tools/helpwork/gen_help.py <carpeta_app>` regenera `help-index.js` y `help-en/fr/es.js` (no editarlos a mano). El generador valida que existan los ids de pantalla usados por «Llévame ahí».

## Cómo probar
Abre cualquier pantalla → «?» → busca «asistencia» → abre una ficha → «Llévame ahí». Prueba también `help.html`. Pruebas automáticas: `tools/t_help.js` (en/fr/es).
