import { getPool } from '../db';
import { wordpress } from '../wordpress/cliente';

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
 */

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

/**
 * Clave de una pieza generada.
 * Lleva el tipo además del slug porque una noticia y una entrada propia pueden
 * compartirlo sin ser la misma cosa.
 */
export function clave(
  tipo: string,
  slug: string,
  accion: string,
  idioma?: string
): string {
  return [tipo, slug, accion, idioma ?? ''].join(':');
}

export async function leer(clave: string): Promise<string | null> {
  if (wordpress) return null;
  try {
    await asegurar();
    const { rows } = await getPool().query<{ texto: string }>(
      'select texto from asistente_cache where clave = $1',
      [clave]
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

export async function guardar(clave: string, texto: string): Promise<void> {
  if (wordpress) return;
  try {
    await asegurar();
    await getPool().query(
      `insert into asistente_cache (clave, texto) values ($1, $2)
       on conflict (clave) do update set texto = excluded.texto, creada_en = now()`,
      [clave, texto]
    );
  } catch (error) {
    console.error('[asistente] No se pudo guardar en caché:', (error as Error).message);
  }
}
