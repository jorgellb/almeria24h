/**
 * Slug de la sección de la Mancomunidad, qué etiqueta enseñan sus noticias y
 * cómo las reparte la banda de portada.
 *
 * Vive en su propio módulo, sin React, porque lo necesitan a la vez las páginas
 * de Astro y los componentes de React. Sacarlo del componente de React evita
 * que una página de servidor tenga que importar React sólo para leer una
 * constante, que es lo que tumbaba /seccion y /entrada con un 500.
 *
 * Pruebas: scripts/probar-mancomunidad.mjs.
 */
export const SLUG_MANCOMUNIDAD = 'mancomunidad';

/**
 * Las categorías que se enseñan de una noticia.
 *
 * Una de la Mancomunidad enseña solo «Mancomunidad», aunque en el gestor lleve
 * también Cultura, Noticias o su pueblo (Jorge, 17-dic). Sigue saliendo en los
 * archivos de todas sus categorías: esto es solo lo que se lee.
 */
export function categoriasALaVista<T extends { slug: string }>(suyas: readonly T[]): T[] {
  const mancomunidad = suyas.find((c) => c.slug === SLUG_MANCOMUNIDAD);
  return mancomunidad ? [mancomunidad] : [...suyas];
}

/** Noticias con foto bajo la apertura, y noticias solo en texto al final (components/BandaMancomunidad.tsx). */
const CON_FOTO = 3;
const EN_TEXTO = 4;

export function repartirBanda<T>(piezas: readonly T[]): { abre: T | undefined; conFoto: T[]; enTexto: T[] } {
  return {
    abre: piezas[0],
    conFoto: piezas.slice(1, 1 + CON_FOTO),
    enTexto: piezas.slice(1 + CON_FOTO, 1 + CON_FOTO + EN_TEXTO),
  };
}

/**
 * Ancho entre alto con que se cuelga una foto en la banda: la suya, para
 * enseñarla entera. Solo se recortan los extremos, una panorámica o una tira
 * muy alta. Sin medidas, 3:2, la más corriente de la redacción.
 */
export function proporcionDeCuadro(proporcion?: number | null): number {
  if (!proporcion || !Number.isFinite(proporcion)) return 1.5;
  return Math.min(1.9, Math.max(0.72, proporcion));
}
