import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { env, envSecreto } from '../env';

/**
 * Transcripción del archivo sonoro.
 *
 * Es el mayor valor dormido de esta casa. En el volumen hay más de cien audios
 * —declaraciones de alcaldes, entrevistas, cortes de pleno— y hoy son
 * COMPLETAMENTE INBUSCABLES: para saber si alguien dijo algo hay que acordarse
 * de en qué fichero fue y escucharlo. Media hemeroteca del diario está en un
 * formato que ningún buscador puede leer, ni el del propio periódico.
 *
 * Con la transcripción guardada, buscar «depuradora» en el panel encuentra
 * también la rueda de prensa en la que se habló de ella.
 *
 * ES OTRO PROVEEDOR, y conviene saberlo: OpenRouter —lo que ya se paga— sólo
 * habla de texto e imágenes, no transcribe audio. Hace falta una clave aparte.
 * Por defecto se apunta a Groq, que sirve Whisper a un precio que para este
 * archivo es de céntimos; se puede cambiar por cualquier servicio compatible con
 * la API de OpenAI sin tocar código.
 */

const URL_POR_DEFECTO = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODELO_POR_DEFECTO = 'whisper-large-v3-turbo';

/**
 * Tope de tamaño.
 *
 * No es un capricho nuestro: los servicios de transcripción lo imponen, y 25 MB
 * es el más común. Un informativo de hora y media son 55 MB, así que NO cabe;
 * las declaraciones y entrevistas del archivo, que es lo que de verdad interesa
 * poder buscar, sí. Se comprueba ANTES de subir nada para no gastar una llamada
 * en un fichero que el otro lado va a rechazar.
 */
export const MAXIMO_BYTES_AUDIO = 25 * 1024 * 1024;

export class SinClaveTranscripcion extends Error {
  constructor() {
    super('Falta TRANSCRIPCION_API_KEY');
    this.name = 'SinClaveTranscripcion';
  }
}

export const hayClaveTranscripcion = (): boolean =>
  Boolean(envSecreto('TRANSCRIPCION_API_KEY'));

export interface Transcripcion {
  texto: string;
  /** Segundos de audio procesados, si el servicio los devuelve. */
  duracion: number | null;
}

/**
 * Manda un fichero de audio y devuelve lo que se dice en él.
 *
 * Se envía en streaming desde el disco, sin cargarlo entero en memoria: son
 * ficheros de decenas de megas y el contenedor sirve el periódico a la vez.
 */
export async function transcribir(rutaAbsoluta: string): Promise<Transcripcion> {
  const clave = envSecreto('TRANSCRIPCION_API_KEY');
  if (!clave) throw new SinClaveTranscripcion();

  const info = await stat(rutaAbsoluta);
  if (info.size > MAXIMO_BYTES_AUDIO) {
    throw new Error(
      `El audio pesa ${Math.round(info.size / 1048576)} MB y el servicio admite ` +
        `${Math.round(MAXIMO_BYTES_AUDIO / 1048576)} MB. Habría que partirlo antes.`
    );
  }

  const formulario = new FormData();
  /*
    El fichero se lee como flujo y se envuelve en un Blob perezoso: `FormData`
    de Node acepta un `Blob`, y construirlo desde el flujo evita tener los 25 MB
    en memoria mientras se sube.
  */
  const cuerpo = await new Response(
    createReadStream(rutaAbsoluta) as unknown as ReadableStream
  ).blob();

  formulario.append('file', cuerpo, basename(rutaAbsoluta));
  formulario.append('model', env('TRANSCRIPCION_MODELO') ?? MODELO_POR_DEFECTO);
  /* Se le dice que es español. Sin esto, Whisper lo adivina, y con un audio de
     mala calidad o con acento cerrado a veces decide que es portugués o
     italiano y devuelve una transcripción inservible. */
  formulario.append('language', 'es');
  formulario.append('response_format', 'verbose_json');

  const respuesta = await fetch(env('TRANSCRIPCION_URL') ?? URL_POR_DEFECTO, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}` },
    body: formulario,
    /* Un audio largo tarda: no es una petición de página. */
    signal: AbortSignal.timeout(180_000),
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    throw new Error(`El servicio respondió ${respuesta.status}: ${detalle.slice(0, 200)}`);
  }

  const datos = await respuesta.json();
  const texto = typeof datos?.text === 'string' ? datos.text.trim() : '';
  if (!texto) throw new Error('El servicio no devolvió texto.');

  return {
    texto,
    duracion: typeof datos?.duration === 'number' ? Math.round(datos.duration) : null,
  };
}
