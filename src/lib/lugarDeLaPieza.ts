import { SLUGS_MUNICIPIO } from '../data/categorias.ts';
import { SLUG_MANCOMUNIDAD } from './mancomunidad.ts';

/**
 * Dónde pasó cada pieza de los archivos de sección, sacado de las categorías
 * de pueblo que la redacción le pone en el gestor. Nada se deduce del texto
 * ni se elige a ojo. Lo usan Sucesos y Cultura (22-dic).
 */

/**
 * El lugar que se lee: un pueblo, dos («Vera y Garrucha») o, con más, «Varios
 * municipios». Una de cada tres lleva varios —hasta cuatro—, y un antetítulo
 * con cuatro nombres no dice dónde pasó; elegir uno sería inventárselo.
 */
export function lugarDe(municipios: readonly { nombre: string }[]): string | undefined {
  if (municipios.length === 0) return undefined;
  if (municipios.length === 1) return municipios[0].nombre;
  if (municipios.length === 2) return `${municipios[0].nombre} y ${municipios[1].nombre}`;
  return 'Varios municipios';
}

/**
 * El lugar de una entrada a partir de sus categorías. Las de la Mancomunidad
 * no llevan pueblo: dicen «Mancomunidad» estén donde estén (Jorge, 17-dic).
 */
export function lugarDeLaEntrada(
  idsDeLaEntrada: readonly number[] | undefined,
  categorias: readonly { id: number; slug: string; nombre: string }[]
): string | undefined {
  if (!idsDeLaEntrada?.length) return undefined;
  const suyas = categorias.filter((c) => idsDeLaEntrada.includes(c.id));
  if (suyas.some((c) => c.slug === SLUG_MANCOMUNIDAD)) return undefined;
  return lugarDe(suyas.filter((c) => SLUGS_MUNICIPIO.has(c.slug)));
}

/** El dónde que se lee: su pueblo o, si es de la Mancomunidad, «Mancomunidad» (Jorge, 17-dic). */
export function dondeDe(p: { lugar?: string; categoryLabel?: string }): string | undefined {
  return p.lugar ?? (p.categoryLabel === 'Mancomunidad' ? 'Mancomunidad' : undefined);
}
