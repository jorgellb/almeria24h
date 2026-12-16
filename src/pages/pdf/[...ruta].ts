import type { APIRoute } from 'astro';
import { subidaDePdf } from '../../lib/flipbook/libros';
import { wordpress } from '../../lib/wordpress/cliente';

export const prerender = false;

/**
 * El PDF de un libro de feria, servido por la propia web: `/pdf/<año>/<mes>/<fichero>.pdf`
 * trae `wp-content/uploads/<año>/<mes>/<fichero>.pdf` de cms.
 *
 * Es para el visor del libro (src/lib/flipbook/visor.ts). El navegador no
 * puede pedirlo a cms directamente: la política de contenido solo deja conectar
 * con la propia web y cms no da permiso a otros dominios (CORS). Y lo pide a
 * TROZOS (`Range`): el de la feria de Vera pesa 50 MB y el visor solo baja las
 * páginas que se van a ver. Por eso se pasa el rango tal cual y la respuesta va
 * en chorro, sin guardarla entera en memoria.
 *
 * Solo PDF de la biblioteca (año, mes y un nombre sin carpetas): ni otros
 * ficheros de cms ni de otro sitio. Lo demás, 404 sin preguntar a cms.
 */

/** Lo que tarda cms en EMPEZAR a contestar. El PDF puede tardar lo que haga falta en llegar. */
const ESPERA = 15_000;

const PASAN = ['content-length', 'content-range', 'etag', 'last-modified'];

function noEncontrado() {
  return new Response('No encontrado', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });
}

export const GET: APIRoute = async ({ params, request }) => {
  const subida = subidaDePdf(params.ruta);
  if (!subida || !wordpress) return noEncontrado();

  const pedido: Record<string, string> = {};
  // Solo un rango y bien escrito, que es lo que pide el visor.
  const rango = request.headers.get('range')?.trim();
  if (rango && /^bytes=\d*-\d*$/.test(rango) && rango !== 'bytes=-') pedido.Range = rango;
  // Sin comprimir: Node descomprime solo y el tamaño y el rango de cms dejarían de
  // cuadrar. Con un rango, fetch ya lo pide así por su cuenta.
  else pedido['Accept-Encoding'] = 'identity';
  const siRango = request.headers.get('if-range');
  if (pedido.Range && siRango) pedido['If-Range'] = siRango;

  const plazo = new AbortController();
  const reloj = setTimeout(() => plazo.abort(new Error('cms no contesta')), ESPERA);
  let respuesta: Response;
  try {
    respuesta = await fetch(`${wordpress}/${subida}`, {
      headers: pedido,
      redirect: 'manual',
      // Si quien lo pidió se va, se deja de traer de cms.
      signal: AbortSignal.any([plazo.signal, request.signal]),
    });
  } catch (error) {
    console.error('[pdf]', subida, (error as Error).message);
    return new Response('El PDF no está disponible ahora', { status: 502 });
  } finally {
    clearTimeout(reloj);
  }

  if (respuesta.status === 404) return noEncontrado();
  if (respuesta.status === 416) {
    return new Response(null, { status: 416, headers: { 'Content-Range': respuesta.headers.get('content-range') ?? '' } });
  }
  const tipo = respuesta.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if ((respuesta.status !== 200 && respuesta.status !== 206) || tipo !== 'application/pdf' || !respuesta.body) {
    await respuesta.body?.cancel();
    if (respuesta.status === 200 || respuesta.status === 206) return noEncontrado(); // No era un PDF.
    console.error('[pdf]', subida, 'HTTP', respuesta.status);
    return new Response('El PDF no está disponible ahora', { status: 502 });
  }

  const cabeceras = new Headers({
    'Content-Type': 'application/pdf',
    'Accept-Ranges': 'bytes',
    /*
      Que nadie lo comprima por el camino. El Traefik de Coolify comprime todo lo
      que pasa (lo pone la propia Coolify); un PDF comprimido pierde el tamaño y
      `Accept-Ranges`, y el visor se lo baja entero (visto en la web de prueba el
      16-dic). Traefik no toca una respuesta que ya diga su `Content-Encoding`,
      y `identity` es «sin compresión»: el navegador lo entrega tal cual y PDF.js
      lo da por bueno para pedir trozos. `no-transform` pide lo mismo a una CDN.
    */
    'Content-Encoding': 'identity',
    'X-Content-Type-Options': 'nosniff',
    /*
      Un cuadernillo publicado casi no cambia; si se sustituye, en un día está al
      día. Pero solo el PDF ENTERO va a las cachés compartidas: un trozo (206)
      guardado en una que no distinga rangos se serviría como si fuera el fichero.
    */
    'Cache-Control': respuesta.status === 206 ? 'private, max-age=3600, no-transform' : 'public, max-age=3600, s-maxage=86400, no-transform',
  });
  for (const nombre of PASAN) {
    const valor = respuesta.headers.get(nombre);
    if (valor) cabeceras.set(nombre, valor);
  }
  return new Response(respuesta.body, { status: respuesta.status, headers: cabeceras });
};
