import type { APIRoute } from 'astro';
import { LEFT_RAIL, RIGHT_RAIL } from '../../data/ads';
import { ensureSchema, readSlots } from '../../lib/db';

export const prerender = false;

/**
 * Anuncios que sirve la web. Público y sólo de lectura.
 *
 * Se cachea 60 segundos en el CDN con `stale-while-revalidate`, así que:
 *  - la base de datos recibe como mucho una consulta por minuto, aunque haya
 *    miles de visitas (importante: el plan gratuito de Aiven tiene pocas
 *    conexiones y no trae agrupador),
 *  - un cambio en el panel se ve en menos de un minuto, sin reconstruir nada.
 *
 * Si la base falla, se devuelven los huecos vacíos en vez de un error: la web
 * debe seguir funcionando aunque la publicidad no cargue.
 */
export const GET: APIRoute = async () => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600',
  };

  try {
    await ensureSchema();
    const slots = await readSlots();
    return new Response(JSON.stringify({ slots }), { headers });
  } catch (error) {
    console.error('[api/ads] No se pudieron leer los anuncios:', (error as Error).message);
    return new Response(JSON.stringify({ slots: [...LEFT_RAIL, ...RIGHT_RAIL], degraded: true }), {
      headers: { ...headers, 'Cache-Control': 'no-store' },
    });
  }
};
