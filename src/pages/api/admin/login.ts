import type { APIRoute } from 'astro';
import {
  SESSION_COOKIE,
  checkPassword,
  createSessionValue,
  sessionCookieOptions,
} from '../../../lib/adminAuth';

export const prerender = false;

/** Espera fija ante un intento fallido: frena la prueba de contraseñas. */
const FAILED_ATTEMPT_DELAY_MS = 1000;

export const POST: APIRoute = async ({ request, cookies, url }) => {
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
    // Falta configuración del servidor; no es culpa de quien entra.
    console.error('[admin/login]', (error as Error).message);
    return json({ error: 'El panel no está configurado' }, 500);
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
