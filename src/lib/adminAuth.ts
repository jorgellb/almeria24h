import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import type { APIContext } from 'astro';
import { envSecreto } from './env';

/**
 * Sesión del panel de administración.
 *
 * Es un panel de una sola persona, así que no hay tabla de usuarios: una
 * contraseña en variable de entorno y una cookie firmada. La cookie no guarda
 * secretos, sólo una fecha de caducidad firmada con HMAC, de modo que nadie
 * puede fabricarse una sin conocer la clave del servidor.
 */

export const SESSION_COOKIE = 'a24h_admin';
const SESSION_MAX_AGE_S = 60 * 60 * 8; // 8 horas

function secret(): string {
  const value = envSecreto('ADMIN_SESSION_SECRET');
  if (!value || value.length < 16) {
    throw new Error('[auth] ADMIN_SESSION_SECRET falta o es demasiado corto');
  }
  return value;
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('hex');
}

/** Comparación en tiempo constante: evita filtrar el secreto por temporización. */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function checkPassword(candidate: string): boolean {
  const expected = envSecreto('ADMIN_PASSWORD');

  /*
    Los dos motivos van separados en el registro. Con un solo mensaje, quien
    mira los logs del servidor no sabe si la variable no ha llegado o si lo que
    falla es lo que se escribe, que son problemas distintos y se arreglan en
    sitios distintos. La contraseña no se escribe nunca; su longitud sí, porque
    delata al instante unas comillas o un espacio de más.
  */
  if (!expected) {
    throw new Error('[auth] ADMIN_PASSWORD no ha llegado al servidor');
  }
  if (expected.length < 8) {
    throw new Error(`[auth] ADMIN_PASSWORD sólo tiene ${expected.length} caracteres`);
  }
  /*
    Se comparan los HMAC y no las contraseñas.

    `timingSafeEqual` exige longitudes iguales, así que comparándolas en crudo
    hay que descartar antes por longitud, y ese descarte es instantáneo mientras
    que una de longitud correcta recorre los bytes. La diferencia de tiempo
    revela cuántos caracteres tiene la contraseña, que es justo por donde se
    empieza a adivinarla. Los resúmenes miden siempre lo mismo.
  */
  /*
    Se recorta lo que llega escrito: el teclado del móvil añade un espacio al
    final al autocompletar, y un gestor de contraseñas puede arrastrar otro al
    pegar. Ninguno de los dos es la contraseña.
  */
  const escrito = candidate.trim();
  const coincide = safeEqual(sign(escrito), sign(expected));

  if (!coincide) {
    console.warn(
      `[auth] contraseña incorrecta (esperada de ${expected.length} caracteres, recibida de ${escrito.length})`
    );
  }

  return coincide;
}

export function createSessionValue(): string {
  const expiresAt = Date.now() + SESSION_MAX_AGE_S * 1000;
  const payload = `${expiresAt}.${randomBytes(8).toString('hex')}`;
  return `${payload}.${sign(payload)}`;
}

export function isValidSession(value: string | undefined): boolean {
  if (!value) return false;

  const parts = value.split('.');
  if (parts.length !== 3) return false;

  const [expiresAt, nonce, signature] = parts;
  if (!safeEqual(signature, sign(`${expiresAt}.${nonce}`))) return false;

  const expiry = Number(expiresAt);
  return Number.isFinite(expiry) && expiry > Date.now();
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,           // inalcanzable desde JavaScript
    sameSite: 'lax' as const, // corta los envíos desde otros sitios
    secure,                   // sólo por HTTPS en producción
    path: '/',
    maxAge: SESSION_MAX_AGE_S,
  };
}

/** Atajo para las rutas protegidas. */
export function requireAdmin(context: APIContext): Response | null {
  if (isValidSession(context.cookies.get(SESSION_COOKIE)?.value)) return null;
  return new Response(JSON.stringify({ error: 'No autorizado' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });
}
