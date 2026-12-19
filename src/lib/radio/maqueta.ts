/**
 * La maqueta de la radio de la portada: el Levante en 3D, la torre y las ondas.
 *
 * Aquí está la geometría que comparten los dos lados: el guion que dibuja la
 * maqueta una vez (scripts/dibujar-maqueta.mjs, que la guarda como imagen) y la
 * tarjeta, que encima de esa imagen pinta en un lienzo lo que se mueve. Como los
 * dos proyectan con `proyectar()`, las cúpulas caen donde está la torre.
 *
 * Las coordenadas de entrada son las del mapa del Levante (src/data/levante.ts:
 * un lienzo de 1000 de ancho, unos 59 m por unidad) y la z va en las mismas
 * unidades. Las de salida, píxeles de la ESCENA.
 */

export type Punto = [number, number];

/** La escena: lo que mide la imagen de la maqueta. La tarjeta la encuadra como un `object-fit: cover`. */
export const ESCENA = { ancho: 1000, alto: 1000 } as const;

/**
 * El emisor. PROVISIONAL: es el punto de Vera del mapa (su `cx`, `cy`) hasta saber
 * dónde está la antena de verdad. Al cambiarlo hay que volver a pasar
 * scripts/dibujar-maqueta.mjs, que pone la torre y mide la altura del suelo.
 */
export const EMISOR = { x: 535.5, y: 597.1 } as const;

/**
 * La cámara: mirando desde el sur, inclinada 55° y con algo de perspectiva, hacia
 * un punto un poco al este del emisor (así entra la costa).
 */
const CAMARA = {
  centroX: 560,
  centroY: 600,
  inclinacion: (55 * Math.PI) / 180,
  distancia: 1500,
  escala: (ESCENA.ancho * 1.16) / 900,
  origenX: ESCENA.ancho / 2,
  origenY: ESCENA.alto * 0.54,
};
const SENO = Math.sin(CAMARA.inclinacion);
const COSENO = Math.cos(CAMARA.inclinacion);

/** De un punto del mapa, a `z` sobre el suelo, a la escena. */
export function proyectar(x: number, y: number, z: number): Punto {
  const yr = y - CAMARA.centroY;
  const f = CAMARA.distancia / (CAMARA.distancia - yr * SENO);
  return [CAMARA.origenX + (x - CAMARA.centroX) * f * CAMARA.escala, CAMARA.origenY + (yr * COSENO - z) * f * CAMARA.escala];
}

/** Cómo cae la escena en una tarjeta de `ancho`×`alto`: la cubre entera, centrada, como `object-fit: cover`. */
export function encuadre(ancho: number, alto: number): { escala: number; dx: number; dy: number } {
  const escala = Math.max(ancho / ESCENA.ancho, alto / ESCENA.alto);
  return { escala, dx: (ancho - ESCENA.ancho * escala) / 2, dy: (alto - ESCENA.alto * escala) / 2 };
}

/** Un ciclo entero: en él salen dos ondas, una cada medio ciclo. */
export const PERIODO_MS = 6000;
/** Hasta dónde llega una onda antes de apagarse, en unidades del mapa (unos 47 km). */
export const ALCANCE = 800;

/**
 * Las dos ondas en un momento del ciclo (`fase` de 0 a 1). Cada una crece desde la
 * torre hasta el ALCANCE: nace apagada, se enciende en los primeros kilómetros y se
 * va apagando al alejarse, así que el ciclo vuelve a empezar sin salto.
 */
export function ondasEn(fase: number): Array<{ radio: number; vida: number }> {
  return [0, 0.5].map((desfase) => {
    const u = (((fase + desfase) % 1) + 1) % 1;
    const radio = u * ALCANCE;
    const vida = Math.pow(1 - u, 1.3) * Math.min(1, radio / 50);
    return { radio, vida };
  });
}

/** Lo alta que se ve la cúpula respecto a su radio: achatada, para que no tape la maqueta. */
const ALTURA_CUPULA = 0.32;
const PARALELOS = 6;
const MERIDIANOS = 12;

/**
 * La cúpula de una onda de `radio` con el suelo a `zSuelo`: seis paralelos (el
 * primero, el ecuador, apoyado en el suelo) y doce meridianos que suben desde él.
 */
export function cupula(radio: number, zSuelo: number): { paralelos: Punto[][]; meridianos: Punto[][] } {
  const punto = (angulo: number, latitud: number): Punto =>
    proyectar(
      EMISOR.x + Math.cos(angulo) * radio * Math.cos(latitud),
      EMISOR.y + Math.sin(angulo) * radio * Math.cos(latitud),
      zSuelo + radio * Math.sin(latitud) * ALTURA_CUPULA
    );
  const paralelos = Array.from({ length: PARALELOS }, (_, i) => {
    const latitud = (i * 14 * Math.PI) / 180;
    return Array.from({ length: 65 }, (_, j) => punto((j / 64) * Math.PI * 2, latitud));
  });
  const meridianos = Array.from({ length: MERIDIANOS }, (_, i) => {
    const angulo = (i / MERIDIANOS) * Math.PI * 2;
    return Array.from({ length: 11 }, (_, j) => punto(angulo, ((j / 10) * 70 * Math.PI) / 180));
  });
  return { paralelos, meridianos };
}

/** La torre en la escena: alto de la celosía y media anchura de su base, en píxeles. */
export const TORRE = { alto: 150, ancho: 13 } as const;
/** El mástil de la punta sobresale una quinta parte del alto de la celosía. */
const MASTIL = 0.2;

/** Dónde quedan la base y la punta de la torre, con el suelo del emisor a `zSuelo`. */
export function torre(zSuelo: number): { base: Punto; punta: Punto } {
  const base = proyectar(EMISOR.x, EMISOR.y, zSuelo);
  return { base, punta: [base[0], base[1] - TORRE.alto * (1 + MASTIL)] };
}

/**
 * Los tramos de una torre de celosía con la base en `base`: dos patas que se van
 * juntando hacia arriba, el mástil, y en cada uno de los ocho cuerpos dos
 * diagonales en cruz y un travesaño. Cada tramo es [x1, y1, x2, y2].
 */
export function celosia(base: Punto, alto: number, ancho: number): Array<[number, number, number, number]> {
  const [bx, by] = base;
  const izquierda = (t: number): Punto => [bx - ancho * (1 - 0.86 * t), by - alto * t];
  const derecha = (t: number): Punto => [bx + ancho * (1 - 0.86 * t), by - alto * t];
  const tramo = (a: Punto, b: Punto): [number, number, number, number] => [a[0], a[1], b[0], b[1]];
  const tramos = [tramo(izquierda(0), izquierda(1)), tramo(derecha(0), derecha(1)), tramo([bx, by - alto], [bx, by - alto * (1 + MASTIL)])];
  const CUERPOS = 8;
  for (let i = 0; i < CUERPOS; i++) {
    const t0 = i / CUERPOS, t1 = (i + 1) / CUERPOS;
    tramos.push(tramo(izquierda(t0), derecha(t1)), tramo(derecha(t0), izquierda(t1)), tramo(izquierda(t1), derecha(t1)));
  }
  return tramos;
}

/**
 * Si las ondas tienen que moverse: sólo con la tarjeta a la vista y la pestaña
 * delante (fuera de la vista sería gastar batería en nada), y nunca si el
 * sistema pide menos movimiento; entonces queda un fotograma quieto.
 */
export function debeAnimar({ visible, oculta, menosMovimiento }: { visible: boolean; oculta: boolean; menosMovimiento: boolean }): boolean {
  return visible && !oculta && !menosMovimiento;
}
