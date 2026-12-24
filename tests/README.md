# tests/ — pruebas (no se publican)

Nada de esto toca Supabase ni la web real: cada prueba abre la app en un navegador con una base de datos simulada.

## Una sola vez
```
npm install
npx playwright install chromium
```

## Lanzarlas (desde la raíz del repositorio)
| Orden | Qué hace |
|---|---|
| `npm run smoke` | Humo: archivos que faltan, sintaxis, y abrir todas las páginas en en/fr/es |
| `npm test` | Todo |
| `node tests/run.js roster` | Solo lo que tenga «roster» en la ruta |
| `node tests/run.js match es` | Lo de partido, solo en español |

Las de PDF (`roster-pdf`, `pdf-sheets`, `stats-export`) necesitan además `pdftotext` (poppler).

## Carpetas
- `smoke/` — ¿abre todo sin errores?
- `modules/<módulo>/` — pruebas de cada módulo.
- `shared/` — lo común: diálogos, menús, menú lateral, idiomas, fichas PDF.
- `helpers/` — `harness.js` (navegador + base de datos simulada), `known-issues.js` (fallos conocidos pendientes).
- `archive/` — dos pruebas antiguas que no se pueden ejecutar: comparan con una copia (`snapshot_pre_i18n`) que no está en el repositorio.

Algunas pruebas antiguas solo imprimen lo que ven y no comprueban el resultado: fallan si hay un error de JavaScript, pero no si un dato sale mal.
