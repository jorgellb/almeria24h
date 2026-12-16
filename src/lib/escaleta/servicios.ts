import { env, envSecreto } from '../env.ts';
import { modeloDeTexto, preguntarAlModelo } from '../asistente/openrouter.ts';
import { lineasParaElModelo, reloj, temasDelModelo, type Frase, type Segmento, type Tema } from './texto.ts';
import type { TipoEmision } from './proceso.ts';

/**
 * Los dos servicios de la escaleta: Whisper en Groq para el audio (la clave de
 * TRANSCRIPCION_API_KEY, la misma de Medios) y el modelo de OpenRouter de la
 * casa para sacar los temas.
 */

const URL_TRANSCRIPCION = 'https://api.groq.com/openai/v1/audio/transcriptions';
export const modeloDeAudio = (): string => env('TRANSCRIPCION_MODELO') ?? 'whisper-large-v3-turbo';

/*
  Pistas para Whisper: cómo se escriben los nombres que más salen. No cambia lo
  que entiende, sí cómo lo escribe («Huércal-Overa» y no «Huércal Obera»). El
  servicio admite 224 piezas de texto; esto ocupa menos de la mitad.
*/
const PISTAS =
  'Radio Actualidad, 105.6 FM, Actualidad Almanzora. Levante almeriense: Vera, Garrucha, Mojácar, ' +
  'Cuevas del Almanzora, Huércal-Overa, Pulpí, Turre, Antas, Los Gallardos, Bédar, Zurgena, Albox, ' +
  'Olula del Río, Macael, Carboneras, Níjar, Almería, Diputación de Almería, Junta de Andalucía.';

/** El servicio pide esperar (429): no es un fallo de la emisión. */
export class EsperaServicio extends Error {
  constructor(public segundos: number, servicio: string) {
    super(`${servicio} pide esperar ${segundos} s`);
    this.name = 'EsperaServicio';
  }
}

function segundosDeEspera(respuesta: Response): number {
  const dicho = Number(respuesta.headers.get('retry-after'));
  return Number.isFinite(dicho) && dicho > 0 ? Math.min(Math.ceil(dicho), 6 * 3600) : 600;
}

export async function transcribirTrozo(audio: Uint8Array, nombre: string): Promise<Segmento[]> {
  const clave = envSecreto('TRANSCRIPCION_API_KEY');
  if (!clave) throw new Error('Falta TRANSCRIPCION_API_KEY');
  const formulario = new FormData();
  // Los trozos salen siempre de un `arrayBuffer()`: su memoria es un ArrayBuffer normal.
  formulario.append('file', new Blob([audio as Uint8Array<ArrayBuffer>], { type: 'audio/mpeg' }), nombre);
  formulario.append('model', modeloDeAudio());
  formulario.append('language', 'es');
  formulario.append('response_format', 'verbose_json');
  formulario.append('temperature', '0');
  formulario.append('prompt', PISTAS);
  const respuesta = await fetch(env('TRANSCRIPCION_URL') ?? URL_TRANSCRIPCION, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}` },
    body: formulario,
    signal: AbortSignal.timeout(300_000),
  });
  if (respuesta.status === 429) throw new EsperaServicio(segundosDeEspera(respuesta), 'Groq');
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    throw new Error(`Groq respondió ${respuesta.status}: ${detalle.slice(0, 200)}`);
  }
  const datos = (await respuesta.json()) as { segments?: Segmento[] };
  if (!Array.isArray(datos.segments)) throw new Error('Groq no devolvió los tiempos de las frases.');
  return datos.segments;
}

const REGLAS_COMUNES = `Devuelve SOLO un objeto JSON, sin nada antes ni después: {"temas":[{"t":segundo,"titulo":"…","resumen":"…"}]}
- "t" es el segundo, copiado tal cual del corchete, de la primera frase del tema.
- Usa solo lo que se dice. No inventes cifras, nombres, fechas ni lugares.
- Si un nombre propio está mal transcrito y la forma correcta es evidente (pueblos de la comarca, instituciones), corrígelo; si dudas, déjalo como está.
- La publicidad y las cuñas de anunciantes no son temas.`;

const INSTRUCCIONES: Record<TipoEmision, string> = {
  informativo: `Eres el editor de Radio Actualidad (105.6 FM), la radio de Actualidad Almanzora en el Levante almeriense.
Recibes la transcripción automática de un informativo; cada línea empieza por el segundo de la emisión entre corchetes.
Haz la escaleta: las noticias y secciones en el orden en que suenan.
${REGLAS_COMUNES}
- Un tema por noticia, entrevista o sección (el tiempo, los deportes, la agenda…). Entre 5 y 40 temas.
- Si al principio suenan la sintonía y los titulares, el primer tema es «Sintonía y titulares».
- "titulo": un titular de periódico concreto (quién, qué, dónde), de 40 a 90 caracteres, sin punto final.
- "resumen": una frase de hasta 160 caracteres con el dato principal, o "" si no aporta nada.`,
  agenda: `Eres el redactor de la agenda cultural de Radio Actualidad (105.6 FM), en el Levante almeriense.
Recibes la transcripción automática de la agenda; cada línea empieza por el segundo de la emisión entre corchetes.
Haz la cartelera: cada propuesta que se anuncia (concierto, teatro, exposición, fiesta, taller, cine…), en el orden en que suena.
${REGLAS_COMUNES}
- Entre 2 y 30 temas. Si al principio hay una presentación, el primer tema es «Presentación».
- "titulo": qué, dónde y cuándo, si se dicen, de 30 a 90 caracteres, sin punto final. Ejemplo: «Concierto de Navidad de la banda municipal en Vera, el sábado 20».
- "resumen": hora, precio o dónde informarse, si se dicen, en una frase de hasta 160 caracteres; o "".`,
  otro: `Eres el editor de Radio Actualidad (105.6 FM), la radio de Actualidad Almanzora en el Levante almeriense.
Recibes la transcripción automática de un programa; cada línea empieza por el segundo de la emisión entre corchetes.
Haz la escaleta: las partes del programa en el orden en que suenan.
${REGLAS_COMUNES}
- Entre 3 y 30 temas.
- "titulo": de 30 a 90 caracteres, concreto, sin punto final.
- "resumen": una frase de hasta 160 caracteres, o "".`,
};

export async function temasDeLaEmision(
  frases: Frase[],
  emision: { titulo: string; tipo: TipoEmision; duracion: number }
): Promise<Tema[]> {
  const usuario = `Emisión: ${emision.titulo} (${reloj(emision.duracion)}).\n\nTranscripción:\n${lineasParaElModelo(frases)}`;
  const pedir = () =>
    preguntarAlModelo({
      sistema: INSTRUCCIONES[emision.tipo],
      usuario,
      // Holgado: el modelo puede pensar antes de contestar y eso también cuenta.
      maximoTokens: 12_000,
      temperatura: 0.1,
      esperaMs: 180_000,
    });
  try {
    return temasDelModelo(await pedir(), frases, emision.duracion);
  } catch (error) {
    // Una segunda oportunidad si lo que falló fue el formato; si falló la red, que lo diga.
    if (!(error instanceof Error) || !/temas/.test(error.message)) throw error;
    return temasDelModelo(await pedir(), frases, emision.duracion);
  }
}

export { modeloDeTexto };
