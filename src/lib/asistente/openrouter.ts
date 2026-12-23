/**
 * Puerta al modelo de lenguaje, a través de OpenRouter.
 *
 * Por aquí van el agente comercial, el texto alternativo de las fotos y, de
 * reserva, el redactor de guardia, que desde el 23-dic contesta con Claude Haiku
 * (ver redactor.ts).
 *
 * Todo pasa por aquí para que la clave no salga nunca del servidor y para que
 * haya un solo sitio donde mirar cuando algo falle: tiempo de espera, modelo
 * que se cae, cuota agotada.
 */

import { env, envSecreto } from '../env';
import { DOMINIO } from '../../data/legal';

/*
  Se puede apuntar a otro sitio con OPENROUTER_URL. Sirve para dos cosas: cambiar
  a otro proveedor compatible sin tocar código, y poder probar en local contra un
  servidor de mentira, que es la única forma de comprobar QUÉ se envía sin gastar
  dinero ni depender de la red.
*/
const URL_POR_DEFECTO = 'https://openrouter.ai/api/v1/chat/completions';

interface Modelo {
  id: string;
  /**
   * Qué se le dice sobre «pensar» antes de contestar. No vale lo mismo para
   * todos, y por eso la cadena la recorre el servidor y no el parámetro
   * `models` de OpenRouter, que manda los mismos ajustes a todos: GLM no deja
   * apagarlo (responde 400), y a los Nemotron, si no se les apaga, se les va
   * todo el margen pensando y devuelven la respuesta vacía. Medido el 16-dic.
   */
  razonamiento?: { effort: 'low'; exclude: true } | { enabled: false };
  /** Tokens de más para lo que piensa: cuentan dentro de max_tokens. */
  margen?: number;
}

const SIN_PENSAR = { enabled: false } as const;

/**
 * Modelos GRATIS, del mejor al de reserva. Elegidos el 16-dic-2026 probando
 * con una noticia publicada las mismas instrucciones del asistente:
 *
 *  · GLM 5.3: el mejor castellano y el más fiel al texto; 3-4 s para explicar
 *    o contestar y 13 s para traducir una noticia entera. Su proveedor se cae
 *    a ratos (66 % de disponibilidad esa tarde), de ahí la reserva.
 *  · Nemotron 3 Ultra: igual de fiel, algo más seco; traduciendo tarda 28 s.
 *  · Gemma 4 31B: muy buen castellano, pero Google lo satura a menudo y
 *    entonces falla al instante, así que probarlo cuesta poco.
 *  · Nemotron 3.5 Super VL: el más rápido (1 s) y el más flojo.
 *
 * Con 10 $ comprados en la cuenta, los modelos gratis admiten 1.000 peticiones
 * al día y 20 por minuto. Explicar y traducir se guardan en caché.
 */
const PARA_TEXTO: Modelo[] = [
  { id: 'z-ai/glm-5.3:free', razonamiento: { effort: 'low', exclude: true }, margen: 1000 },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', razonamiento: SIN_PENSAR },
  { id: 'google/gemma-4-31b-it:free', razonamiento: SIN_PENSAR },
  { id: 'nvidia/nemotron-3.5-super-vl:free', razonamiento: SIN_PENSAR },
];

