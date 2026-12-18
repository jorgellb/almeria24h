/**
 * Leer el cuerpo de una petición sin pasarse de un tope.
 *
 * `request.text()` y `request.json()` leen lo que llegue entero antes de que se
 * pueda mirar cuánto era, y Cloudflare deja pasar cuerpos de hasta 100 MB: unas
 * pocas peticiones así a una ruta pública llenan la memoria del proceso
 * (auditoría de seguridad del 18-dic-2026, hallazgo 10). Esto corta por la
 * cabecera Content-Length si la trae y, si no, en cuanto lo leído pasa del tope.
 * El adaptador de Node tiene además un tope general (astro.config.mjs).
 */

/** Topes de cada clase de ruta pública. */
export const TOPE_SUCESO = 4 * 1024;
export const TOPE_FORMULARIO = 16 * 1024;

export class CuerpoDemasiadoGrande extends Error {
  constructor() {
    super('El cuerpo de la petición pasa del tope');
    this.name = 'CuerpoDemasiadoGrande';
  }
}

export async function leerCuerpo(peticion: Request, maximo: number): Promise<string> {
  const declarado = Number(peticion.headers.get('content-length') ?? '');
  if (Number.isFinite(declarado) && declarado > maximo) throw new CuerpoDemasiadoGrande();
  if (!peticion.body) return '';
  const lector = peticion.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await lector.cancel().catch(() => {});
      throw new CuerpoDemasiadoGrande();
    }
    trozos.push(value);
  }
  const todo = new Uint8Array(total);
  let donde = 0;
  for (const trozo of trozos) {
    todo.set(trozo, donde);
    donde += trozo.byteLength;
  }
  return new TextDecoder().decode(todo);
}

/** Lo mismo, como JSON. Un cuerpo vacío o roto lanza SyntaxError, como `request.json()`. */
export async function leerJSON<T = unknown>(peticion: Request, maximo: number): Promise<T> {
  return JSON.parse(await leerCuerpo(peticion, maximo)) as T;
}

/** La respuesta de una petición demasiado grande. */
export function respuestaDemasiadoGrande(): Response {
  return new Response(JSON.stringify({ error: 'La petición es demasiado grande.' }), {
    status: 413,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
