import { readFile, stat } from 'node:fs/promises';
import { env, envSecreto } from '../env';
import { hayClave, SinClaveError } from '../asistente/openrouter';

/**
 * Transcripción del archivo sonoro.
 *
 * Es el mayor valor dormido de esta casa. En el volumen hay más de cien audios
 * —declaraciones de alcaldes, entrevistas, cortes de pleno— y hoy son
 * COMPLETAMENTE INBUSCABLES: para saber si alguien dijo algo hay que acordarse
 * de en qué fichero fue y escucharlo.
 *
 * Con la transcripción guardada, buscar «depuradora» en Medios encuentra
 * también la rueda de prensa en la que se habló de ella.
 *
 * Va por OpenRouter, con la misma clave que el asistente: un solo proveedor y
 * una sola factura. Whisper grande lo sirven allí varios; Groq queda fuera a
 * propósito (16-dic: la casa no lo usa).
 */

const URL_TRANSCRIPCION = 'https://openrouter.ai/api/v1/audio/transcriptions';
const MODELO_POR_DEFECTO = 'openai/whisper-large-v3';

/**
 * Tope de tamaño.
 *
 * El audio viaja en base64 dentro de un JSON, y OpenRouter no pasa de 25 MB por
 * petición con los proveedores que usamos: 18 MB de audio son 24 en base64.
 * Caben las declaraciones y entrevistas del archivo, que es lo que de verdad
 * interesa poder buscar; un informativo entero, no. Se comprueba ANTES de subir
 * nada para no gastar una llamada que el otro lado va a rechazar.
 */
export const MAXIMO_BYTES_AUDIO = 18 * 1024 * 1024;

/** Los formatos que admite el servicio, por la extensión del fichero. */
const FORMATOS = new Set(['mp3', 'wav', 'flac', 'm4a', 'ogg', 'webm', 'aac']);

export function formatoDeAudio(nombre: string): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(nombre)?.[1]?.toLowerCase() ?? '';
  return FORMATOS.has(extension) ? extension : null;
}

export const hayClaveTranscripcion = hayClave;

export interface Transcripcion {
  texto: string;
  /** Segundos de audio procesados, si el servicio los devuelve. */
  duracion: number | null;
}

/** El cuerpo de la petición: español dicho expresamente y sin pasar por Groq. */
export function peticionDeTranscripcion(audio: Uint8Array, formato: string) {
  return {
    model: env('TRANSCRIPCION_MODELO') ?? MODELO_POR_DEFECTO,
    input_audio: { data: Buffer.from(audio).toString('base64'), format: formato },
    /* Sin esto Whisper adivina el idioma, y con un audio de mala calidad o un
       acento cerrado a veces decide que es portugués o italiano. */
    language: 'es',
    temperature: 0,
    provider: { ignore: ['groq'] },
  };
}

const megas = (bytes: number) => Math.ceil(bytes / 1048576);

/** OpenRouter pide saldo (0,50 $ como mínimo) para el audio: reintentar no sirve, hay que recargar. */
export class SinSaldoError extends Error {
  constructor() {
    super('La cuenta de OpenRouter no tiene saldo para transcribir audio.');
    this.name = 'SinSaldoError';
  }
}

/** Manda un audio ya leído y devuelve lo que se dice en él. */
export async function transcribirAudio(audio: Uint8Array, formato: string): Promise<Transcripcion> {
  const clave = envSecreto('OPENROUTER_API_KEY');
  if (!clave) throw new SinClaveError();
  if (audio.byteLength > MAXIMO_BYTES_AUDIO) {
    throw new Error(`El audio pesa ${megas(audio.byteLength)} MB y el servicio admite ${megas(MAXIMO_BYTES_AUDIO)}.`);
  }

  const respuesta = await fetch(URL_TRANSCRIPCION, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(peticionDeTranscripcion(audio, formato)),
    /* Un audio largo tarda: no es una petición de página. */
    signal: AbortSignal.timeout(180_000),
  });
  if (respuesta.status === 402) throw new SinSaldoError();
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    throw new Error(`El servicio respondió ${respuesta.status}: ${detalle.slice(0, 200)}`);
  }

  const datos = await respuesta.json().catch(() => null);
  const texto = typeof datos?.text === 'string' ? datos.text.trim() : '';
  if (!texto) throw new Error('El servicio no devolvió texto.');
  const segundos = datos?.usage?.seconds ?? datos?.duration;
  return { texto, duracion: typeof segundos === 'number' ? Math.round(segundos) : null };
}

/** Lo mismo desde un fichero del disco (el panel antiguo de Medios). */
export async function transcribir(rutaAbsoluta: string): Promise<Transcripcion> {
  const formato = formatoDeAudio(rutaAbsoluta);
  if (!formato) throw new Error('Ese formato de audio no lo admite el servicio.');
  const { size } = await stat(rutaAbsoluta);
  if (size > MAXIMO_BYTES_AUDIO) {
    throw new Error(`El audio pesa ${megas(size)} MB y el servicio admite ${megas(MAXIMO_BYTES_AUDIO)}.`);
  }
  return transcribirAudio(await readFile(rutaAbsoluta), formato);
}

/**
 * Solo se baja audio de la carpeta de subidas del propio gestor.
 *
 * La dirección la da cms por un canal con clave, pero quien la baja es el
 * servidor del periódico: si un día alguien colara otra dirección, no debe
 * servir para que el servidor pida lo que no le toca.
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
    formatoDeAudio(url.pathname) !== null
  );
}
