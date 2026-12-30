# shared/ — lo que usan varios módulos

| Carpeta | Qué hay |
|---|---|
| `styles/` | `pivot.css` (colores y las piezas comunes: título, botones, tarjetas, campos y diálogos; ninguna página lleva su copia), `pivot-mobile.css`, `team-bar.css`, `layout.css` (menú lateral y barra de arriba) |
| `navigation/` | Menú lateral y avisos (`sidebar-widgets.js`), club (`org-switcher.js`), equipos (`team-tree.js`, `edit-team.js`), menús desplegables, lista de módulos |
| `i18n/` | `i18n.js` y los diccionarios francés y español (se añaden textos con `tools/i18n/add_i18n.py`) |
| `pdf/` | `lazy-libs.js` (carga Excel y PDF bajo demanda), piezas comunes, fichas A4 y fuente |
| `vendor/` | librerías escritas por otros (datos, PDF, Excel, GIF), con su versión y licencia |
| `customize/` | «Personalizar»: cada persona oculta partes de una página o enlaces del menú |
| `player-card/` | La ficha del jugador: el nombre con su icono, la ventana y su PDF, igual en todas las páginas |
| `basketball/` | Pista y diagramas, categorías de ejercicios, estadísticas medidas, datos de ejemplo |
| `core/` | Seguridad, diálogos, direcciones de las páginas (`routes.js`), aviso de datos personales, versión de los términos, modo sin conexión |
| `images/` | Logos, iconos y foto de portada |

Reglas para no romper rutas:
- Un script que necesite otro archivo de su propia carpeta usa `HERE + "archivo.js"` (ver `i18n.js`), nunca `"./archivo.js"`:
  `./` se resuelve desde la página, no desde el script.
- Si añades un archivo que deba funcionar sin conexión, ponlo en la lista `CORE` de `sw.js` y sube el número de `CACHE`.
- Después, `npm run smoke`.

## In English: what each file does, and whether it works

Code used by several modules: a change here affects all of them. Checked on 2026-12-24 (the meaning of the marks is explained in every module's README).

| File | What it does | Status |
|---|---|---|
| `basketball/assessment-criteria.js` | The 36 assessment criteria and the average of a sector | ✅ Result checked |
| `basketball/court-diagram.js` | Draws the court (measures of the FIBA rules, logo of the team in the centre, name on one side), players and movements, on screen and as a picture for the PDF | ✅ Result checked |
| `basketball/court-editor.js`, `court-editor.css` | Drawing with the mouse or the finger, the same in exercises and plays: numbers by themselves, card of each element, move, undo | ✅ Result checked |
| `basketball/exercise-categories.js` | Exercise categories and their icons | ✅ Result checked |
| `basketball/example-data.js` | Example teams (Bulls, Celtics) | ✅ Result checked |
| `basketball/stat-measured.js` | Tells a real zero from "nobody wrote it down" | ✅ Result checked |
| `core/page-common.js` | Connection, small helpers, message at the bottom, the user's club, loading attendance | ✅ Result checked |
| `core/pivot-dialog.js` | Confirm, ask and warn windows; notices that close by themselves | ✅ Result checked |
| `core/routes.js` | Which folder each page lives in; keeps the old addresses working | ✅ Result checked |
| `core/password.js` | Rule for a new password (12, capital and small letters, numbers) and "Let PlayPivot suggest one" | ✅ Result checked |
| `core/ai.js` | Asking the AI function of Supabase, and dictating with the microphone | ✅ Result checked with a pretend OpenAI and microphone |
| `core/phone-code.js` | Second lock: a code from the phone, with its first set-up. Used to go in, by the personal data and to change the password | ✅ Result checked with an invented Supabase |
| `core/sw-register.js, sw.js (root)` | Works without internet | ✅ Result checked |
| `core/data-notice.js` | Notice about minors' data before saving real players | 🖱️ Used, no errors |
| `core/terms-version.js` | Current version of the terms | ✅ Result checked |
| `core/security-guard.js` | Protection against being shown inside another site; 30 days without use log out; without the code from the phone, back to Log in; clears drafts on log-out; today's date | 🖱️ Used, no errors |
| `core/analytics.js` | Visit statistics (Matomo) | 🔌 Not checked (needs the real server) |
| `i18n/` | Translation to French and Spanish | ✅ Result checked |
| `navigation/sidebar.js` | The side menu: change a link here and it changes on every page | ✅ Result checked |
| `navigation/team-page.js` | Choosing a team, its card, deleting it, example teams | ✅ Result checked |
| `navigation/steps.js` | Long forms step by step (match, session, assessment, play), and "See everything at once" | ✅ Result checked |
| `navigation/sidebar-widgets.js` | Top bar, phone menu, requests bell and messages | ✅ Result checked |
| `navigation/org-switcher.js` | Change club, for people in several clubs | ✅ Result checked |
| `navigation/team-tree.js` | Season and team picker, new team, team logos, reading players from Excel | ✅ Result checked |
| `navigation/edit-team.js` | Edit a team in every table where its name is stored | ✅ Result checked |
| `navigation/menu-dropdown.js` | Drop-down menus | ✅ Result checked |
| `navigation/modules-grid.js` | List of modules on the public pages and the Dashboard | 🖱️ Used, no errors |
| `player-card/player-card.js` | The player card: name with the same icon on every page, the window and its PDF | ✅ Result checked |
| `player-card/player-private.js` | Locked part of the card: photo (cut like the logos), licence number (the one of the roster), AVS number, address, e-mail (needs step103 and step104, which has the list of clubs) | ✅ Result checked |
| `customize/customize.js` | Hide parts of a page or menu links, per person; the list of parts is `PIVOT_PARTS` | ✅ Result checked |
| `pdf/` | Excel and PDF on demand, common PDF parts, exercise and session sheets | ✅ Result checked |
| `vendor/` | Libraries written by others, stored here instead of on another server | ✅ Result checked |
| `styles/` | Colours, cards, phone layout | 🖱️ Used, no errors |

Fixed on 2026-12-24: the notice at the bottom of the page never went away and covered buttons on the phone; an Excel file exported by PlayPivot could not be imported again.

Hidden or repeated code that is left: see `docs/UNUSED.md`.

Order in a page: the shared files first, then `core/page-common.js`, `navigation/team-page.js`, and the code of the page last.
