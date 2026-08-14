/**
 * Arreglos de titulares heredados de WordPress.
 *
 * Veintisiete piezas del archivo empiezan por «Mancomunidad», y no es parte
 * del titular: es cómo se etiquetaban en el gestor viejo. Se cuela en el
 * titular de verdad y se lee como un error —«Mancomunidad El Carnaval de los
 * abrazos de Overa»—, sobre todo fuera de la sección de la Mancomunidad,
 * donde ni siquiera nombra la sección en la que está.
 */

/**
 * Fuera el «Mancomunidad » del principio del titular.
 *
 * Se quita sólo si está al principio y queda algo detrás: un titular que
 * fuera exactamente «Mancomunidad» se quedaría vacío, y vale más uno
 * redundante que ninguno.
 *
 * Y se quita EN BUCLE porque hay uno que lo trae dos veces —«Mancomunidad
 * MANCOMUNIDAD: “La guajira nació en Mojácar”»—; quitando una sola pasada se
 * quedaba a medio limpiar.
 */
export function sinPrefijoMancomunidad(titulo: string): string {
  const PREFIJO = /^\s*mancomunidad\s*[:\-–—]?\s*/i;
  let limpio = titulo;
  while (PREFIJO.test(limpio)) {
    const siguiente = limpio.replace(PREFIJO, '');
    if (siguiente.length === 0) return limpio;
    limpio = siguiente;
  }
  return limpio.length > 0 ? limpio : titulo;
}
