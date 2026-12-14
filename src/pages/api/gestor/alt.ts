import type { APIRoute } from 'astro';
import { consumir } from '../../../lib/limitador';
import { SinClaveError } from '../../../lib/asistente/openrouter';
import { describirFoto, imagenValida } from '../../../lib/medios/describirFoto';
import { claveDeAstroValida } from '../../../lib/wordpress/gestor';

export const prerender = false;

/**
 * Texto alternativo sugerido para el botón de la biblioteca de medios de
 * WordPress. Solo lo llama el gestor, con la clave compartida; el gestor ya
 * comprobó quién lo pide y le puso su propio límite por usuario.
 */

/* Cada llamada cuesta dinero: un tope para todo el gestor, por si un bucle se desboca. */
const LIMITE = { maximo: 60, ventanaS: 60 };

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const POST: APIRoute = async ({ request }) => {
  if (!claveDeAstroValida(request.headers.get('x-almanzora-clave'))) return json({ error: 'No autorizado.' }, 401);

  let cuerpo: { imagen?: unknown; contexto?: unknown };
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: 'Petición mal formada.' }, 400);
  }
  const imagen = imagenValida(cuerpo.imagen);
  if (!imagen) return json({ error: 'Falta la imagen, o no llega reducida y en el formato esperado.' }, 400);

  if (!consumir('alt:gestor', LIMITE).permitido) {
    return json({ error: 'Demasiadas descripciones seguidas. Espera un momento.' }, 429);
  }

  try {
    const alt = await describirFoto(imagen, typeof cuerpo.contexto === 'string' ? cuerpo.contexto : undefined);
    return json({ alt });
  } catch (error) {
    if (error instanceof SinClaveError) return json({ error: 'El asistente no está configurado.' }, 503);
    console.error('[api/gestor/alt]', (error as Error).message);
    return json({ error: 'No se pudo describir la foto. Inténtalo otra vez.' }, 502);
  }
};
