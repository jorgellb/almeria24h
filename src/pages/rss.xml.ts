import type { APIRoute } from 'astro';
import { getNews } from '../lib/news';
import { feedRss } from '../lib/rss';

export const prerender = false;

export const GET: APIRoute = async ({ site }) => {
  const { articles } = await getNews();
  const base = site?.href ?? 'http://localhost:4321/';

  return new Response(feedRss(articles, base), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      // Los lectores de feeds preguntan a menudo: cinco minutos en la caché compartida bastan.
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
    },
  });
};
