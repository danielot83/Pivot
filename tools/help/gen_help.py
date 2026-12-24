#!/usr/bin/env python3
"""Genera los ficheros de ayuda de PlayPivot a partir de tools/help/src/*.txt

Salida (en modules/help/):
  help-index.js   estructura neutra (ids, módulos, páginas, selectores, relaciones)
  help-en.js / help-fr.js / help-es.js   textos por idioma (se carga solo el del idioma activo)

Uso: python3 tools/help/gen_help.py [carpeta_app]
"""
import re, sys, os, json, glob

LANGS = ["en", "fr", "es"]
HERE = os.path.dirname(os.path.abspath(__file__))
APP = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..")

# ---------------------------------------------------------------- áreas y módulos
AREAS = [
    ("start", "🚀", ["Getting started", "Pour démarrer", "Empezar"],
     ["The basics: what PlayPivot is and how to move around", "Les bases : ce qu'est PlayPivot et comment s'y déplacer", "Lo básico: qué es PlayPivot y cómo moverte"]),
    ("team", "👥", ["My team", "Mon équipe", "Mi equipo"],
     ["Roster, attendance, assessments and the season plan", "Effectif, présences, évaluations et plan de saison", "Plantilla, asistencia, evaluaciones y plan de temporada"]),
    ("match", "🏀", ["Matches", "Matchs", "Partidos"],
     ["Match day, match stats and player comparison", "Jour de match, statistiques et comparaison de joueurs", "Día de partido, estadísticas y comparación de jugadores"]),
    ("training", "⏱", ["Training", "Entraînement", "Entrenamiento"],
     ["Exercises, library, notebooks and training sessions", "Exercices, bibliothèque, carnets et séances", "Ejercicios, biblioteca, cuadernos y sesiones"]),
    ("plays", "✏️", ["Plays", "Systèmes", "Jugadas"],
     ["Design plays and browse the Playbook", "Créer des systèmes et parcourir le Playbook", "Diseñar jugadas y explorar el Playbook"]),
    ("club", "🏢", ["Club & account", "Club et compte", "Club y cuenta"],
     ["Dashboard, settings, members, sharing and privacy", "Tableau de bord, paramètres, membres, partage et confidentialité", "Panel, ajustes, miembros, compartir y privacidad"]),
    ("trouble", "🛟", ["Something not working?", "Un souci ?", "¿Algo no funciona?"],
     ["Common problems and how to solve them", "Problèmes courants et comment les résoudre", "Problemas habituales y cómo resolverlos"]),
]

