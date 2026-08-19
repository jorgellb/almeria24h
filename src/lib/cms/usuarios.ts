import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getPool } from '../db';

const scrypt = promisify(scryptCb);

/**
 * Usuarios del panel.
 *
 * Hasta ahora era una contraseña única compartida, y en el archivo hay
 * dieciocho firmas distintas: nadie podía saber quién publicó o cambió qué, y
 * si alguien dejaba la redacción había que cambiarle la clave a todo el mundo.
 *
 * LA CONTRASEÑA MAESTRA SIGUE VALIENDO. Es a propósito: `ADMIN_PASSWORD` está
 * en las variables del servidor y es la única llave que no depende de que la
 * base responda ni de que alguien se acuerde de su usuario. Si mañana la tabla
 * se queda sin administradores, esa clave sigue abriendo.
 *
 * Las contraseñas se guardan con `scrypt`, que es el que trae Node y está
 * pensado para esto: lento a propósito y con sal por usuario, de modo que dos
 * personas con la misma clave no comparten resumen y probar a lo bruto sale
 * caro. Nunca se guarda la contraseña.
 */

export type RolUsuario = 'editor' | 'admin';

export interface Usuario {
  id: number;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  activo: boolean;
  creadoEn: string;
  ultimoAcceso: string | null;
}

interface Fila {
  id: number;
  usuario: string;
  nombre: string;
  clave_hash: string;
  rol: RolUsuario;
  activo: boolean;
  creado_en: Date;
  ultimo_acceso: Date | null;
}

const aUsuario = (f: Fila): Usuario => ({
  id: f.id,
  usuario: f.usuario,
  nombre: f.nombre,
  rol: f.rol,
  activo: f.activo,
  creadoEn: f.creado_en.toISOString(),
  ultimoAcceso: f.ultimo_acceso ? f.ultimo_acceso.toISOString() : null,
});

export async function ensureUsuariosSchema(): Promise<void> {
  await getPool().query(`
    create table if not exists usuarios (
      id            serial primary key,
      usuario       text not null unique,
      nombre        text not null,
      clave_hash    text not null,
      rol           text not null default 'editor',
      activo        boolean not null default true,
      creado_en     timestamptz not null default now(),
      ultimo_acceso timestamptz
    )
  `);
}

/** `scrypt` con sal propia. Se guarda «sal:resumen», los dos en hexadecimal. */
export async function cifrar(clave: string): Promise<string> {
  const sal = randomBytes(16).toString('hex');
  const resumen = (await scrypt(clave, sal, 64)) as Buffer;
  return `${sal}:${resumen.toString('hex')}`;
}

/** Comparación en tiempo constante: el tiempo no debe delatar cuánto acierta. */
async function coincide(clave: string, guardado: string): Promise<boolean> {
  const [sal, resumen] = guardado.split(':');
  if (!sal || !resumen) return false;
  const candidato = (await scrypt(clave, sal, 64)) as Buffer;
  const esperado = Buffer.from(resumen, 'hex');
  if (candidato.length !== esperado.length) return false;
  return timingSafeEqual(candidato, esperado);
}

export async function listarUsuarios(): Promise<Usuario[]> {
  await ensureUsuariosSchema();
  const { rows } = await getPool().query<Fila>('select * from usuarios order by nombre');
  return rows.map(aUsuario);
}

/**
 * Quién es el de la cookie, para decidir qué puede hacer.
 *
 * Se consulta en CADA petición del panel, así que lleva una caché de medio
 * minuto: sin ella, mirar el rol añadiría un viaje a la base a cada guardado.
 * Medio minuto es el compromiso entre eso y lo otro: dar de baja a alguien
 * tarda como mucho treinta segundos en surtir efecto, y no ocho horas, que es
 * lo que dura la cookie.
 *
 * Cualquier escritura sobre la tabla vacía la caché, así que quitarle el mando
 * a alguien que está dentro se nota al momento; el medio minuto sólo cubre el
 * caso de que la fila cambie por fuera del panel.
 */
const CADUCIDAD_CACHE_MS = 30_000;
const cacheUsuarios = new Map<number, { usuario: Usuario | null; caduca: number }>();

/** Se llama tras cualquier alta, cambio o baja: lo cacheado ya no vale. */
export function olvidarUsuariosCacheados(): void {
  cacheUsuarios.clear();
}

