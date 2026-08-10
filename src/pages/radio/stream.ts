import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * Puente hacia la emisión de la radio.
 *
 * El Icecast original sólo sirve por HTTP, y un navegador en una web HTTPS
 * bloquea ese audio por contenido mixto: la radio simplemente no sonaba. Este
 * puente lo pide desde el servidor y lo reenvía por HTTPS.
 *
 * Antes lo hacía una reescritura en vercel.json, que fuera de Vercel no lee
 * nadie. Al mudarse a un servidor propio la radio se habría quedado muda sin
 * que nada avisara, así que el puente pasa a ser código del propio portal.
 */

const ORIGEN = 'http://94.177.245.40:8000/actualidadalmanzora';

export const GET: APIRoute = async ({ request }) => {
  try {
    const arriba = await fetch(ORIGEN, {
      headers: {
        // Icecast decide el formato por esto; sin reenviarlo, algunos
        // servidores devuelven la página de estado en vez del audio.
        Accept: request.headers.get('accept') ?? '*/*',
        'User-Agent': 'Almeria24h/1.0',
      },
    });

    if (!arriba.ok || !arriba.body) {
      return new Response('La emisora no responde', { status: 502 });
    }

    /*
      Se devuelve el cuerpo tal cual, sin acumularlo: es un flujo continuo y
      sin final. Leerlo entero antes de responder llenaría la memoria del
      servidor y el oyente no oiría nunca nada.
    */
    return new Response(arriba.body, {
      headers: {
        'Content-Type': arriba.headers.get('content-type') ?? 'audio/mpeg',
        'Cache-Control': 'no-store',
        // Sin esto, algún intermediario intenta almacenar un flujo infinito.
        'Accept-Ranges': 'none',
      },
    });
  } catch (error) {
    console.error('[radio] No se pudo puentear la emisión:', (error as Error).message);
    return new Response('La emisora no responde', { status: 502 });
  }
};
