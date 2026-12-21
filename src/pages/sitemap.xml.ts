import type { APIRoute } from 'astro';
import { getNews } from '../lib/news';
import { listarCategorias } from '../lib/cms/categorias';
import { listarEntradas } from '../lib/cms/entradas';
import { episodiosPublicos } from '../lib/cms/episodios';
import { ensureCmsSchema } from '../lib/cms/schema';
import { PAGINAS_LEGALES } from '../data/legal';
import { fechaUTC, wordpress } from '../lib/wordpress/cliente';
import { DIRECCIONES_LEGALES, listaPaginasWP, type PaginaListada } from '../lib/wordpress/paginas';
import { indiceWP } from '../lib/wordpress/noticias';
import { rutaDeEntrada } from '../lib/cms/aArticulo';
import { esFichaDeMunicipio } from '../lib/seo/mapa';
import { autoresDelPeriodico } from '../lib/cms/autores';
import { temasConPagina } from '../lib/wordpress/temas';
import { PUEBLOS_DEL_TIEMPO } from '../lib/tiempoPueblos';

export const prerender = false;

/**
 * Mapa del sitio.
 *
 * Antes sólo listaba la portada y las fichas de noticia. Quedaban fuera los
 * archivos de sección, las entradas propias y las páginas legales y de
 * contacto: páginas indexables que ningún buscador tenía por dónde descubrir
 * salvo rastreando enlaces.
 */

interface Entrada {
  loc: string;
  lastmod?: string;
  changefreq: string;
  priority: string;
}

const escapar = (url: string) => url.replace(/&/g, '&amp;');

export const GET: APIRoute = async ({ site }) => {
  const base = site?.href ?? 'http://localhost:4321/';
  const ahora = new Date().toISOString();

  const articles = wordpress ? [] : (await getNews().catch(() => ({ articles: [] as never[] }))).articles;

  /*
    Las secciones y las entradas salen de la base. Si falla, el sitemap se
    genera igual con lo que haya: un mapa incompleto sirve; que reviente el
    build por esto, no.
  */
  let secciones: { slug: string }[] = [];
  let entradas: { slug: string; publicadaEn?: string | null; editadaEn?: string }[] = [];
  let episodios: { slug: string; publicadoEn: string | null }[] = [];
  let paginas: PaginaListada[] = [];
  // Las firmas con página (fase 8), a la vez que lo demás. Si fallan, el mapa sale sin ellas.
  const indiceDeAutores = autoresDelPeriodico();
  // Los temas con presentación escrita (fase 9); si fallan, sin ellos.
  const listaDeTemas = temasConPagina();
  try {
    await ensureCmsSchema();
    [secciones, entradas, episodios, paginas] = await Promise.all([
      listarCategorias(!wordpress),
      wordpress ? indiceWP() : listarEntradas({ soloPublicadas: true, limite: 200 }),
      episodiosPublicos(),
      // Las páginas especiales del gestor; si fallan, el mapa sale sin ellas.
      listaPaginasWP(),
    ]);
  } catch (error) {
    console.warn('[sitemap] Sin datos del gestor:', (error as Error).message);
    if (wordpress) return new Response('Datos no disponibles', { status: 503, headers: { 'Retry-After': '60' } });
  }

  /*
    LASTMOD DE VERDAD (plan SEO, 18-dic). La portada y las secciones decían
    «cambiada ahora mismo» en cada lectura del mapa, y un lastmod que siempre
    es ahora no le dice nada a Google. La portada lleva la fecha de la última
    noticia; las secciones, ninguna, porque cambian con cada una.
  */
  const ultimaNoticia = entradas
    .map((e) => e.editadaEn ?? e.publicadaEn)
    .filter((f): f is string => Boolean(f))
    .sort()
    .at(-1);

  const autores = [...(await indiceDeAutores).autores.values()];
  const temas = await listaDeTemas;

  const urls: Entrada[] = [
    { loc: base, lastmod: ultimaNoticia, changefreq: 'hourly', priority: '1.0' },

    ...articles.map((articulo) => ({
      // Un sitemap no debe listar redirecciones: se da la direccion final.
      loc: new URL(articulo.href ?? `/noticia/${articulo.slug}`, base).href,
      lastmod: articulo.publishedAt,
      changefreq: 'weekly',
      priority: '0.8',
    })),

    // Las fichas de municipio vacías (/mojacar/, /garrucha/…) no son noticias: ver lib/seo/mapa.ts.
    ...entradas.filter((entrada) => !esFichaDeMunicipio(entrada.slug)).map((entrada) => ({
      loc: new URL(rutaDeEntrada(entrada.slug), base).href,
      lastmod: entrada.editadaEn ?? entrada.publicadaEn ?? ahora,
      changefreq: 'weekly',
      priority: '0.8',
    })),

    ...secciones.map((seccion) => ({
      loc: new URL(`/seccion/${seccion.slug}`, base).href,
      changefreq: 'daily',
      priority: '0.6',
    })),

    /*
      El archivo sonoro. Son 563 fichas con transcripción cero pero con título,
      fecha y audio propio, y hasta ahora no había manera de llegar a ellas
      desde fuera: ni enlace ni sitemap. Van con prioridad media y cambio anual
      porque un informativo emitido no se vuelve a tocar.
    */
    { loc: new URL('/podcast', base).href, changefreq: 'daily', priority: '0.7' },

    ...episodios.map((e) => ({
      loc: new URL(`/podcast/${e.slug}`, base).href,
      lastmod: e.publicadoEn ?? ahora,
      changefreq: 'yearly',
      priority: '0.5',
    })),

    // Las legales no: su dirección de WordPress redirige a /legal/, que ya va abajo.
    ...paginas.filter((pagina) => !DIRECCIONES_LEGALES.has(pagina.slug)).map((pagina) => ({
      loc: new URL(`/${pagina.slug}/`, base).href,
      lastmod: fechaUTC(pagina.modificada) ?? ahora,
      changefreq: 'monthly',
      priority: '0.5',
    })),

    { loc: new URL('/contacto', base).href, changefreq: 'yearly', priority: '0.4' },

    /* Las páginas propias de la web que faltaban: la agenda, el tiempo y el aniversario de Maraú. */
    { loc: new URL('/agenda', base).href, changefreq: 'daily', priority: '0.6' },
    { loc: new URL('/tiempo', base).href, changefreq: 'daily', priority: '0.4' },
    /* El tiempo de cada pueblo del mapa (21-dic). */
    ...PUEBLOS_DEL_TIEMPO.map((p) => ({ loc: new URL(`/tiempo/${p.slug}`, base).href, changefreq: 'hourly', priority: '0.4' })),
    { loc: new URL('/marau-9-aniversario', base).href, changefreq: 'monthly', priority: '0.4' },

    ...temas.map((tema) => ({ loc: new URL(`/tema/${tema.slug}`, base).href, changefreq: 'weekly', priority: '0.7' })),

    ...(autores.length ? [{ loc: new URL('/autor', base).href, changefreq: 'monthly', priority: '0.3' }] : []),
    ...autores.map((autor) => ({
      loc: new URL(`/autor/${autor.slug}`, base).href,
      lastmod: autor.piezas[0]?.publicada ?? undefined,
      changefreq: 'monthly',
      priority: '0.3',
    })),

    ...PAGINAS_LEGALES.map((pagina) => ({
      loc: new URL(pagina.ruta, base).href,
      changefreq: 'yearly',
      priority: '0.2',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    ({ loc, lastmod, changefreq, priority }) => `  <url>
    <loc>${escapar(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
