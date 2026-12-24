# tools/ — herramientas de prueba y de traducción (NO forman parte de la web)

Todo lo que hay aquí es para desarrollar y comprobar PlayPivot. **No se publica** (el workflow de despliegue
excluye `tools/`). Si alguna vez borras esta carpeta, la app sigue funcionando igual.

## Cómo probar
```
cd tools
npm install                 # una vez: playwright, xlsx, jspdf, acorn
npx playwright install chromium   # una vez
python3 check_static.py     # estructura HTML + sintaxis JS de todas las páginas (sin navegador)
node t_allpages.js en       # recorre todas las páginas en inglés (o fr / es)
node t_assessment_tabs.js es
```
Cada `t_*.js` se ejecuta así: `node t_<nombre>.js en|fr|es`. Usan `harness.js`, que levanta la app
(la carpeta de arriba) con una base de datos de mentira (nada va a Supabase).
Otra carpeta de la app: `PIVOT_ROOT=/ruta/a/otra/copia node t_x.js en`.

## Qué es cada cosa
| Fichero / carpeta | Para qué |
|---|---|
| `harness.js`, `paths.js` | Cargan una página en un idioma con Supabase simulado |
| `t_*.js` | Pruebas funcionales (una por pantalla o tema) |
| `check_static.py` | Comprobación rápida sin navegador |
| `untranslated.js`, `jsscan.js`, `msgscan.js`, `domgap.js`, `tplhits.js`, `dump_nodes*.js` | Búsqueda de textos sin traducir |
| `build_i18n.py`, `gen_from_gap.py` | Scripts antiguos de traducción (ver nota) |
| `i18n_notes/` | Material histórico de traducciones (`*_gap.txt`, `*_msgs.txt`, `*.py` con listas ROWS) |
| `capturas/` | Capturas sueltas que estaban en la raíz y no las usa ninguna página |

## Notas honestas
- `t_en_regress.js` y `t_en_regress_all.js` comparan con una copia «anterior a i18n» (`snapshot_pre_i18n`) que no está
  en el repositorio: hoy no se pueden ejecutar. Se conservan por si algún día se recupera esa copia.
- `build_i18n.py` y `gen_from_gap.py` esperan una carpeta `i18n_src/` que tampoco está en el repositorio: son de un
  flujo de traducción anterior. Tampoco funcionaban en la raíz; no he cambiado su contenido.
- `t_writes_rosatt.js` se queda colgado incluso con el código anterior a los últimos paquetes; `t_stats.js` falla
  por un motivo antiguo (la pestaña Jugadores está oculta). Los dos ya estaban así antes de moverlos.
