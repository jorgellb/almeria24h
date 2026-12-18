import type { APIRoute } from 'astro';
import { consumir } from '../../../lib/limitador';
import { SinClaveError } from '../../../lib/asistente/openrouter';
import {
  audioDelGestor,
  formatoDeAudio,
  MAXIMO_BYTES_AUDIO,
  SinSaldoError,
  transcribirAudio,
} from '../../../lib/medios/transcribir';
import { wordpress } from '../../../lib/wordpress/cliente';
import { claveDeAstroValida } from '../../../lib/wordpress/gestor';
import { CuerpoDemasiadoGrande, leerJSON, respuestaDemasiadoGrande, TOPE_FORMULARIO } from '../../../lib/cuerpo';

export const prerender = false;

/**
 * La transcripción del botón «Transcribir» de Medios en el gestor. cms manda la
 * dirección del audio; la web lo baja de las subidas de cms y se lo pasa a
 * OpenRouter. Así cms no guarda la clave de ningún proveedor: solo la compartida.
 */

/* Seis por minuto para todo el gestor: transcribir es lento y se paga. */
const LIMITE = { maximo: 6, ventanaS: 60 };

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** El cuerpo entero, o null si pasa del tope (se deja de leer en cuanto pasa). */
async function leerConTope(respuesta: Response, tope: number): Promise<Uint8Array | null> {
  const lector = respuesta.body?.getReader();
  if (!lector) return new Uint8Array();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > tope) {
      await lector.cancel();
      return null;
    }
    trozos.push(value);
  }
  return Buffer.concat(trozos);
}

const demasiadoGrande = () =>
  json({ error: `El audio pasa de ${Math.round(MAXIMO_BYTES_AUDIO / 1048576)} MB, lo que admite el servicio.` }, 413);

export const POST: APIRoute = async ({ request }) => {
  if (!claveDeAstroValida(request.headers.get('x-almanzora-clave'))) return json({ error: 'No autorizado.' }, 401);

  let cuerpo: { audio?: unknown };
  try {
    cuerpo = await leerJSON<{ audio?: unknown }>(request, TOPE_FORMULARIO);
  } catch (error) {
    if (error instanceof CuerpoDemasiadoGrande) return respuestaDemasiadoGrande();
    return json({ error: 'Petición mal formada.' }, 400);
  }
  const direccion = typeof cuerpo.audio === 'string' ? cuerpo.audio : '';
  if (!audioDelGestor(direccion, wordpress)) return json({ error: 'Ese audio no es de las subidas del gestor.' }, 400);

  if (!consumir('transcribir:gestor', LIMITE).permitido) {
    return json({ error: 'Demasiadas transcripciones seguidas. Espera un minuto.' }, 429);
  }

  try {
    const bajada = await fetch(direccion, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
    if (!bajada.ok) return json({ error: 'No se ha podido bajar el audio del gestor.' }, 502);
    if (Number(bajada.headers.get('content-length')) > MAXIMO_BYTES_AUDIO) return demasiadoGrande();
    const audio = await leerConTope(bajada, MAXIMO_BYTES_AUDIO);
    if (!audio) return demasiadoGrande();

    const { texto, duracion } = await transcribirAudio(audio, formatoDeAudio(new URL(direccion).pathname) ?? 'mp3');
    return json({ texto, duracion });
  } catch (error) {
    if (error instanceof SinClaveError) return json({ error: 'La transcripción no está configurada.' }, 503);
    if (error instanceof SinSaldoError) {
      return json({ error: 'La cuenta de OpenRouter no tiene saldo para transcribir audio: hay que recargarla.' }, 402);
    }
    console.error('[api/gestor/transcribir]', (error as Error).message);
    return json({ error: 'No se ha podido transcribir el audio. Inténtalo otra vez.' }, 502);
  }
};
