import type { APIRoute } from 'astro';
import { buscarEnElArchivo } from '../../lib/cms/buscar';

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
 */

const MAXIMO = 20;

export const GET: APIRoute = async ({ url }) => {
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
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
};
