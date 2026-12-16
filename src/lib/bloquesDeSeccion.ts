import { porOrdenEditorial, type Ordenable } from './ordenEditorial.ts';

/**
 * Qué noticias lleva cada bloque de sección de la portada.
 *
 * Antes cada bloque las buscaba SOLO entre las 120 últimas noticias, y solo
 * contaba las que tenían esa sección como PRIMERA categoría. Una noticia de
 * «Antas» y «Cultura» no contaba para Cultura, y entre las 120 últimas había
 * días con solo 2 de Cultura delante: el bloque salía con 2 (Jorge, 16-dic).
 *
 * Ahora la portada pide a cada sección sus últimas piezas, con todas sus
 * categorías (`propias`), y este reparto elige: en el orden de la redacción,
 * sin lo que ya sale arriba o en una banda (`descartar`) y sin repetir una
 * noticia que ya haya cogido un bloque anterior. Si una sección no trae piezas
 * propias —el gestor falló—, se vuelve a lo de antes: las de la portada con
 * esa categoría.
 *
 * Sin dependencias de React, para probarlo tal cual
 * (scripts/probar-bloques-seccion.mjs).
 */

export interface Repartible extends Ordenable {
  id: string;
  slug: string;
  href?: string;
  /** La sección de la pieza (su primera categoría). */
  category: string;
}

/** Cómo se reconoce una pieza aunque llegue por dos listas distintas. */
export const claveDePieza = (pieza: { href?: string; slug: string }) => pieza.href ?? `/noticia/${pieza.slug}`;

export function repartirPorSeccion<T extends Repartible>(
  slugs: readonly string[],
  propias: Readonly<Record<string, readonly T[]>> | undefined,
  todas: readonly T[],
  descartar: (pieza: T) => boolean,
  porBloque: number
): Record<string, T[]> {
  const usadas = new Set<string>();
  const reparto: Record<string, T[]> = {};

  for (const slug of slugs) {
    const suyas = propias?.[slug];
    const candidatas =
      suyas && suyas.length > 0 ? [...suyas].sort(porOrdenEditorial) : todas.filter((a) => a.category === slug);

    const elegidas: T[] = [];
    for (const pieza of candidatas) {
      if (elegidas.length >= porBloque) break;
      const clave = claveDePieza(pieza);
      if (usadas.has(clave) || descartar(pieza)) continue;
      usadas.add(clave);
      elegidas.push(pieza);
    }
    reparto[slug] = elegidas;
  }

  return reparto;
}
