/**
 * Los mapas de papel, uno por fichero (src/data/pueblos/mapas). Va aparte de
 * `mapaDePueblo.ts` porque `import.meta.glob` es de Vite y aquello se prueba sin él.
 */
import type { MapaDePueblo } from './mapaDePueblo';

const mapas = import.meta.glob<{ default: MapaDePueblo }>('../data/pueblos/mapas/*.json');

/** El mapa de un pueblo. Cada uno es un trozo aparte: sólo se lee el que se pide. */
export async function mapaDelPueblo(slug: string): Promise<MapaDePueblo | null> {
  const traer = mapas[`../data/pueblos/mapas/${slug}.json`];
  return traer ? (await traer()).default : null;
}
