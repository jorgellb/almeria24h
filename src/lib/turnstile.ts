/**
 * La comprobación anti-robots de los formularios públicos (Cloudflare Turnstile).
 *
 * Cada formulario pide en el navegador una ficha de un solo uso (ver
 * turnstile-navegador.ts) y la manda junto a los datos. Aquí se le pregunta a
 * Cloudflare si es buena antes de hacer nada que cueste: guardar un mensaje en
 * el gestor o despertar al modelo de lenguaje.
 *
 * Se exigen tres cosas, y ninguna sobra:
 *   · que Cloudflare la dé por buena (y no gastada: cada ficha vale una vez);
 *   · que sea de ESTE formulario: una ficha sacada en el asistente de una
 *     noticia no abre el de contacto;
 *   · que se sacara en nuestra web, no en otra que haya copiado la clave
 *     pública (por eso localhost no vale en producción).
 *
 * Si algo falla por el camino —Cloudflare caído, una respuesta rara— no pasa:
 * un formulario que se abre cuando falla la cerradura no tiene cerradura.
 *
 * La clave es TURNSTILE_SECRET y las webs admitidas TURNSTILE_HOSTNAMES, las
 * dos en Coolify. Sin clave en local no se comprueba nada; en producción
 * (NODE_ENV=production, la imagen de Docker) no pasa nada: un despliegue al que se
 * le cae la variable no abre los formularios a los robots sin que nadie se entere
 * (auditoría del 18-dic, hallazgo 21). Al arrancar se avisa en el registro.
 */
import { envSecreto } from './env.ts';

export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Una por formulario: la ficha lleva dentro dónde se sacó. */
export type AccionTurnstile = 'contacto' | 'asistente';

/** El campo de la petición donde viaja la ficha. */
export const CAMPO_FICHA = 'cf-turnstile-response';

/** Lo que se contesta cuando no pasa. Sin decir por qué: eso solo ayuda al robot. */
export const RECHAZO = 'No hemos podido comprobar que no eres un robot. Vuelve a intentarlo.';

export interface AjustesTurnstile {
  secreto: string | undefined;
  dominios: Set<string>;
  pedir: typeof fetch;
  /** Sin secreto: en producción se cierra; fuera, se deja pasar. */
  produccion?: boolean;
}

/** «a, b,,c» → {a, b, c}. */
export function leerDominios(texto: string | undefined): Set<string> {
  return new Set(
    (texto ?? '')
      .split(',')
      .map((dominio) => dominio.trim())
      .filter(Boolean)
  );
}

function ajustesDelEntorno(): AjustesTurnstile {
  return {
    secreto: envSecreto('TURNSTILE_SECRET'),
    dominios: leerDominios(envSecreto('TURNSTILE_HOSTNAMES')),
    pedir: fetch,
    produccion: process.env.NODE_ENV === 'production',
  };
}

let avisado = false;

/**
 * Cada rechazo, al registro con su motivo: si el control frenara a lectores de
 * verdad, sin esto no se vería (26-dic). Nunca con datos de quien lo envía. Quien
 * no pasa la casilla no llega a enviar nada: esos los cuenta Cloudflare (Turnstile,
 * estadísticas del control).
 */
function rechazar(accion: AccionTurnstile, motivo: string): false {
  console.warn(`[turnstile] rechazo en ${accion}: ${motivo}`);
  return false;
}

/** Los códigos que da Cloudflare («timeout-or-duplicate»), entre paréntesis; lo que no tenga esa forma no se escribe. */
function codigosDeCloudflare(codigos: unknown): string {
  const validos = Array.isArray(codigos) ? codigos.filter((c) => typeof c === 'string' && /^[a-z-]{1,40}$/.test(c)) : [];
  return validos.length ? ` (${validos.join(', ')})` : '';
}

/** ¿Se deja pasar esta petición? */
export async function comprobarFicha(
  ficha: unknown,
  accion: AccionTurnstile,
  ip: string,
  ajustes: AjustesTurnstile = ajustesDelEntorno()
): Promise<boolean> {
  if (!ajustes.secreto) {
    if (!avisado) {
      avisado = true;
      console.error(ajustes.produccion
        ? '[turnstile] sin TURNSTILE_SECRET en producción: los formularios no admiten nada hasta que se ponga'
        : '[turnstile] sin TURNSTILE_SECRET: los formularios no comprueban si escribe un robot');
    }
    return !ajustes.produccion;
  }

  if (typeof ficha !== 'string' || ficha.length === 0) return rechazar(accion, 'sin ficha');
  if (ficha.length > 2048) return rechazar(accion, 'ficha demasiado larga');
  if (ajustes.dominios.size === 0) {
    console.error('[turnstile] falta TURNSTILE_HOSTNAMES: no se admite ninguna ficha');
    return false;
  }

  const datos = new URLSearchParams({ secret: ajustes.secreto, response: ficha });
  /* La IP ayuda a Cloudflare a casar la ficha con quien la sacó. Llega de
     origenDe(), que solo cree a Cloudflare: si no se sabe, no se inventa. */
  if (ip && ip !== 'desconocido') datos.set('remoteip', ip);

  let resultado: { success?: unknown; action?: unknown; hostname?: unknown; 'error-codes'?: unknown };
  try {
    const respuesta = await ajustes.pedir(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: datos,
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`siteverify ${respuesta.status}`);
    resultado = await respuesta.json();
  } catch (error) {
    console.error(`[turnstile] no se ha podido comprobar la ficha de ${accion}: ${(error as Error).message}`);
    return false;
  }

  if (resultado?.success !== true) {
    return rechazar(accion, `Cloudflare no la da por buena${codigosDeCloudflare(resultado?.['error-codes'])}`);
  }
  if (resultado.action !== accion) return rechazar(accion, 'ficha de otro formulario');
  if (typeof resultado.hostname !== 'string' || !ajustes.dominios.has(resultado.hostname)) {
    return rechazar(accion, 'ficha sacada en otra web');
  }
  return true;
}

/* Al arrancar, que se vea en el registro si falta algo, sin esperar al primer formulario. */
if (process.env.NODE_ENV === 'production') {
  const faltan = ['TURNSTILE_SECRET', 'TURNSTILE_HOSTNAMES'].filter((nombre) => !envSecreto(nombre));
  if (faltan.length) console.error(`[turnstile] faltan ${faltan.join(' y ')}: los formularios no admiten nada`);
}
