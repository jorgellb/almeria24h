import type { APIRoute } from 'astro';
import { obtenerTiempo } from '../../lib/tiempo';
import { leerAjustes } from '../../lib/cms/ajustes';

export const prerender = false;

/**
 * Predicción para la cabecera. Pública y de sólo lectura.
 *
 * Se cachea media hora en el CDN, que es de sobra para el tiempo y evita
 * gastar llamadas a AEMET, que limita el uso por clave. Si no hay clave
 * configurada devuelve `null` y la cabecera no pinta nada, sin error.
 */
export const GET: APIRoute = async () => {
  const cabeceras = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=1800, stale-while-revalidate=7200',
  };

  try {
    const ajustes = await leerAjustes();
    const tiempo = await obtenerTiempo(ajustes.aemetMunicipio);
    return new Response(JSON.stringify({ tiempo }), { headers: cabeceras });
  } catch (error) {
    console.warn('[api/tiempo]', (error as Error).message);
    return new Response(JSON.stringify({ tiempo: null }), {
      headers: { ...cabeceras, 'Cache-Control': 'no-store' },
    });
  }
};
