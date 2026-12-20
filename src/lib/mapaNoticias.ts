/**
 * Mapa de noticias para Google News.
 *
 * En la web de siempre lo daba Rank Math Pro (news-sitemap.xml). Con la web en
 * Astro las páginas de WordPress ya no las ve nadie, así que el mapa lo pinta la
 * web con sus propias direcciones. Google News solo quiere lo de los dos últimos
 * días y, como mucho, mil noticias.
 *
 * Sin dependencias a propósito: lo prueba scripts/probar-mapa-noticias.mjs.
 */

import { limpiarXml } from './xml.ts';

export interface NoticiaReciente {
  /** Ruta en la web, empezando por «/». */
  ruta: string;
  titulo: string;
  /** Fecha de publicación en UTC (ISO). */
  publicada: string;
  noindex?: boolean;
}

export const VENTANA_HORAS = 48;
export const MAXIMO_NOTICIAS = 1000;
const PERIODICO = 'Actualidad Almanzora';

/** Las que entran en el mapa: publicadas en las últimas 48 horas, indexables, de la más nueva a la más vieja. */
export function recientes(noticias: NoticiaReciente[], ahora: number): NoticiaReciente[] {
  const desde = ahora - VENTANA_HORAS * 3_600_000;
  return noticias
    .map((noticia) => ({ noticia, ms: Date.parse(noticia.publicada) }))
    .filter(({ noticia, ms }) => !noticia.noindex && Number.isFinite(ms) && ms >= desde && ms <= ahora)
    .sort((a, b) => b.ms - a.ms)
    .slice(0, MAXIMO_NOTICIAS)
    .map(({ noticia }) => noticia);
}

// Fuera lo que XML 1.0 no admite: un U+000B pegado desde Word rompía el mapa (revisión del 20-dic).
const escapar = (texto: string) =>
  limpiarXml(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Fecha W3C sin milésimas, como la piden los mapas de noticias. */
const fechaW3C = (iso: string) => new Date(iso).toISOString().replace(/\.\d{3}Z$/, 'Z');

export function xmlMapaNoticias(noticias: NoticiaReciente[], base: string): string {
  const urls = noticias.map(
    (noticia) => `  <url>
    <loc>${escapar(new URL(noticia.ruta, base).href)}</loc>
    <news:news>
      <news:publication>
        <news:name>${PERIODICO}</news:name>
        <news:language>es</news:language>
      </news:publication>
      <news:publication_date>${fechaW3C(noticia.publicada)}</news:publication_date>
      <news:title>${escapar(noticia.titulo)}</news:title>
    </news:news>
  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls.join('\n')}${urls.length ? '\n' : ''}</urlset>`;
}