/** Los que ven fotos (el texto alternativo del gestor). Los dos Nemotron, en 1 s. */
const PARA_FOTOS: Modelo[] = [
  { id: 'nvidia/nemotron-3.5-super-vl:free', razonamiento: SIN_PENSAR },
  { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', razonamiento: SIN_PENSAR },
  { id: 'google/gemma-4-31b-it:free', razonamiento: SIN_PENSAR },
];

/*
  Un modelo que acaba de fallar se aparta un minuto: si GLM está caído, que el
  siguiente lector no espere a que falle otra vez antes de ir a la reserva.
*/
const APARTADO_MS = 60_000;
const apartados = new Map<string, number>();

/** La clave o la cuenta: ningún otro modelo lo va a arreglar. */
const DE_LA_CUENTA = new Set([401, 402, 403]);

/*
  Un 403 también es el filtro de contenido de un modelo o su negativa
  (`content_policy_violation`, `refusal`): eso depende del modelo y otro sí
  puede contestar. Con noticias de sucesos pasa (revisión del 20-dic,
  contrastado con la documentación de errores de OpenRouter).
*/
const DEL_MODELO = new Set(['content_policy_violation', 'refusal']);

function esDeLaCuenta(status: number, detalle: string): boolean {
  if (!DE_LA_CUENTA.has(status)) return false;
  if (status !== 403) return true;
  try {
    return !DEL_MODELO.has(JSON.parse(detalle)?.error?.metadata?.error_type);
  } catch {
    return true;
  }
}

/** Tope de cada intento, para que aún quede tiempo para la reserva. */
const POR_INTENTO_MS = 18_000;

/** Más de esto y el lector ya se ha ido. Mejor fallar que hacerle esperar. */
const ESPERA_MAXIMA_MS = 25_000;

/*
  Tope común de lo que piden los lectores (asistente de noticias y comercial). Los
  límites por dirección no bastan: con muchas direcciones se agotaría la cuota
  gratuita de OpenRouter, que comparte el escritorio de la redacción (texto
  alternativo y transcripciones). Turnstile ya frena a los robots; esto es el
  último cerrojo (auditoría de seguridad del 18-dic-2026, hallazgo 12). Cuenta en
  memoria y se cuenta antes de llamar al modelo; lo guardado en caché no cuenta.
*/
export const CUPO_LECTORES = { porMinuto: 60, porDia: 800 };
let minutoLectores = { hasta: 0, cuenta: 0 };
let diaLectores = { dia: '', cuenta: 0 };

/** El día de Madrid de un instante. */
function diaDeMadrid(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ms);
}

/** Reserva una llamada del cupo de lectores; false si ya no queda. */
export function reservarCupoDeLectores(ahora = Date.now(), cupo = CUPO_LECTORES): boolean {
  if (minutoLectores.hasta <= ahora) minutoLectores = { hasta: ahora + 60_000, cuenta: 0 };
  const dia = diaDeMadrid(ahora);
  if (diaLectores.dia !== dia) diaLectores = { dia, cuenta: 0 };
  if (minutoLectores.cuenta >= cupo.porMinuto || diaLectores.cuenta >= cupo.porDia) return false;
  minutoLectores.cuenta += 1;
  diaLectores.cuenta += 1;
  return true;
}

export class CupoAgotadoError extends Error {
  constructor() {
    super('Cupo de lectores agotado');
    this.name = 'CupoAgotadoError';
  }
}

/** Lo que pide un lector: pasa por el cupo común y después por el modelo. */
export async function preguntarParaLector(peticion: Peticion): Promise<string> {
  if (!reservarCupoDeLectores()) throw new CupoAgotadoError();
  return preguntarAlModelo(peticion);
}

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

export interface Peticion {
  sistema: string;
  usuario: string;
  /**
   * Imagen a mirar, como `data:` con la foto YA REDUCIDA.
   *
   * Va en `data:` y no como enlace público por dos razones. La primera es que
   * funciona con fotos que aún no se han publicado, que es cuando más falta hace
   * describirlas. La segunda es que obliga a que sea el navegador quien la
   * reduzca antes de mandarla: si se pasara la dirección, el modelo se
   * descargaría el original de doce megapíxeles y se pagaría por mirarlo entero
   * cuando con 768 px se describe igual de bien.
   */
  imagen?: string;
  /** Tope de la respuesta. Un resumen no necesita mil palabras. */
  maximoTokens?: number;
  /** 0 para traducir y resumir —queremos fidelidad, no creatividad—. */
  temperatura?: number;
}

