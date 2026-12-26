/**
 * Servidor del portal. Es la única forma admitida de arrancarlo: tanto el
 * contenedor como `npm start` pasan por aquí.
 *
 * Existe por las cabeceras de seguridad. Cuando la portada y las noticias eran
 * páginas estáticas, el middleware de Astro no las alcanzaba y se quedaban sin
 * cabeceras justo donde entra el lector. Hoy todo se pinta en el servidor, pero
 * siguen poniéndose aquí, delante de todo, para que tampoco se escapen lo que
 * se sirve fuera de Astro (el volumen de medios) ni las respuestas de error.
 */

import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { pipeline } from 'node:stream';
import { normalize, resolve, sep, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guardarAstroDeEstaVersion, servirAstroAnterior } from './servidor/astroAnteriores.mjs';
import { conSuConexion } from './servidor/conexion.mjs';

// El módulo de Astro arranca su propio servidor al importarlo si no se le dice
// lo contrario, y entonces sobraría este.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';

const { handler } = await import('./dist/server/entry.mjs');

const CABECERAS = {
  // Obliga a HTTPS durante un año.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  // El navegador no adivina el tipo de un fichero.
  'X-Content-Type-Options': 'nosniff',
  // Al salir a otro sitio sólo se manda el dominio, no la ruta leída.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  /*
    La política de contenido COMPLETA la construye Astro (ver `security.csp` en
    astro.config.mjs) y la manda como cabecera con cada página: `script-src` con
    las firmas, `img-src`, `frame-src` y las demás, también estas tres. Al
    pintar una página, la suya sustituye a esta.

    Esta queda para lo que Astro no pinta —el volumen de medios, de aquí abajo,
    y cualquier respuesta de error que no llegue a ser una página—:

      · `frame-ancestors`: impide meter el diario en un marco ajeno para el
        secuestro de clics (una capa invisible encima que convierte un clic
        normal en otra cosa);
      · `base-uri` y `form-action`.
  */
  'Content-Security-Policy': "frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
  'X-Frame-Options': 'SAMEORIGIN',
  // Se renuncia a permisos que esta web no usa; si un anuncio de terceros
  // pidiera cámara o localización, el navegador se lo niega.
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  /*
    Aísla la pestaña del diario de cualquiera que la abra.

    Sin esto, una página que abra el diario con window.open conserva una
    referencia viva a esa ventana. Con `same-origin` esa referencia se corta, y
    de paso el navegador puede aislar el proceso, que es lo que protege de las
    fugas por canal lateral tipo Spectre.
  */
  'Cross-Origin-Opener-Policy': 'same-origin',
  /*
    Nadie de fuera puede incrustar lo que sirve este dominio.

    `same-site` y no `same-origin`: hay que dejar sitio a un subdominio propio
    —el de la radio, por ejemplo— sin abrir la puerta a que otra web cuelgue
    directamente las fotos del archivo y se ahorre el ancho de banda a costa
    del diario.
  */
  'Cross-Origin-Resource-Policy': 'same-site',
  /*
    Cierra la puerta de los clientes viejos de Flash y Acrobat, que buscan un
    crossdomain.xml en la raíz para decidir si pueden leer de este dominio. No
    hay ninguno, pero declararlo cuesta una línea y evita depender de que no lo
    haya.
  */
  'X-Permitted-Cross-Domain-Policies': 'none',
};

/**
 * Archivo de imágenes de Actualidad Almanzora, servido desde un volumen.
 *
 * Son 236 MB y no pueden ir ni en el repositorio ni en la imagen de Docker: en
 * el repositorio no son código y en la imagen habría que reconstruirla entera
 * para añadir una foto. Viven en un volumen persistente de Coolify montado en
 * /img, que sobrevive a los despliegues.
 *
 * Se sirven en /medios/ y NO en /img/, aunque el volumen se monte ahí: la web
 * ya usa /img/ para sus propios recursos —el logo, la imagen de respaldo—, que
 * salen de public/. Compartir el prefijo haría que uno tapara al otro según
 * quién resolviera primero, y eso se descubre el día que desaparece el logo.
 *
 *   URL   /medios/2021/12/foto.jpg
 *   disco /img/2021/12/foto.jpg
 */
