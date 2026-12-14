import type { APIRoute } from 'astro';
import { armarMenu } from '../../lib/cms/menu';

export const prerender = false;

/** Menú compartido por la portada y las secciones. */

export const GET: APIRoute = async () => {
  const menu = await armarMenu();

  if (!menu) {
    return new Response(JSON.stringify({ menu: null }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  return new Response(JSON.stringify({ menu }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      /* Cinco minutos. Un menú no cambia dos veces en una tarde, y así la
         portada no consulta la base en cada visita. */
      'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });
};
