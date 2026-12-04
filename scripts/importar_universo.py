"""
Polímata · importa «Mi universo» desde el temario YAML (4 ramas, 30 materias) y el catálogo
de pensamiento (módulos, prerrequisitos y links entre pilares).

Uso:
  python scripts/importar_universo.py <temario.yaml|temario.json> <catalogo.md> [--estructuras carpeta] [--seco] [--json salida.json]

- Credenciales: ~/.polimata (POLIMATA_EMAIL y POLIMATA_PASSWORD). Inserta con tu sesión, así que respeta el RLS.
- --estructuras: carpeta con <slug>_estructura.json ({"secciones":[{"titulo","descripcion","subsecciones":[{"titulo","descripcion","desde","hasta"}]}]})
  para organizar materias largas en secciones y subsecciones (por ejemplo fisica_estructura.json).
- --seco: arma todo y muestra el resumen sin escribir nada.
- Si ya existe un universo, se detiene (no duplica).
"""
import json, os, re, sys, unicodedata, uuid, urllib.request, urllib.error
from collections import Counter, defaultdict
from difflib import SequenceMatcher

URL = "https://xtbwtncyhppvsivlrhjy.supabase.co"
LLAVE = "sb_publishable_O7J75jqbz78kSqeMiFzt_g_zQd2ysIl"

RAMAS = {
    "fundamental": {"orden": 1, "icono": "🧠", "color": "#8b5cf6"},
    "diario": {"orden": 2, "icono": "🔭", "color": "#3b7ddd"},
    "carrera": {"orden": 3, "icono": "🤖", "color": "#f2582a"},
    "poder": {"orden": 4, "icono": "♟️", "color": "#0d9488"},
}
AREAS = {  # solo para «Conocimiento diario»
    "Ciencias naturales": {"icono": "🌿", "color": "#17a05d", "materias": ["Física", "Química", "Biología"]},
    "Ciencias sociales y humanidades": {"icono": "🏛️", "color": "#e8a317", "materias": ["Psicología", "Historia", "Filosofía", "Sociología", "Política", "Economía"]},
}
ICONOS = {
    "Pensamiento sistémico, causal y probabilístico": "🕸️", "Lógica y argumentación": "🧩", "Sesgos y heurísticas": "🪞",
    "Falacias y trampas argumentativas": "🪤", "Epistemología práctica, metacognición y ciencia": "🔍",
    "Creatividad y resolución de problemas": "💡", "Decisión, estrategia y modelos mentales": "🧭",
    "Psicología": "🧠", "Historia": "📜", "Filosofía": "🦉", "Sociología": "👥", "Física": "⚛️", "Política": "🏛️",
    "Economía": "💹", "Biología": "🧬", "Química": "🧪",
    "Fundamentos Matemáticos y Estadísticos": "📐", "Análisis de Datos, Experimentación y Causalidad": "📊",
    "Machine Learning y Modelado Predictivo": "🤖", "Deep Learning y Modelos Fundacionales": "🔮",
    "Agentes de IA e Ingeniería de IA": "🦾", "Ingeniería de Datos, MLOps y Gobernanza": "🛠️",
    "Negociación y arquitectura del acuerdo": "🤝", "Persuasión e influencia": "🗣️", "Poder, redes y coaliciones": "🕸️",
    "Estrategia, maniobra y ejecución": "♟️", "Comunicación estratégica, narrativa y señales": "📣",
    "Lectura humana, comportamiento y límites de inferencia": "👁️", "Manipulación, coerción y defensa": "🛡️",
    "Crisis, conflicto y ética de la influencia": "🔥",
}
NIVEL = {"🔷": "fundamental", "🔶": "intermedia", "🔸": "avanzada"}
FUERZA = {"🔴": "critico", "🟡": "alto", "🟢": "medio"}
RANGO = {"critico": 3, "alto": 2, "medio": 1}


