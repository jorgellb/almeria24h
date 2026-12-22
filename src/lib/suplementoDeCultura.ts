/**
 * Cultura, «el suplemento»: qué va en cada bloque (components/SeccionCultura.tsx).
 *
 * POR QUÉ (Jorge, 22-dic): «vamos a hacer algo chulo también en la sección
 * cultura», tras el rediseño de Sucesos.
 *
 * Cultura sale a ritmo de suplemento, no de diario —de tres a quince piezas al
 * mes— y casi todas traen fotografía (102 de 105). Así que la última abre como
 * la portada de una revista, las seis siguientes van debajo con su foto y su
 * entradilla, y el resto al archivo, mes a mes.
 */

/** Las que van con foto y entradilla en «Lo más reciente», tras la portada. */
export const RECIENTES = 6;

export function repartoDeCultura<T>(piezas: readonly T[]): { portada: T | undefined; recientes: T[]; archivo: T[] } {
  return {
    portada: piezas[0],
    recientes: piezas.slice(1, 1 + RECIENTES),
    archivo: piezas.slice(1 + RECIENTES),
  };
}
