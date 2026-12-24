# tools/ — herramientas de desarrollo (no se publican)

- `help/` — genera la ayuda. Se editan los textos de `help/src/*.txt` y se ejecuta `python3 tools/help/gen_help.py`,
  que escribe en `modules/help/` los archivos `help-index.js` y `help-en|fr|es.js`. No edites esos cuatro a mano: se perdería al regenerar.
- `i18n/` — traducciones. Se añade una línea `English ||| Français ||| Español` a un archivo de `i18n/sources/` y se ejecuta
  `python3 tools/i18n/add_i18n.py . tools/i18n/sources/<archivo>.txt`.
  - `untranslated.js`, `jsscan.js`, `msgscan.js`, `domgap.js`, `tplhits.js`, `dump_nodes*.js`: buscan textos sin traducir.
  - `notes/`: material histórico. `build_i18n.py` y `gen_from_gap.py` son del flujo antiguo y no funcionan (falta `i18n_src/`).
- `move-page.js` — mueve una página a la carpeta de su módulo y corrige todas las rutas (ver `modules/README.md`).
- `deploy/old-addresses.js` — lo ejecuta el despliegue: redirecciones de las direcciones antiguas.
- `screenshot.js` — captura de una página: `node tools/screenshot.js roster es 1280 salida.png`.
