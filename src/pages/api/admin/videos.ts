import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import {
  actualizarVideo,
  anadirVideo,
  borrarVideo,
  listarVideos,
  ultimosDelCanal,
} from '../../../lib/cms/videos';
import { idDeYoutube } from '../../../lib/video/youtube';
import { pedirReconstruccion } from '../../../lib/cms/reconstruir';

export const prerender = false;

/**
 * Los vídeos del bloque «En vídeo», para el panel.
 *
 * Basta con tener sesión, del papel que sea: elegir qué vídeos salen en portada
 * es trabajo de redacción, igual que elegir la apertura.
 *
 * Cada cambio pide un despliegue, porque la portada se arma en el build y ahí
 * se congela. Es la misma razón por la que lo piden la apertura y el estilo, y
 * el resultado viaja de vuelta al panel para que pueda avisar si no se ha
 * podido pedir: sin eso, retirar un vídeo parecería hecho y seguiría en la
 * portada indefinidamente.
 */

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  /*
    Las sugerencias del canal van bajo un parámetro y no siempre: son una
    llamada a YouTube, y cargarlas cada vez que se abre la pestaña gastaría una
    petición externa aunque sólo se venga a reordenar la lista.
  */
  if (context.url.searchParams.get('canal') === '1') {
    try {
      return json({ sugerencias: await ultimosDelCanal() });
    } catch (error) {
      console.warn('[videos] No se pudo leer el canal:', (error as Error).message);
      return json(
        { error: 'No se han podido traer los últimos vídeos del canal. Pega la dirección a mano.' },
        502
      );
    }
  }

  try {
    return json({ videos: await listarVideos() });
  } catch (error) {
    console.error('[videos] No se pudieron leer:', (error as Error).message);
    return json({ error: 'No se han podido cargar los vídeos.' }, 500);
  }
};

export const POST: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición mal formada.' }, 400);
  }

  /*
    Se acepta lo que sea que hayan pegado —dirección de short, de vídeo, corta o
    el identificador pelado— y se extrae el identificador aquí. Exigir un
    formato concreto convierte una tarea de dos segundos en un motivo de queja,
    y quien copia del móvil obtiene una forma distinta a quien copia del
    navegador.
  */
  const youtubeId = idDeYoutube(String(cuerpo.url ?? ''));
  if (!youtubeId) {
    return json({ error: 'Eso no parece una dirección de YouTube.' }, 400);
  }

  try {
    const entro = await anadirVideo(youtubeId, String(cuerpo.titulo ?? ''));
    if (!entro) return json({ error: 'Ese vídeo ya estaba en la lista.', repetido: true }, 409);

    const despliegue = await pedirReconstruccion('vídeo añadido a la portada');
    return json({ ok: true, despliegue });
  } catch (error) {
    console.error('[videos] No se pudo añadir:', (error as Error).message);
    return json({ error: 'No se ha podido guardar el vídeo.' }, 500);
  }
};

export const PUT: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición mal formada.' }, 400);
  }

  const id = Number(cuerpo.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Falta el vídeo.' }, 400);

  const cambios: { titulo?: string; activo?: boolean; orden?: number } = {};
  if (cuerpo.titulo !== undefined) cambios.titulo = String(cuerpo.titulo);
  if (cuerpo.activo !== undefined) cambios.activo = Boolean(cuerpo.activo);
  if (cuerpo.orden !== undefined && Number.isFinite(Number(cuerpo.orden))) {
    cambios.orden = Math.round(Number(cuerpo.orden));
  }

  try {
    await actualizarVideo(id, cambios);
    const despliegue = await pedirReconstruccion('cambio en los vídeos de portada');
    return json({ ok: true, despliegue });
  } catch (error) {
    console.error('[videos] No se pudo actualizar:', (error as Error).message);
    return json({ error: 'No se ha podido guardar el cambio.' }, 500);
  }
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const id = Number(context.url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Falta el vídeo.' }, 400);

  try {
    await borrarVideo(id);
    const despliegue = await pedirReconstruccion('vídeo retirado de la portada');
    return json({ ok: true, despliegue });
  } catch (error) {
    console.error('[videos] No se pudo borrar:', (error as Error).message);
    return json({ error: 'No se ha podido retirar el vídeo.' }, 500);
  }
};
