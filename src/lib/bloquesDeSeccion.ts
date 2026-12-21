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

/**
 * ¿Está la pieza en una sola de las secciones con bloque (o en ninguna)?
 *
 * Una sola sección por noticia (el director, 21-dic): la redacción marcaba varias casillas y
 * la noticia salía en todos esos bloques, como las de Lucía en Cultura y en Sucesos. La que
 * está en varias no entra en ningún bloque de sección; sigue en «Noticias», por fecha, y en
 * el editor el desplegable «¿En qué sección va?» pide elegir una (inc/seccion.php del plugin).
 */
export function deUnaSolaSeccion(categorias: readonly number[], deSeccion: ReadonlySet<number>): boolean {
  return new Set(categorias.filter((id) => deSeccion.has(id))).size <= 1;
}

const DIA = 86_400_000;

/**
 * ¿Tiene el bloque al menos `minimo` piezas de los últimos `dias` días?
 *
 * Actividades salía en la portada con «Vera», «Antas» y «Arboleas», fichas de marzo de 2025
 * (el director, 21-dic). Un bloque sin vida no sale; su sección sigue en el menú. Las piezas
 * viejas pueden acompañar a las recientes: el bloque enseña las últimas de su sección.
 */
export function bloqueConVida(piezas: readonly Ordenable[], ahora: number, minimo = 2, dias = 90): boolean {
  const desde = ahora - dias * DIA;
  const recientes = piezas.filter((p) => {
    const cuando = Date.parse(p.publishedAt ?? p.fecha ?? '');
    return !Number.isNaN(cuando) && cuando >= desde;
  });
  return recientes.length >= minimo;
}

