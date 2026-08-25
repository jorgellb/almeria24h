import type { APIRoute } from 'astro';
import { requireAdmin } from '../../../lib/adminAuth';
import {
  actualizarContacto,
  demandaPorServicio,
  esEstado,
  listarContactos,
} from '../../../lib/cms/contactos';

export const prerender = false;

/**
 * Los contactos, para el panel.
 *
 * Basta con tener sesión, del papel que sea: atender a quien escribe es trabajo
 * de redacción, no de administración. Poner esto tras el rol de administrador
 * conseguiría justo lo contrario de lo que se busca —que alguien los lea y
 * conteste— porque quien está en el panel a diario es la redacción.
 *
 * Lo que NO se ofrece es borrar. Un contacto se marca como descartado y se
 * queda: es el registro de que alguien escribió, y en una petición comercial
 * eso importa después —para saber si se contestó, y para ver qué pide la gente
 * a lo largo del año—. Un botón de borrar sólo sirve para hacer desaparecer una
 * conversación incómoda.
 */

const json = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async (context) => {
  const denegado = await requireAdmin(context);
  if (denegado) return denegado;

  const estado = context.url.searchParams.get('estado') ?? '';

  try {
    const [contactos, demanda] = await Promise.all([
      listarContactos(esEstado(estado) ? { estado } : undefined),
      /*
        La demanda por servicio viaja con el listado y no en un endpoint
        aparte: es un recuento pequeño sobre la misma tabla y el panel la
        enseña siempre, así que separarla serían dos viajes a la base para
        pintar una sola pantalla.
      */
      demandaPorServicio().catch(() => []),
    ]);

    return json({ contactos, demanda });
  } catch (error) {
    console.error('[contactos] No se pudieron leer:', (error as Error).message);
    return json({ error: 'No se han podido cargar los contactos.' }, 500);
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
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Falta el contacto.' }, 400);

  const cambios: { estado?: 'nuevo' | 'en-curso' | 'cerrado' | 'descartado'; nota?: string } = {};

  if (cuerpo.estado !== undefined) {
    const estado = String(cuerpo.estado);
    if (!esEstado(estado)) return json({ error: 'Estado no válido.' }, 400);
    cambios.estado = estado;
  }
  if (cuerpo.nota !== undefined) cambios.nota = String(cuerpo.nota);

  try {
    await actualizarContacto(id, cambios);
    return json({ ok: true });
  } catch (error) {
    console.error('[contactos] No se pudo actualizar:', (error as Error).message);
    return json({ error: 'No se ha podido guardar el cambio.' }, 500);
  }
};
