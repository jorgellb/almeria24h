/**
 * Un flujo largo (la radio, un PDF de 50 MB, un audio) al paso de quien lo recibe.
 *
 * Astro escribe la respuesta en la conexión sin esperar a que se vacíe: si el lector va lento,
 * o deja de leer, el servidor seguía trayendo el fichero y lo guardaba entero en memoria, una
 * vez por lector (26-dic: 90 MB más por cada uno que no leía un PDF de 90 MB, en un contenedor
 * de 1 GB). Aquí no se pide el trozo siguiente mientras la conexión tenga cosas por mandar.
 *
 * La conexión la deja servidor/conexion.mjs. No vale `locals`: el adaptador de Astro, en el modo
 * en que va esta web, no lo pasa. Sin ella (en las pruebas que llaman a Astro directamente) se
 * comporta como antes.
 */

/** Lo que se usa de la respuesta de Node (`http.ServerResponse`). */
interface Conexion {
  readonly writableNeedDrain: boolean;
  readonly destroyed: boolean;
  once(suceso: 'drain' | 'close', avisar: () => void): unknown;
  off(suceso: 'drain' | 'close', avisar: () => void): unknown;
}

/** La conexión de la petición en curso, si la web corre sobre servidor.mjs. */
function conexionActual(): Conexion | undefined {
  const guardada = (globalThis as Record<symbol, { getStore(): Conexion | undefined } | undefined>)[Symbol.for('almanzora.conexion')];
  return guardada?.getStore();
}

/** Espera a que la conexión se vacíe, o a que se cierre. */
function hastaQueSeVacie(conexion: Conexion): Promise<void> {
  return new Promise((listo) => {
    const avisar = () => {
      conexion.off('drain', avisar);
      conexion.off('close', avisar);
      listo();
    };
    conexion.once('drain', avisar);
    conexion.once('close', avisar);
  });
}

/** El mismo flujo, sin adelantarse a quien lo recibe. `alAcabar` se llama al terminar, fallar o irse el lector. */
export function alPaso(
  cuerpo: ReadableStream<Uint8Array>,
  alAcabar: () => void = () => {},
): ReadableStream<Uint8Array> {
  const conexion = conexionActual();
  const lector = cuerpo.getReader();
  return new ReadableStream<Uint8Array>(
    {
      async pull(controlador) {
        try {
          if (conexion?.writableNeedDrain && !conexion.destroyed) await hastaQueSeVacie(conexion);
          const { done, value } = await lector.read();
          if (done) {
            alAcabar();
            controlador.close();
          } else controlador.enqueue(value);
        } catch (error) {
          alAcabar();
          controlador.error(error);
        }
      },
      cancel(motivo) {
        alAcabar();
        return lector.cancel(motivo);
      },
    },
    // Sin guardar nada por adelantado: cada trozo se pide cuando se va a mandar.
    { highWaterMark: 0 },
  );
}
