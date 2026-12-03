#!/bin/bash
# Borra de la RAÍZ del repositorio los ficheros que ahora viven en tools/ (lista: BORRAR_de_la_raiz.txt).
# Uso (en una copia local del repositorio, con git):   bash tools/aplicar_G/limpiar_raiz.sh
# Antes: haz que tools/ ya esté en el repositorio (subido el zip G). Después: git commit y git push.
# Solo borra ficheros que existen en tools/ con el MISMO nombre (o en tools/i18n_notes, tools/capturas),
# y NO toca nada más. Si algo no está en su sitio nuevo, lo salta y te lo dice.
set -u
cd "$(dirname "$0")/../.." || exit 1
n=0; skip=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  if [ "$f" = "step78_join_team_picker.sql" ]; then dest="database/$f"; else
    dest=""; for d in tools tools/i18n_notes tools/capturas; do [ -e "$d/$f" ] && dest="$d/$f" && break; done
  fi
  if [ -n "$dest" ] && [ -e "$dest" ] && [ -e "$f" ]; then git rm -q -- "$f" && n=$((n+1)); else echo "salto: $f (no está en su sitio nuevo o ya no existe)"; skip=$((skip+1)); fi
done < tools/aplicar_G/BORRAR_de_la_raiz.txt
echo "Borrados de la raíz: $n   saltados: $skip   -> ahora: git commit -m 'Limpieza: tools/' && git push"
