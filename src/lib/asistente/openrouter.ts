/**
 * Puerta al modelo de lenguaje, a través de OpenRouter.
 *
 * Todo pasa por aquí para que la clave no salga nunca del servidor y para que
 * haya un solo sitio donde mirar cuando algo falle: tiempo de espera, modelo
 * que se cae, cuota agotada.
 */

import { env, envSecreto } from '../env';
import { DOMINIO } from '../../data/legal';

const URL_OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Modelo por defecto: pequeño y rápido.
 *
 * Resumir y traducir un texto que ya está escrito no necesita un modelo
 * grande, y la diferencia de precio entre uno y otro es de dos órdenes de
 * magnitud. Se puede cambiar con OPENROUTER_MODELO sin tocar código.
 */
const MODELO_POR_DEFECTO = 'google/gemini-2.5-flash';

/** Más de esto y el lector ya se ha ido. Mejor fallar que hacerle esperar. */
const ESPERA_MAXIMA_MS = 25_000;

export class SinClaveError extends Error {
  constructor() {
    super('Falta OPENROUTER_API_KEY');
    this.name = 'SinClaveError';
  }
}

/*
  Se lee con los ayudantes de lib/env y no con `process.env` a secas.

  El motivo está explicado en ese fichero: con `astro dev`, el .env se carga en
  `import.meta.env` y no en `process.env`, así que mirando sólo uno de los dos la
  clave se ve en el servidor y no en local —o al revés—. `envSecreto` mira los
  dos y además quita las comillas y los espacios que arrastra un valor pegado en
  el panel de Coolify, que es por donde entran estas claves.
*/
export function hayClave(): boolean {
  return Boolean(envSecreto('OPENROUTER_API_KEY'));
}

interface Peticion {
  sistema: string;
  usuario: string;
  /** Tope de la respuesta. Un resumen no necesita mil palabras. */
  maximoTokens?: number;
  /** 0 para traducir y resumir —queremos fidelidad, no creatividad—. */
  temperatura?: number;
}

export async function preguntarAlModelo({
  sistema,
  usuario,
  maximoTokens = 700,
  temperatura = 0.2,
}: Peticion): Promise<string> {
  const clave = envSecreto('OPENROUTER_API_KEY');
  if (!clave) throw new SinClaveError();

  const corte = AbortSignal.timeout(ESPERA_MAXIMA_MS);

  const respuesta = await fetch(URL_OPENROUTER, {
    method: 'POST',
    signal: corte,
    headers: {
      Authorization: `Bearer ${clave}`,
      'Content-Type': 'application/json',
      /*
        OpenRouter usa estas dos para atribuir el consumo. Sirven para ver en
        su panel qué se está gastando y desde dónde, que es justo lo que hace
        falta cuando la factura no cuadra.
      */
      'HTTP-Referer': env('SITE_URL') ?? `https://${DOMINIO}`,
      // Sin tildes ni rayas: una cabecera HTTP sólo admite ASCII, y con
      // «Actualidad Almanzora — Modo Servicio» la petición ni llegaba a salir.
      'X-Title': 'Actualidad Almanzora - Modo Servicio',
    },
    body: JSON.stringify({
      model: env('OPENROUTER_MODELO') ?? MODELO_POR_DEFECTO,
      temperature: temperatura,
      max_tokens: maximoTokens,
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: usuario },
      ],
    }),
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    throw new Error(`OpenRouter respondió ${respuesta.status}: ${detalle.slice(0, 300)}`);
  }

  const datos = await respuesta.json();

  /*
    Consumo al registro del servidor. Es la única forma de responder «¿cuánto
    nos está costando esto?» sin entrar en el panel de OpenRouter, y de que se
    note enseguida si algo se dispara.
  */
  const uso = datos?.usage;
  if (uso) {
    console.log(
      `[asistente] ${datos.model ?? 'modelo'} · ${uso.prompt_tokens ?? '?'} entrada + ${uso.completion_tokens ?? '?'} salida`
    );
  }

  const texto = datos?.choices?.[0]?.message?.content;

  if (typeof texto !== 'string' || !texto.trim()) {
    throw new Error('OpenRouter devolvió una respuesta vacía');
  }

  return texto.trim();
}
