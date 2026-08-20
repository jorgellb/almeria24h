import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import type { APIContext } from 'astro';
import { envSecreto } from './env';
import { obtenerUsuario, type RolUsuario } from './cms/usuarios';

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
    /*
      LA LONGITUD VA AL REGISTRO, NO AL MENSAJE.

      Este texto acaba en la pantalla de entrada (login.ts lo enseña para que
      quien administra pueda arreglarlo desde el móvil sin abrir los logs), y
      decía «ADMIN_PASSWORD sólo tiene 5 caracteres». O sea: se lo contaba a
      cualquiera que abriese /admin, incluido quien está intentando entrar. Y la
      longitud es el primer dato que se busca para probar contraseñas a lo
      bruto: saber que son cinco caracteres reduce el trabajo en varios órdenes
      de magnitud.

      Al servidor sí se le dice, porque ahí el dato es justo lo que hace falta
      —delata unas comillas o un espacio de más— y quien lee esos registros ya
      podría leer la variable.
    */
    console.error(
      `[auth] ADMIN_PASSWORD es demasiado corta: ${expected.length} caracteres, mínimo 8`
    );
    throw new Error('[auth] ADMIN_PASSWORD es demasiado corta (mínimo 8 caracteres)');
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
    /*
      No se escribe la longitud de la contraseña BUENA. Se ponía para depurar
      —delataba unas comillas de más— pero es un dato que acerca a quien lea los
      registros del servidor a adivinarla, y los registros de Coolify los ve más
      gente que la clave. La longitud de lo TECLEADO sí sirve para lo mismo
      (un espacio pegado se ve igual) y no revela nada que el otro no supiera.
    */
    console.warn(`[auth] contraseña incorrecta (se recibieron ${escrito.length} caracteres)`);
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
 */
export function usuarioDeSesion(value: string | undefined): number | null {
  if (!isValidSession(value)) return null;
  const marca = (value as string).split('.')[2];
  if (!marca.startsWith('u')) return null;
  const id = Number(marca.slice(1));
  return Number.isInteger(id) && id >= 0 ? id : null;
}

export function isValidSession(value: string | undefined): boolean {
  if (!value) return false;

  const parts = value.split('.');
  /*
    Cuatro trozos exactos: caducidad, azar, quién y firma.

    Antes se admitían también las de TRES, que eran las de antes de que
    existieran los usuarios, y una cookie sin el trozo `uN` se daba por buena
    COMO MAESTRA, o sea con el mando entero del panel. Se dejó puesto para no
    echar a nadie el día del despliegue.

    Ese día pasó hace mucho, y la regla no podía seguir sirviendo para nada: una
    sesión dura ocho horas, así que cualquier cookie de tres trozos lleva
    caducada desde entonces y `isValidSession` la rechazaría igualmente por
    fecha. Lo único que quedaba vivo era la regla: «una cookie a la que le falte
    el trozo de identidad manda sobre todo el panel». Eso es un camino al rol
    máximo que no debería existir escrito en ningún sitio, y menos siendo ya
    inalcanzable por el motivo que lo justificaba.
  */
  if (parts.length !== 4) return false;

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

/**
 * Quién trae la cookie y qué se le permite.
 *
 * La firma sólo dice que la cookie la emitimos nosotros. Quién es esa persona
 * HOY —si sigue en la redacción y con qué mando— está en la tabla, y hay que
 * ir a mirarlo: la cookie dura ocho horas, así que fiándose sólo de ella,
 * desactivar a alguien no le echaba del panel hasta el día siguiente. Es justo
 * lo que la tabla de usuarios venía a resolver.
 */
export interface Sesion {
  usuarioId: number;
  nombre: string;
  rol: RolUsuario;
  /** La clave del servidor, que no es nadie de la tabla. Manda siempre. */
  esMaestra: boolean;
}

export type FalloSesion = 'sin-sesion' | 'baja' | 'base-caida';

export async function sesionDe(context: APIContext): Promise<Sesion | FalloSesion> {
  const cookie = context.cookies.get(SESSION_COOKIE)?.value;
  const id = usuarioDeSesion(cookie);
  if (id === null) return 'sin-sesion';

  /*
    La maestra no se comprueba contra la base a propósito: es la salida de
    emergencia, y tiene que abrir precisamente cuando la base no responde o
    cuando no queda ningún administrador en la tabla.
  */
  if (id === USUARIO_MAESTRO) {
    return { usuarioId: USUARIO_MAESTRO, nombre: 'clave maestra', rol: 'admin', esMaestra: true };
  }

  let usuario;
  try {
    usuario = await obtenerUsuario(id);
  } catch (error) {
    /*
      Sin poder comprobar quién es, no se le deja pasar. Podría parecer duro
      —deja el panel cerrado si la base tropieza—, pero lo contrario es peor:
      dar por bueno el rol que dice una cookie es exactamente el agujero que
      esto viene a tapar. Y el panel sin base no sirve de nada de todos modos:
      para eso está la clave maestra, que sí entra.
    */
    console.error('[auth] No se pudo comprobar la sesión:', (error as Error).message);
    return 'base-caida';
  }

  // Dado de baja o borrado: la cookie que tenga en la mano ya no vale.
  if (!usuario || !usuario.activo) return 'baja';

  return { usuarioId: usuario.id, nombre: usuario.nombre, rol: usuario.rol, esMaestra: false };
}

const negar = (mensaje: string, estado: number) =>
  new Response(JSON.stringify({ error: mensaje }), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

function respuestaDeFallo(fallo: FalloSesion): Response {
  if (fallo === 'base-caida') {
    return negar('No se pudo comprobar la sesión. Vuelve a intentarlo.', 503);
  }
  /* La baja responde 401 y no 403 para que el panel enseñe la pantalla de
     entrada: quien ya no está tiene que volver a identificarse, no leer que no
     le dejan. */
  return negar('No autorizado', 401);
}

/** Atajo para las rutas del panel: hace falta una sesión viva, del rol que sea. */
export async function requireAdmin(context: APIContext): Promise<Response | null> {
  const sesion = await sesionDe(context);
  return typeof sesion === 'string' ? respuestaDeFallo(sesion) : null;
}

/**
 * Atajo para lo que sólo toca a quien manda.
 *
 * Son las tres cosas con las que un editor podría hacer daño más allá de su
 * trabajo: los usuarios (nombrarse administrador, cambiarle la clave a otro),
 * la publicidad (el campo HTML se sirve tal cual en todas las páginas) y los
 * ajustes del sitio (que incluyen los datos legales del medio).
 */
export async function requireRol(
  context: APIContext,
  rol: RolUsuario
): Promise<Response | null> {
  const sesion = await sesionDe(context);
  if (typeof sesion === 'string') return respuestaDeFallo(sesion);
  if (rol === 'admin' && sesion.rol !== 'admin') {
    return negar('Hace falta ser administrador para esto.', 403);
  }
  return null;
}
