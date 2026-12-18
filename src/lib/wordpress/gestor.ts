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

/** Una clave de menos de esto no se acepta: mejor nada que una adivinable. */
export const LARGO_MINIMO_CLAVE = 32;

/**
 * La clave con la que el gestor llama a la web (texto alternativo y transcripción).
 * Cada sentido tiene la suya: ALMANZORA_CLAVE es la de la web hacia el gestor y
 * ALMANZORA_CLAVE_GESTOR la del gestor hacia la web, así que si cae un lado no se
 * abusa del otro (auditoría del 18-dic, hallazgo 16). Mientras la nueva no esté puesta
 * vale la de siempre; en cuanto lo está, solo ella.
 */
export function claveDelGestor(): string | undefined {
  return envSecreto('ALMANZORA_CLAVE_GESTOR') || envSecreto('ALMANZORA_CLAVE');
}

/** Para las rutas que llama el gestor: la clave que trae es la suya. Compara huellas de igual largo. */
export function claveDeAstroValida(dada: string | null): boolean {
  const clave = claveDelGestor();
  if (!clave || clave.length < LARGO_MINIMO_CLAVE || !dada) return false;
  const huella = (valor: string) => createHash('sha256').update(valor).digest();
  return timingSafeEqual(huella(clave), huella(dada));
}
