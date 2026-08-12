import type { APIRoute } from 'astro';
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
  try {
    const body = await request.json();
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return json({ error: 'Petición inválida' }, 400);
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
