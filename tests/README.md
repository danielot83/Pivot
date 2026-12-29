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
| `npm test` | Todo, menos el robot de botones |
| `npm run buttons` | Robot que pulsa todos los botones y enlaces de todas las páginas, en 3 vueltas (unos 8 minutos): administrador en inglés, entrenador en francés, administrador en el móvil en español |
| `npm run live` | Humo de la web publicada (solo mira): archivos iguales, páginas que abren, protecciones del servidor. Después de cada publicación |
| `node tests/smoke/buttons.test.js es roster` | El robot, solo en una página |
| `node tests/run.js roster` | Solo lo que tenga «roster» en la ruta |
| `node tests/run.js match es` | Lo de partido, solo en español |

Las de PDF (`roster-pdf`, `pdf-sheets`, `stats-export`) necesitan además `pdftotext` (poppler).

## Carpetas
- `smoke/` — ¿abre todo sin errores? `first-look` mira lo que se ve al entrar en cada página; `same-look` mira que todas las páginas tengan el mismo aspecto; `duplicates` avisa si se copia código; `bad-connection` corta la conexión y comprueba que nada a medio leer se guarda encima; `hostile-text` mete código malicioso en todos los textos; `security` busca claves olvidadas, código de fuera y puertas abiertas; `live` mira la web publicada (con `npm run live`).
- `database/` — crea una copia vacía de la base en este ordenador y la ataca con cuentas inventadas: `bash tests/database/run.sh` (necesita PostgreSQL; no toca Supabase).
- `modules/<módulo>/` — pruebas de cada módulo.
- `shared/` — lo común: diálogos, menús, menú lateral, idiomas, fichas PDF, y exportar e importar archivos.
- `helpers/` — `harness.js` (navegador + base de datos simulada), `full-club.js` (un club completo inventado), `known-issues.js` (fallos conocidos pendientes).
- `archive/` — dos pruebas antiguas que no se pueden ejecutar: comparan con una copia (`snapshot_pre_i18n`) que no está en el repositorio.

Algunas pruebas antiguas solo imprimen lo que ven y no comprueban el resultado: fallan si hay un error de JavaScript, pero no si un dato sale mal.
