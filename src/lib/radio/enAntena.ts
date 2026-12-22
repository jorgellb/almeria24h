/**
 * Cuánto lleva emitiendo sin cortar, dicho en español.
 *
 * Sale de la hora en que se montó la emisión en el Icecast, y sustituye al
 * rótulo «24 horas», que se escribía igual estuviera la emisora en antena o
 * caída. Esto es comprobable: si la emisión se corta y vuelve, el contador se
 * reinicia solo y la portada lo dice.
 *
 * La primera hora va en minutos (22-dic): antes decía «en antena ahora mismo»,
 * que al lado del rótulo «En antena» de la tarjeta se leía dos veces seguidas.
 */
export function llevaEnAntena(desde: string | null, ahora = Date.now()): string | null {
  if (!desde) return null;
  const ms = ahora - Date.parse(desde);
  if (!Number.isFinite(ms) || ms < 0) return null;

  const horas = Math.floor(ms / 3_600_000);
  if (horas < 1) return `${Math.max(1, Math.floor(ms / 60_000))} min sin cortar`;
  if (horas < 48) return `${horas} h sin cortar`;
  return `${Math.floor(horas / 24)} días sin cortar`;
}
