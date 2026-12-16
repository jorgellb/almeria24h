import type { APIRoute } from 'astro';
import { rutaDeEntrada } from '../lib/cms/aArticulo';
import { recientes, xmlMapaNoticias, type NoticiaReciente } from '../lib/mapaNoticias';
import { wordpress } from '../lib/wordpress/cliente';
import { recientesWP } from '../lib/wordpress/noticias';

export const prerender = false;

/**
 * Mapa de noticias para Google News: lo publicado en las últimas 48 horas.
 * En la web de siempre lo pintaba Rank Math Pro; aquí sale con las direcciones
 * de la web, que son las que se indexan.
 *
 * Solo con WordPress detrás. Con el gestor antiguo sale vacío pero válido: un
 * mapa vacío no hace daño y uno roto sí.
 */
export const GET: APIRoute = async ({ site }) => {
  const base = site?.href ?? 'http://localhost:4321/';
  let noticias: NoticiaReciente[] = [];
  if (wordpress) {
    try {
      noticias = (await recientesWP()).map(({ slug, ...resto }) => ({ ruta: rutaDeEntrada(slug), ...resto }));
    } catch (error) {
      console.warn('[news-sitemap] Sin datos del gestor:', (error as Error).message);
      return new Response('Datos no disponibles', { status: 503, headers: { 'Retry-After': '60' } });
    }
  }
  return new Response(xmlMapaNoticias(recientes(noticias, Date.now()), base), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      // Cinco minutos: una noticia nueva tiene que aparecer pronto.
      'Cache-Control': 'public, max-age=0, s-maxage=300',
    },
  });
};
