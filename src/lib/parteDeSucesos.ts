import { repartirCandidatas } from './adPlacement.ts';
import { SLUGS_MUNICIPIO } from '../data/categorias.ts';
import { SLUG_MANCOMUNIDAD } from './mancomunidad.ts';

/**
 * Sucesos, «el parte»: el lugar y la hora de cada pieza, qué va en cada bloque y
 * dónde cae cada anuncio (components/SeccionSucesos.tsx).
 *
 * POR QUÉ (Jorge, 22-dic): «quiero bloques profesionales y con rigor
 * periodístico […] y respeta el despliegue de la publicidad que sea correcto».
 *
 * El rigor, en un suceso, es decir DÓNDE y CUÁNDO. El dónde sale de las
 * categorías de pueblo que la redacción le pone en el gestor (87 de las 90
 * últimas llevan alguno) y el cuándo, de la hora de publicación, que es real
 * —no hay ninguna a las 00:00—. Nada se deduce del texto ni se elige a ojo.
 */

/* ── El lugar ──────────────────────────────────────────────────────────── */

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

/** «17:51», en la hora de Almería: la misma en el servidor y en el navegador. */
export function horaDe(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Madrid' });
}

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

/* ── La publicidad ─────────────────────────────────────────────────────── */

export interface EntradaPlanDelParte {
  /** Destacadas que se pintan (0 a 3). */
  destacadas: number;
  /** Filas del registro AL CARGAR: las de «mostrar más» no mueven ningún anuncio. */
  filas: number;
  /** Huecos de las bandas con campaña: bajo 1.280 px salen intercalados. */
  laterales: number;
  /** Campañas del carril central. */
  centrales: number;
}

/**
 * Sitio → número de campaña. Los sitios:
 *   - `apertura`    tras la apertura y sus «Más recientes»;
 *   - `destacadas`  tras las tres destacadas;
 *   - `fila:N`      tras la fila N del registro (desde 1).
 * Los mapas van en el orden de la página.
 */
export interface PlanDelParte {
  centro: Map<string, number>;
  /** Solo bajo 1.280 px, donde no caben las bandas. */
  movil: Map<string, number>;
  /** Los que no tienen sitio: van al final del registro, para que ninguno se quede sin salir. */
  centroSobrantes: number[];
  movilSobrantes: number[];
}

/** Antes del primer central del registro, al menos estas filas: tras las destacadas ya va uno. */
const FILAS_ANTES = 3;

function rango(desde: number, hasta: number): number[] {
  return Array.from({ length: Math.max(0, hasta - desde) }, (_, i) => desde + i);
}

export function planDeAnunciosDelParte({ destacadas, filas, laterales, centrales }: EntradaPlanDelParte): PlanDelParte {
  /*
    EL CARRIL CENTRAL, en orden: el primero tras la apertura, el segundo tras
    las destacadas, y los demás repartidos por el registro con el reparto de
    siempre (repartirCandidatas): espaciados, y nunca detrás de la última fila,
    que es donde acaba la página y ya no lee nadie. Lo que no cabe, al final.
  */
  const fijos = ['apertura', ...(destacadas > 0 ? ['destacadas'] : [])].slice(0, centrales);
  const enRegistro = repartirCandidatas(rango(FILAS_ANTES, filas), centrales - fijos.length);
  const centro = new Map([...fijos, ...enRegistro.map((f) => `fila:${f}`)].map((sitio, n) => [sitio, n] as const));
  const centroSobrantes = rango(centro.size, centrales);

  /*
    EL MÓVIL. Bajo 1.280 px los anuncios de las bandas salían los once seguidos
    al final, unos 6.500 px de publicidad donde ya casi nadie llega. Ahora van
    EN MEDIO de cada dos centrales del registro —nunca en el mismo hueco, para
    que siempre haya noticia entre anuncio y anuncio— y uno más entre el último
    central y el final. Los que no caben, al final, como antes.
  */
  const posiciones = [0, ...enRegistro]; // 0: el arranque del registro, tras el central de las destacadas.
  const huecos: number[] = [];
  for (let i = 0; i < posiciones.length; i++) {
    const desde = posiciones[i];
    const hasta = i + 1 < posiciones.length ? posiciones[i + 1] : filas;
    const medio = Math.floor((desde + hasta) / 2);
    if (medio > desde && medio < hasta) huecos.push(medio);
  }
  const movil = new Map(huecos.slice(0, laterales).map((f, n) => [`fila:${f}`, n] as const));
  const movilSobrantes = rango(movil.size, laterales);

  return { centro, movil, centroSobrantes, movilSobrantes };
}
