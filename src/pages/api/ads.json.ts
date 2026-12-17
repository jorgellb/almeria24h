import type { APIRoute } from 'astro';
import { LEFT_RAIL, RIGHT_RAIL } from '../../data/ads';
import { ensureSchema, readSlots } from '../../lib/db';

export const prerender = false;

/**
 * Anuncios que sirve la web. Público y sólo de lectura.
 *
 * El servidor guarda la lista un minuto en memoria (`readSlots`) y un CDN
 * delante puede guardarla otro tanto (`s-maxage`), así que:
 *  - la base de datos recibe como mucho una consulta por minuto, aunque haya
 *    miles de visitas —el pool son dos conexiones y no hay agrupador delante—,
 *  - un cambio en el panel se ve en un par de minutos como mucho, sin
 *    reconstruir nada.
 *
 * En el navegador vale 15 segundos (`max-age`). Las páginas la precargan desde
 * la cabecera (Layout, `anuncios`) y el carril la usa 1-3 s después: con
 * `max-age=0` ya estaba caducada al usarla y, por `stale-while-revalidate`, el
 * navegador la volvía a pedir en segundo plano. Dos peticiones por visita.
 *
 * Si la base falla, se devuelven los huecos vacíos en vez de un error: la web
 * debe seguir funcionando aunque la publicidad no cargue.
 */
export const GET: APIRoute = async () => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=15, s-maxage=60, stale-while-revalidate=600',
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
