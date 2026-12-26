/**
 * Los ficheros de /_astro/ de las compilaciones anteriores, unos días más (revisión del 20-dic).
 *
 * Cada compilación cambia el nombre de sus ficheros (llevan huella) y la imagen nueva solo
 * trae los suyos. Pedían los de antes, y se llevaban un 404:
 *   · Googlebot y Applebot, que pintan la página días después con el HTML que guardaron;
 *   · las pestañas abiertas durante un despliegue: la parte interactiva que aún no había
 *     cargado ya no cargaba;
 *   · el contenedor viejo durante el relevo, que no tiene los del nuevo.
 *
 * Al arrancar, antes de escuchar (y por tanto antes de recibir visitas), cada versión copia
 * los suyos al volumen de las fotos reducidas, que sobrevive a los despliegues y que montan
 * los dos contenedores del relevo. Lo que no encuentra la versión actual se busca ahí. Se
 * poda lo que lleva más de DIAS_ARCHIVO sin estar en ninguna versión que haya arrancado.
 *
 * JavaScript sin dependencias: lo carga servidor.mjs tal cual y se prueba suelto
 * (scripts/probar-astro-anteriores.mjs).
 */
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, utimesSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';

export const DIAS_ARCHIVO = 14;

const TIPOS = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
};

/** Nombre de fichero con huella, sin barras ni punto delante; como mucho dentro de fonts/. */
const DE_ASTRO = /^\/_astro\/((?:fonts\/)?[A-Za-z0-9_-][A-Za-z0-9._-]*)$/;

/** Las rutas relativas («Portada.X.js», «fonts/letra.Y.woff2») de una carpeta y su fonts/. */
function ficherosDe(dir) {
  const lista = [];
  for (const sub of ['', 'fonts']) {
    let nombres;
    try {
      nombres = readdirSync(join(dir, sub), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const n of nombres) if (n.isFile() && !n.name.startsWith('.')) lista.push(sub ? `${sub}/${n.name}` : n.name);
  }
  return lista;
}

/** Copia al archivo los ficheros de esta versión y poda los que caducaron. Síncrono: va antes de escuchar. */
export function guardarAstroDeEstaVersion(origen, archivo, ahora = Date.now()) {
  const propios = ficherosDe(origen);
  if (!propios.length) return { copiados: 0, podados: 0 };
  mkdirSync(join(archivo, 'fonts'), { recursive: true });
  const momento = ahora / 1000;
  let copiados = 0;
  for (const relativa of propios) {
    const destino = join(archivo, relativa);
    if (!existsSync(destino)) {
      copyFileSync(join(origen, relativa), destino);
      copiados++;
    }
    // Los de la versión que arranca se renuevan: mientras sigan en uso no caducan.
    utimesSync(destino, momento, momento);
  }
  const enUso = new Set(propios);
  const limite = ahora - DIAS_ARCHIVO * 86_400_000;
  let podados = 0;
  for (const relativa of ficherosDe(archivo)) {
    if (enUso.has(relativa)) continue;
    const fichero = join(archivo, relativa);
    try {
      if (statSync(fichero).mtimeMs < limite) {
        unlinkSync(fichero);
        podados++;
      }
    } catch {
      // Lo ha podado a la vez el otro contenedor del relevo.
    }
  }
  return { copiados, podados };
}

function esFichero(ruta) {
  try {
    return statSync(ruta).isFile();
  } catch {
    return false;
  }
}

/**
 * Sirve del archivo un fichero de /_astro/ que la versión actual no tiene. Devuelve true si
 * ha respondido; false si la petición sigue hacia Astro (lo actual, lo que no está, lo raro).
 */
export function servirAstroAnterior(peticion, respuesta, ruta, { actual, archivo }) {
  if (!ruta.startsWith('/_astro/') || (peticion.method !== 'GET' && peticion.method !== 'HEAD')) return false;
  const nombre = DE_ASTRO.exec(ruta)?.[1];
  const tipo = nombre && TIPOS[extname(nombre).toLowerCase()];
  if (!tipo || esFichero(join(actual, nombre))) return false;
  const raiz = resolve(archivo);
  const fichero = resolve(raiz, nombre);
  if (!fichero.startsWith(raiz + sep) || !esFichero(fichero)) return false;
  respuesta.setHeader('Content-Type', tipo);
  respuesta.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  respuesta.setHeader('Content-Length', statSync(fichero).size);
  if (peticion.method === 'HEAD') {
    respuesta.writeHead(200).end();
    return true;
  }
  respuesta.writeHead(200);
  // `pipeline` cierra el fichero si el lector se va a medias; con `pipe` quedaba abierto (26-dic).
  pipeline(createReadStream(fichero), respuesta, () => {});
  return true;
}