# id, área, página, icono, títulos, descripción
MODS = [
    ("start", "start", "dashboard.html", "🚀", ["Start here", "Commencer ici", "Empieza aquí"],
     ["Overview, first steps, phone and offline", "Vue d'ensemble, premiers pas, téléphone et hors ligne", "Visión general, primeros pasos, móvil y sin conexión"]),
    ("roster", "team", "roster.html", "👥", ["Roster", "Effectif", "Plantilla"],
     ["Teams, players, import and export", "Équipes, joueurs, import et export", "Equipos, jugadores, importar y exportar"]),
    ("attendance", "team", "attendance.html", "📋", ["Attendance", "Présences", "Asistencia"],
     ["Take attendance and read the grid", "Prendre les présences et lire la grille", "Pasar lista y leer la cuadrícula"]),
    ("assessment", "team", "assessment.html", "📈", ["Player assessment", "Évaluation des joueurs", "Evaluación de jugadores"],
     ["Scores, tracking, comparisons", "Notes, suivi, comparaisons", "Notas, seguimiento, comparaciones"]),
    ("season", "team", "season.html", "🗓", ["Season plan", "Plan de saison", "Plan de temporada"],
     ["Objectives, months, themes and report", "Objectifs, mois, thèmes et rapport", "Objetivos, meses, temas e informe"]),
    ("match", "match", "match.html", "🏀", ["Match day", "Jour de match", "Día de partido"],
     ["Call-up, stats, live counter, imports and PDF", "Convocation, stats, compteur, imports et PDF", "Convocatoria, estadísticas, contador, importaciones y PDF"]),
    ("stats", "match", "stats.html", "📊", ["Match stats", "Statistiques de match", "Estadísticas de partido"],
     ["Summary, players, analysis, opponents", "Résumé, joueurs, analyse, adversaires", "Resumen, jugadores, análisis, rivales"]),
    ("compare", "match", "compare.html", "⚖️", ["Statistics (compare)", "Statistiques (comparer)", "Estadísticas (comparar)"],
     ["Compare players across training, matches and assessments", "Comparer des joueurs sur séances, matchs et évaluations", "Comparar jugadores en entrenos, partidos y evaluaciones"]),
    ("exercises", "training", "exercises.html", "🧩", ["Exercise creator", "Création d'exercices", "Creador de ejercicios"],
     ["Create exercises, diagrams, AI and photo", "Créer des exercices, schémas, IA et photo", "Crear ejercicios, diagramas, IA y foto"]),
    ("library", "training", "library.html", "📚", ["Exercise library", "Bibliothèque d'exercices", "Biblioteca de ejercicios"],
     ["Search, filters and notebooks", "Recherche, filtres et carnets", "Buscar, filtros y cuadernos"]),
    ("training", "training", "training.html", "⏱", ["Training builder", "Préparation des séances", "Constructor de entrenamientos"],
     ["Plan sessions, court mode and PDF", "Préparer des séances, mode terrain et PDF", "Planificar sesiones, modo pista y PDF"]),
    ("play_design", "plays", "play_design.html", "✏️", ["Play design", "Création de systèmes", "Diseño de jugadas"],
     ["Draw, steps, options, GIF and PDF", "Dessiner, étapes, options, GIF et PDF", "Dibujar, pasos, opciones, GIF y PDF"]),
    ("play_library", "plays", "play_library.html", "📖", ["Playbook", "Playbook", "Playbook"],
     ["Browse every play you can see", "Parcourir tous les systèmes visibles", "Explorar todas las jugadas que puedes ver"]),
    ("dashboard", "club", "dashboard.html", "🏠", ["Dashboard", "Tableau de bord", "Panel"],
     ["Your home screen, calendar and clubs", "Votre accueil, calendrier et clubs", "Tu inicio, calendario y clubes"]),
    ("settings", "club", "settings.html", "⚙️", ["Settings", "Paramètres", "Ajustes"],
     ["Members, sharing, exports and account", "Membres, partage, exports et compte", "Miembros, compartir, exportaciones y cuenta"]),
    ("trouble", "trouble", "dashboard.html", "🛟", ["Troubleshooting", "Dépannage", "Solución de problemas"],
     ["Common problems and fixes", "Problèmes courants et solutions", "Problemas habituales y soluciones"]),
]

