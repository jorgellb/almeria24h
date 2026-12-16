/**
 * El reloj de estudio de la ficha de cada emisión.
 *
 * Es el de cualquier locutorio: un anillo de 60 LED que se van encendiendo con
 * los segundos y unas cifras de siete segmentos en el centro, con los segmentos
 * apagados a la vista. Aquí no da la hora: da el tiempo de emisión de lo que
 * está sonando.
 */

export const SEGMENTOS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
export type Segmento7 = (typeof SEGMENTOS)[number];

const MAPA: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};

export function segmentosDe(cifra: string): Segmento7[] {
  const encendidos = MAPA[cifra] ?? '';
  return SEGMENTOS.filter((s) => encendidos.includes(s));
}

const dos = (n: number) => String(n).padStart(2, '0');

/** «0:23:41» si la emisión pasa de la hora; «05:07» si no. */
export function cifrasDelReloj(segundos: number, conHoras: boolean): string {
  const s = Number.isFinite(segundos) && segundos > 0 ? Math.floor(segundos) : 0;
  if (conHoras) {
    const h = Math.min(9, Math.floor(s / 3600));
    return `${h}:${dos(Math.floor((s % 3600) / 60))}:${dos(s % 60)}`;
  }
  const limitado = Math.min(s, 59 * 60 + 59);
  return `${dos(Math.floor(limitado / 60))}:${dos(limitado % 60)}`;
}

/** Cuántos LED del anillo van encendidos: del primero hasta el del segundo que suena. */
export function ledsEncendidos(segundos: number): number {
  if (!Number.isFinite(segundos) || segundos < 0) return 0;
  return (Math.floor(segundos) % 60) + 1;
}

/* ---------- dibujo ---------- */

/** Un segmento hexagonal: horizontal de x1 a x2 a la altura y, o vertical de y1 a y2 en x. */
function horizontal(x1: number, x2: number, y: number, g: number): string {
  return [
    [x1, y], [x1 + g, y - g], [x2 - g, y - g], [x2, y], [x2 - g, y + g], [x1 + g, y + g],
  ].map((p) => p.join(',')).join(' ');
}
function vertical(y1: number, y2: number, x: number, g: number): string {
  return [
    [x, y1], [x + g, y1 + g], [x + g, y2 - g], [x, y2], [x - g, y2 - g], [x - g, y1 + g],
  ].map((p) => p.join(',')).join(' ');
}

/** Los siete segmentos de una cifra de 20 × 36 unidades, con su hueco entre uno y otro. */
export function poligonosDeCifra(): Record<Segmento7, string> {
  const g = 2; // medio grosor
  const h = 0.9; // hueco
  return {
    a: horizontal(2 + h, 18 - h, 2, g),
    b: vertical(2 + h, 18 - h, 18, g),
    c: vertical(18 + h, 34 - h, 18, g),
    d: horizontal(2 + h, 18 - h, 34, g),
    e: vertical(18 + h, 34 - h, 2, g),
    f: vertical(2 + h, 18 - h, 2, g),
    g: horizontal(2 + h, 18 - h, 18, g),
  };
}

/** Puntos repartidos en un círculo, empezando arriba y en el sentido de las agujas. */
export function puntosEnCirculo(cuantos: number, radio: number, centro = 150): Array<[number, number]> {
  return Array.from({ length: cuantos }, (_, i) => {
    const angulo = (i / cuantos) * Math.PI * 2 - Math.PI / 2;
    return [
      Math.round((centro + radio * Math.cos(angulo)) * 100) / 100,
      Math.round((centro + radio * Math.sin(angulo)) * 100) / 100,
    ];
  });
}

/** Un tiempo de emisión como se lee: «1:05», «1:29:09». */
export function reloj(segundos: number): string {
  const s = Number.isFinite(segundos) && segundos > 0 ? Math.floor(segundos) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}
