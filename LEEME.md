# Paquete 95 — Evaluación: recuerda el idioma

Sube `assessment.html` a la raíz. **Sin SQL, sin cambios de traducción.**

## Qué pasaba
Cada evaluación nueva volvía a salir en inglés («Language» = English), aunque la anterior fuera en francés o español.

## Cómo queda
- El idioma elegido se **recuerda (por club, en este navegador)**: se guarda al cambiar el selector y también al guardar la evaluación. La siguiente evaluación nueva sale con ese idioma.
- Una evaluación ya guardada se abre con **su** idioma, como antes. Si no hay nada recordado, sale «English».

## Probado
`t_assessment_lang.js` (EN/FR/ES, base simulada; va en el zip de material): por defecto en, recuerda fr al elegirlo, recuerda es al guardar, abrir una existente respeta la suya, valor corrupto -> en. `t_assessment.js`, `t_assessment_edit_compare.js` y `check_static.py` sin fallos.

## No hecho
- El recuerdo es **por navegador/dispositivo** (no se guarda en la base de datos): en otro móvil o navegador empieza otra vez en inglés.
- «Quién puede verla» (visibilidad) sigue volviendo a «equipo» en cada evaluación nueva; si quieres que también se recuerde, es el mismo cambio.
