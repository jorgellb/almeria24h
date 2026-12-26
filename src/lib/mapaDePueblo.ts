/**
 * El mapa de papel de cada pueblo: colores y piezas listas para pintar.
 *
 * Los trazos vienen hechos (`scripts/dibujar-pueblos.mjs`); aquí se decide de qué
 * papel es cada hoja y qué rótulos llevan enlace. Sin DOM, para poder probarlo.
 */
import { PUEBLOS } from '../data/categorias.ts';
import { MINIATURAS } from '../data/pueblos/miniaturas.ts';
import siluetas from '../data/pueblos/siluetas.json' with { type: 'json' };

export interface LugarDelMapa {
  nombre: string;
  lineas: string[];
  x: number;
  y: number;
  /** La hoja que pisa; -1 es el agua. */
  hoja: number;
  lado: string;
  /** Cuánto se aparta el rótulo de su punto, si hace falta. */
  aparte?: number;
  mini?: string;
  nucleo?: boolean;
}

export interface MapaDePueblo {
  slug: string;
  nombre: string;
  /** Metros que sube cada hoja. */
  metros: number;
  hojas: string[];
  base: string;
  /** Las hojas del agua, de la más honda a la orilla. Vacío tierra adentro. */
  olas: string[];
  /** Por dónde va «Mar Mediterráneo» y en qué parte de ese camino (%). */
  letrero: string;
  letreroEn: number;
  plano: { curvas: string; costas: string[]; lindes: string };
  vecinos: { nombre: string; lineas: string[]; x: number; y: number }[];
  rios: { hoja: number; d: string }[];
  lugares: LugarDelMapa[];
  minimo: number;
  maximo: number;
  barra: { km: number; largo: number };
}

/**
 * El papel de cada pueblo, de lo más bajo a lo más alto. Sale de lo suyo: el
 * bronce de El Argar, la gamba de Garrucha, el pan de Lubrín, la arena y la cal
 * de Mojácar, los cristales de Pulpí. Bédar y Los Gallardos no llevan rojos a propósito: el
 * incendio de julio de 2026 está demasiado cerca.
 */
export const PAPELES: Record<string, [string, string, string]> = {
  antas: ['#f1e8c6', '#cfa255', '#74501f'],
  arboleas: ['#eee9cf', '#bfae72', '#6d5f32'],
  bedar: ['#f0f1ee', '#b1bac5', '#5f6d84'],
  carboneras: ['#ecdfd2', '#ac928a', '#4f4452'],
  'cuevas-del-almanzora': ['#f6e8cb', '#dcb581', '#8c6756'],
  garrucha: ['#fce6da', '#f0917a', '#b63431'],
  'huercal-overa': ['#f2f1da', '#ebbfc1', '#a9597a'],
  'los-gallardos': ['#e7f1e6', '#98c4b3', '#33766f'],
  lubrin: ['#f7ead0', '#dcaa6b', '#8e5a30'],
  mojacar: ['#f6ecd6', '#e6ecf5', '#7f9bd3'],
  pulpi: ['#f5f2fc', '#cbc0ec', '#7763b6'],
  turre: ['#eff2d3', '#a5ba73', '#43703f'],
  vera: ['#fff1cd', '#f6bb5d', '#cf6d20'],
  zurgena: ['#e9eef2', '#94abbf', '#365872'],
};

const AGUA = ['#1f5f86', '#2f82a5', '#5fabbd', '#a5d6d4'];

const lineal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function aOklab(hex: string): number[] {
  const [r, g, b] = [1, 3, 5].map((i) => lineal(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function aHex([L, a, b]: number[]): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((v) =>
      Math.round(255 * Math.min(1, Math.max(0, gamma(v))))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

/**
 * Mezcla dos colores en OKLab, hecha en el servidor: `color-mix()` no existe en
 * los iPhone de iOS 15 y ahí el mapa saldría negro.
 */
export function mezclar(a: string, b: string, t: number): string {
  const [x, y] = [aOklab(a), aOklab(b)];
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** El color de una altura, de 0 (la hoja de abajo) a 1 (la cumbre). */
export function papelA([bajo, medio, alto]: [string, string, string], t: number): string {
  return t < 0.5 ? mezclar(bajo, medio, t * 2) : mezclar(medio, alto, t * 2 - 1);
}

const NOCHE = '#17151f';
const estilo = (cara: string, canto: string) =>
  `--cara:${cara};--canto:${canto};--cara-noche:${mezclar(cara, NOCHE, 0.12)};--canto-noche:${mezclar(canto, NOCHE, 0.34)}`;

export interface HojaPintada {
  n: number;
  d: string;
  estilo: string;
  rio?: string;
}

/** Las hojas de tierra, de abajo arriba, con su papel y lo que llevan encima. */
export function hojasDeTierra(mapa: MapaDePueblo): HojaPintada[] {
  const papel = PAPELES[mapa.slug] ?? PAPELES.zurgena;
  const todas = [mapa.base, ...mapa.hojas];
  return todas.map((d, n) => {
    const cara = papelA(papel, n / (todas.length - 1));
    return {
      n,
      d,
      estilo: estilo(cara, mezclar(cara, '#3a281c', n === 0 ? 0.42 : 0.3)),
      rio: mapa.rios.find((r) => r.hoja === n)?.d,
    };
  });
}

export const hojasDeAgua = (mapa: MapaDePueblo): { d: string; estilo: string }[] =>
  mapa.olas.map((d, i) => ({ d, estilo: estilo(AGUA[i], mezclar(AGUA[i], '#08202f', 0.35)) }));

/** La dirección de la sección de un vecino, si es uno de los pueblos que cubrimos. */
export function enlaceDelVecino(nombre: string): string | null {
  /* Con o sin guion («Huércal Overa»): en el gestor estuvo sin él hasta el 26-dic. */
  const igual = (s: string) => s.replace('-', ' ');
  const slug = PUEBLOS.find((p) => igual(p.nombre) === igual(nombre))?.slug;
  return slug ? `/seccion/${slug}` : null;
}

export interface MiniaturaPintada {
  silueta: string;
  dibujo: string;
  tumbada: boolean;
  /** Cuánto ocupa a cada lado del punto que pisa. */
  izq: number;
  der: number;
}

export function miniatura(nombre: string): MiniaturaPintada | null {
  const m = MINIATURAS[nombre];
  const s = (siluetas as Record<string, { d: string; izq: number; der: number }>)[nombre];
  return m && s ? { silueta: s.d, dibujo: m.dibujo, tumbada: Boolean(m.tumbada), izq: s.izq, der: s.der } : null;
}
