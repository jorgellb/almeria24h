import type { APIRoute } from 'astro';
import { construirFeed, respuestaFeed } from '../../../lib/podcastFeed';

export const prerender = false;

/**
 * `/feed/podcast/` — la dirección corta.
 *
 * Va en servidor y no en el build porque el feed tiene que llevar el episodio
 * que se acaba de publicar sin esperar a un despliegue: una emisora publica su
 * informativo y quiere que salga.
 */
export const GET: APIRoute = async ({ site, url }) => {
  const base = site?.href ?? url.origin;
  return respuestaFeed(await construirFeed(base, '/feed/podcast/'));
};