export async function obtenerUsuario(id: number): Promise<Usuario | null> {
  const guardado = cacheUsuarios.get(id);
  if (guardado && guardado.caduca > Date.now()) return guardado.usuario;

  await ensureUsuariosSchema();
  const { rows } = await getPool().query<Fila>('select * from usuarios where id = $1', [id]);
  const usuario = rows[0] ? aUsuario(rows[0]) : null;

  cacheUsuarios.set(id, { usuario, caduca: Date.now() + CADUCIDAD_CACHE_MS });
  return usuario;
}

export async function crearUsuario(datos: {
  usuario: string;
  nombre: string;
  clave: string;
  rol?: RolUsuario;
}): Promise<Usuario> {
  await ensureUsuariosSchema();
  const usuario = datos.usuario.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(usuario)) {
    throw new Error('El usuario admite letras, números, punto, guion y guion bajo (3 a 32).');
  }
  if (datos.clave.length < 8) throw new Error('La contraseña necesita al menos 8 caracteres.');
  const nombre = datos.nombre.trim().replace(/\s+/g, ' ');
  if (nombre.length < 2) throw new Error('Falta el nombre.');

  const { rows } = await getPool().query<Fila>(
    `insert into usuarios (usuario, nombre, clave_hash, rol) values ($1,$2,$3,$4) returning *`,
    [usuario, nombre, await cifrar(datos.clave), datos.rol === 'admin' ? 'admin' : 'editor']
  );
  olvidarUsuariosCacheados();
  return aUsuario(rows[0]);
}

export async function actualizarUsuario(
  id: number,
  datos: { nombre?: string; clave?: string; rol?: RolUsuario; activo?: boolean }
): Promise<Usuario> {
  await ensureUsuariosSchema();
  const campos: string[] = [];
  const valores: unknown[] = [];

  if (datos.nombre !== undefined) {
    valores.push(datos.nombre.trim().replace(/\s+/g, ' '));
    campos.push(`nombre = $${valores.length}`);
  }
  if (datos.clave) {
    if (datos.clave.length < 8) throw new Error('La contraseña necesita al menos 8 caracteres.');
    valores.push(await cifrar(datos.clave));
    campos.push(`clave_hash = $${valores.length}`);
  }
  if (datos.rol !== undefined) {
    valores.push(datos.rol === 'admin' ? 'admin' : 'editor');
    campos.push(`rol = $${valores.length}`);
  }
  if (datos.activo !== undefined) {
    valores.push(datos.activo);
    campos.push(`activo = $${valores.length}`);
  }
  if (campos.length === 0) throw new Error('No hay nada que cambiar.');

  valores.push(id);
  const { rows } = await getPool().query<Fila>(
    `update usuarios set ${campos.join(', ')} where id = $${valores.length} returning *`,
    valores
  );
  olvidarUsuariosCacheados();
  if (!rows[0]) throw new Error('El usuario no existe.');
  return aUsuario(rows[0]);
}

export async function borrarUsuario(id: number): Promise<void> {
  await ensureUsuariosSchema();
  await getPool().query('delete from usuarios where id = $1', [id]);
  olvidarUsuariosCacheados();
}

/**
 * Comprueba usuario y contraseña.
 *
 * Devuelve `null` tanto si el usuario no existe como si la clave falla, y en
 * los dos casos habiendo hecho el mismo trabajo de cifrado: si se contestara
 * antes cuando el usuario no existe, el tiempo de respuesta diría cuáles son
 * los nombres válidos.
 */
export async function comprobarCredenciales(
  nombreUsuario: string,
  clave: string
): Promise<Usuario | null> {
  await ensureUsuariosSchema();
  const { rows } = await getPool().query<Fila>(
    'select * from usuarios where usuario = $1',
    [nombreUsuario.trim().toLowerCase()]
  );
  const fila = rows[0];

  /* Sin usuario se cifra igual contra un valor de mentira, para tardar lo
     mismo que cuando sí existe. */
  const guardado = fila?.clave_hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`;
  const vale = await coincide(clave, guardado);

  if (!fila || !vale || !fila.activo) return null;

  await getPool()
    .query('update usuarios set ultimo_acceso = now() where id = $1', [fila.id])
    .catch(() => undefined);

  return aUsuario(fila);
}

/** Cuántos administradores activos quedan. Sirve para no quedarse sin ninguno. */
export async function cuantosAdmins(): Promise<number> {
  await ensureUsuariosSchema();
  const { rows } = await getPool().query<{ n: string }>(
    `select count(*) n from usuarios where rol = 'admin' and activo`
  );
  return Number(rows[0]?.n ?? 0);
}