def norm(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()


VACIAS = set("de la el los las y en un una que por vs del a o es con como al lo se no su mas para the of and".split())


def tokens(s):
    return {w for w in norm(s).split() if len(w) > 2 and w not in VACIAS}


# ---------------------------------------------------------------- lectura
def leer_temario(ruta):
    if ruta.endswith(".json"):
        return json.load(open(ruta, encoding="utf-8"))
    import yaml  # noqa: E402
    return yaml.safe_load(open(ruta, encoding="utf-8"))


def leer_catalogo(ruta):
    texto = open(ruta, encoding="utf-8").read().split("\n")
    modulos, tarjetas, retos, links = [], {}, {}, []
    actual, en_links, fuerza = None, False, None
    for i, l in enumerate(texto):
        m = re.match(r"^## Módulo (\d\.\d): (.+?) \(\d+ cards\)\s*$", l)
        if m:
            actual = {"codigo": m.group(1), "titulo": m.group(2).strip(), "cita": None, "tarjetas": []}
            modulos.append(actual)
            cita = texto[i + 1].strip() if i + 1 < len(texto) else ""
            if cita.startswith('*"'):
                actual["cita"] = cita.strip("*").strip('"')
            continue
        if re.match(r"^# CROSS-PILLAR LINKS", l):
            en_links = True
            continue
        if en_links:
            if l.startswith("## "):
                fuerza = next((v for k, v in FUERZA.items() if k in l), None)
            elif l.startswith("# ") and "REGISTRO" in l:
                en_links = False
            elif l.startswith("|") and fuerza and not l.startswith("| Desde") and not l.startswith("|---"):
                p = [x.strip() for x in l.strip().strip("|").split("|")]
                if len(p) >= 3:
                    links.append({"desde": p[0], "hacia": p[1], "razon": p[2], "fuerza": fuerza})
            continue
        m = re.match(r"^\| (\d\.\d\.\d\d) \|", l)
        if m and actual:
            p = [x.strip() for x in l.strip().strip("|").split("|")]
            codigo, titulo, tipo, xp, prereq, tool, nota = (p + [""] * 7)[:7]
            prereqs = re.findall(r"\d\.\d\.\d\d", prereq)
            tarjetas[codigo] = {"codigo": codigo, "titulo": titulo, "nivel": NIVEL.get(tipo, None), "herramienta": "🛠" in tool,
                                "prereqs": prereqs, "nota": limpiar_nota(nota), "modulo": actual["codigo"]}
            actual["tarjetas"].append(codigo)
            continue
        m = re.match(r"^\*\*⚔️ Boss Fight (\d\.\d)\*\* \(\d+ XP\): (.+)$", l)
        if m:
            retos[m.group(1)] = re.sub(r"\s*Prerequisito:.*$", "", m.group(2)).strip()
    return modulos, tarjetas, retos, links


def limpiar_nota(nota):
    if not nota:
        return None
    frases = re.split(r"(?<=\.)\s+", re.sub(r"🔄\s*", "", nota))
    utiles = [f for f in frases if f and not re.match(r"^(NUEVA|REUBICADA|REFRAMEADA|Renumerada)", f)
              and not re.search(r"\(era |fusion|Sin prereq|Ampliada con|Era \"", f)]
    texto = " ".join(utiles).strip()
    return texto or None


# ---------------------------------------------------------------- armado
class Universo:
    def __init__(self):
        self.nodos = []
        self.por_id = {}
        self.conexiones = {}

    def nodo(self, **kw):
        n = {"id": str(uuid.uuid4()), "padre_id": None, "arbol_id": None, "descripcion": None, "codigo": None,
             "icono": None, "color": None, "fuente": None, "orden": 0, "meta": {}}
        n.update(kw)
        if n["tipo"] == "arbol":
            n["arbol_id"] = n["id"]
        self.nodos.append(n)
        self.por_id[n["id"]] = n
        return n

    def conectar(self, desde, hacia, tipo, fuerza=None, nota=None):
        if not desde or not hacia or desde == hacia:
            return
        if tipo == "relacion":
            a, b = sorted([desde, hacia])
            clave = (a, b, tipo)
            previa = self.conexiones.get(clave)
            if previa and RANGO.get(previa["fuerza"] or "medio", 0) >= RANGO.get(fuerza or "medio", 0):
                return
            self.conexiones[clave] = {"desde_id": desde, "hacia_id": hacia, "tipo": tipo, "fuerza": fuerza, "nota": nota}
        else:
            if (hacia, desde, "prerequisito") in self.conexiones:
                return
            self.conexiones.setdefault((desde, hacia, tipo), {"desde_id": desde, "hacia_id": hacia, "tipo": tipo, "fuerza": None, "nota": nota})


def armar(temario, catalogo, estructuras):
    u = Universo()
    raiz = u.nodo(tipo="raiz", titulo="Mi universo", icono="🌌")
    arbol_de_materia, temas_de = {}, {}
    ramas = {}
    for r in temario["ramas"]:
        cfg = RAMAS.get(r["slug"], {"orden": 9, "icono": "✨", "color": "#15171c"})
        rama = u.nodo(tipo="rama", titulo=r["nombre"], descripcion=r.get("descripcion"), padre_id=raiz["id"], **cfg)
        ramas[r["slug"]] = rama
        areas = {}
        if r["slug"] == "diario":
            for k, (nombre, a) in enumerate(AREAS.items()):
                areas[nombre] = u.nodo(tipo="area", titulo=nombre, icono=a["icono"], color=a["color"], padre_id=rama["id"], orden=k + 1)
        for k, m in enumerate(r["materias"]):
            padre = rama
            for nombre, a in AREAS.items():
                if r["slug"] == "diario" and m["nombre"] in a["materias"]:
                    padre = areas[nombre]
            arbol = u.nodo(tipo="arbol", titulo=m["nombre"], descripcion=m.get("descripcion"), icono=ICONOS.get(m["nombre"], "🌱"),
                           color=padre["color"] or rama["color"], padre_id=padre["id"], orden=k + 1, meta={"slug": m["slug"]})
            arbol_de_materia[m["nombre"]] = arbol
            lista = []
            for t in sorted(m["temas"], key=lambda t: t["orden"]):
                lista.append(u.nodo(tipo="tema", titulo=t["titulo"][:200], descripcion=t.get("notas_de_diseno"), padre_id=arbol["id"],
                                    arbol_id=arbol["id"], orden=t["orden"] * 10, meta={"orden_temario": t["orden"]}))
            temas_de[m["nombre"]] = lista
            est = estructuras.get(m["slug"])
            if est:
                organizar(u, arbol, lista, est)

    enriquecer_fundamental(u, temario, catalogo, ramas, arbol_de_materia, temas_de)
    conectar_repetidos(u)
    return u


def organizar(u, arbol, temas, est):
    """Cuelga los temas de secciones y subsecciones definidas por rangos de orden del temario."""
    por_orden = {t["meta"]["orden_temario"]: t for t in temas}
    for i, s in enumerate(est["secciones"]):
        sec = u.nodo(tipo="seccion", titulo=s["titulo"], descripcion=s.get("descripcion"), padre_id=arbol["id"], arbol_id=arbol["id"], orden=(i + 1) * 100000)
        for j, sub in enumerate(s.get("subsecciones", [])):
            subn = u.nodo(tipo="seccion", titulo=sub["titulo"], descripcion=sub.get("descripcion"), padre_id=sec["id"], arbol_id=arbol["id"], orden=sec["orden"] + (j + 1) * 1000)
            for o in range(sub["desde"], sub["hasta"] + 1):
                if o in por_orden:
                    por_orden[o]["padre_id"] = subn["id"]


def enriquecer_fundamental(u, temario, catalogo, ramas, arbol_de_materia, temas_de):
    modulos, tarjetas, retos, links = catalogo
    fund = [m["nombre"] for r in temario["ramas"] if r["slug"] == "fundamental" for m in r["materias"]]
    candidatos = [(mat, t) for mat in fund for t in temas_de[mat]]
    por_norma = defaultdict(list)
    for mat, t in candidatos:
        por_norma[norm(t["titulo"])].append((mat, t))

    nodo_de, materia_de = {}, {}
    usados = set()
    for cod, c in tarjetas.items():
        hit = next(((m, t) for m, t in por_norma.get(norm(c["titulo"]), []) if t["id"] not in usados), None)
        if not hit:
            tk = tokens(c["titulo"])
            mejor = max(((len(tk & tokens(t["titulo"])) / max(1, len(tk)), SequenceMatcher(None, norm(c["titulo"]), norm(t["titulo"])).ratio(), m, t)
                         for m, t in candidatos if t["id"] not in usados), default=None, key=lambda x: (x[0], x[1]))
            if mejor and (mejor[0] >= 0.6 or mejor[1] >= 0.8):
                hit = (mejor[2], mejor[3])
        if hit:
            usados.add(hit[1]["id"])
            nodo_de[cod], materia_de[cod] = hit[1], hit[0]

    stats = {"tarjetas": len(tarjetas), "emparejadas": len(nodo_de), "nuevas": 0, "secciones": 0, "retos": 0}
    seccion_de = {}
    for mod in modulos:
        mats = Counter(materia_de[c] for c in mod["tarjetas"] if c in materia_de)
        materia = mats.most_common(1)[0][0] if mats else fund[0]
        arbol = arbol_de_materia[materia]
        sec = u.nodo(tipo="seccion", titulo=f"{mod['titulo']}", codigo=mod["codigo"], descripcion=mod["cita"], padre_id=arbol["id"],
                     arbol_id=arbol["id"], orden=int(mod["codigo"].replace(".", "")) * 10 - 100000)
        seccion_de[mod["codigo"]] = sec
        stats["secciones"] += 1
        for k, cod in enumerate(mod["tarjetas"]):
            c = tarjetas[cod]
            n = nodo_de.get(cod)
            if not n:
                n = u.nodo(tipo="tema", titulo=c["titulo"], padre_id=sec["id"], arbol_id=arbol["id"])
                nodo_de[cod], materia_de[cod] = n, materia
                stats["nuevas"] += 1
            n["codigo"] = cod
            n["meta"] = {**n["meta"], "catalogo": cod, "nivel": c["nivel"], "herramienta": c["herramienta"]}
            if c["nota"] and not n["descripcion"]:
                n["descripcion"] = c["nota"]
            if materia_de[cod] != materia:
                u.conectar(sec["id"], n["id"], "relacion", "medio", f"Parte del módulo {mod['codigo']} del catálogo")
                continue
            n["orden"] = sec["orden"] + k + 1
            previos = [p for p in c["prereqs"] if tarjetas.get(p, {}).get("modulo") == mod["codigo"] and p in nodo_de
                       and nodo_de[p]["arbol_id"] == arbol["id"] and mod["tarjetas"].index(p) < k]
            n["padre_id"] = nodo_de[previos[0]]["id"] if previos else sec["id"]
            n["arbol_id"] = arbol["id"]
            for p in c["prereqs"]:
                if p in nodo_de and (not previos or p != previos[0]):
                    u.conectar(nodo_de[p]["id"], n["id"], "prerequisito")
        if mod["codigo"] in retos:
            u.nodo(tipo="reto", titulo=f"⚔️ Reto · {mod['titulo'].split(' — ')[0]}", descripcion=retos[mod["codigo"]],
                   padre_id=sec["id"], arbol_id=arbol["id"], orden=sec["orden"] + 99)
            stats["retos"] += 1

    # Links entre pilares (los 42 del catálogo).
    def extremo(texto):
        m = re.search(r"\d\.\d\.\d\d", texto)
        if m:
            return nodo_de.get(m.group(0), {}).get("id")
        m = re.search(r"BF (\d\.\d)", texto)
        if m:
            sec = seccion_de.get(m.group(1))
            return next((x["id"] for x in u.nodos if x["tipo"] == "reto" and sec and x["padre_id"] == sec["id"]), None)
        m = re.search(r"Pilar (\d)", texto)
        if m:
            secs = [s for c, s in seccion_de.items() if c.startswith(m.group(1) + ".")]
            arboles = Counter(s["arbol_id"] for s in secs)
            return arboles.most_common(1)[0][0] if arboles else None
        if "Todos los pilares" in texto:
            return ramas["fundamental"]["id"]
        return None

    sin = 0
    for l in links:
        a, b = extremo(l["desde"]), extremo(l["hacia"])
        if a and b:
            u.conectar(a, b, "relacion", l["fuerza"], l["razon"])
        else:
            sin += 1
    stats["links_catalogo"] = len(links) - sin
    stats["links_sin_extremo"] = sin
    print("Catálogo:", stats)


def conectar_repetidos(u):
    """Un mismo concepto en varias materias = un puente entre áreas."""
    grupos = defaultdict(list)
    for n in u.nodos:
        if n["tipo"] == "tema" and len(norm(n["titulo"])) >= 6:
            grupos[norm(n["titulo"])].append(n)
    total = 0
    for _, ns in grupos.items():
        por_arbol = {}
        for n in ns:
            por_arbol.setdefault(n["arbol_id"], n)
        if len(por_arbol) < 2 or len(por_arbol) > 6:
            continue
        lista = list(por_arbol.values())
        for otro in lista[1:]:
            titulo = u.por_id[otro["arbol_id"]]["titulo"]
            u.conectar(lista[0]["id"], otro["id"], "relacion", "medio", f"El mismo concepto también aparece en «{titulo}».")
            total += 1
    print("Puentes por conceptos repetidos:", total)


# ---------------------------------------------------------------- envío
def credenciales():
    ruta = os.path.join(os.path.expanduser("~"), ".polimata")
    datos = dict(l.split("=", 1) for l in open(ruta, encoding="utf-8").read().splitlines() if "=" in l)
    return datos["POLIMATA_EMAIL"].strip(), datos["POLIMATA_PASSWORD"].strip()


def pedir(ruta, metodo="GET", cuerpo=None, token=None, extra=None):
    h = {"apikey": LLAVE, "Content-Type": "application/json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
    h.update(extra or {})
    req = urllib.request.Request(URL + ruta, method=metodo, headers=h, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            t = r.read().decode()
            return json.loads(t) if t else None
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Error {e.code} en {ruta}: {e.read().decode()[:400]}")


def profundidad(u):
    memo = {}
    def p(i):
        if i in memo:
            return memo[i]
        n = u.por_id[i]
        memo[i] = 0 if not n["padre_id"] else p(n["padre_id"]) + 1
        return memo[i]
    return {i: p(i) for i in u.por_id}


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        raise SystemExit(__doc__)
    seco = "--seco" in args
    salida = args[args.index("--json") + 1] if "--json" in args else None
    carpeta = args[args.index("--estructuras") + 1] if "--estructuras" in args else None
    estructuras = {}
    if carpeta:
        temario_prev = None
        for f in os.listdir(carpeta):
            if f.endswith("_estructura.json"):
                estructuras[f.replace("_estructura.json", "")] = json.load(open(os.path.join(carpeta, f), encoding="utf-8"))
    temario = leer_temario(args[0])
    slugs = {m["slug"] for r in temario["ramas"] for m in r["materias"]}
    # Permite nombrar el archivo con un alias corto (fisica_estructura.json → slug «fisica»).
    for k in list(estructuras):
        if k not in slugs:
            real = next((s for s in slugs if norm(s).replace(" ", "") == norm(k).replace(" ", "")), None)
            if real:
                estructuras[real] = estructuras.pop(k)
    print("Estructuras:", list(estructuras))
    u = armar(temario, leer_catalogo(args[1]), estructuras)
    print("Nodos:", Counter(n["tipo"] for n in u.nodos), "· Conexiones:", Counter(c["tipo"] for c in u.conexiones.values()))
    if salida:
        json.dump({"nodos": [{k: n[k] for k in ("id", "padre_id", "arbol_id", "tipo", "titulo", "codigo", "orden", "icono", "color", "descripcion")} for n in u.nodos],
                   "conexiones": list(u.conexiones.values())}, open(salida, "w", encoding="utf-8"), ensure_ascii=False)
    if seco:
        return

    email, clave = credenciales()
    token = pedir("/auth/v1/token?grant_type=password", "POST", {"email": email, "password": clave})["access_token"]
    if pedir("/rest/v1/nodos?select=id&tipo=eq.raiz", token=token):
        raise SystemExit("Ya existe un universo: no importo nada para no duplicar.")
    prof = profundidad(u)
    filas = sorted(u.nodos, key=lambda n: prof[n["id"]])
    for i in range(0, len(filas), 800):
        pedir("/rest/v1/nodos", "POST", filas[i:i + 800], token, {"Prefer": "return=minimal"})
        print(f"  nodos {min(i + 800, len(filas))}/{len(filas)}", end="\r")
    con = list(u.conexiones.values())
    for i in range(0, len(con), 800):
        pedir("/rest/v1/conexiones", "POST", con[i:i + 800], token, {"Prefer": "return=minimal"})
    print(f"\nListo: {len(filas)} nodos y {len(con)} conexiones.")


if __name__ == "__main__":
    main()
