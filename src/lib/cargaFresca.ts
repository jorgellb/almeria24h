/**
 * Una carga que se comparte mientras está fresca y se repite cuando caduca.
 *
 * Varias piezas de la página piden lo mismo a la vez (los anuncios: raíles,
 * intercalados y huecos centrales): todas comparten la misma petición. Pero con
 * el ClientRouter la pestaña no se recarga en toda la visita, y guardarla para
 * siempre dejaba salir —y contar— una campaña retirada hasta cerrar la pestaña.
 * Pasado `frescuraMs` desde que se pidió, la siguiente llamada pide de nuevo.
 *
 * Si la carga falla se olvida, para reintentar en la siguiente llamada. Sin
 * dependencias, para probarlo tal cual (scripts/probar-carga-fresca.mjs).
 */
export function cargaFresca<T>(
  cargar: () => Promise<T>,
  frescuraMs: number,
  ahora: () => number = Date.now
): () => Promise<T> {
  let guardada: { promesa: Promise<T>; desde: number } | null = null;

  return () => {
    const momento = ahora();
    if (guardada && momento - guardada.desde < frescuraMs) return guardada.promesa;

    const entrada = { promesa: cargar(), desde: momento };
    guardada = entrada;
    // Solo se olvida la suya: el fallo de una petición vieja no borra una más nueva.
    entrada.promesa.catch(() => {
      if (guardada === entrada) guardada = null;
    });
    return entrada.promesa;
  };
}
