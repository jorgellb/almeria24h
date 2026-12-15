/**
 * Cuándo hay que volver a conectar con la emisora para que lo que suena sea lo
 * que se está emitiendo.
 *
 * EL DIRECTO NO SE PUEDE PAUSAR. El elemento <audio> trata la emisión como un
 * fichero: al pausar deja la conexión abierta y, al volver, sigue por donde se
 * quedó. Medido en la web el 15-dic: tras 90 s en pausa la radio volvió a
 * sonar 90 s por detrás de la emisión, y la conexión siguió abierta —ocupando
 * el puente del servidor— todo ese rato. Por eso pausar es colgar y dar al
 * play es llamar otra vez, a una dirección que no se repite.
 *
 * Lo mismo pasa sin tocar nada cuando la red da tirones: cada parón se suma y
 * la escucha se va quedando atrás. Se mide el retraso como lo que ha pasado en
 * el reloj menos lo que se ha oído, y pasado un límite se vuelve al directo.
 *
 * Todo esto corre en el navegador. No añade trabajo al servidor: le quita las
 * conexiones en pausa.
 */

/** Por detrás del directo a partir de aquí, se vuelve a conectar. */
export const RETRASO_MAXIMO_S = 20;

/** Esperando datos más de esto, la conexión se da por perdida. */
export const ESPERA_MAXIMA_S = 10;

/** Pausas antes de cada reintento tras un fallo; después se avisa. */
const REINTENTOS_MS = [1000, 3000, 8000];

/** La dirección de una conexión nueva: la marca de tiempo evita reutilizar la anterior. */
export function urlDirecto(base: string, ahora: number): string {
  return `${base}${base.includes('?') ? '&' : '?'}t=${ahora}`;
}

/** Segundos por detrás del directo: reloj transcurrido menos audio oído. */
export function retrasoS({ desde, ahora, oido }: { desde: number; ahora: number; oido: number }): number {
  return Math.max(0, (ahora - desde) / 1000 - oido);
}

export function debeReconectar({ retraso, esperando }: { retraso: number; esperando: number }): boolean {
  return retraso > RETRASO_MAXIMO_S || esperando > ESPERA_MAXIMA_S;
}

/** Milisegundos antes del reintento número `intento` (desde 0), o null si toca rendirse y avisar. */
export function esperaReintento(intento: number): number | null {
  return REINTENTOS_MS[intento] ?? null;
}
