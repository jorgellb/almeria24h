import { TERMINOS } from '../data/levanteSilueta.ts';

/**
 * El orden en que la banda de la Mancomunidad va encendiendo los pueblos de
 * su mapa cuando nadie señala nada.
 *
 * Recorre los catorce, de norte a sur. Antes solo pasaba por los pueblos de
 * las noticias de la banda y les ponía un punto, pero la banda enseña cinco
 * y la sección tiene muchas más: marcar unos pocos daba a entender que los
 * demás no tenían noticias (Jorge, 16-dic).
 *
 * Empieza por el pueblo de la noticia de apertura, si lo tiene, para que lo
 * primero que se encienda case con lo primero que se lee.
 */

const DE_NORTE_A_SUR = [...TERMINOS].sort((a, b) => a.y - b.y).map((t) => t.slug);

export function rondaDesde(inicio?: string | null): string[] {
  const desde = inicio ? DE_NORTE_A_SUR.indexOf(inicio) : -1;
  if (desde <= 0) return [...DE_NORTE_A_SUR];
  return [...DE_NORTE_A_SUR.slice(desde), ...DE_NORTE_A_SUR.slice(0, desde)];
}
