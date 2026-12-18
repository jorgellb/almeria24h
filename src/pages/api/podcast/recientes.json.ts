import type { APIRoute } from 'astro';
import { episodiosPublicos } from '../../../lib/cms/episodios';

export const prerender = false;

/**
 * Las últimas emisiones, para la portada y para la barra de la radio.
 *
 * Un solo punto de datos para los dos, y no uno por sitio: es la misma pregunta
 * —«¿qué se ha emitido últimamente?»— y así la caché del servidor la responde
 * una vez para todo el mundo.
 *
 * Va aparte de la página porque la barra sale en TODAS y sólo pide esto cuando
 * alguien pulsa; la portada sí lo pide al cargar, pero es una petición pequeña
 * y cacheada.
 */
export const GET: APIRoute = async ({ url }) => {
  const pedidos = Number(url.searchParams.get('n') ?? 8);
  const cuantos = Number.isFinite(pedidos) ? Math.min(Math.max(pedidos, 1), 20) : 8;

  try {
    const todos = await episodiosPublicos();
    const episodios = todos.slice(0, cuantos).map((e) => ({
      id: e.id,
      slug: e.slug,
      titulo: e.titulo,
      tipo: e.tipo,
      duracionS: e.duracionS,
      publicadoEn: e.publicadoEn,
      audio: `/podcast-download/${e.id}/${e.slug}.mp3`,
    }));

    /* Las horas de archivo, contadas sobre lo publicado. Es un dato que dice
       de un vistazo el tamaño de esto mejor que el número de piezas. */
    const horas = Math.round(todos.reduce((s, e) => s + (e.duracionS ?? 0), 0) / 3600);

    return new Response(JSON.stringify({ episodios, total: todos.length, horas }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        /* Un minuto: el informativo recién subido tiene que salir en la portada enseguida. */
        'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    console.error('[podcast] No se pudieron leer las emisiones:', (error as Error).message);
    /*
      Se responde 200 con lista vacía y no un error: quien pregunta esto es la
      portada, y un fallo aquí no puede tumbar la portada. Sin episodios, el
      bloque simplemente no se pinta.
    */
    return new Response(JSON.stringify({ episodios: [], total: 0, horas: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
};
