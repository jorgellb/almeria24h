import type { APIRoute } from 'astro';
import { comprobarCredenciales } from '../../../lib/cms/usuarios';
import {
  SESSION_COOKIE,
  checkPassword,
  createSessionValue,
  sessionCookieOptions,
} from '../../../lib/adminAuth';

import { consumir, origenDe } from '../../../lib/limitador';

export const prerender = false;

/** Espera fija ante un intento fallido: frena la prueba de contraseñas. */
const FAILED_ATTEMPT_DELAY_MS = 1000;

/*
  Diez intentos cada cuarto de hora por origen. La espera de un segundo ya
  frenaba mucho, pero por sí sola permite seguir probando indefinidamente: son
  86.400 intentos al día desde una sola máquina, y sin dejar rastro de que
  alguien lo esté intentando.
*/
const LIMITE_INTENTOS = { maximo: 10, ventanaS: 900 };

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const origen = origenDe(request.headers);
  const cupo = consumir(`login:${origen}`, LIMITE_INTENTOS);

  if (!cupo.permitido) {
    console.warn(`[admin/login] Demasiados intentos desde ${origen}`);
    return new Response(
      JSON.stringify({ error: 'Demasiados intentos. Prueba de nuevo en unos minutos.' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Retry-After': String(cupo.esperaS),
        },
      }
    );
  }

  let password = '';
  let usuario = '';
  try {
    const body = await request.json();
    password = typeof body?.password === 'string' ? body.password : '';
    usuario = typeof body?.usuario === 'string' ? body.usuario : '';
  } catch {
    return json({ error: 'Petición inválida' }, 400);
  }

  /*
    Con nombre de usuario se busca en la tabla; sin él, se prueba la
    contraseña maestra. Las dos puertas siguen abiertas a propósito: la maestra
    está en las variables del servidor y es la única que no depende de que la
    base responda ni de que nadie recuerde su usuario.
  */
  if (usuario) {
    try {
      const quien = await comprobarCredenciales(usuario, password);
      if (!quien) {
        await new Promise((resolve) => setTimeout(resolve, FAILED_ATTEMPT_DELAY_MS));
        /* El mismo mensaje si el usuario no existe que si la clave falla: decir
           cuál de las dos cosas es sería ir dando nombres válidos. */
        return json({ error: 'Usuario o contraseña incorrectos' }, 401);
      }
      cookies.set(
        SESSION_COOKIE,
        createSessionValue(quien.id),
        sessionCookieOptions(url.protocol === 'https:')
      );
      return json({ ok: true, usuario: { nombre: quien.nombre, rol: quien.rol } });
    } catch (error) {
      console.error('[admin/login] La tabla de usuarios falló:', (error as Error).message);
      return json({ error: 'No se pudo comprobar el usuario. Prueba con la clave maestra.' }, 500);
    }
  }

  let ok = false;
  try {
    ok = checkPassword(password);
  } catch (error) {
    /*
      Falta configuración del servidor; no es culpa de quien entra.

      El motivo se dice también en pantalla, y no sólo en el registro. «El panel
      no está configurado» obliga a quien administra a entrar en los logs del
      servidor para averiguar cuál de las tres variables falla, y desde el móvil
      eso no se hace. Lo que se cuenta es qué falta —nunca su valor—, y a quien
      no tenga la contraseña no le sirve de nada saberlo: tampoco iba a entrar.
    */
    const motivo = (error as Error).message.replace('[auth] ', '');
    console.error('[admin/login]', motivo);
    return json({ error: `El panel no está configurado: ${motivo}` }, 500);
  }

  if (!ok) {
    await new Promise((resolve) => setTimeout(resolve, FAILED_ATTEMPT_DELAY_MS));
    return json({ error: 'Contraseña incorrecta' }, 401);
  }

  cookies.set(SESSION_COOKIE, createSessionValue(), sessionCookieOptions(url.protocol === 'https:'));
  return json({ ok: true });
};

export const DELETE: APIRoute = async ({ cookies }) => {
  cookies.delete(SESSION_COOKIE, { path: '/' });
  return json({ ok: true });
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
