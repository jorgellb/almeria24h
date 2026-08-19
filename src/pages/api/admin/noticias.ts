import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { getNews } from '../../../lib/news';
import { listarEntradas } from '../../../lib/cms/entradas';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import type { PiezaElegible } from '../../../lib/cms/types';

export const prerender = false;

/**
 * Piezas disponibles para elegir a mano: la apertura de portada y las noticias
 * relacionadas del pie de una entrada.
 *
 * Devuelve lo justo para pintar la lista del panel —titular, fecha, sección y
 * miniatura—, no el cuerpo: son ochenta y pico piezas y mandar el texto entero
 * multiplicaría el peso de la respuesta sin que se use.
 *
 * Incluye las entradas propias además de las ingeridas: al elegir relacionadas
 * hay que poder enlazar lo que escribe la casa, no sólo lo que llega de las
 * cabeceras.
 */
export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  try {
    const { articles, generatedAt } = await getNews();

    const noticias: PiezaElegible[] = articles.map((a) => ({
      tipo: 'noticia',
      slug: a.slug,
      titulo: a.title,
      seccion: a.categoryLabel,
      fecha: a.publishedAt,
      imagen: a.imageUrl,
      fuente: a.sourceName,
      // A null y no undefined: `undefined` desaparece al serializar a JSON, y
      // el panel espera la clave presente.
      urlOrigen: a.sourceUrl ?? null,
    }));

    /*
      Si la base fallara, la lista sale sólo con las ingeridas en vez de dejar
      el buscador inservible: media herramienta es mejor que ninguna.
    */
    let propias: PiezaElegible[] = [];
    try {
      await ensureCmsSchema();
      const entradas = await listarEntradas({ soloPublicadas: true, limite: 200 });
      propias = entradas.map((e) => ({
        tipo: 'entrada',
        slug: e.slug,
        titulo: e.titulo,
        seccion: 'Propia',
        fecha: e.publicadaEn ?? null,
        imagen: e.imagenUrl ?? '',
        fuente: 'Redacción',
        urlOrigen: null,
      }));
    } catch (error) {
      console.warn('[api/noticias] Sin entradas propias:', (error as Error).message);
    }

    const todas = [...propias, ...noticias].sort(
      (a, b) => Date.parse(b.fecha ?? '') - Date.parse(a.fecha ?? '')
    );

    return new Response(JSON.stringify({ noticias: todas, generadoEn: generatedAt }), {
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
