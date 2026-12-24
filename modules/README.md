# modules/ — una carpeta por módulo

En cada carpeta, `README.md` explica en inglés qué hace el módulo, y si funciona.

**In English:** one folder per module. Open the `README.md` of a folder to see what the module does, which files it has and whether each function works. Every code file starts with a short explanation and a table of contents. Things that are not used any more are listed in `docs/UNUSED.md`.

| Módulo | Notas |
|---|---|
| `assessment/` | aquí |
| `attendance/` | aquí |
| `compare/` | aquí |
| `dashboard/` | aquí. La app instalada se abre por `/dashboard.html`: no cambies el `id` de `manifest.json`, es la identidad de la app |
| `exercises/` | aquí |
| `help/` | aquí, con su código (`help.js`, `help.css`) y sus textos (`help-es.js`…, que escribe `tools/help/`) |
| `landing/` | la ficha pública de cada módulo (`module.html`); la portada, `index.html`, tiene que quedarse en la raíz |
| `legal/` | aquí: privacidad y condiciones, sus versiones antiguas y `legal-architecture.html` |
| `library/` | aquí |
| `login/` | aquí. Los correos de Supabase (confirmar cuenta, cambiar contraseña) llevan a `/login.html`, que reenvía aquí: no lo cambies sin cambiarlo también en Supabase |
| `match/` | aquí |
| `play-design/` | aquí |
| `play-library/` | aquí |
| `roster/` | aquí |
| `season/` | aquí |
| `settings/` | aquí |
| `stats/` | aquí |
| `training/` | aquí |

Todas las páginas están ya en su módulo; en la raíz solo queda `index.html`. Para añadir o mover otra:
1. Escribe primero pruebas que comprueben sus resultados (`tests/modules/<módulo>/`) y pásalas.
2. `node tools/move-page.js pagina.html modules/<módulo>` corrige todas las rutas. Revisa lo que marque como «REVISAR A MANO».
3. Sube el número de `CACHE` en `sw.js` y ejecuta `npm test`.

La dirección antigua (`/pagina.html`) sigue funcionando: el despliegue crea la redirección a partir de `shared/core/routes.js`.
En JavaScript, enlaza a otras páginas con `pivotUrl("pagina.html")`.

## Contenido, diseño y código por separado

| Archivo | Qué hay |
|---|---|
| `x.html` | contenido: los textos y las piezas de la página |
| `x.css` | diseño: colores, tamaños y posiciones propios de esa página (lo común está en `shared/styles/`) |
| `x.js` | código: lo que hace la página (lo común está en `shared/`) |

Todas las páginas están así. Dos casos especiales: la página de la Ayuda usa `help-page.css` y `help-page.js` (`help.js` es el panel de ayuda que cargan
todos los módulos), y la portada (`index.html`, en la raíz) usa `landing/home.css` y `landing/home.js`. Las versiones antiguas de la privacidad no se tocan: son un archivo.

Si añades una página de un solo archivo, sepárala con `node tools/split-page.js modules/<módulo>/<página>.html`. Al cambiar cualquier archivo, sube `CACHE` en `sw.js` y ejecuta `npm test`.
