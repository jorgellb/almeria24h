import type { APIRoute } from 'astro';
import { armarMenu } from '../../lib/cms/menu';

export const prerender = false;

/**
 * El menú principal, para la portada.
 *
 * Existe por una asimetría: las páginas de sección se pintan en el servidor y
 * reciben el menú ya armado, pero LA PORTADA ES ESTÁTICA —se sirve de disco en
 * milisegundo y medio, contra el segundo largo que cuesta una SSR— y por tanto
 * lleva incrustado el menú del último despliegue.
 *
 * Sin esto, un editor que reordenara el menú lo vería cambiado en todo el sitio
 * menos en la portada hasta el siguiente despliegue, que es peor que no poder
 * cambiarlo: dos menús distintos en la misma web.
 *
 * Así que la portada se pinta con el menú del build —sin parpadeo, porque casi
 * siempre es el bueno— y lo comprueba aquí al cargar. Sólo se mueve si de
 * verdad ha cambiado.
 */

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
