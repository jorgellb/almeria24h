import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { getNews } from '../../../lib/news';

export const prerender = false;

/**
 * Noticias disponibles para elegir la apertura de portada.
 *
 * Devuelve lo justo para pintar la lista del panel —titular, fecha, sección y
 * miniatura—, no el cuerpo: son ochenta y pico piezas y mandar el texto entero
 * multiplicaría el peso de la respuesta sin que se use.
 */
export const GET: APIRoute = async (context) => {
  const denegado = requireAdmin(context);
  if (denegado) return denegado;

  try {
    const { articles, generatedAt } = await getNews();

    const noticias = articles.map((a) => ({
      slug: a.slug,
      titulo: a.title,
      seccion: a.categoryLabel,
      fecha: a.publishedAt,
      imagen: a.imageUrl,
      fuente: a.sourceName,
    }));

    return new Response(JSON.stringify({ noticias, generadoEn: generatedAt }), {
      headers: {
        'Content-Type': 'application/json',
        /*
          Un minuto en el CDN. La ingesta hace dos peticiones a WordPress y una
          a Blogger; sin caché, cada vez que el panel abriera esta pestaña las
          repetiría enteras.
        */
        'Cache-Control': 'private, max-age=0, s-maxage=60',
      },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
