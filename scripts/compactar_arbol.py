"""
Polímata · compacta un árbol a su versión esencial (Pareto).

Uso:
  python scripts/compactar_arbol.py scripts/esencial/<materia>.json [--seco]

El JSON trae {"arbol": "Física", "descripcion": "...", "ramas": [{"titulo", "descripcion", "temas": [{"t": "...", "a": ["alias", ...], "d": "descripción opcional",
"o": número del tema en el temario (fija el emparejamiento), "nuevo": true (no buscar, crearlo)}]}]}.

- Busca el árbol por título en tu cuenta (credenciales en ~/.polimata).
- Empareja cada tema esencial con un tema que ya exista en el árbol (por título o alias) para conservar su nota y su estado.
- Crea las ramas nuevas, cuelga los temas, crea los que no existan y ARCHIVA todo lo demás del árbol.
  Archivar no borra: los temas quedan guardados (columna «archivado») y se pueden recuperar.
- --seco: muestra el emparejamiento sin escribir nada.
"""
import json, sys, uuid, urllib.parse
from difflib import SequenceMatcher
from importar_universo import credenciales, pedir, norm, tokens


def similitud(opcion, titulo):
    a, b = norm(opcion), norm(titulo)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    ta, tb = tokens(opcion), tokens(titulo)
    comun = len(ta & tb)
    jaccard = comun / max(1, len(ta | tb))
    cubre = comun / max(1, len(ta))
    seq = SequenceMatcher(None, a, b).ratio()
    # Un título corto que contiene TODAS las palabras de la opción también vale («Ley de Ohm» en «Ley de Ohm y resistividad»).
    # Se compara por palabras, no por letras: «vida» no debe encajar dentro de «recesividad».
    contiene = 0.9 if (ta and ta <= tb and len(tb) <= len(ta) + 3) else 0.0
    return max(jaccard, seq * 0.92, cubre * (0.85 if len(tb) <= len(ta) + 2 else 0.55), contiene)


def traer_todo(ruta, token):
    filas, desde = [], 0
    while True:
        lote = pedir(ruta, token=token, extra={"Range-Unit": "items", "Range": f"{desde}-{desde + 999}"})
        filas += lote
        if len(lote) < 1000:
            return filas
        desde += 1000


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    seco = "--seco" in args
    esencial = json.load(open(args[0], encoding="utf-8"))
    email, clave = credenciales()
    token = pedir("/auth/v1/token?grant_type=password", "POST", {"email": email, "password": clave})["access_token"]

    q = urllib.parse.quote(esencial["arbol"])
    arboles = pedir(f"/rest/v1/nodos?select=id,titulo&tipo=eq.arbol&archivado=eq.false&titulo=eq.{q}", token=token)
    if len(arboles) != 1:
        raise SystemExit(f"No encontré un único árbol llamado «{esencial['arbol']}» ({len(arboles)}).")
    arbol = arboles[0]["id"]
    nodos = traer_todo(f"/rest/v1/nodos?select=id,padre_id,tipo,titulo,estado,archivado,meta&arbol_id=eq.{arbol}&order=orden,id", token)
    # «o» en el JSON = número del tema en el temario YAML, para fijar el emparejamiento a mano.
    temas = [n for n in nodos if n["tipo"] == "tema" and not n["archivado"]]
    print(f"Árbol «{esencial['arbol']}»: {len(temas)} temas vivos de {len(nodos)} nodos.")

    por_orden = {n["meta"].get("orden_temario"): n for n in temas if isinstance(n.get("meta"), dict)}
    usados, plan = set(), []
    # Primero los fijados a mano con su número del temario («o»), para que nadie más se los quite.
    for rama in esencial["ramas"]:
        for t in rama["temas"]:
            if t.get("o") in por_orden:
                usados.add(por_orden[t["o"]]["id"])
    for i, rama in enumerate(esencial["ramas"]):
        for j, t in enumerate(rama["temas"]):
            if t.get("o") in por_orden:
                plan.append((i, j, t, por_orden[t["o"]], 1.0))
                continue
            if t.get("nuevo"):
                plan.append((i, j, t, None, 0))
                continue
            opciones = [t["t"], *t.get("a", [])]
            mejor = max(((max(similitud(o, n["titulo"]) for o in opciones), n) for n in temas if n["id"] not in usados),
                        default=(0, None), key=lambda x: x[0])
            elegido = mejor[1] if mejor[0] >= 0.8 else None
            if elegido:
                usados.add(elegido["id"])
            plan.append((i, j, t, elegido, mejor[0]))

    emparejados = sum(1 for p in plan if p[3])
    print(f"Esenciales: {len(plan)} · emparejados con tu temario: {emparejados} · nuevos: {len(plan) - emparejados}\n")
    rama_actual = None
    for i, j, t, n, s in plan:
        if i != rama_actual:
            rama_actual = i
            print(f"## {esencial['ramas'][i]['titulo']}")
        print(f"   {'✓' if n else '+'} {t['t'][:52]:52}  {('← ' + n['titulo'][:48] + f'  [{s:.2f}]') if n else '(nuevo)'}")
    if seco:
        return

    # 1. Ramas nuevas
    ramas_ids, vivos = [], set()
    nuevas = []
    for i, rama in enumerate(esencial["ramas"]):
        rid = str(uuid.uuid4())
        ramas_ids.append(rid)
        vivos.add(rid)
        nuevas.append({"id": rid, "arbol_id": arbol, "padre_id": arbol, "tipo": "seccion", "titulo": rama["titulo"],
                       "descripcion": rama.get("descripcion"), "orden": (i + 1) * 1000})
    pedir("/rest/v1/nodos", "POST", nuevas, token, {"Prefer": "return=minimal"})

    # 2. Temas: se mueven los emparejados y se crean los que faltan
    crear = []
    for i, j, t, n, _ in plan:
        orden = (i + 1) * 1000 + j + 1
        if n:
            vivos.add(n["id"])
            cambios = {"padre_id": ramas_ids[i], "orden": orden, "titulo": t["t"], "archivado": False}
            if t.get("d"):
                cambios["descripcion"] = t["d"]
            pedir(f"/rest/v1/nodos?id=eq.{n['id']}", "PATCH", cambios, token, {"Prefer": "return=minimal"})
        else:
            nid = str(uuid.uuid4())
            vivos.add(nid)
            crear.append({"id": nid, "arbol_id": arbol, "padre_id": ramas_ids[i], "tipo": "tema", "titulo": t["t"],
                          "descripcion": t.get("d"), "orden": orden})
    if crear:
        pedir("/rest/v1/nodos", "POST", crear, token, {"Prefer": "return=minimal"})

    # 3. Todo lo demás del árbol se archiva (no se borra)
    otros = [n["id"] for n in nodos if n["id"] not in vivos and n["tipo"] != "arbol" and not n["archivado"]]
    for k in range(0, len(otros), 150):
        lote = ",".join(otros[k:k + 150])
        pedir(f"/rest/v1/nodos?id=in.({lote})", "PATCH", {"archivado": True}, token, {"Prefer": "return=minimal"})
    if esencial.get("descripcion"):
        pedir(f"/rest/v1/nodos?id=eq.{arbol}", "PATCH", {"descripcion": esencial["descripcion"]}, token, {"Prefer": "return=minimal"})
    print(f"\nListo: {len(esencial['ramas'])} ramas, {len(plan)} temas esenciales ({len(crear)} nuevos) y {len(otros)} nodos archivados.")


if __name__ == "__main__":
    main()
