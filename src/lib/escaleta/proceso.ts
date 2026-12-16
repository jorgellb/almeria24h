import { cabeceraTrama, cortarTrozo, inicioDelAudio } from './mp3.ts';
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

/**
 * Solo se baja un MP3 de la carpeta de subidas del propio gestor.
 *
 * La dirección la da cms por un canal con clave, pero el trabajador corre en el
 * servidor del periódico: si un día alguien colara otra dirección en el
 * episodio, no debe servir para que el servidor pida lo que no le toca.
 */
export function audioDelGestor(direccion: string, gestor: string): boolean {
  let url: URL;
  let base: URL;
  try {
    url = new URL(direccion);
    base = new URL(gestor);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.origin === base.origin &&
    url.username === '' &&
    url.password === '' &&
    url.pathname.startsWith('/wp-content/uploads/') &&
    /\.mp3$/i.test(url.pathname)
  );
}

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
  /**
   * Tope de sonido de cada trozo. La cuenta de Groq admite 1.800 segundos de
   * audio por hora: un trozo más largo no pasaría nunca. Con 15 minutos caben
   * dos por hora y un corte cae cada cuarto de hora, no a cada rato.
   */
  trozoSegundos?: number;
}

export interface Escaleta {
  duracion: number;
  frases: Frase[];
  temas: Tema[];
}

const TROZO = 20 * 1024 * 1024;
const TROZO_SEGUNDOS = 900;

function juntar(a: Uint8Array, b: Uint8Array): Uint8Array {
  const todo = new Uint8Array(a.length + b.length);
  todo.set(a, 0);
  todo.set(b, a.length);
  return todo;
}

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

  const segundosPorTrozo = h.trozoSegundos ?? TROZO_SEGUNDOS;
  for (;;) {
    const final = posicion + trozo.length >= total;
    const cabecera = cabeceraTrama(trozo, 0);
    const maximo = cabecera ? Math.floor(segundosPorTrozo * cabecera.frecuencia) : Infinity;
    const { usados, muestras, frecuencia } = cortarTrozo(trozo, final, maximo);
    if (muestras > 0) {
      const propios = await h.transcribir(trozo.subarray(0, usados), `emision-${emision.id}-${++numero}.mp3`);
      for (const s of propios) {
        segmentos.push({ ...s, start: s.start + segundos, end: (s.end ?? s.start) + segundos });
      }
      segundos += muestras / frecuencia;
    }
    posicion += usados;
    if (posicion >= total || usados === 0) break;
    // Lo que sobró del trozo ya está bajado: solo se pide lo que falta hasta el tope.
    const resto = trozo.subarray(usados);
    const desde = posicion + resto.length;
    trozo = resto.length < tope && desde < total
      ? juntar(resto, (await h.descargar(emision.audio, desde, Math.min(total, posicion + tope) - 1)).bytes)
      : resto;
  }

  const frases = aFrases(limpiarSegmentos(segmentos));
  if (!frases.length) throw new Error('El audio no tiene voz que transcribir.');
  const duracion = Math.round(segundos * 10) / 10;
  const temas = await h.temas(frases, { titulo: emision.titulo, tipo: tipoDeEmision(emision.titulo), duracion });
  return { duracion, frases, temas };
}

/**
 * Envuelve una llamada a un servicio que a veces pide esperar (un error
 * `EsperaServicio` con sus `segundos`): espera lo que pide, con cinco segundos
 * de margen, y vuelve a llamar con lo mismo. Así un informativo que no cabe en
 * la cuota de una hora se termina a lo largo de varias sin repetir trozos.
 * Una espera más larga que `maximoS`, otro error o demasiados intentos suben
 * tal cual.
 */
export function conPaciencia<A extends unknown[], R>(
  llamada: (...args: A) => Promise<R>,
  opciones: { esperar: (ms: number) => Promise<void>; maximoS: number; intentos?: number }
): (...args: A) => Promise<R> {
  const intentos = opciones.intentos ?? 12;
  return async (...args: A) => {
    for (let intento = 1; ; intento++) {
      try {
        return await llamada(...args);
      } catch (error) {
        const segundos = (error as { segundos?: unknown })?.segundos;
        const esDeEsperar = (error as Error)?.name === 'EsperaServicio' && typeof segundos === 'number';
        if (!esDeEsperar || segundos > opciones.maximoS || intento >= intentos) throw error;
        await opciones.esperar((segundos + 5) * 1000);
      }
    }
  };
}
