import { env } from '../env';

/**
 * Pide a Vercel que reconstruya la web.
 *
 * Hace falta porque la portada es estática: se arma en el build y ahí se
 * congela. Las fichas de entrada y los archivos de sección van por servidor y
 * se actualizan solos, pero una entrada nueva no aparecería en su banda de
 * portada hasta el siguiente despliegue.
 *
 * El workflow de GitHub sólo reconstruye cuando publican Actualidad Almanzora
 * o Almería Hoy: no sabe nada de lo que se escribe en el panel. Sin esta
 * llamada, publicar una entrada podía tardar horas en verse en portada.
 *
 * Sin la variable configurada no hace nada y lo dice por consola: es preferible
 * a reventar el guardado de una entrada por un despliegue que no se pudo pedir.
 */

/** Anti-repetición: publicar tres entradas seguidas no debe lanzar tres builds. */
const ESPERA_MS = 60_000;
let ultimaPeticion = 0;

export async function pedirReconstruccion(motivo: string): Promise<void> {
  const url = env('VERCEL_DEPLOY_HOOK_URL');
  if (!url) {
    console.info(
      `[reconstruir] Sin VERCEL_DEPLOY_HOOK_URL: ${motivo} no se verá en portada hasta el siguiente despliegue.`
    );
    return;
  }

  const ahora = Date.now();
  if (ahora - ultimaPeticion < ESPERA_MS) {
    console.info(`[reconstruir] Ya se pidió hace poco; se omite (${motivo}).`);
    return;
  }
  ultimaPeticion = ahora;

  try {
    const respuesta = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`Vercel respondió ${respuesta.status}`);
    console.info(`[reconstruir] Despliegue solicitado: ${motivo}`);
  } catch (error) {
    // Nunca se propaga: la entrada ya está guardada y eso es lo que importa.
    console.warn('[reconstruir] No se pudo pedir el despliegue:', (error as Error).message);
  }
}
