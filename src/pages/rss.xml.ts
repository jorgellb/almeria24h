import type { APIRoute } from 'astro';
import { getNews } from '../lib/news';

export const prerender = false;

const escapeXml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const GET: APIRoute = async ({ site }) => {
  const { articles } = await getNews();
  const base = site?.href ?? 'http://localhost:4321/';

  const items = articles
    .map((article) => {
      // `href` cuando la pieza vive en el gestor. Publicar la que redirige
      // haria que cada lector del RSS pagase un salto de mas.
      const url = new URL(article.href ?? `/noticia/${article.slug}`, base).href;
      return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${new Date(article.publishedAt).toUTCString()}</pubDate>
      <category>${escapeXml(article.categoryLabel)}</category>
      <source url="${escapeXml(article.sourceUrl ?? base)}">${escapeXml(article.sourceName)}</source>
      <description>${escapeXml(article.subtitle)}</description>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Actualidad Almanzora</title>
    <link>${escapeXml(base)}</link>
    <description>Últimas noticias de Almería capital, el Almanzora y la costa.</description>
    <language>es-ES</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
