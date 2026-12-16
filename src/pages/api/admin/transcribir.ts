import type { APIRoute } from 'astro';
import { resolve } from 'node:path';
import { requireAdmin } from '../../../lib/adminAuth';
import { consumir, origenDe } from '../../../lib/limitador';
import { ensureCmsSchema } from '../../../lib/cms/schema';
import { CARPETA, guardarTranscripcion, audiosSinTranscribir } from '../../../lib/cms/medios';
import { SinClaveError } from '../../../lib/asistente/openrouter';
import { transcribir, hayClaveTranscripcion } from '../../../lib/medios/transcribir';

export const prerender = false;

/**
 * Pasa un audio del archivo a texto.
 *
 * Va en su propio endpoint y no dentro de `/api/admin/medios` porque es la única
 * operación del gestor que puede tardar minutos y que cuesta dinero a otro
 * proveedor. Mezclarla con el listado —que se pide en cada pulsación— sería
 * juntar una consulta barata con una cara detrás del mismo freno.
 */

/* Seis por minuto. Transcribir es lento y se paga: no hay uso legítimo que pida
   más, y sí lo hay accidental —una tanda lanzada dos veces— que arruinaría. */
const LIMITE = { maximo: 6, ventanaS: 60 };

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** Qué audios quedan por transcribir, para poder ofrecerlo sin buscarlos a mano. */
export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  await ensureCmsSchema();
  const pendientes = await audiosSinTranscribir();
  return json({
    configurado: hayClaveTranscripcion(),
    pendientes: pendientes.length,
    audios: pendientes.slice(0, 100),
  });
};

export const POST: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  if (!hayClaveTranscripcion()) {
    return json(
      { error: 'La transcripción no está configurada: falta OPENROUTER_API_KEY.' },
      503
    );
  }

  if (!consumir(`transcribir:${origenDe(context.request.headers)}`, LIMITE).permitido) {
    return json({ error: 'Demasiadas transcripciones seguidas. Espera un momento.' }, 429);
  }

  let ruta = '';
  try {
    ({ ruta } = await context.request.json());
  } catch {
    return json({ error: 'Petición mal formada.' }, 400);
  }
  if (typeof ruta !== 'string' || !ruta) return json({ error: 'Falta la ruta.' }, 400);

  /*
    La ruta se valida contra la carpeta ANTES de tocar nada. Es la misma
    comprobación que hace el resto del gestor: sin ella, «../../etc/passwd» sería
    un fichero que este endpoint mandaría alegremente a un tercero.
  */
  const absoluta = resolve(CARPETA, ruta);
  if (!absoluta.startsWith(CARPETA + '/')) return json({ error: 'Ruta no válida' }, 400);

  try {
    await ensureCmsSchema();
    const { texto, duracion } = await transcribir(absoluta);
    await guardarTranscripcion(ruta, texto);
    return json({ texto, duracion });
  } catch (error) {
    if (error instanceof SinClaveError) {
      return json({ error: 'La transcripción no está configurada.' }, 503);
    }
    console.error('[api/transcribir]', (error as Error).message);
    /* El motivo se enseña: los dos fallos habituales —el audio pesa demasiado y
       el servicio ha respondido mal— se arreglan de formas distintas, y un «no
       se pudo» genérico deja a quien lo mira sin saber cuál de los dos es. */
    return json({ error: (error as Error).message }, 502);
  }
};
