import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import type { APIContext } from 'astro';
import { envSecreto } from './env';

/**
 * Sesión del panel de administración.
 *
 * La cookie no guarda secretos: una fecha de caducidad, un número al azar y
 * QUIÉN ES, todo firmado con HMAC, de modo que nadie puede fabricarse una sin
 * conocer la clave del servidor.
 *
 * Empezó siendo de una sola persona, con la contraseña en una variable de
 * entorno. Ahora hay tabla de usuarios, pero ESA CONTRASEÑA SIGUE VALIENDO y
 * entra como «maestra»: es la única llave que no depende de que la base
 * responda ni de que nadie recuerde su usuario. Si la tabla se queda sin
 * administradores, esa clave sigue abriendo.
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

/**
 * Quién abrió la sesión. `0` es la contraseña maestra, que no es nadie de la
 * tabla; cualquier otro número es el identificador de un usuario.
 */
export const USUARIO_MAESTRO = 0;

export function createSessionValue(usuarioId: number = USUARIO_MAESTRO): string {
  const expiresAt = Date.now() + SESSION_MAX_AGE_S * 1000;
  const payload = `${expiresAt}.${randomBytes(8).toString('hex')}.u${usuarioId}`;
  return `${payload}.${sign(payload)}`;
}

/**
 * El identificador de quien tiene la sesión, o `null` si no vale.
 *
 * Las cookies emitidas antes de que existieran los usuarios no llevan el
 * trozo `uN`. Se aceptan como maestras en vez de echar a quien estuviera
 * dentro: al desplegar esto no debe saltar la sesión de nadie.
 */
export function usuarioDeSesion(value: string | undefined): number | null {
  if (!isValidSession(value)) return null;
  const partes = (value as string).split('.');
  const marca = partes.length === 4 ? partes[2] : '';
  if (!marca.startsWith('u')) return USUARIO_MAESTRO;
  const id = Number(marca.slice(1));
  return Number.isInteger(id) ? id : USUARIO_MAESTRO;
}

export function isValidSession(value: string | undefined): boolean {
  if (!value) return false;

  const parts = value.split('.');
  /* Tres trozos son las cookies de antes de los usuarios; cuatro, las de
     ahora. Se admiten las dos para no echar a nadie al desplegar. */
  if (parts.length !== 3 && parts.length !== 4) return false;

  const firma = parts[parts.length - 1];
  const carga = parts.slice(0, -1).join('.');
  if (!safeEqual(firma, sign(carga))) return false;

  const expiry = Number(parts[0]);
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
