/** Lo que se devuelve cuando se acaba la espera. */
export const TARDE = Symbol('tarde');

/**
 * Lo que diga la promesa si llega en `ms`; si no, `TARDE`. La promesa sigue su camino: sirve
 * para enseñar lo que ya hay mientras algo lento —el gestor, el tiempo— acaba por detrás.
 */
export async function antesDe<T>(promesa: Promise<T>, ms: number): Promise<T | typeof TARDE> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promesa, new Promise<typeof TARDE>((listo) => (reloj = setTimeout(() => listo(TARDE), ms)))]);
  } finally {
    clearTimeout(reloj);
  }
}
