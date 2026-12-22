/**
 * Sucesos, «el parte»: qué va en cada bloque (components/SeccionSucesos.tsx).
 * El lugar de cada pieza está en lugarDeLaPieza.ts y el sitio de cada anuncio,
 * en anunciosEntreBloques.ts: los comparte con Cultura.
 *
 * POR QUÉ (Jorge, 22-dic): «quiero bloques profesionales y con rigor
 * periodístico […] y respeta el despliegue de la publicidad que sea correcto».
 *
 * El rigor, en un suceso, es decir DÓNDE y CUÁNDO. El dónde sale de las
 * categorías de pueblo que la redacción le pone en el gestor (87 de las 90
 * últimas llevan alguno) y el cuándo, de la fecha de publicación (sin la hora:
 * Jorge la quitó el mismo 22-dic). Nada se deduce del texto ni se elige a ojo.
 */

/* ── Los bloques ───────────────────────────────────────────────────────── */

/** Las que acompañan a la apertura en la columna «Más recientes». */
export const RECIENTES = 4;
/** Las tres con foto y entradilla, en columnas, antes del registro. */
export const DESTACADAS = 3;

export function repartoDelParte<T>(piezas: readonly T[]): { abre: T | undefined; recientes: T[]; destacadas: T[]; registro: T[] } {
  return {
    abre: piezas[0],
    recientes: piezas.slice(1, 1 + RECIENTES),
    destacadas: piezas.slice(1 + RECIENTES, 1 + RECIENTES + DESTACADAS),
    registro: piezas.slice(1 + RECIENTES + DESTACADAS),
  };
}
