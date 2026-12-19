import type { Article } from '../data/newsData';
import { fotoReducida } from './fotos';

/**
 * El feed RSS del periódico.
 *
 * En orden de fecha, de la más nueva a la más vieja. La portada sigue el orden
 * de la redacción («Entradas → Ordenar») y deja fijadas arriba piezas de hace
 * semanas; un feed es otra cosa: quien lo lee (Feedly, Flipboard, un
 * agregador) espera lo último primero, y algunos solo miran las primeras.
 *
 * Con la foto de cada noticia (`media:content`, la extensión de imágenes que
 * leen los lectores de feeds), reducida a 1.024 px por la propia web. Sin ella
 * las noticias salían sin imagen.
 */
const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ANCHO_DE_FOTO = 1024;

type Pieza = Pick<Article, 'slug' | 'title' | 'subtitle' | 'publishedAt' | 'categoryLabel' | 'sourceName' | 'imageUrl'> & {
  href?: string;
  sourceUrl?: string;
};

export function feedRss(articles: Pieza[], base: string, ahora: Date = new Date()): string {
  const items = [...articles]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .map((article) => {
      // `href` cuando la pieza vive en el gestor. Publicar la que redirige
      // haría que cada lector del RSS pagase un salto de más.
      const url = new URL(article.href ?? `/noticia/${article.slug}`, base).href;
      const foto = fotoReducida(article.imageUrl, ANCHO_DE_FOTO);
      const imagen = foto
        ? `\n      <media:content url="${escapeXml(new URL(foto, base).href)}" medium="image" type="image/webp" width="${ANCHO_DE_FOTO}" />`
        : '';
      return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${new Date(article.publishedAt).toUTCString()}</pubDate>
      <category>${escapeXml(article.categoryLabel)}</category>
      <source url="${escapeXml(article.sourceUrl ?? base)}">${escapeXml(article.sourceName)}</source>
      <description>${escapeXml(article.subtitle)}</description>${imagen}
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Actualidad Almanzora</title>
    <link>${escapeXml(base)}</link>
    <atom:link href="${escapeXml(new URL('/rss.xml', base).href)}" rel="self" type="application/rss+xml" />
    <description>Últimas noticias de Almería capital, el Almanzora y la costa.</description>
    <language>es-ES</language>
    <lastBuildDate>${ahora.toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;
}
