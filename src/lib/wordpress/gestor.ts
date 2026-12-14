import { createHash, timingSafeEqual } from 'node:crypto';
import { envSecreto } from '../env';
import { wordpress } from './cliente';

/**
 * Lo que Astro escribe en el gestor (mensajes, caché del asistente) va por aquí,
 * siempre desde el servidor y con la clave compartida. Los lectores nunca hablan
 * con el gestor.
 */

/** El gestor tiene el plugin (WORDPRESS_PORTAL) y Astro tiene la clave para escribir en él. */
export function gestorActivo(): boolean {
  return wordpress !== '' && envSecreto('WORDPRESS_PORTAL') === '1' && Boolean(envSecreto('ALMANZORA_CLAVE'));
}

/** Una llamada a `almanzora/v1/<ruta>` con la clave. Corta a los `esperaMs`. */
export async function pedirAlGestor(
  ruta: string,
  opciones: { metodo?: 'GET' | 'POST'; cuerpo?: unknown; esperaMs: number }
): Promise<Response> {
  const conCuerpo = opciones.cuerpo !== undefined;
  return fetch(wordpress + '/wp-json/almanzora/v1/' + ruta, {
    method: opciones.metodo ?? 'GET',
    headers: {
      'x-almanzora-clave': envSecreto('ALMANZORA_CLAVE') ?? '',
      ...(conCuerpo ? { 'content-type': 'application/json' } : {}),
    },
    body: conCuerpo ? JSON.stringify(opciones.cuerpo) : undefined,
    signal: AbortSignal.timeout(opciones.esperaMs),
  });
}

/** Para las rutas que llama el gestor: la clave que trae es la nuestra. Compara huellas de igual largo. */
export function claveDeAstroValida(dada: string | null): boolean {
  const clave = envSecreto('ALMANZORA_CLAVE');
  if (!clave || !dada) return false;
  const huella = (valor: string) => createHash('sha256').update(valor).digest();
  return timingSafeEqual(huella(clave), huella(dada));
}
