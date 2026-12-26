import { alPaso } from './alPaso';

/**
 * Un fichero de la biblioteca de cms servido por la propia web (lib/subidas.ts):
 * los PDF de los libros (`/pdf/…`) y los audios del texto de las noticias (`/audio/…`).
 *
 * Se pide a cms por dentro y va en chorro, sin guardarlo entero en memoria. Y a
 * TROZOS (`Range`) si así se pide: el visor del libro baja solo las páginas que se
 * ven (el de la feria de Vera pesa 50 MB) y el reproductor salta por el audio. Por
 * eso se pasa el rango tal cual.
 *
 * Lo que cms no sirve con el tipo esperado no se sirve (404): la ruta no puede
 * convertirse en una puerta a otra cosa de cms.
 */

/** Lo que tarda cms en EMPEZAR a contestar. El fichero puede tardar lo que haga falta en llegar. */
const ESPERA = 15_000;

const PASAN = ['content-length', 'content-range', 'etag', 'last-modified'];

export function noEncontrado(): Response {
  return new Response('No encontrado', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });
}

export interface ComoPasar {
  /** Para el registro: `[pdf]`, `[audio]`. */
  etiqueta: string;
  /** El tipo que dice cms (sin parámetros, en minúsculas) es de esta clase. */
  esDelTipo: (tipo: string) => boolean;
  /** El aviso si cms no contesta. */
  noDisponible: string;
}

export async function pasarDeCms(url: string, request: Request, como: ComoPasar): Promise<Response> {
  const pedido: Record<string, string> = {};
  // Solo un rango y bien escrito, que es lo que piden el visor y el reproductor.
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
    respuesta = await fetch(url, {
      headers: pedido,
      redirect: 'manual',
      // Si quien lo pidió se va, se deja de traer de cms.
      signal: AbortSignal.any([plazo.signal, request.signal]),
    });
  } catch (error) {
    console.error(como.etiqueta, url, (error as Error).message);
    return new Response(como.noDisponible, { status: 502 });
  } finally {
    clearTimeout(reloj);
  }

  if (respuesta.status === 404) return noEncontrado();
  if (respuesta.status === 416) {
    return new Response(null, { status: 416, headers: { 'Content-Range': respuesta.headers.get('content-range') ?? '' } });
  }
  const tipo = respuesta.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
  if ((respuesta.status !== 200 && respuesta.status !== 206) || !como.esDelTipo(tipo) || !respuesta.body) {
    await respuesta.body?.cancel();
    if (respuesta.status === 200 || respuesta.status === 206) return noEncontrado(); // No era de su clase.
    console.error(como.etiqueta, url, 'HTTP', respuesta.status);
    return new Response(como.noDisponible, { status: 502 });
  }

  const cabeceras = new Headers({
    'Content-Type': tipo,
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
      Lo publicado casi no cambia; si se sustituye, en un día está al día. Pero
      solo el fichero ENTERO va a las cachés compartidas: un trozo (206) guardado
      en una que no distinga rangos se serviría como si fuera el fichero.
    */
    'Cache-Control': respuesta.status === 206 ? 'private, max-age=3600, no-transform' : 'public, max-age=3600, s-maxage=86400, no-transform',
  });
  for (const nombre of PASAN) {
    const valor = respuesta.headers.get(nombre);
    if (valor) cabeceras.set(nombre, valor);
  }
  // A quien solo pregunta (HEAD) no se le manda el cuerpo, y hay que decirle a cms que no lo traiga.
  if (request.method === 'HEAD') {
    await respuesta.body.cancel();
    return new Response(null, { status: respuesta.status, headers: cabeceras });
  }
  return new Response(alPaso(respuesta.body), { status: respuesta.status, headers: cabeceras });
}
