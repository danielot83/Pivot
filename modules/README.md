# modules/ — una carpeta por módulo

| Módulo | Estado |
|---|---|
| `assessment/` | aquí |
| `attendance/` | aquí |
| `compare/` | aquí |
| `exercises/` | aquí |
| `library/` | aquí |
| `play-design/` | aquí |
| `play-library/` | aquí |
| `roster/` | aquí |
| `season/` | aquí |
| `settings/` | aquí |
| `training/` | aquí |
| los demás | todavía en la raíz |

Para mover otro:
1. Escribe primero pruebas que comprueben sus resultados (`tests/modules/<módulo>/`) y pásalas.
2. `node tools/move-page.js pagina.html modules/<módulo>` corrige todas las rutas. Revisa lo que marque como «REVISAR A MANO».
3. Sube el número de `CACHE` en `sw.js` y ejecuta `npm test`.

La dirección antigua (`/pagina.html`) sigue funcionando: el despliegue crea la redirección a partir de `shared/core/routes.js`.
En JavaScript, enlaza a otras páginas con `pivotUrl("pagina.html")`.
