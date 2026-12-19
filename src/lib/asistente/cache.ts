import { createHash } from 'node:crypto';
import { getPool } from '../db';
import { wordpress } from '../wordpress/cliente';
import { gestorActivo, pedirAlGestor } from '../wordpress/gestor';

/**
 * Guarda lo que el modelo ya ha escrito, para no volver a pagarlo.
 *
 * Es la pieza que decide si esto cuesta céntimos o cientos de euros. El
 * resumen fácil de una noticia y su traducción al inglés son siempre los
 * mismos: se generan la primera vez que alguien los pide y se sirven ya hechos
 * a todos los demás. Sin esto, mil lectores de la misma noticia serían mil
 * llamadas al modelo por exactamente el mismo texto.
 *
 * Las preguntas libres no pasan por aquí: cada lector pregunta lo suyo.
 *
 * Con el gestor de WordPress, la caché vive en el plugin (`almanzora/v1/asistente`).
 * Si el gestor tarda o falla, el lector recibe igual su respuesta: se genera otra vez.
 */

/** Lo que el gestor admite como llave y como texto. */
const LLAVE_VALIDA = /^[a-z0-9:_.%-]{1,191}$/;
const MAXIMO_TEXTO = 20_000;

const SQL = `
create table if not exists asistente_cache (
  clave      text primary key,
  texto      text        not null,
  creada_en  timestamptz not null default now()
);
`;

let creado = false;

async function asegurar(): Promise<void> {
  if (creado) return;
  await getPool().query(SQL);
  creado = true;
}

/** Huella corta del texto de la pieza: si la redacción corrige la noticia, la llave cambia. */
export function huellaDe(titulo: string, texto: string): string {
  return createHash('sha256').update(titulo + '\n' + texto).digest('hex').slice(0, 16);
}

/**
 * Clave de una pieza generada.
 * Lleva el tipo además del slug porque una noticia y una entrada propia pueden
 * compartirlo sin ser la misma cosa. Una llave que el gestor no admitiría (muy
 * larga o con caracteres raros) se sustituye por su huella.
 */
export function clave(
  tipo: string,
  slug: string,
  accion: string,
  idioma?: string,
  huella?: string
): string {
  const llave = [tipo, slug, accion, idioma ?? '', ...(huella ? [huella] : [])].join(':');
  return LLAVE_VALIDA.test(llave) ? llave : 'h:' + createHash('sha256').update(llave).digest('hex');
}

/** Como mucho un aviso por minuto: con el gestor caído, cada lector no debe llenar el registro. */
let ultimoAviso = 0;
function avisar(mensaje: string, error: unknown): void {
  const ahora = Date.now();
  if (ahora - ultimoAviso < 60_000) return;
  ultimoAviso = ahora;
  console.error(mensaje, (error as Error).message);
}

async function leerDelGestor(llave: string): Promise<string | null> {
  try {
    const respuesta = await pedirAlGestor('asistente?llave=' + encodeURIComponent(llave), { esperaMs: 3000 });
    if (respuesta.status === 404) return null;
    if (!respuesta.ok) throw new Error(`el gestor respondió ${respuesta.status}`);
    const { texto } = (await respuesta.json()) as { texto?: unknown };
    return typeof texto === 'string' && texto ? texto : null;
  } catch (error) {
    avisar('[asistente] No se pudo leer la caché del gestor:', error);
    return null;
  }
}

async function guardarEnGestor(llave: string, texto: string): Promise<void> {
  if (texto.length > MAXIMO_TEXTO) return;
  try {
    const respuesta = await pedirAlGestor('asistente', { metodo: 'POST', cuerpo: { llave, texto }, esperaMs: 5000 });
    if (!respuesta.ok) throw new Error(`el gestor respondió ${respuesta.status}`);
  } catch (error) {
    avisar('[asistente] No se pudo guardar en la caché del gestor:', error);
  }
}

export async function leer(llave: string): Promise<string | null> {
  if (wordpress) return gestorActivo() ? leerDelGestor(llave) : null;
  try {
    await asegurar();
    const { rows } = await getPool().query<{ texto: string }>(
      'select texto from asistente_cache where clave = $1',
      [llave]
    );
    return rows[0]?.texto ?? null;
  } catch (error) {
    /*
      Si la base no responde, el asistente sigue funcionando: se generará otra
      vez. Es más caro, pero preferible a que el lector reciba un error por un
      problema que no es suyo.
    */
    console.error('[asistente] No se pudo leer la caché:', (error as Error).message);
    return null;
  }
}

/** Nunca falla: si no se puede guardar, se registra y la respuesta al lector sigue. */
export async function guardar(llave: string, texto: string): Promise<void> {
  if (wordpress) return gestorActivo() ? guardarEnGestor(llave, texto) : undefined;
  try {
    await asegurar();
    await getPool().query(
      `insert into asistente_cache (clave, texto) values ($1, $2)
       on conflict (clave) do update set texto = excluded.texto, creada_en = now()`,
      [llave, texto]
    );
  } catch (error) {
    console.error('[asistente] No se pudo guardar en caché:', (error as Error).message);
  }
}
