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
import { consumir } from '../limitador';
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
  o cuatro frases»). En una traducción tiene que caber la noticia más larga, que son
  19.000 caracteres, unos 6.500 tokens: con los 1.600 que se pedían antes, las largas
  salían cortadas. Lo demás es corto —320 tokens la mayor de 238 respuestas medidas el
  23-dic—, y con su propio tope el peor caso cuesta la tercera parte.
*/
const TOPE_TRADUCCION = 8_000;
const TOPE_CORTA = 1_500;

/*
  Lo que puede gastar una sola conexión en 24 horas. El tope de toda la web son 800 al
  día (openrouter.ts): sin este, uno solo que pasara el control de Cloudflare lo agotaba
  en hora y media y dejaba sin servicio a los demás. No va más bajo porque muchos móviles
  comparten dirección. Lo que ya está guardado no cuenta: no llega hasta aquí.
*/
const CUPO_VISITANTE = { maximo: 50, ventanaS: 24 * 3600 };

export class CupoDeVisitanteError extends Error {
  constructor() {
    super('Cupo del visitante agotado');
    this.name = 'CupoDeVisitanteError';
  }
}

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

/**
 * Lo que pide un lector: pasa por su cupo, por el de toda la web, luego por Haiku y, si
 * falla, por la reserva. `origen` es el de `origenDe()`: sólo se cuenta, no se guarda.
 */
export async function preguntarAlRedactor(peticion: Peticion, origen: string): Promise<string> {
  if (!consumir(`redactor:${origen}`, CUPO_VISITANTE).permitido) throw new CupoDeVisitanteError();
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

async function preguntarAHaiku(clave: string, { sistema, usuario, larga }: Peticion): Promise<string> {
  const tope = larga ? TOPE_TRADUCCION : TOPE_CORTA;
  const anthropic = new Anthropic({ apiKey: clave, maxRetries: 1 });

  let respuesta: Anthropic.Message;
  try {
    respuesta = await anthropic.messages.create(
      {
        model: MODELO,
        max_tokens: tope,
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
    throw new SinReserva(`la respuesta salió cortada a los ${tope} tokens`);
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
