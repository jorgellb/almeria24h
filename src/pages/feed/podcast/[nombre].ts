import type { APIRoute } from 'astro';
import { construirFeed, respuestaFeed } from '../../../lib/podcastFeed';

export const prerender = false;

/**
 * La dirección larga, la que llevan dadas de alta las plataformas:
 * `/feed/podcast/actualidad-almanzora/`.
 *
 * Es la que aparece como `atom:link rel="self"` en el feed publicado, así que
 * es la que Spotify y Apple tienen guardada y la que van a pedir el día que
 * este sitio ocupe el dominio. Si devolviera 404, dejarían de recibir episodios
 * nuevos sin que nadie se enterase hasta que alguien lo echara de menos.
 *
 * Responde con el MISMO feed para cualquier nombre. Sólo hay un podcast, y
 * exigir que el nombre coincida sólo serviría para romperlo si alguien lo tiene
 * apuntado con otra forma.
 */
export const GET: APIRoute = async ({ site, url, params }) => {
  const base = site?.href ?? url.origin;
  return respuestaFeed(await construirFeed(base, `/feed/podcast/${params.nombre}/`));
};
