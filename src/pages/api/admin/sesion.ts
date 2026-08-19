import type { APIRoute } from 'astro';
import { sesionDe } from '../../../lib/adminAuth';

export const prerender = false;

/**
 * Quién está dentro del panel.
 *
 * El login ya devuelve el nombre y el rol, pero sólo en el momento de entrar:
 * al recargar la página, el panel volvía a saber únicamente que la cookie
 * valía. Con esto puede además esconder lo que esa persona no puede tocar, en
 * vez de enseñarle pestañas que le responderían 403 al pulsar.
 *
 * Esconder no es la protección: la protección está en `requireRol`, en el
 * servidor. Esto es para que la herramienta no ofrezca lo que no va a hacer.
 */
export const GET: APIRoute = async (context) => {
  const sesion = await sesionDe(context);

  if (typeof sesion === 'string') {
    return new Response(JSON.stringify({ sesion: null, motivo: sesion }), {
      /* La base caída no es lo mismo que no tener sesión: si se contestara 401,
         el panel enseñaría la pantalla de entrada y quien está dentro creería
         que le han echado. */
      status: sesion === 'base-caida' ? 503 : 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  return new Response(
    JSON.stringify({
      sesion: { nombre: sesion.nombre, rol: sesion.rol, esMaestra: sesion.esMaestra },
    }),
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