UI = {
    "en": {
        "title": "Help", "search": "Search the help…", "searchLabel": "Search the help",
        "home": "Help centre", "back": "Back", "close": "Close", "open": "Open the Help centre",
        "showMe": "Show me", "showMeHint": "Takes you to the screen and highlights each step",
        "related": "See also", "steps": "Steps", "noResults": "Nothing found. Try another word, or browse the topics.",
        "results": "{n} results", "result1": "1 result", "onThisScreen": "On this screen", "troubleHere": "Something not working here?",
        "allTopics": "All topics", "browse": "Browse by topic", "guides": "{n} guides", "guide1": "1 guide",
        "glossary": "Glossary", "glossaryDesc": "What the words mean", "glossaryHint": "Short definitions of the terms used in PlayPivot.",
        "firstSteps": "Your first steps", "firstDone": "{done} of {total} done", "firstAll": "All set. Well done!",
        "howTo": "How", "next": "Next", "prev": "Previous", "finish": "Done", "stepOf": "Step {i} of {n}",
        "notHere": "This part is not on screen right now. Do the previous step first, or open its section.",
        "popular": "Most asked", "moreOnScreen": "Show all {n} guides", "contact": "Still stuck? Contact us",
        "shortcut": "Tip: press ? to open the help, Esc to close it.", "openPage": "Open the help page", "hide": "Hide",
        "goTo": "Go to {x}", "termTip": "What is this?", "seeGuide": "See the guide", "didYouMean": "Showing results for “{q}”",
        "stepsCount": "{n} steps", "clear": "Clear", "tryAsking": "Try: ", "intro": "Short guides for every task. Search, or pick a topic.",
        "fromStart": "Start here", "guide": "Guide", "checklistTitle": "Getting started checklist", "how": "How?",
    },
    "fr": {
        "title": "Aide", "search": "Rechercher dans l'aide…", "searchLabel": "Rechercher dans l'aide",
        "home": "Centre d'aide", "back": "Retour", "close": "Fermer", "open": "Ouvrir le Centre d'aide",
        "showMe": "Montre-moi", "showMeHint": "Vous emmène à l'écran et surligne chaque étape",
        "related": "Voir aussi", "steps": "Étapes", "noResults": "Rien trouvé. Essayez un autre mot, ou parcourez les thèmes.",
        "results": "{n} résultats", "result1": "1 résultat", "onThisScreen": "Sur cet écran", "troubleHere": "Un souci ici ?",
        "allTopics": "Tous les thèmes", "browse": "Parcourir par thème", "guides": "{n} guides", "guide1": "1 guide",
        "glossary": "Glossaire", "glossaryDesc": "Ce que veulent dire les mots", "glossaryHint": "Courtes définitions des termes utilisés dans PlayPivot.",
        "firstSteps": "Vos premiers pas", "firstDone": "{done} sur {total} faits", "firstAll": "Tout est prêt. Bravo !",
        "howTo": "Comment", "next": "Suivant", "prev": "Précédent", "finish": "Terminé", "stepOf": "Étape {i} sur {n}",
        "notHere": "Cette partie n'est pas à l'écran pour l'instant. Faites d'abord l'étape précédente, ou ouvrez sa section.",
        "popular": "Les plus demandés", "moreOnScreen": "Voir les {n} guides", "contact": "Toujours bloqué ? Contactez-nous",
        "shortcut": "Astuce : appuyez sur ? pour ouvrir l'aide, Échap pour la fermer.", "openPage": "Ouvrir la page d'aide", "hide": "Masquer",
        "goTo": "Aller à {x}", "termTip": "Qu'est-ce que c'est ?", "seeGuide": "Voir le guide", "didYouMean": "Résultats pour « {q} »",
        "stepsCount": "{n} étapes", "clear": "Effacer", "tryAsking": "Essayez : ", "intro": "De courts guides pour chaque tâche. Cherchez, ou choisissez un thème.",
        "fromStart": "Commencer ici", "guide": "Guide", "checklistTitle": "Liste pour démarrer", "how": "Comment ?",
    },
    "es": {
        "title": "Ayuda", "search": "Buscar en la ayuda…", "searchLabel": "Buscar en la ayuda",
        "home": "Centro de ayuda", "back": "Atrás", "close": "Cerrar", "open": "Abrir el Centro de ayuda",
        "showMe": "Llévame ahí", "showMeHint": "Te lleva a la pantalla y resalta cada paso",
        "related": "Ver también", "steps": "Pasos", "noResults": "No he encontrado nada. Prueba otra palabra, o mira los temas.",
        "results": "{n} resultados", "result1": "1 resultado", "onThisScreen": "En esta pantalla", "troubleHere": "¿Algo no funciona aquí?",
        "allTopics": "Todos los temas", "browse": "Explorar por tema", "guides": "{n} guías", "guide1": "1 guía",
        "glossary": "Glosario", "glossaryDesc": "Qué significan las palabras", "glossaryHint": "Definiciones cortas de los términos que usa PlayPivot.",
        "firstSteps": "Tus primeros pasos", "firstDone": "{done} de {total} hechos", "firstAll": "¡Todo listo! Bien hecho.",
        "howTo": "Cómo", "next": "Siguiente", "prev": "Anterior", "finish": "Listo", "stepOf": "Paso {i} de {n}",
        "notHere": "Esta parte no está en pantalla ahora. Haz antes el paso anterior, o abre su sección.",
        "popular": "Lo más preguntado", "moreOnScreen": "Ver las {n} guías", "contact": "¿Sigues atascado? Contáctanos",
        "shortcut": "Truco: pulsa ? para abrir la ayuda y Esc para cerrarla.", "openPage": "Abrir la página de ayuda", "hide": "Ocultar",
        "goTo": "Ir a {x}", "termTip": "¿Qué es esto?", "seeGuide": "Ver la guía", "didYouMean": "Resultados para «{q}»",
        "stepsCount": "{n} pasos", "clear": "Borrar", "tryAsking": "Prueba: ", "intro": "Guías cortas para cada tarea. Busca, o elige un tema.",
        "fromStart": "Empieza aquí", "guide": "Guía", "checklistTitle": "Lista de primeros pasos", "how": "¿Cómo?",
    },
}

POPULAR = ["start-first-steps", "roster-import-excel", "att-take", "match-live", "match-import-excel", "tr-plan", "ex-ai", "club-circles", "trouble-no-data", "stats-analysis"]

# Primeros pasos (el Centro de ayuda los marca según los datos reales). id, tabla, ficha, página, textos
CHECKLIST = [
    ("players", "players", "roster-create-team", "roster.html", ["Create your team and add your players", "Créez votre équipe et ajoutez vos joueurs", "Crea tu equipo y añade a tus jugadores"]),
    ("exercises", "exercises", "ex-create", "exercises.html", ["Create or pick your first exercises", "Créez ou choisissez vos premiers exercices", "Crea o elige tus primeros ejercicios"]),
    ("trainings", "trainings", "tr-plan", "training.html", ["Plan a training session", "Préparez une séance", "Planifica un entrenamiento"]),
    ("attendance", "attendance", "att-take", "attendance.html", ["Take attendance", "Prenez les présences", "Pasa lista"]),
    ("matches", "matches", "match-create", "match.html", ["Add a match", "Ajoutez un match", "Añade un partido"]),
]


