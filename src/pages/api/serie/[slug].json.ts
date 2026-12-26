import type { APIRoute } from 'astro';
import { armarPiezas } from '../../../lib/cms/piezasDeSeccion';
import { obtenerCategoriaPorSlug } from '../../../lib/cms/categorias';

export const prerender = false;

/**
 * Las piezas de una serie, para la tarjeta de portada.
 *
 * Va por slug y no fijo a «accidentes-trenes» porque una serie no es un caso
 * único: en cuanto haya otra, la tarjeta sirve igual cambiando una palabra.
 *
 * SE DEVUELVE EL RECUENTO REAL, no un número escrito a mano. La tarjeta dice
 * «5 entregas»; el día que se publique la sexta, ese número tiene que subir
 * solo o la portada empieza a mentir.
 */
export const GET: APIRoute = async ({ params }) => {
  const slug = String(params.slug ?? '');

  try {
    /* Cincuenta de tope: una serie de más de cincuenta entregas no existe, y
       poner un límite evita traerse un archivo entero si alguien apunta esto a
       una sección grande por error. */
    /* La sección se pide aquí, sin tragarse el fallo: `armarPiezas` la daba por inexistente
       y la lista vacía se quedaba diez minutos en Cloudflare (26-dic). */
    const { piezas } = await armarPiezas(slug, 50, await obtenerCategoriaPorSlug(slug));

    return new Response(
      JSON.stringify({
        piezas: piezas.map((p) => ({
          slug: p.slug,
          titulo: p.title,
          autor: p.author ?? null,
          imagenUrl: p.imageUrl ?? null,
        })),
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600',
        },
      }
    );
  } catch (error) {
    console.error('[serie] No se pudo leer', slug, (error as Error).message);
    /* 503 y sin guardar: la tarjeta de la portada no se pinta sin piezas, y la visita
       siguiente vuelve a preguntar. */
    return new Response(JSON.stringify({ piezas: [] }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' },
    });
  }
};
