import type { APIRoute } from 'astro';
import { getNews } from '../lib/news';

export const GET: APIRoute = async ({ site }) => {
  const { articles } = await getNews();
  const base = site?.href ?? 'http://localhost:4321/';

  const urls = [
    { loc: base, lastmod: new Date().toISOString(), priority: '1.0' },
    ...articles.map((article) => ({
      loc: new URL(`/noticia/${article.slug}`, base).href,
      lastmod: article.publishedAt,
      priority: '0.8',
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    ({ loc, lastmod, priority }) => `  <url>
    <loc>${loc.replace(/&/g, '&amp;')}</loc>
    <lastmod>${lastmod}</lastmod>
    <priority>${priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
