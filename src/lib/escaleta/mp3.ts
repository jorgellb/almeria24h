/**
 * Cortar un MP3 en trozos sin ffmpeg.
 *
 * El servicio de transcripción admite 25 MB por petición y un informativo pesa
 * unos 60. Ni la web ni cms tienen ffmpeg, y no hace falta: un MP3 es una fila
 * de tramas independientes, cada una con una cabecera de 4 bytes que dice
 * cuánto mide y cuántas muestras de sonido lleva. Cortando justo donde acaba una
 * trama, cada trozo es un MP3 válido; y contando sus muestras se sabe en qué
 * segundo del episodio empieza el siguiente, que es lo que hace falta para que
 * el minuto de cada tema sea el del episodio entero y no el del trozo.
 *
 * Los informativos de la casa son MPEG-2 capa III a 96 kbps y 22 050 Hz (576
 * muestras por trama, 313 o 314 bytes), con una etiqueta ID3 de 1.024 bytes
 * delante. Se leen también MPEG-1 y 2.5 y las capas I y II por si algún día
 * llega otro.
 */

export interface Trama {
  /** Bytes de la trama entera, cabecera incluida. */
  largo: number;
  /** Muestras de sonido que lleva (por canal). */
  muestras: number;
  frecuencia: number;
}

// Kbps por índice (del 1 al 14; el 0 es «libre» y el 15 está prohibido).
const TASAS = {
  v1: {
    1: [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    2: [32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    3: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  },
  v2: {
    1: [32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    2: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    3: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  },
} as const;

// Frecuencias por versión (0 = MPEG 2.5, 2 = MPEG-2, 3 = MPEG-1; el 1 está reservado).
const FRECUENCIAS: Record<number, readonly number[]> = {
  0: [11025, 12000, 8000],
  2: [22050, 24000, 16000],
  3: [44100, 48000, 32000],
};

/** La cabecera de la trama que empieza en `i`, o null si ahí no hay una válida. */
export function cabeceraTrama(bytes: Uint8Array, i: number): Trama | null {
  if (i < 0 || i + 4 > bytes.length) return null;
  const b1 = bytes[i + 1];
  const b2 = bytes[i + 2];
  if (bytes[i] !== 0xff || (b1 & 0xe0) !== 0xe0) return null;
  const version = (b1 >> 3) & 3;
  const capaBits = (b1 >> 1) & 3;
  const indiceTasa = (b2 >> 4) & 15;
  const indiceFrecuencia = (b2 >> 2) & 3;
  if (version === 1 || capaBits === 0 || indiceTasa === 0 || indiceTasa === 15 || indiceFrecuencia === 3) return null;

  const capa = (4 - capaBits) as 1 | 2 | 3; // 3 → capa I, 2 → II, 1 → III
  const kbps = (version === 3 ? TASAS.v1 : TASAS.v2)[capa][indiceTasa - 1];
  const frecuencia = FRECUENCIAS[version][indiceFrecuencia];
  const relleno = (b2 >> 1) & 1;
  const bps = kbps * 1000;

  if (capa === 1) return { largo: (Math.floor((12 * bps) / frecuencia) + relleno) * 4, muestras: 384, frecuencia };
  if (capa === 2 || version === 3) {
    return { largo: Math.floor((144 * bps) / frecuencia) + relleno, muestras: 1152, frecuencia };
  }
  return { largo: Math.floor((72 * bps) / frecuencia) + relleno, muestras: 576, frecuencia };
}

/** Una cabecera que se cree: va seguida de otra, o es la última y acaba justo al final. */
function confirmada(bytes: Uint8Array, i: number): Trama | null {
  const t = cabeceraTrama(bytes, i);
  if (!t) return null;
  const siguiente = i + t.largo;
  if (siguiente === bytes.length || cabeceraTrama(bytes, siguiente)) return t;
  return null;
}

/** Dónde empieza el sonido: después de la etiqueta ID3, en la primera trama confirmada. -1 si no hay. */
export function inicioDelAudio(bytes: Uint8Array): number {
  let i = 0;
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const tamano = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    i = 10 + tamano + (bytes[5] & 0x10 ? 10 : 0);
  }
  for (; i + 4 <= bytes.length; i++) if (confirmada(bytes, i)) return i;
  return -1;
}

export interface Trozo {
  /** Bytes que entran en el trozo, desde el principio de `bytes`. El siguiente empieza ahí. */
  usados: number;
  /** Muestras de sonido de las tramas enteras que lleva. */
  muestras: number;
  /** La frecuencia de sus tramas; 0 si no lleva ninguna. */
  frecuencia: number;
}

/**
 * Hasta dónde llega un trozo que empieza en una trama (`bytes[0]`).
 *
 * Si no es el último (`final` falso), acaba en la última trama entera: lo que
 * sobra de la trama cortada va en el siguiente. Si es el último, se lo queda
 * todo, aunque al final haya una trama a medias o una etiqueta. La basura entre
 * tramas se salta buscando la siguiente cabecera confirmada; no suma muestras.
 *
 * `maximoMuestras` lo corta antes, en la trama que llega al tope de tiempo que
 * admite el servicio por petición; entonces nunca se queda con el final.
 */
export function cortarTrozo(bytes: Uint8Array, final: boolean, maximoMuestras = Infinity): Trozo {
  let i = 0;
  let usados = 0;
  let muestras = 0;
  let frecuencia = 0;
  let limitado = false;
  while (i + 4 <= bytes.length) {
    const t = cabeceraTrama(bytes, i);
    if (t && muestras + t.muestras > maximoMuestras) {
      limitado = true;
      break;
    }
    if (t && i + t.largo <= bytes.length) {
      muestras += t.muestras;
      frecuencia ||= t.frecuencia;
      i += t.largo;
      usados = i;
      continue;
    }
    if (t) break; // la última trama no cabe entera
    let j = i + 1;
    while (j + 4 <= bytes.length && !confirmada(bytes, j)) j++;
    if (j + 4 > bytes.length) break;
    i = j;
  }
  return { usados: final && !limitado ? bytes.length : usados, muestras, frecuencia };
}
