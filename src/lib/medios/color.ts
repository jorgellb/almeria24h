/**
 * Color dominante de una imagen, para que maquetación pueda buscar por él.
 *
 * Nace de una petición concreta: «encuéntrame fotos horizontales donde
 * predomine el azul» para encajar con el diseño de una portada. Hoy eso se hace
 * abriendo miniaturas de una en una.
 *
 * La vuelta de tuerca está en QUÉ se considera dominante. Contando los píxeles
 * a secas, casi toda fotografía sale gris o parda: el asfalto, la ropa, las
 * paredes y las sombras ocupan más superficie que ninguna otra cosa, y el
 * buscador respondería «gris» a casi todo. Lo que busca quien maqueta es el
 * color que SE VE, así que cada píxel pesa según lo saturado que esté y el gris
 * sólo gana cuando de verdad no hay más.
 */

import type { ImagenCruda } from './huella';

export type FamiliaColor =
  | 'rojo' | 'naranja' | 'amarillo' | 'verde' | 'cian'
  | 'azul' | 'violeta' | 'rosa' | 'tierra'
  | 'claro' | 'oscuro' | 'gris';

export interface ColorDominante {
  /** El color, en hexadecimal, para pintar la muestra en el panel. */
  hex: string;
  /** La familia con la que se busca. */
  familia: FamiliaColor;
}

/** Las familias con color, en el orden del círculo cromático. Sirve al panel. */
export const FAMILIAS_CROMATICAS: FamiliaColor[] = [
  'rojo', 'naranja', 'tierra', 'amarillo', 'verde', 'cian', 'azul', 'violeta', 'rosa',
];

function aHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) return [0, 0, l];

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;

  return [h * 360, s, l];
}

/*
  Los cálidos apagados van aparte, en «tierra».

  Medido sobre dieciocho fotos publicadas: siete caían en «naranja». No era un
  fallo de clasificación —el tono es ése— sino que en esta provincia el paisaje
  es tierra seca, fachada beige y arena, y meterlo todo en la misma familia
  devuelve media portada a cualquier búsqueda, que es tanto como no filtrar.
  Separando el cálido apagado del naranja vivo, «naranja» vuelve a significar
  un rótulo o un chaleco reflectante, y «tierra», el paisaje de aquí.
*/
const SATURACION_TIERRA = 0.42;

/** A qué familia pertenece un tono. Los cortes siguen el círculo cromático. */
function familiaDeTono(tono: number, saturacion: number): FamiliaColor {
  if (tono >= 15 && tono < 70 && saturacion < SATURACION_TIERRA) return 'tierra';
  if (tono < 15 || tono >= 345) return 'rojo';
  if (tono < 45) return 'naranja';
  if (tono < 70) return 'amarillo';
  if (tono < 165) return 'verde';
  if (tono < 195) return 'cian';
  if (tono < 255) return 'azul';
  if (tono < 290) return 'violeta';
  return 'rosa';
}

/* Por debajo de esta saturación un píxel no aporta color, sólo claridad. */
const SATURACION_MINIMA = 0.18;
/* Y por los extremos de luminosidad, el tono deja de ser fiable. */
const LUZ_MINIMA = 0.08;
const LUZ_MAXIMA = 0.94;

export function colorDominante(imagen: ImagenCruda): ColorDominante {
  const { data, width, height } = imagen;
  if (width < 1 || height < 1) return { hex: '#808080', familia: 'gris' };

  /* Acumuladores por familia: peso total y suma de canales, para poder
     devolver el color medio real de la familia que gane y no un tono inventado. */
  const peso = new Map<FamiliaColor, number>();
  /* Suma de canales y cuántos píxeles la componen, para sacar la media de un
     solo recorrido. */
  const suma = new Map<FamiliaColor, { r: number; g: number; b: number; n: number }>();

  let neutrosClaros = 0;
  let neutrosOscuros = 0;
  let neutrosMedios = 0;
  let sumaNeutros: [number, number, number] = [0, 0, 0];

  /* Se muestrea, no se recorre entero: en una foto de doce megapíxeles, mirar
     uno de cada pocos píxeles da el mismo resultado y evita bloquear el hilo. */
  const total = width * height;
  const salto = Math.max(1, Math.floor(total / 20000));

  for (let i = 0; i < total; i += salto) {
    const p = i * 4;
    if (data[p + 3] < 128) continue; // transparente: no cuenta

    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const [tono, sat, luz] = aHsl(r, g, b);

    if (sat < SATURACION_MINIMA || luz < LUZ_MINIMA || luz > LUZ_MAXIMA) {
      if (luz > 0.75) neutrosClaros++;
      else if (luz < 0.25) neutrosOscuros++;
      else neutrosMedios++;
      sumaNeutros[0] += r; sumaNeutros[1] += g; sumaNeutros[2] += b;
      continue;
    }

    const familia = familiaDeTono(tono, sat);
    /* El peso es la saturación: un azul de bandera cuenta más que un azul
       lavado, que es como lo ve quien mira la página. */
    peso.set(familia, (peso.get(familia) ?? 0) + sat);
    const acc = suma.get(familia) ?? { r: 0, g: 0, b: 0, n: 0 };
    acc.r += r; acc.g += g; acc.b += b; acc.n += 1;
    suma.set(familia, acc);
  }

  let ganadora: FamiliaColor | null = null;
  let mejor = 0;
  for (const [familia, p] of peso) {
    if (p > mejor) { mejor = p; ganadora = familia; }
  }

  const hex = (r: number, g: number, b: number) =>
    '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

  /* Sin color con fuerza suficiente, la foto es neutra y se clasifica por su
     claridad, que sigue siendo útil para maquetar. */
  const neutros = neutrosClaros + neutrosOscuros + neutrosMedios;
  if (!ganadora || mejor < neutros * 0.06) {
    const media = neutros > 0
      ? hex(sumaNeutros[0] / neutros, sumaNeutros[1] / neutros, sumaNeutros[2] / neutros)
      : '#808080';
    if (neutrosClaros >= neutrosOscuros && neutrosClaros >= neutrosMedios) return { hex: media, familia: 'claro' };
    if (neutrosOscuros >= neutrosMedios) return { hex: media, familia: 'oscuro' };
    return { hex: media, familia: 'gris' };
  }

  const acc = suma.get(ganadora)!;
  return { hex: hex(acc.r / acc.n, acc.g / acc.n, acc.b / acc.n), familia: ganadora };
}
