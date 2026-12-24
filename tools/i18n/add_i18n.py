#!/usr/bin/env python3
"""Añade entradas a i18n-fr.js / i18n-es.js desde ficheros de texto «English ||| Français ||| Español» (una por línea).
Uso: python3 add_i18n.py <carpeta_app> fichero1.txt [fichero2.txt ...]
Conserva lo que ya hay; si una clave existe con otra traducción, la sustituye y lo avisa."""
import json, re, sys, os
app = sys.argv[1]; files = sys.argv[2:]
def load(lang):
    s = open(os.path.join(app, "shared", "i18n", f"i18n-{lang}.js"), encoding="utf-8").read()
    i = s.index("= {", s.index("PIVOT_I18N_DICT[")) + 2
    j = s.rindex("}")
    return s[:s.index("window.PIVOT_I18N_DICT[")], json.loads(s[i:j+1])
heads, d = {}, {}
for l in ("fr", "es"): heads[l], d[l] = load(l)
bad, added, changed = [], 0, 0
for f in files:
    for n, line in enumerate(open(f, encoding="utf-8"), 1):
        line = line.rstrip("\n")
        if not line.strip() or line.lstrip().startswith("#"): continue
        p = [x.strip() for x in line.split("|||")]
        if len(p) != 3 or not all(p): bad.append((f, n, line[:60])); continue
        key = " ".join(p[0].split())
        ph = sorted(re.findall(r"\{\w+\}", key))
        for l, v in (("fr", p[1]), ("es", p[2])):
            v = v.replace("\\n", "\n")
            if sorted(re.findall(r"\{\w+\}", v)) != ph: bad.append((f, n, key[:50] + " -> " + l)); continue
            if key in d[l] and d[l][key] != v: changed += 1
            elif key not in d[l]: added += 1
            d[l][key] = v
for l in ("fr", "es"):
    with open(os.path.join(app, "shared", "i18n", f"i18n-{l}.js"), "w", encoding="utf-8") as fh:
        fh.write(heads[l] + 'window.PIVOT_I18N_DICT["%s"] = ' % l)
        fh.write(json.dumps(d[l], ensure_ascii=False, indent=0, sort_keys=True)); fh.write(";\n")
print("añadidas", added, "cambiadas", changed, "problemas", bad)
