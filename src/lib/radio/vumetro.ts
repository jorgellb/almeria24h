/**
 * Los dos vúmetros de aguja de la mesa del estudio.
 *
 * Un VU no es una barra lineal: la aguja se mueve con la tensión, así que la
 * escala se aprieta a la derecha (de −3 a +3 hay casi media esfera) y −20 cae
 * pegado al tope. 0 VU cae a −14 dBFS: los MP3 de la emisora salen muy
 * comprimidos y con los −18 de manual la voz iba siempre en rojo.
 *
 * La aguja tiene inercia de verdad: un muelle amortiguado que llega al nivel
 * en unos 300 ms y rebota un poco, que es lo que hace que se lea como un
 * aparato y no como un gráfico.
 */

/** Media esfera: de −48° (reposo) a +48° (+3 VU). */
export const GIRO_AGUJA = 48;
/** Donde gira la aguja, en las coordenadas del dibujo (200 × 130); queda bajo el pie de la caja. */
export const PIVOTE_VU = { x: 100, y: 134 } as const;
const REFERENCIA_DBFS = -14;
const TOPE_VU = 3;

/** Dónde cae un valor de la escala, de 0 (reposo) a 1 (+3 VU). */
export function fraccionDeVU(vu: number): number {
  if (!Number.isFinite(vu)) return 0;
  return Math.min(1, 10 ** (vu / 20) / 10 ** (TOPE_VU / 20));
}

/** Dónde quiere ir la aguja con un nivel RMS de la señal (de 0 a 1). */
export function fraccionDeNivel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  return fraccionDeVU(20 * Math.log10(rms) - REFERENCIA_DBFS);
}

export function anguloDeAguja(fraccion: number): number {
  const f = Number.isFinite(fraccion) ? fraccion : 0;
  return -GIRO_AGUJA + 2 * GIRO_AGUJA * f;
}

export interface Aguja {
  pos: number;
  vel: number;
}

/* Frecuencia y amortiguación del muelle: ~300 ms para llegar, rebote del 1-2 %. */
const OMEGA = 2 * Math.PI * 2.65;
const ZETA = 0.8;
/* Los topes de la caja: la aguja no pasa de ahí aunque la señal la empuje. */
const TOPE_IZQUIERDO = 0;
const TOPE_DERECHO = 1.04;
/* Pasos pequeños y un máximo: tras un rato con la pestaña escondida, el
   siguiente fotograma llega con segundos de retraso y no debe dispararla. */
const PASO = 1 / 120;
const MAXIMO_DT = 0.05;

export function moverAguja(aguja: Aguja, objetivo: number, dt: number): Aguja {
  let { pos, vel } = aguja;
  let quedan = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), MAXIMO_DT);
  while (quedan > 0) {
    const h = Math.min(PASO, quedan);
    vel += (OMEGA * OMEGA * (objetivo - pos) - 2 * ZETA * OMEGA * vel) * h;
    pos += vel * h;
    if (pos > TOPE_DERECHO) {
      pos = TOPE_DERECHO;
      vel = Math.min(0, vel) * 0.3;
    } else if (pos < TOPE_IZQUIERDO) {
      pos = TOPE_IZQUIERDO;
      vel = Math.max(0, vel) * 0.3;
    }
    quedan -= h;
  }
  return { pos, vel };
}

export const enReposo = (aguja: Aguja): boolean => aguja.pos < 0.002 && Math.abs(aguja.vel) < 0.02;

/* ---------- los vúmetros de luces de la cabina del archivo ---------- */

/** Luces de cada escalera: siete verdes, tres ámbar y dos rojas. */
export const LEDS_VU = 12;
/* Lo que baja por segundo: la luz sube al momento y cae despacio, como un medidor de pico. */
const CAIDA_POR_SEGUNDO = 1.5;

/** Cuántas luces se encienden con un nivel de 0 (reposo) a 1 (+3 VU). */
export function ledsDeNivel(fraccion: number, total: number = LEDS_VU): number {
  if (!Number.isFinite(fraccion) || fraccion <= 0) return 0;
  return Math.round(Math.min(1, fraccion) * total);
}

/** El nivel que se pinta: sube de golpe al de la señal y, si esta baja, cae a 1,5 por segundo. */
export function caerNivel(previo: number, objetivo: number, dt: number): number {
  const destino = Number.isFinite(objetivo) ? Math.max(0, objetivo) : 0;
  const antes = Number.isFinite(previo) ? previo : 0;
  if (destino >= antes) return destino;
  const paso = CAIDA_POR_SEGUNDO * (Number.isFinite(dt) ? Math.max(0, dt) : 0);
  return Math.max(destino, antes - paso);
}
