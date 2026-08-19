import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import { listarVersiones, obtenerVersion } from '../../../lib/cms/versiones';

export const prerender = false;

/**
 * El historial de una entrada.
 *
 * Sólo lee. Restaurar no se hace aquí: se devuelve la versión al editor y es
 * quien está delante el que decide guardarla, viéndola antes. Un botón que
 * escribiera directamente en la entrada sería otro cambio a ciegas encima del
 * que se quería deshacer.
 */

const json = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const params = new URL(context.request.url).searchParams;
  const version = Number(params.get('version'));
  const entrada = Number(params.get('entrada'));

  try {
    if (Number.isInteger(version) && version > 0) {
      const v = await obtenerVersion(version);
      if (!v) return json({ error: 'Esa versión ya no está' }, 404);
      return json({ version: v });
    }
    if (!Number.isInteger(entrada)) return json({ error: 'Falta la entrada' }, 400);
    return json({ versiones: await listarVersiones(entrada) });
  } catch (error) {
    console.error('[versiones]', (error as Error).message);
    return json({ error: 'No se pudo leer el historial' }, 500);
  }
};
