"""
Enseña a graphify a leer los ficheros .astro.

QUÉ ESTÁ ROTO. graphify 0.9.49 mete el fichero .astro ENTERO en el parser de
JavaScript. Pero un .astro no es JavaScript: es un frontmatter de TypeScript
entre `---`, y debajo una plantilla HTML con expresiones. El parser tropieza en
la primera línea de plantilla, el árbol sale con un ERROR en la raíz y no se
extrae NI UN SÍMBOLO del frontmatter. Lo único que se salva son los imports,
rescatados aparte con una expresión regular.

POR QUÉ IMPORTA AQUÍ. En este proyecto el frontmatter no es decoración: hay 177
líneas de TypeScript en `pages/seccion/[slug].astro` y 100 en
`pages/entrada/[slug].astro`. Toda la lógica de rutas y de carga de datos vivía
fuera del grafo. El grafo respondía a preguntas sobre componentes .astro con
media verdad, que es peor que no responder, porque parece completa.

CÓMO SE ARREGLA. No hay que inventar nada: graphify ya resuelve este mismo
problema para Vue en `extract_vue`. Enmascara todo lo que no es `<script>`
sustituyéndolo por espacios y CONSERVANDO los saltos de línea, de modo que el
parser ve TypeScript válido y los números de línea no se mueven ni un renglón.
Este parche aplica esa misma técnica a .astro: deja verbatim el frontmatter y
los cuerpos `<script>`, blanquea el resto.

EFECTO MEDIDO sobre los 28 .astro del proyecto:
  - símbolos nuevos ....................... +56 (de 71 a 123 nodos, +73 %)
  - edges duplicados eliminados ........... 107 (de 108 a 1)
  - edges únicos perdidos ................. 0
  - nodos de basura que desaparecen ....... 3  ('[]', 'string', y un `const`
                                               que se etiquetaba como función)
  - ids corregidos ........................ 2  (funciones anidadas que ahora
                                               cuelgan de su función padre)
  - `astro:transitions` pasa de `astro_transitions` a `ref_astro_transitions`,
    que es lo que ya generaba cualquier .ts al importar ese mismo módulo: antes
    el mismo módulo tenía DOS identidades en el grafo según quién lo importara.

POR QUÉ ES UN PARCHE Y NO UN PULL REQUEST. 0.9.49 es la última versión
publicada; no hay arreglo upstream que instalar. Se parchea el paquete ya
instalado, así que un `uv tool install --upgrade graphifyy` se lo lleva por
delante. Este script es IDEMPOTENTE y se puede volver a lanzar sin miedo:

    python scripts/parche-graphify-astro.py            # aplicar / comprobar
    python scripts/parche-graphify-astro.py --revertir # deshacer
    python scripts/parche-graphify-astro.py --estado   # sólo informar

Tras aplicarlo hay que reconstruir el grafo, porque la caché AST guarda el
resultado del extractor viejo. El script invalida esa caché por su cuenta.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

VERSION = 2
MARCA_PREFIJO = "# --- INICIO parche-astro-frontmatter"
MARCA_INI = f"{MARCA_PREFIJO} v{VERSION} (scripts/parche-graphify-astro.py) ---"
MARCA_FIN = "# --- FIN parche-astro-frontmatter ---"

PARCHE = '''

''' + MARCA_INI + '''
# Ver scripts/parche-graphify-astro.py para el razonamiento completo.
# Replica lo que extract_vue ya hace: enmascarar lo que el parser no entiende,
# conservando los saltos de linea para no mover los numeros de linea.
import re as _astro_re


def _astro_blanquear(_s: str) -> str:
    """Sustituye por espacios todo menos \\r y \\n."""
    return _astro_re.sub(r"[^\\r\\n]", " ", _s)


_ASTRO_FRONTMATTER_RE = _astro_re.compile(
    r"\\A\\s*---\\s*\\r?\\n([\\s\\S]*?)\\r?\\n---\\s*(?:\\r?\\n|\\Z)"
)
# El (?<!/) evita tomar por apertura una etiqueta AUTO-CERRADA. Astro las usa:
#     <script type="application/ld+json" is:inline set:html={aJsonLd(datos)} />
# Sin esa guarda, el bloque se cerraba en el siguiente </script> del fichero y
# se colaba HTML (<slot>, <link>, comentarios) dentro de lo que el parser toma
# por TypeScript. Era el ultimo fichero que seguia dando error: Layout.astro.
_ASTRO_SCRIPT_RE = _astro_re.compile(
    r"<script\\b[^>]*(?<!/)>([\\s\\S]*?)</script\\s*>", _astro_re.IGNORECASE
)


def _astro_enmascarar(src: str) -> str:
    """Deja verbatim el frontmatter y los cuerpos <script>; blanquea el resto."""
    conservar: list = []
    tras_frontmatter = 0
    fm = _ASTRO_FRONTMATTER_RE.search(src)
    if fm:
        conservar.append(fm.span(1))
        tras_frontmatter = fm.end()
    for _m in _ASTRO_SCRIPT_RE.finditer(src, tras_frontmatter):
        conservar.append(_m.span(1))
    salida: list = []
    pos = 0
    for ini, fin in conservar:
        salida.append(_astro_blanquear(src[pos:ini]))
        salida.append(src[ini:fin])
        pos = fin
    salida.append(_astro_blanquear(src[pos:]))
    return "".join(salida)


def extract_astro_enmascarado(path: Path) -> dict:
    """.astro con enmascarado tipo Vue: simbolos reales del frontmatter.

    Ante cualquier fallo cae al extractor original, que nunca deja de funcionar
    aunque extraiga de menos. Es preferible perder simbolos a romper el build.
    """
    try:
        src = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return {"nodes": [], "edges": []}
    try:
        enmascarado = _astro_enmascarar(src)
        resultado = _extract_generic(
            path, _TS_CONFIG, source_override=enmascarado.encode("utf-8")
        )
    except Exception:
        return extract_astro(path)
    # Los import('...') dinamicos no los edgea el AST; se rescatan por regex,
    # igual que hacen extract_vue y extract_svelte.
    try:
        ids_existentes = {n["id"] for n in resultado.get("nodes", [])}
        id_fichero = _make_id(str(path))
        alias = _load_tsconfig_aliases(path.parent)
        base_url = _load_tsconfig_base_url(path.parent)
        for _m in _astro_re.finditer(r"""import\\(\\s*['"]([^'"]+)['"]\\s*\\)""", src):
            if _m.group(1):
                _emit_rescued_import(
                    resultado, ids_existentes, id_fichero, path, _m.group(1),
                    "dynamic_import", alias, base_url,
                )
    except Exception:
        pass
    return resultado


_DISPATCH[".astro"] = extract_astro_enmascarado
''' + MARCA_FIN + '''
'''


def localizar_extract() -> Path:
    """Devuelve la ruta de graphify/extract.py del intérprete en uso."""
    try:
        from graphify import extract as _x
    except ImportError:
        sys.exit(
            "ERROR: graphify no es importable con este interprete.\n"
            f"       Interprete: {sys.executable}\n"
            "       Lanza el script con el mismo python que usa graphify, p.ej.:\n"
            '       "$(cat graphify-out/.graphify_python)" scripts/parche-graphify-astro.py'
        )
    return Path(_x.__file__)


def estado_parche(destino: Path) -> tuple[str, int | None]:
    """Devuelve ('ausente'|'actual'|'desfasado', version_encontrada).

    Mirar sólo MARCA_INI no basta: lleva la versión dentro, así que un parche
    viejo no coincidiría y se añadiría un SEGUNDO bloque encima del primero.
    """
    texto = destino.read_text(encoding="utf-8")
    if MARCA_PREFIJO not in texto:
        return "ausente", None
    linea = texto[texto.index(MARCA_PREFIJO):].splitlines()[0]
    encontrada = None
    for trozo in linea.split():
        if trozo.startswith("v") and trozo[1:].isdigit():
            encontrada = int(trozo[1:])
            break
    if encontrada is None:      # v1 no llevaba número de versión
        encontrada = 1
    return ("actual" if encontrada == VERSION else "desfasado"), encontrada


def quitar_bloque(destino: Path) -> None:
    """Elimina el bloque del parche dejando intacto el resto del fichero."""
    texto = destino.read_text(encoding="utf-8")
    ini = texto.index(MARCA_PREFIJO)
    fin = texto.index(MARCA_FIN) + len(MARCA_FIN)
    destino.write_text(texto[:ini].rstrip() + "\n" + texto[fin:], encoding="utf-8")


def invalidar_cache_ast(raiz: Path) -> int:
    """Borra la caché AST: guarda lo que produjo el extractor viejo.

    La clave de caché depende del contenido del fichero, no del extractor, así
    que sin esto un .astro sin cambios seguiría sirviendo el resultado antiguo.
    """
    cache = raiz / "graphify-out" / "cache" / "ast"
    if not cache.exists():
        return 0
    n = sum(1 for _ in cache.rglob("*") if _.is_file())
    shutil.rmtree(cache)
    return n


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__ and __doc__.strip().splitlines()[0])
    ap.add_argument("--revertir", action="store_true", help="deshacer el parche")
    ap.add_argument("--estado", action="store_true", help="sólo informar, no tocar nada")
    args = ap.parse_args()

    destino = localizar_extract()
    respaldo = destino.with_suffix(".py.sin-parche-astro")
    raiz = Path(__file__).resolve().parent.parent
    estado, encontrada = estado_parche(destino)

    descripcion = {
        "ausente": "sin parchear",
        "actual": f"PARCHEADO (v{VERSION}, al dia)",
        "desfasado": f"PARCHEADO pero DESFASADO (v{encontrada}, la actual es v{VERSION})",
    }[estado]
    print(f"graphify/extract.py : {destino}")
    print(f"estado              : {descripcion}")

    if args.estado:
        return 0

    if args.revertir:
        if estado == "ausente":
            print("Nada que revertir.")
            return 0
        if respaldo.exists():
            shutil.copy2(respaldo, destino)
            print(f"Restaurado desde {respaldo.name}")
        else:
            quitar_bloque(destino)
            print("Bloque del parche eliminado (no habia respaldo).")
        n = invalidar_cache_ast(raiz)
        print(f"Cache AST invalidada ({n} ficheros). Reconstruye el grafo.")
        return 0

    if estado == "actual":
        print("Ya estaba al dia; no se toca nada.")
        return 0

    if estado == "desfasado":
        # Quitar el bloque viejo ANTES de anadir el nuevo, o quedarian los dos
        # y el segundo _DISPATCH[...] pisaria al primero de forma silenciosa.
        quitar_bloque(destino)
        print(f"Bloque v{encontrada} retirado, se aplica v{VERSION}.")

    if not respaldo.exists():
        shutil.copy2(destino, respaldo)
        print(f"Respaldo creado    : {respaldo.name}")

    with destino.open("a", encoding="utf-8") as fh:
        fh.write(PARCHE)

    # Comprobacion real: reimportar en un proceso limpio y mirar el dispatch.
    import subprocess
    comprobacion = subprocess.run(
        [sys.executable, "-c",
         "from graphify.extract import _DISPATCH;"
         "print(_DISPATCH['.astro'].__name__)"],
        capture_output=True, text=True,
    )
    nombre = comprobacion.stdout.strip()
    if nombre != "extract_astro_enmascarado":
        shutil.copy2(respaldo, destino)
        print("ERROR: la verificacion fallo, se ha restaurado el original.")
        print(comprobacion.stdout, comprobacion.stderr)
        return 1

    print(f"Parche aplicado    : _DISPATCH['.astro'] -> {nombre}()")
    n = invalidar_cache_ast(raiz)
    print(f"Cache AST invalidada ({n} ficheros).")
    print("\nSiguiente paso: reconstruir el grafo con /graphify .")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
