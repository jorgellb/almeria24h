import { MUNICIPIOS_LEVANTE } from '../data/levante';
import type { Tiempo } from './tiempo';
import { crearPrevision } from './tiempoMet';

/**
 * La predicción de los catorce municipios del Levante, la que usan el mapa y
 * la cabecera.
 *
 * La trae `tiempoMet.ts` de MET Norway, que no tiene cupo diario: el de
 * Open-Meteo, que se usó hasta diciembre, era por servidor y otra aplicación
 * de galeon lo agotaba a media mañana. Allí está el porqué y el cómo.
 *
 * Aquí sólo se crea UNA previsión para toda la web, de modo que el mapa y la
 * cabecera comparten las mismas catorce consultas.
 */

/*
  MET exige que cada aplicación se identifique con su nombre y una forma de
  contacto; la dirección pública del diario lo es. Se lee SITE_URL al
  arrancar, porque `import.meta.env.SITE` se fija al compilar y puede haberse
  quedado en «localhost».
*/
const sitio =
  [globalThis.process?.env?.SITE_URL, import.meta.env.SITE].find((s) => s && !s.includes('localhost')) ??
  'https://www.actualidadalmanzora.es';

const prevision = crearPrevision({
  municipios: MUNICIPIOS_LEVANTE,
  agente: `ActualidadAlmanzora/1.0 (+${sitio})`,
});

/** Los municipios con predicción, en el orden del mapa. */
export function predecirLevante(): Promise<Tiempo[]> {
  return prevision.predecir();
}

/** Uno solo, para la cabecera. Sale de las mismas consultas que el mapa. */
export async function predecirMunicipio(codigo: string): Promise<Tiempo | null> {
  const todos = await predecirLevante();
  return todos.find((t) => t.codigo === codigo) ?? todos[0] ?? null;
}
