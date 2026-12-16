import { cortarTrozo, inicioDelAudio } from './mp3.ts';
import { aFrases, limpiarSegmentos, type Frase, type Segmento, type Tema } from './texto.ts';

/**
 * De un MP3 a su escaleta: el proceso entero, sin saber con quién habla.
 *
 * Las herramientas (bajar un trozo del fichero, transcribirlo, sacar los temas)
 * llegan de fuera. Así el trabajador del servidor usa las de verdad y las
 * pruebas, unas de mentira que no gastan nada.
 */

/** Lo que reparte cms: una emisión sin escaleta. */
export interface Emision {
  id: number;
  titulo: string;
  audio: string;
  duracion: number | null;
  bytes: number | null;
}

export type TipoEmision = 'informativo' | 'agenda' | 'otro';

export const tipoDeEmision = (titulo: string): TipoEmision =>
  /agenda/i.test(titulo) ? 'agenda' : /informativo/i.test(titulo) ? 'informativo' : 'otro';

export interface Herramientas {
  /** Los bytes `desde`…`hasta` (incluido) del fichero y lo que mide entero. */
  descargar(url: string, desde: number, hasta: number): Promise<{ bytes: Uint8Array; total: number }>;
  /** Lo que se dice en un MP3 entero y válido, con los segundos de ESE trozo. */
  transcribir(audio: Uint8Array, nombre: string): Promise<Segmento[]>;
  temas(frases: Frase[], emision: { titulo: string; tipo: TipoEmision; duracion: number }): Promise<Tema[]>;
  /** Tope de cada trozo. El servicio admite 25 MB; 20 deja margen para el formulario. */
  trozoBytes?: number;
}

export interface Escaleta {
  duracion: number;
  frases: Frase[];
  temas: Tema[];
}

const TROZO = 20 * 1024 * 1024;

export async function hacerEscaleta(emision: Emision, h: Herramientas): Promise<Escaleta> {
  const tope = h.trozoBytes ?? TROZO;
  const primero = await h.descargar(emision.audio, 0, tope - 1);
  const total = primero.total;
  const inicio = inicioDelAudio(primero.bytes);
  if (inicio < 0) throw new Error('El audio no parece un MP3.');

  let posicion = inicio;
  let trozo = primero.bytes.subarray(inicio);
  let segundos = 0;
  let numero = 0;
  const segmentos: Segmento[] = [];

  for (;;) {
    const final = posicion + trozo.length >= total;
    const { usados, muestras, frecuencia } = cortarTrozo(trozo, final);
    if (muestras > 0) {
      const propios = await h.transcribir(trozo.subarray(0, usados), `emision-${emision.id}-${++numero}.mp3`);
      for (const s of propios) {
        segmentos.push({ ...s, start: s.start + segundos, end: (s.end ?? s.start) + segundos });
      }
      segundos += muestras / frecuencia;
    }
    if (final || usados === 0) break;
    posicion += usados;
    trozo = (await h.descargar(emision.audio, posicion, Math.min(total, posicion + tope) - 1)).bytes;
  }

  const frases = aFrases(limpiarSegmentos(segmentos));
  if (!frases.length) throw new Error('El audio no tiene voz que transcribir.');
  const duracion = Math.round(segundos * 10) / 10;
  const temas = await h.temas(frases, { titulo: emision.titulo, tipo: tipoDeEmision(emision.titulo), duracion });
  return { duracion, frases, temas };
}
