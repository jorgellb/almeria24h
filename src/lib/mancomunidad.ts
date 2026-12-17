import { PUEBLO_POR_SLUG } from './pueblosLevante.ts';

/**
 * Slug de la sección de la Mancomunidad, y cómo reparte sus noticias la banda
 * de portada.
 *
 * Vive en su propio módulo, sin React, porque lo necesitan a la vez las páginas
 * de Astro y los componentes de React. Sacarlo del componente de React evita
 * que una página de servidor tenga que importar React sólo para leer una
 * constante, que es lo que tumbaba /seccion y /entrada con un 500.
 */
export const SLUG_MANCOMUNIDAD = 'mancomunidad';

/** Noticias en los bancales de la banda (components/BandaMancomunidad.tsx). */
export const ESCALONES = 4;
/** Noticias al pie de la banda, en una fila. */
const AL_PIE = 3;

/** Una abre, las cuatro siguientes van en los bancales y tres más al pie. */
export function repartirBanda<T>(piezas: readonly T[]): { abre: T | undefined; bancales: T[]; alPie: T[] } {
  return {
    abre: piezas[0],
    bancales: piezas.slice(1, 1 + ESCALONES),
    alPie: piezas.slice(1 + ESCALONES, 1 + ESCALONES + AL_PIE),
  };
}

/** El nombre que encabeza una noticia: su pueblo, o la comarca si no es de uno en concreto. */
export function nombreDeTerritorio(slug?: string | null): string {
  return (slug && PUEBLO_POR_SLUG.get(slug)?.nombre) || 'Levante';
}
