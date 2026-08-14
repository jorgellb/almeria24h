import type { APIRoute } from 'astro';
import { armarPiezas, POR_TANDA } from '../../../lib/cms/piezasDeSeccion';
import { paraLaPortada } from '../../../data/newsData';

export const prerender = false;

/**
 * Las siguientes piezas de una sección, para el botón de «mostrar más».
 *
 * Pública y de sólo lectura: sirve exactamente lo que ya se ve en la página de
 * la sección, nada más.
 *
 * Devuelve las piezas recortadas con `paraLaPortada`, que es la misma forma
 * que reciben los componentes al pintarse en el servidor. Así la tanda que
 * llega por aquí y la que vino en el HTML son indistinguibles, y el listado no
 * cambia de aspecto a partir de la fila treinta y uno.
 */

/** Tope de seguridad: nadie pide el archivo entero de una sentada. */
const MAXIMO = 400;

export const GET: APIRoute = async ({ params, url }) => {
  const slug = String(params.slug ?? '');
  if (!slug) return new Response('Falta la sección', { status: 400 });

  const desde = Math.max(0, Number(url.searchParams.get('desde') ?? 0) || 0);
  const cuantas = Math.min(POR_TANDA, Math.max(1, Number(url.searchParams.get('cuantas') ?? POR_TANDA) || POR_TANDA));

  if (desde >= MAXIMO) {
    return new Response(JSON.stringify({ piezas: [], hayMas: false }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  try {
    /*
      Se pide desde el principio hasta donde haga falta y se corta aquí; el
      porqué está en `armarPiezas`: sobre una lista mezclada y deduplicada, un
      OFFSET de base de datos no cae donde uno cree.
    */
    const hasta = Math.min(MAXIMO, desde + cuantas);
    const { categoria, piezas } = await armarPiezas(slug, hasta);

    if (!categoria) return new Response('Sección no encontrada', { status: 404 });

    const tanda = piezas.slice(desde, desde + cuantas);

    return new Response(
      JSON.stringify({
        piezas: tanda.map(paraLaPortada),
        /* Sólo hay más si esta tanda vino llena: si llegó corta, se acabó. */
        hayMas: tanda.length === cuantas && desde + cuantas < MAXIMO,
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          /* Lo mismo que la página de sección: un minuto, y mientras se
             revalida se sirve lo viejo. */
          'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('[api/seccion] No se pudo servir la tanda:', (error as Error).message);
    return new Response(JSON.stringify({ piezas: [], hayMas: false }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
