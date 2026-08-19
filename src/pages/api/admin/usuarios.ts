import type { APIRoute } from 'astro';
import { requireRol } from '../../../lib/adminAuth';
import {
  actualizarUsuario,
  borrarUsuario,
  crearUsuario,
  cuantosAdmins,
  listarUsuarios,
} from '../../../lib/cms/usuarios';

export const prerender = false;

/**
 * Los usuarios del panel.
 *
 * Nunca devuelve la contraseña ni su resumen: `listarUsuarios` ya deja fuera
 * la columna `clave_hash`, y aquí no se vuelve a tocar.
 *
 * No hay forma de leer una contraseña, sólo de escribir otra encima. Es lo
 * correcto y conviene decirlo, porque la pregunta sale sola: si alguien la
 * pierde, se le pone una nueva.
 */

const json = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

async function manejar(tarea: () => Promise<unknown>) {
  try {
    return json(await tarea());
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }
}

export const GET: APIRoute = async (context) => {
  const denegado = await requireRol(context, 'admin');
  if (denegado) return denegado;
  return manejar(async () => ({ usuarios: await listarUsuarios() }));
};

export const POST: APIRoute = async (context) => {
  const denegado = await requireRol(context, 'admin');
  if (denegado) return denegado;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  return manejar(async () => ({
    usuario: await crearUsuario({
      usuario: String(cuerpo.usuario ?? ''),
      nombre: String(cuerpo.nombre ?? ''),
      clave: String(cuerpo.clave ?? ''),
      rol: cuerpo.rol === 'admin' ? 'admin' : 'editor',
    }),
  }));
};

export const PUT: APIRoute = async (context) => {
  const denegado = await requireRol(context, 'admin');
  if (denegado) return denegado;

  let cuerpo: { id?: unknown; datos?: Record<string, unknown> };
  try {
    cuerpo = await context.request.json();
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  const id = Number(cuerpo.id);
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  const datos = cuerpo.datos ?? {};

  return manejar(async () => {
    /*
      No dejar el panel sin administradores.

      Quitarle el papel de administrador al último —o desactivarlo— dejaría la
      tabla sin nadie que pueda gestionar usuarios. La clave maestra seguiría
      abriendo, pero eso es una salida de emergencia, no la manera de trabajar.
    */
    const quitaMando =
      (datos.rol !== undefined && datos.rol !== 'admin') || datos.activo === false;
    if (quitaMando && (await cuantosAdmins()) <= 1) {
      const actuales = await listarUsuarios();
      const esElUltimo = actuales.some((u) => u.id === id && u.rol === 'admin' && u.activo);
      if (esElUltimo) {
        throw new Error('Es el último administrador activo: nombra otro antes de cambiarlo.');
      }
    }

    return {
      usuario: await actualizarUsuario(id, {
        nombre: datos.nombre === undefined ? undefined : String(datos.nombre),
        clave: datos.clave === undefined ? undefined : String(datos.clave),
        rol: datos.rol === undefined ? undefined : datos.rol === 'admin' ? 'admin' : 'editor',
        activo: datos.activo === undefined ? undefined : Boolean(datos.activo),
      }),
    };
  });
};

export const DELETE: APIRoute = async (context) => {
  const denegado = await requireRol(context, 'admin');
  if (denegado) return denegado;

  const id = Number(new URL(context.request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return json({ error: 'Falta el identificador' }, 400);

  return manejar(async () => {
    const actuales = await listarUsuarios();
    const quien = actuales.find((u) => u.id === id);
    if (quien?.rol === 'admin' && quien.activo && (await cuantosAdmins()) <= 1) {
      throw new Error('Es el último administrador activo: nombra otro antes de borrarlo.');
    }
    await borrarUsuario(id);
    return { ok: true };
  });
};