const MEDIOS_URL = '/medios/';
const MEDIOS_DIR = resolve(process.env.MEDIOS_DIR ?? '/img');

/*
  Lista blanca, no lista negra. Sólo se sirve lo que se sabe qué es, porque la
  cabecera `nosniff` obliga a acertar con el tipo y porque un directorio de
  subidas ajenas no es sitio para servir cualquier extensión que aparezca.

  Sin SVG a propósito: comprobado que el archivo no tiene ninguno, y un SVG
  puede llevar scripts dentro que se ejecutarían en nuestro propio dominio.
  Los dos PDF que hay sí entran, que venían puestos como imagen de alguna
  entrada.
*/
const TIPOS = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  /*
    Audio y vídeo del archivo: 74 ogg, 32 mp4 y 27 mp3 de declaraciones y
    entrevistas. Estaban subidos al volumen y daban 404 porque esta lista sólo
    tenía imágenes, así que el material estaba ahí sin que nadie pudiera oírlo.
  */
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

/** Devuelve true si ya ha respondido; false si la petición no era para él. */
function servirMedio(peticion, respuesta, ruta) {
  if (!ruta.startsWith(MEDIOS_URL)) return false;

  if (peticion.method !== 'GET' && peticion.method !== 'HEAD') {
    respuesta.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return true;
  }

  const noEncontrado = () => {
    respuesta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    respuesta.end('No encontrado');
    return true;
  };

  let relativa;
  try {
    relativa = decodeURIComponent(ruta.slice(MEDIOS_URL.length));
  } catch {
    return noEncontrado(); // porcentaje mal formado
  }

  // Un byte nulo trunca la ruta en algunas capas de C: fuera antes de tocar disco.
  if (!relativa || relativa.includes('\0')) return noEncontrado();

  /*
    NADA QUE EMPIECE POR PUNTO, en ningún tramo de la ruta.

    Hasta ahora este servidor entregaba cualquier fichero del volumen cuya
    extensión estuviera en la lista, ocultos incluidos. El listado del panel sí
    los saltaba, así que un `.algo` dentro del volumen no se veía en el panel y
    se descargaba igual con sólo saber la ruta: invisible y público a la vez, que
    es la peor combinación.

    Importa desde que existe la papelera. Lo borrado tiene que seguir en el
    volumen —es lo único que sobrevive a un despliegue— pero NO puede servirse:
    una foto que la redacción retiró seguiría a un clic de quien recordara su
    dirección, y entonces la papelera no sería una papelera.
  */
  if (relativa.split('/').some((tramo) => tramo.startsWith('.'))) return noEncontrado();

  const tipo = TIPOS[extname(relativa).toLowerCase()];
  if (!tipo) return noEncontrado();

  /*
    La comprobación que de verdad importa. `normalize` resuelve los `..`, y
    después se exige que el resultado siga estando DENTRO de la carpeta: sin
    esto, /medios/../../etc/passwd sería una lectura arbitraria del contenedor.
    Se compara con el separador pegado para que /imgtrampa no cuele como /img.
  */
  const destino = resolve(MEDIOS_DIR, normalize(relativa));
  if (destino !== MEDIOS_DIR && !destino.startsWith(MEDIOS_DIR + sep)) return noEncontrado();

  let info;
  try {
    info = statSync(destino);
  } catch {
    return noEncontrado();
  }
  if (!info.isFile()) return noEncontrado();

  respuesta.setHeader('Content-Type', tipo);
  respuesta.setHeader('Last-Modified', info.mtime.toUTCString());

  /*
    Lo que sale de aquí lo ha subido una persona, no lo ha escrito el programa,
    así que se le pone una política propia y cerrada: abierto directamente en
    una pestaña, un fichero del volumen no puede cargar NADA.

    La lista blanca de extensiones ya deja fuera lo peligroso de verdad —el SVG,
    que lleva scripts dentro, y cualquier cosa que huela a HTML—, pero esa lista
    protege mientras nadie le añada una extensión sin pensarlo. Esto sigue
    protegiendo aunque eso pase.

    El PDF se queda con la política general a propósito: el visor del navegador
    necesita cargar sus propias piezas para pintarlo, y con `default-src 'none'`
    hay navegadores que enseñan una página en blanco. El PDF, además, se pinta
    en el visor y no en el documento, así que no alcanza a nada de este dominio.
  */
  if (tipo !== 'application/pdf') {
    respuesta.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
    );
  }
  /*
    Un año e inmutable: son ficheros de un archivo cerrado, no cambian nunca. Y
    si alguno se sustituye, WordPress ya versionaba el nombre.
  */
  respuesta.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  /*
    Sin esto no se puede avanzar dentro de un audio.

    El navegador pide trozos con `Range` para poder saltar al minuto cinco de
    una declaración sin descargarse los sesenta megas anteriores, y si el
    servidor no lo admite, la barra de progreso no se deja arrastrar. Con
    ficheros de 60 MB eso convierte un reproductor en algo inservible.
  */
  respuesta.setHeader('Accept-Ranges', 'bytes');

  let inicio = 0;
  let fin = info.size - 1;
  let parcial = false;

  const pedido = peticion.headers.range;
  if (pedido) {
    // Sólo un rango, que es lo que piden los navegadores para audio y vídeo.
    const trozos = /^bytes=(\d*)-(\d*)$/.exec(String(pedido).trim());
    if (trozos) {
      const desde = trozos[1];
      const hasta = trozos[2];

      if (desde === '' && hasta !== '') {
        // `bytes=-500`: los últimos 500 bytes.
        inicio = Math.max(0, info.size - Number(hasta));
      } else if (desde !== '') {
        inicio = Number(desde);
        if (hasta !== '') fin = Math.min(fin, Number(hasta));
      }

      if (inicio > fin || inicio >= info.size) {
        respuesta.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
        respuesta.end();
        return true;
      }
      parcial = true;
    }
  }

  if (parcial) {
    respuesta.setHeader('Content-Range', `bytes ${inicio}-${fin}/${info.size}`);
  }
  respuesta.setHeader('Content-Length', fin - inicio + 1);

  if (peticion.method === 'HEAD') {
    respuesta.writeHead(parcial ? 206 : 200).end();
    return true;
  }

  respuesta.writeHead(parcial ? 206 : 200);
  // `pipeline` cierra el fichero si el lector se va a medias; con `pipe` quedaba abierto (26-dic).
  pipeline(createReadStream(destino, { start: inicio, end: fin }), respuesta, () => {});
  return true;
}