export async function preguntarAlModelo({
  sistema,
  usuario,
  imagen,
  maximoTokens = 700,
  temperatura = 0.2,
}: Peticion): Promise<string> {
  const clave = envSecreto('OPENROUTER_API_KEY');
  if (!clave) throw new SinClaveError();

  /* OPENROUTER_MODELO va delante, con sus ajustes de fábrica: es para probar
     uno sin tocar código, o para volver a uno de pago si algún día conviene. */
  const elegido = env('OPENROUTER_MODELO')?.trim();
  const base = imagen ? PARA_FOTOS : PARA_TEXTO;
  const cadena: Modelo[] = elegido ? [{ id: elegido }, ...base.filter((m) => m.id !== elegido)] : base;

  const ahora = Date.now();
  const libres = cadena.filter((m) => (apartados.get(m.id) ?? 0) <= ahora);
  // Si están todos apartados, se prueban igual: mejor eso que no contestar.
  const turno = libres.length > 0 ? libres : cadena;

  const hasta = ahora + ESPERA_MAXIMA_MS;
  let ultimoFallo = 'ningún modelo disponible';

  for (const modelo of turno) {
    const queda = hasta - Date.now();
    if (queda < 1500) break;
    try {
      return await preguntarA(modelo, clave, {
        sistema,
        usuario,
        imagen,
        maximoTokens,
        temperatura,
        espera: Math.min(queda, POR_INTENTO_MS),
      });
    } catch (error) {
      if (error instanceof FalloDeCuenta) throw error;
      ultimoFallo = (error as Error).message;
      if (!(error instanceof RespuestaVacia)) apartados.set(modelo.id, Date.now() + APARTADO_MS);
      console.warn(`[asistente] ${modelo.id} no contestó (${ultimoFallo.slice(0, 120)}); se prueba el siguiente`);
    }
  }

  throw new Error(`Ningún modelo contestó. El último: ${ultimoFallo}`);
}

class FalloDeCuenta extends Error {}
class RespuestaVacia extends Error {}

async function preguntarA(
  modelo: Modelo,
  clave: string,
  p: Required<Omit<Peticion, 'imagen'>> & { imagen?: string; espera: number }
): Promise<string> {
  const respuesta = await fetch(env('OPENROUTER_URL') ?? URL_POR_DEFECTO, {
    method: 'POST',
    signal: AbortSignal.timeout(p.espera),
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
      model: modelo.id,
      temperature: p.temperatura,
      max_tokens: p.maximoTokens + (modelo.margen ?? 0),
      ...(modelo.razonamiento ? { reasoning: modelo.razonamiento } : {}),
      messages: [
        { role: 'system', content: p.sistema },
        {
          role: 'user',
          /* Con imagen, el contenido deja de ser una cadena y pasa a ser una
             lista de partes. Es el formato de OpenAI, que es el que habla
             OpenRouter. Sin imagen se manda la cadena de siempre. */
          content: p.imagen
            ? [
                { type: 'text', text: p.usuario },
                { type: 'image_url', image_url: { url: p.imagen } },
              ]
            : p.usuario,
        },
      ],
    }),
  });

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    const mensaje = `OpenRouter respondió ${respuesta.status}: ${detalle.slice(0, 300)}`;
    throw esDeLaCuenta(respuesta.status, detalle) ? new FalloDeCuenta(mensaje) : new Error(mensaje);
  }

  const datos = await respuesta.json();

  /*
    Consumo al registro del servidor: qué modelo contestó y cuánto. Es la
    única forma de saber, sin entrar en el panel de OpenRouter, si se está
    tirando de la reserva más de la cuenta.
  */
  const uso = datos?.usage;
  if (uso) {
    console.log(
      `[asistente] ${datos.model ?? modelo.id} · ${uso.prompt_tokens ?? '?'} entrada + ${uso.completion_tokens ?? '?'} salida`
    );
  }

  const texto = datos?.choices?.[0]?.message?.content;
  if (typeof texto !== 'string' || !texto.trim()) {
    throw new RespuestaVacia(`${modelo.id} devolvió una respuesta vacía`);
  }
  return texto.trim();
}
