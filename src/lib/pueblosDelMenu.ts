/**
 * El mapa del desplegable de «Noticias» (22-dic): la forma de cada pueblo con
 * sección en el diario y el encuadre que los abarca a todos.
 *
 * Los catorce pueblos del menú no son los catorce del tiempo: Arboleas y
 * Zurgena tienen sección pero no predicción, y Sorbas y Taberno al revés. Las
 * formas de los dos primeros las saca aparte el mismo guion del mapa
 * (`PUEBLOS_VECINOS`), con la misma proyección, así que encajan con las demás.
 *
 * Esto sólo lo carga el mapa del desplegable, que se pide la primera vez que se
 * abre: la barra de cada página no carga ni un trazado.
 */
import { PUEBLOS } from '../data/categorias.ts';
import { MUNICIPIOS_LEVANTE, PUEBLOS_VECINOS, VISTA } from '../data/levante.ts';
import { slugDelMunicipio } from './guiaDelLevante.ts';

export interface FormaDelPueblo {
  /** Trazado en el lienzo del mapa (VISTA). */
  d: string;
  /** El punto de dentro más alejado de sus lindes: donde va su marca. */
  cx: number;
  cy: number;
  /** El código INE, si es de los catorce del tiempo: su trazado ya está en el mapa y se reutiliza. */
  codigo?: string;
}

export interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** La caja de un trazado del guion del mapa: sólo `M`, pares `x,y` absolutos y `Z`. */
export function cajaDelTrazo(d: string): Caja | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [, sx, sy] of d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) {
    const x = Number(sx);
    const y = Number(sy);
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

/* Por slug, con el que usa el gestor: «Huércal-Overa» en el mapa es `huercal-overa`, como su sección. */
const TODAS = new Map<string, FormaDelPueblo>([
  ...MUNICIPIOS_LEVANTE.map((m) => [slugDelMunicipio(m.nombre), { d: m.d, cx: m.cx, cy: m.cy, codigo: m.codigo }] as const),
  ...PUEBLOS_VECINOS.map((m) => [slugDelMunicipio(m.nombre), { d: m.d, cx: m.cx, cy: m.cy }] as const),
]);

/** La forma de cada pueblo que tiene en el mapa, en el orden de la lista. */
export function formasDeLosPueblos(pueblos: readonly { slug: string }[]): Map<string, FormaDelPueblo> {
  const formas = new Map<string, FormaDelPueblo>();
  for (const { slug } of pueblos) {
    const forma = TODAS.get(slug);
    if (forma) formas.set(slug, forma);
  }
  return formas;
}

/*
  El encuadre: la caja de todos los pueblos con sección y aire alrededor; más
  por el este, que es mar, para que la costa no quede pegada al borde.
*/
const AIRE = { oeste: 22, norte: 22, este: 64, sur: 34 };

function encuadre() {
  let caja: Caja = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const { d } of formasDeLosPueblos(PUEBLOS).values()) {
    const c = cajaDelTrazo(d);
    if (!c) continue;
    caja = { x0: Math.min(caja.x0, c.x0), y0: Math.min(caja.y0, c.y0), x1: Math.max(caja.x1, c.x1), y1: Math.max(caja.y1, c.y1) };
  }
  /* Sin salirse del lienzo: fuera de él no hay ni tierra ni relieve. */
  const x = Math.max(0, Math.floor(caja.x0 - AIRE.oeste));
  const y = Math.max(0, Math.floor(caja.y0 - AIRE.norte));
  const x1 = Math.min(VISTA.ancho, Math.ceil(caja.x1 + AIRE.este));
  const y1 = Math.min(VISTA.alto, Math.ceil(caja.y1 + AIRE.sur));
  return { x, y, ancho: x1 - x, alto: y1 - y };
}

/** El recorte del lienzo que enseña el mapa del menú, en unidades del lienzo. */
export const ENCUADRE_MENU = encuadre();

const redondo = (v: number) => Math.round(v * 100) / 100;

/** Un punto del lienzo, en tanto por ciento del encuadre: para colocar encima rótulos en HTML. */
export const enPorcentaje = (x: number, y: number) => ({
  left: redondo(((x - ENCUADRE_MENU.x) / ENCUADRE_MENU.ancho) * 100),
  top: redondo(((y - ENCUADRE_MENU.y) / ENCUADRE_MENU.alto) * 100),
});
