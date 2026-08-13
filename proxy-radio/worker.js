/**
 * Proxy TLS para el stream de Radio Almería 24h (Cloudflare Worker).
 *
 * Problema: el Icecast responde en http://94.177.245.40:8000 y no tiene TLS.
 * Al servir la web en https://, el navegador bloquea el audio por mixed
 * content y el reproductor no suena nunca.
 *
 * No se puede resolver con una función de Vercel: las serverless tienen un
 * tope de duración (60 s en Hobby) y cortarían la emisión. Un Worker sí puede
 * devolver el cuerpo en streaming sin límite de duración.
 *
 * Despliegue:
 *   1. npm i -g wrangler && wrangler login
 *   2. wrangler deploy   (desde esta carpeta)
 *   3. Asigna la ruta radio.almerianoticias24h.es/stream en el panel de Cloudflare
 *   4. Pon esa URL en PUBLIC_RADIO_STREAM_URL en Vercel
 */

const UPSTREAM = 'http://94.177.245.40:8000/actualidadalmanzora';

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Método no permitido', { status: 405 });
    }

    const upstream = await fetch(UPSTREAM, {
      method: request.method,
      headers: {
        // Icecast necesita ver estas dos para servir el stream correctamente.
        'User-Agent': request.headers.get('User-Agent') ?? 'Almeria24h/1.0',
        ...(request.headers.get('Range') ? { Range: request.headers.get('Range') } : {}),
      },
    });

    if (!upstream.ok || !upstream.body) {
      return new Response('La emisora no responde', { status: 502 });
    }

    // Se devuelve upstream.body sin await: pasa en streaming, no se bufferiza.
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...corsHeaders(),
        'Content-Type': upstream.headers.get('Content-Type') ?? 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  },
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Icy-MetaData',
  };
}