def parse_file(path, cards, terms):
    cur = None
    lang = None
    for raw in open(path, encoding="utf8").read().split("\n"):
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.startswith("@ ") or line.startswith("% "):
            kind = line[0]
            parts = re.split(r"\s\|\s", line[2:].strip())
            cid = parts[0].strip()
            attrs = {}
            positional = []
            for p in parts[1:]:
                if "=" in p and re.match(r"^[a-z]+=", p.strip()):
                    k, v = p.strip().split("=", 1)
                    attrs[k] = v
                else:
                    positional.append(p.strip())
            if kind == "@":
                cur = {"id": cid, "mod": positional[0] if positional else None, "attrs": attrs, "txt": {}}
                cards.append(cur)
            else:
                cur = {"id": cid, "attrs": attrs, "txt": {}}
                terms.append(cur)
            lang = None
            continue
        m = re.match(r"^\[(en|fr|es)\]$", line)
        if m:
            lang = m.group(1)
            cur["txt"][lang] = {"lines": [], "k": ""}
            continue
        if cur is None or lang is None:
            raise SystemExit(f"{path}: línea fuera de ficha: {line[:60]}")
        if line.startswith("? "):
            cur["txt"][lang]["k"] = line[2:].strip()
        else:
            cur["txt"][lang]["lines"].append(line)


