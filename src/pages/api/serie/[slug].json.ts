import type { APIRoute } from 'astro';
import { armarPiezas } from '../../../lib/cms/piezasDeSeccion';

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
    const { piezas } = await armarPiezas(slug, 50);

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
    /* Lista vacía y 200: quien pregunta es la portada, y un fallo aquí no puede
       tumbarla. Sin piezas, la tarjeta no se pinta. */
    return new Response(JSON.stringify({ piezas: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