/*
  Los ficheros fijos de public/ sin huella en el nombre: el logo, los iconos y
  los mapas. Astro los sirve con `max-age=0`, así que el navegador volvía a
  preguntar por cada uno en cada página que se abría. Una hora sin preguntar y
  un día sirviendo el guardado mientras lo comprueba por detrás: si se cambia
  uno con el mismo nombre (el mapa de la maqueta se regenera así), se ve el
  nuevo en la visita siguiente. Los de /_astro/ llevan huella y ya son
  inmutables. Solo si el fichero existe: una ruta que no está acaba en la
  página 404 de Astro, y esa no se puede quedar guardada una hora.
*/
const CLIENTE = fileURLToPath(new URL('./dist/client/', import.meta.url));
const FIJOS = /^\/(?:img|mapas|anuncios)\/|^\/(?:favicon\.ico|icono-192\.png|apple-touch-icon\.png)$/;

function esFicheroFijo(ruta) {
  if (!FIJOS.test(ruta)) return false;
  let limpia;
  try {
    limpia = decodeURIComponent(ruta);
  } catch {
    return false;
  }
  const fichero = resolve(CLIENTE, '.' + limpia);
  if (!fichero.startsWith(CLIENTE)) return false;
  try {
    return statSync(fichero).isFile();
  } catch {
    return false;
  }
}