def build():
    cards, terms = [], []
    for f in sorted(glob.glob(os.path.join(HERE, "src", "*.txt"))):
        parse_file(f, cards, terms)

    errors, warns = [], []
    mod_ids = {m[0] for m in MODS}
    mod_page = {m[0]: m[2] for m in MODS}
    ids = set()
    for c in cards + terms:
        if c["id"] in ids:
            errors.append("id repetido: " + c["id"])
        ids.add(c["id"])

    out_cards = []
    for c in cards:
        if c["mod"] not in mod_ids:
            errors.append(f"{c['id']}: módulo desconocido {c['mod']}")
        nsteps = {}
        for l in LANGS:
            t = c["txt"].get(l)
            if not t:
                errors.append(f"{c['id']}: falta [{l}]")
                continue
            title = t["lines"][0]
            summ = t["lines"][1]
            raw_steps = [x[2:].strip() for x in t["lines"][2:] if x.startswith("- ")]
            steps, marks = [], []
            for rs in raw_steps:
                mm = re.match(r"^\[([^\]]+)\]\s+(.*)$", rs)
                if mm:
                    marks.append(mm.group(1).strip()); steps.append(mm.group(2))
                else:
                    marks.append(""); steps.append(rs)
            t["marks"] = marks
            others = [x for x in t["lines"][2:] if not x.startswith("- ")]
            if others:
                errors.append(f"{c['id']}[{l}]: líneas que no son paso: {others[0][:50]}")
            if not steps:
                errors.append(f"{c['id']}[{l}]: sin pasos")
            nsteps[l] = len(steps)
            t["t"], t["s"], t["st"] = title, summ, steps
            if not t["k"]:
                warns.append(f"{c['id']}[{l}]: sin palabras clave")
            if "**" in title or len(title) > 95:
                warns.append(f"{c['id']}[{l}]: título largo/negrita")
        if len(set(nsteps.values())) > 1:
            errors.append(f"{c['id']}: nº de pasos distinto por idioma {nsteps}")
        go = c["txt"]["en"].get("marks", []) if "en" in c["txt"] else []
        for l in LANGS:
            if c["txt"].get(l) and c["txt"][l].get("marks") != go:
                errors.append(f"{c['id']}[{l}]: los objetivos [#sel] de los pasos no coinciden con EN")
        page = c["attrs"].get("page") or mod_page.get(c["mod"])
        rel = [x for x in c["attrs"].get("rel", "").split(",") if x]
        out_cards.append({"id": c["id"], "mod": c["mod"], "page": page, "go": go, "rel": rel})

    out_terms = []
    for t in terms:
        for l in LANGS:
            x = t["txt"].get(l)
            if not x:
                errors.append(f"{t['id']}: falta [{l}]")
                continue
            x["t"], x["d"] = x["lines"][0], x["lines"][1]
        tips = []
        raw = t["attrs"].get("tip", "")
        for item in [i for i in raw.split(";") if i.strip()]:
            pg, sel = item.split(":", 1)
            tips.append([pg.strip(), sel.strip()])
        rel = [x for x in t["attrs"].get("rel", "").split(",") if x]
        out_terms.append({"id": t["id"], "tip": tips, "rel": rel})

    allids = ids
    for c in out_cards + out_terms:
        for r in c["rel"]:
            if r not in allids:
                errors.append(f"{c['id']}: rel desconocido {r}")
    for k in CHECKLIST:
        if k[2] not in allids:
            errors.append("checklist: ficha desconocida " + k[2])

    # --- comprobación de selectores contra el HTML real
    html_cache = {}
    def html_of(pg):
        if pg not in html_cache:
            p = next(iter([os.path.join(APP, pg)] if os.path.exists(os.path.join(APP, pg)) else glob.glob(os.path.join(APP, "modules", "*", pg))), os.path.join(APP, pg))  # raíz o carpeta del módulo
            html_cache[pg] = open(p, encoding="utf8").read() if os.path.exists(p) else None
            for js in re.findall(r'<script src="\./([\w-]+\.js)"', html_cache[pg] or ""):  # página separada en .html/.css/.js
                html_cache[pg] += open(os.path.join(os.path.dirname(p), js), encoding="utf8").read()
        return html_cache[pg]
    for c in out_cards:
        h = html_of(c["page"])
        if h is None:
            errors.append(f"{c['id']}: la página {c['page']} no existe")
            continue
        for sel in c["go"]:
            for s in [x for x in sel.split(",") if x.strip()]:
                m = re.match(r"^#([\w-]+)$", s.strip())
                if m and ('id="%s"' % m.group(1)) not in h and ("id='%s'" % m.group(1)) not in h and ("'%s'" % m.group(1)) not in h:
                    warns.append(f"{c['id']}: #{m.group(1)} no está en {c['page']}")
    for t in out_terms:
        for pg, sel in t["tip"]:
            h = html_of(pg)
            m = re.match(r"^#([\w-]+)$", sel)
            if h is None or (m and ('id="%s"' % m.group(1)) not in h):
                warns.append(f"{t['id']}: tip {pg}:{sel} no encontrado")

    # --- salida
    index = {
        "areas": [{"id": a[0], "icon": a[1]} for a in AREAS],
        "mods": [{"id": m[0], "area": m[1], "page": m[2], "icon": m[3]} for m in MODS],
        "cards": out_cards,
        "terms": out_terms,
        "checklist": [{"id": k[0], "table": k[1], "card": k[2], "page": k[3]} for k in CHECKLIST],
        "popular": POPULAR,
    }
    write(os.path.join(APP, "modules", "help", "help-index.js"),
          "/* Generado desde tools/help/src — no editar a mano. Estructura de la ayuda (sin textos). */\n"
          "window.PIVOT_HELP_INDEX = " + json.dumps(index, ensure_ascii=False, separators=(",", ":")) + ";\n")
    for i, l in enumerate(LANGS):
        txt = {
            "lang": l,
            "ui": UI[l],
            "areas": {a[0]: [a[2][i], a[3][i]] for a in AREAS},
            "mods": {m[0]: [m[4][i], m[5][i]] for m in MODS},
            "checklist": {k[0]: k[4][i] for k in CHECKLIST},
            "cards": {c["id"]: {"t": c["txt"][l]["t"], "s": c["txt"][l]["s"], "st": c["txt"][l]["st"], "k": c["txt"][l]["k"]} for c in cards},
            "terms": {t["id"]: {"t": t["txt"][l]["t"], "d": t["txt"][l]["d"], "k": t["txt"][l]["k"]} for t in terms},
        }
        write(os.path.join(APP, "modules", "help", f"help-{l}.js"),
              "/* Generado desde tools/help/src — no editar a mano. Textos de la ayuda (" + l + "). */\n"
              "window.PIVOT_HELP_TXT = window.PIVOT_HELP_TXT || {};\nwindow.PIVOT_HELP_TXT[\"" + l + "\"] = "
              + json.dumps(txt, ensure_ascii=False, separators=(",", ":")) + ";\n")

    words = {l: sum(len(" ".join(c["txt"][l]["lines"]).split()) for c in cards) for l in LANGS}
    print(f"fichas: {len(cards)}  glosario: {len(terms)}  palabras (fichas) {words}")
    for w in warns:
        print("AVISO:", w)
    for e in errors:
        print("ERROR:", e)
    return 1 if errors else 0


def write(p, s):
    open(p, "w", encoding="utf8").write(s)
    print("escrito", os.path.basename(p), len(s.encode("utf8")), "bytes")


if __name__ == "__main__":
    sys.exit(build())
