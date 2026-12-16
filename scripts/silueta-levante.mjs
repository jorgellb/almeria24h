/**
 * Saca del mapa del tiempo (src/data/levante.ts) la silueta ligera de los
 * catorce términos que pinta la banda de la Mancomunidad en la portada.
 *
 *   node scripts/silueta-levante.mjs
 *
 * Escribe src/data/levanteSilueta.ts. No corre al compilar: se corre a mano
 * cuando se rehace el mapa (scripts/dibujar-levante.mjs).
 *
 * Por qué aparte. La portada es una isla de React: todo lo que pinta viaja al
 * navegador en el JavaScript. El mapa del tiempo pesa 44,6 KB (vecinos, curvas
 * de nivel, ríos enteros) y aquí solo hacen falta las lindes de los catorce, a
 * menos detalle porque el mapa sale a 400 píxeles y no a mil. Recortado a la
 * comarca y con coordenadas enteras queda en una fracción.
 */
import { writeFileSync } from 'node:fs';
import { MUNICIPIOS_LEVANTE, RIOS } from '../src/data/levante.ts';
import { slugPueblo } from '../src/lib/pueblosLevante.ts';

/** Tolerancia de la simplificación, en unidades del lienzo (59 m cada una). */
const TOLERANCIA = 2;
/** Aire alrededor de la comarca, para que el trazo grueso del borde no se corte. */
const MARGEN = 16;

const anillos = (d) =>
  d
    .split('M')
    .filter(Boolean)
    .map((tramo) =>
      tramo
        .replace('Z', '')
        .trim()
        .split(/\s+/)
        .map((p) => p.split(',').map(Number))
    );

/** Distancia de un punto a un segmento (o a un punto, si el segmento no tiene largo). */
function distancia([x, y], [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const largo = dx * dx + dy * dy;
  if (largo === 0) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / largo));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

/** Douglas–Peucker. En un anillo cerrado la cuerda mide cero y vale la distancia al punto. */
function simplificar(puntos, tolerancia) {
  if (puntos.length < 3) return puntos;
  let mayor = 0;
  let indice = 0;
  for (let i = 1; i < puntos.length - 1; i++) {
    const dist = distancia(puntos[i], puntos[0], puntos[puntos.length - 1]);
    if (dist > mayor) {
      mayor = dist;
      indice = i;
    }
  }
  if (mayor <= tolerancia) return [puntos[0], puntos[puntos.length - 1]];
  const izquierda = simplificar(puntos.slice(0, indice + 1), tolerancia);
  return [...izquierda.slice(0, -1), ...simplificar(puntos.slice(indice), tolerancia)];
}

const terminos = MUNICIPIOS_LEVANTE.map((m) => ({ m, anillos: anillos(m.d) }));

let minX = Infinity;
let minY = Infinity;
let maxX = -Infinity;
let maxY = -Infinity;
for (const { anillos: lista } of terminos) {
  for (const anillo of lista) {
    for (const [x, y] of anillo) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
}
const origenX = Math.floor(minX) - MARGEN;
const origenY = Math.floor(minY) - MARGEN;
const ancho = Math.ceil(maxX) + MARGEN - origenX;
const alto = Math.ceil(maxY) + MARGEN - origenY;

const punto = ([x, y]) => `${Math.round(x - origenX)},${Math.round(y - origenY)}`;

/** Quita los puntos repetidos que deja el redondeo a enteros. */
function sinRepetidos(puntos) {
  const salida = [];
  for (const p of puntos) {
    const texto = punto(p);
    if (salida[salida.length - 1] !== texto) salida.push(texto);
  }
  return salida;
}

const TERMINOS = terminos
  .map(({ m, anillos: lista }) => {
    const d = lista
      .map((anillo) => sinRepetidos(simplificar(anillo, TOLERANCIA)))
      .filter((anillo) => anillo.length >= 4)
      .map((anillo) => `M${anillo.join(' ')}Z`)
      .join('');
    return {
      slug: slugPueblo(m.nombre),
      nombre: m.nombre,
      d,
      x: Math.round(m.nucleo.x - origenX),
      y: Math.round(m.nucleo.y - origenY),
    };
  })
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

const RIOS_SILUETA = RIOS.map((r) => ({
  nombre: r.nombre,
  d: anillos(r.d)
    .map((tramo) => `M${sinRepetidos(simplificar(tramo, TOLERANCIA)).join(' ')}`)
    .join(''),
}));

const cabecera = `/*
  Silueta de los catorce términos del Levante almeriense para la banda de la
  Mancomunidad en portada. GENERADO por scripts/silueta-levante.mjs a partir de
  src/data/levante.ts: no editar a mano.

  Lindes y ríos: © colaboradores de OpenStreetMap (ODbL).
*/

export interface TerminoSilueta {
  /** El de lib/pueblosLevante.ts. */
  slug: string;
  nombre: string;
  /** Linde del término, ya simplificada y en coordenadas del recorte. */
  d: string;
  /** Dónde está el pueblo: ahí va la chincheta de sus noticias. */
  x: number;
  y: number;
}
`;

const cuerpo = [
  cabecera,
  `export const VISTA_SILUETA = { ancho: ${ancho}, alto: ${alto} };`,
  '',
  `export const TERMINOS: TerminoSilueta[] = ${JSON.stringify(TERMINOS, null, 1)};`,
  '',
  `export const RIOS_SILUETA: Array<{ nombre: string; d: string }> = ${JSON.stringify(RIOS_SILUETA, null, 1)};`,
  '',
].join('\n');

writeFileSync(new URL('../src/data/levanteSilueta.ts', import.meta.url), cuerpo);
console.log(
  `levanteSilueta.ts: ${(cuerpo.length / 1024).toFixed(1)} KB · lienzo ${ancho}×${alto} · ` +
    TERMINOS.map((t) => `${t.nombre} ${t.d.length}`).join(', ')
);
