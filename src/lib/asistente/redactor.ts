/**
 * Quién le contesta al lector en el redactor de guardia: Claude Haiku 5.5, de
 * Anthropic, desde el 23-dic-2026.
 *
 * Hasta entonces eran modelos gratuitos (ver openrouter.ts), y se notaba: en un
 * día fallaron 14 intentos por saturación o por tiempo y una consulta se quedó
 * sin respuesta. Haiku es de pago, pero es el más barato y rápido de la casa:
 * 0,10 $ por millón de tokens de entrada y 0,50 $ por millón de salida.
 *
 * Los gratuitos se quedan de reserva: contestan si no hay clave de Anthropic, si
 * se acaba el saldo o si Haiku falla. El lector no se queda sin respuesta y el
 * registro lo dice con todas las letras.
 */
import Anthropic from '@anthropic-ai/sdk';
import { envSecreto } from '../env';
import {
  CupoAgotadoError,
  hayClave as hayReserva,
  preguntarAlModelo,
  reservarCupoDeLectores,
  type Peticion,
} from './openrouter';

const MODELO = 'claude-haiku-5-5';

/*
  Freno de gasto, no la medida de la respuesta: esa la dan las instrucciones («tres
  o cuatro frases»). Tiene que caber traducida la noticia más larga, que son 19.000
  caracteres, unos 6.500 tokens. Con los 1.600 que se pedían antes, las traducciones
  largas salían cortadas. Llenarlo cuesta 0,004 $.
*/
const TOPE_DE_SALIDA = 8_000;

/** En total, con el reintento dentro. Explicar tarda poco; traducir una entrevista entera, bastante más. */
const ESPERA_MS = 45_000;

/** El fallo no lo arregla la reserva: ni tiene más sitio ni queda lector esperando. */
class SinReserva extends Error {}

function claveDeAnthropic(): string | undefined {
  return envSecreto('ANTHROPIC_API_KEY') || undefined;
}

/** ¿Hay alguien que pueda contestar? */
export function hayRedactor(): boolean {
  return Boolean(claveDeAnthropic()) || hayReserva();
}

/** Lo que pide un lector: pasa por el cupo común, luego por Haiku y, si falla, por la reserva. */
export async function preguntarAlRedactor(peticion: Peticion): Promise<string> {
  if (!reservarCupoDeLectores()) throw new CupoAgotadoError();

  const clave = claveDeAnthropic();
  if (clave) {
    try {
      return await preguntarAHaiku(clave, peticion);
    } catch (error) {
      if (error instanceof SinReserva || !hayReserva()) throw error;
      console.error(`[asistente] ${MODELO} no contestó (${(error as Error).message.slice(0, 200)}); contesta la reserva gratuita`);
    }
  }
  return preguntarAlModelo(peticion);
}

async function preguntarAHaiku(clave: string, { sistema, usuario }: Peticion): Promise<string> {
  const anthropic = new Anthropic({ apiKey: clave, maxRetries: 1 });

  let respuesta: Anthropic.Message;
  try {
    respuesta = await anthropic.messages.create(
      {
        model: MODELO,
        max_tokens: TOPE_DE_SALIDA,
        /* Contar en llano, traducir o contestar con el texto delante no pide pensar
           antes, y pensando el lector espera más. La temperatura no se manda: este
           modelo sólo admite la suya y con otra responde 400. */
        thinking: { type: 'disabled' },
        output_config: { effort: 'low' },
        system: sistema,
        messages: [{ role: 'user', content: usuario }],
      },
      { signal: AbortSignal.timeout(ESPERA_MS) }
    );
  } catch (error) {
    if (error instanceof Anthropic.APIUserAbortError) {
      throw new SinReserva(`${MODELO} no terminó en ${ESPERA_MS / 1000} s`);
    }
    throw error;
  }

  // Sólo cifras: ni la pregunta ni la respuesta van al registro.
  console.log(`[asistente] ${respuesta.model} · ${respuesta.usage.input_tokens} entrada + ${respuesta.usage.output_tokens} salida`);

  if (respuesta.stop_reason === 'max_tokens') {
    // A medias no vale: se guardaría cortada para todos los que vengan después.
    throw new SinReserva(`la respuesta salió cortada a los ${TOPE_DE_SALIDA} tokens`);
  }
  if (respuesta.stop_reason === 'refusal') {
    // Con noticias de sucesos puede pasar; otro modelo sí puede contestar.
    throw new Error(`se negó a contestar (${respuesta.stop_details?.category ?? 'sin motivo'})`);
  }

  const texto = respuesta.content
    .filter((bloque) => bloque.type === 'text')
    .map((bloque) => bloque.text)
    .join('')
    .trim();
  if (!texto) throw new Error('devolvió una respuesta vacía');
  return texto;
}
