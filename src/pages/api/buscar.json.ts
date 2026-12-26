import type { APIRoute } from 'astro';
import { buscarEnElArchivo } from '../../lib/cms/buscar';
import { consumir, origenDe } from '../../lib/limitador';

export const prerender = false;

/**
 * El buscador, para la ventana emergente de la cabecera.
 *
 * Pública y de sólo lectura: devuelve lo mismo que ya se puede leer en la web.
 *
 * No se cachea por consulta —cada lector escribe una cosa distinta y guardar
 * mil respuestas de una sola visita no ahorra nada—, pero sí se le pide al
 * navegador que no la guarde, para que al volver a abrir la ventana no salgan
 * los resultados de la búsqueda anterior.
 *
 * LLEVA FRENO, y es el endpoint público que más lo necesitaba. Una consulta
 * recorre el archivo entero plegando acentos, y cuando no llena la página baja
 * al cuerpo de los artículos: 236 ms medidos, que es lo que cuesta cualquier
 * búsqueda rara. Con el pool en dos conexiones, un script lanzando búsquedas
 * sin parar no tumbaba sólo la lupa: dejaba sin plazas a la base, y con ella se
 * cae cada página del diario que se pinta en el servidor.
 *
 * Treinta por minuto: el buscador ya espera a que dejes de teclear y cancela la
 * anterior, así que ni el lector más rápido se acerca.
 */

const MAXIMO = 20;
const LIMITE = { maximo: 30, ventanaS: 60 };

export const GET: APIRoute = async ({ url, request }) => {
  const cupo = consumir(`buscar:${origenDe(request.headers)}`, LIMITE);
  if (!cupo.permitido) {
    return new Response(
      JSON.stringify({ resultados: [], consulta: '', error: 'Demasiadas búsquedas seguidas.' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': String(cupo.esperaS),
        },
      }
    );
  }

  const consulta = (url.searchParams.get('q') ?? '').trim();

  /* Con una letra no se busca: devolvería medio archivo y tardaría en vano. */
  if (consulta.length < 2) {
    return new Response(JSON.stringify({ resultados: [], consulta }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  try {
    const resultados = await buscarEnElArchivo(consulta, MAXIMO);
    return new Response(JSON.stringify({ resultados, consulta }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[buscar] La consulta falló:', (error as Error).message);
    return new Response(JSON.stringify({ resultados: [], consulta, error: true }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' },
    });
  }
};