/*
  Los ficheros de /_astro/ de las versiones anteriores, unos días más (revisión del 20-dic):
  los piden Googlebot con el HTML que guardó, las pestañas abiertas durante un despliegue y,
  en el relevo, el contenedor viejo los del nuevo. Se copian al volumen de las fotos
  reducidas ANTES de escuchar, así que ya están cuando llega la primera visita.
  Ver servidor/astroAnteriores.mjs.
*/
const ASTRO_ACTUAL = join(CLIENTE, '_astro');
const ASTRO_ARCHIVO = process.env.FOTOS_DIR ? resolve(process.env.FOTOS_DIR, 'astro-anteriores') : null;
if (ASTRO_ARCHIVO) {
  try {
    const { copiados, podados } = guardarAstroDeEstaVersion(ASTRO_ACTUAL, ASTRO_ARCHIVO);
    console.log(`[portal] ficheros de /_astro/ guardados para después: ${copiados} nuevos, ${podados} podados`);
  } catch (error) {
    console.warn('[portal] no se pudieron guardar los ficheros de /_astro/:', error.message);
  }
}

const servidor = http.createServer((peticion, respuesta) => {
  for (const [clave, valor] of Object.entries(CABECERAS)) {
    respuesta.setHeader(clave, valor);
  }

  // El panel y la API no aportan nada a un buscador.
  const ruta = (peticion.url ?? '/').split('?')[0];
  const esPanel = ruta === '/admin' || ruta.startsWith('/admin/');
  if (esPanel || ruta.startsWith('/api/')) {
    respuesta.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  /*
    El panel no se guarda en ninguna caché intermedia. Lo declaraba vercel.json,
    que fuera de Vercel no lee nadie; al mudarse el portal se quedó sin esta
    cabecera y nada avisaba. Las respuestas de la API ya la traen puesta una a
    una, pero el HTML del panel no.
  */
  if (esPanel) {
    respuesta.setHeader('Cache-Control', 'no-store');
  }

  // El archivo de imágenes va antes que Astro: vive fuera del proyecto, en un
  // volumen, así que el servidor de Astro no sabe nada de él.
  if (servirMedio(peticion, respuesta, ruta)) return;
  if (ASTRO_ARCHIVO && servirAstroAnterior(peticion, respuesta, ruta, { actual: ASTRO_ACTUAL, archivo: ASTRO_ARCHIVO })) return;

  if (esFicheroFijo(ruta)) {
    respuesta.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  }

  // Con la conexión a mano, la radio y los ficheros largos van al paso del lector (lib/alPaso.ts).
  conSuConexion(respuesta, () => handler(peticion, respuesta));
});

const puerto = Number(process.env.PORT ?? 4321);
// 0.0.0.0 y no localhost: dentro de un contenedor, escuchar sólo en localhost
// deja el servidor inalcanzable desde fuera aunque el puerto esté publicado.
const anfitrion = process.env.HOST ?? '0.0.0.0';

servidor.listen(puerto, anfitrion, () => {
  console.log(`[portal] escuchando en http://${anfitrion}:${puerto}`);
  precalentar();
});

/**
 * Pide un par de páginas a sí mismo nada más arrancar.
 *
 * Las secciones y la Agenda salen a buscar fuera —a WordPress y Blogger las
 * unas, a Turismo Levante la otra— y guardan el resultado en memoria. Como esa
 * memoria nace vacía en cada despliegue, el primero que entraba pagaba la
 * espera entera: 3,4 s en una sección y 2,7 s en la Agenda, medidos.
 *
 * Haciéndolo aquí, esa espera la paga el contenedor mientras nadie mira. Si
 * falla no importa: es un adelanto, no un requisito, y la página volverá a
 * intentarlo cuando llegue el primer lector de verdad.
 */
function precalentar() {
  const rutas = ['/', '/agenda'];

  for (const ruta of rutas) {
    fetch(`http://127.0.0.1:${puerto}${ruta}`, {
      headers: { 'User-Agent': 'Almeria24h/precalentado' },
      signal: AbortSignal.timeout(20_000),
    })
      .then((r) => console.log(`[portal] precalentado ${ruta} (${r.status})`))
      .catch((error) => console.warn('[portal] no se pudo precalentar %s: %s', ruta, error.message));
  }
}

/*
  Al desplegar, Coolify manda SIGTERM y espera. Sin esto el proceso muere de
  golpe y corta la petición que estuviera sirviendo —o la emisión de la radio—
  en mitad de la frase.
*/
for (const señal of ['SIGTERM', 'SIGINT']) {
  process.on(señal, () => {
    servidor.close(() => process.exit(0));
    // Si alguna conexión se resiste (la radio no termina nunca), no se espera
    // eternamente.
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
