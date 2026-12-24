# shared/ — lo que usan varios módulos

| Carpeta | Qué hay |
|---|---|
| `styles/` | `pivot.css` (colores, tarjetas, diálogos), `pivot-mobile.css`, `team-bar.css` |
| `navigation/` | Menú lateral y avisos (`sidebar-widgets.js`), club (`org-switcher.js`), equipos (`team-tree.js`, `edit-team.js`), menús desplegables, lista de módulos |
| `i18n/` | `i18n.js` y los diccionarios francés y español (se añaden textos con `tools/i18n/add_i18n.py`) |
| `pdf/` | `lazy-libs.js` (carga Excel y PDF bajo demanda), piezas comunes, fichas A4 y fuente |
| `basketball/` | Pista y diagramas, categorías de ejercicios, estadísticas medidas, datos de ejemplo |
| `core/` | Seguridad, diálogos, direcciones de las páginas (`routes.js`), aviso de datos personales, versión de los términos, modo sin conexión |
| `images/` | Logos, iconos y foto de portada |

Reglas para no romper rutas:
- Un script que necesite otro archivo de su propia carpeta usa `HERE + "archivo.js"` (ver `i18n.js`), nunca `"./archivo.js"`:
  `./` se resuelve desde la página, no desde el script.
- Si añades un archivo que deba funcionar sin conexión, ponlo en la lista `CORE` de `sw.js` y sube el número de `CACHE`.
- Después, `npm run smoke`.
