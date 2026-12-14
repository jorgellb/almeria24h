import { getPool } from '../db';
import { wordpress } from '../wordpress/cliente';
import { videosWP } from '../wordpress/portal';
import { CANAL_FEED, type Video } from '../video/youtube';

/**
 * Los vídeos del bloque «En vídeo» de la portada.
 *
 * Tabla propia y no un ajuste con una lista dentro: son filas con orden y con
 * un interruptor de activo cada una, y eso en un valor de texto se convierte
 * enseguida en un formato inventado que hay que parsear a mano. La tabla de
 * ajustes está para valores sueltos.
 *
 * Este módulo SÓLO se importa desde el servidor: arrastra `pg`. Los tipos y los
 * ayudantes de YouTube viven en `lib/video/youtube.ts`, que sí es seguro para
 * el navegador.
 */

export type { Video };

let esquemaListo = false;

export async function ensureVideosSchema(): Promise<void> {
  if (esquemaListo) return;
  await getPool().query(`
    create table if not exists videos (
      id         serial primary key,
      youtube_id text not null unique,
      titulo     text not null default '',
      orden      integer not null default 0,
      activo     boolean not null default true,
      creado_en  timestamptz not null default now()
    )
  `);
  esquemaListo = true;
}

/**
 * Los vídeos que salen en la portada, cacheados un minuto.
 *
 * La caché hace falta por lo mismo que la de los huecos publicitarios: la
 * portada es estática pero este bloque también lo piden las páginas de
 * servidor, y sin caché cada visita se llevaría una consulta a un pool de dos
 * conexiones. Un minuto es lo que tarda en verse un cambio del panel, y guardar
 * la vacía, así que en la práctica se ve al momento.
 */
const FRESCURA_MS = 60_000;
let cache: { valor: Video[]; caduca: number } | null = null;

export function olvidarVideosCacheados(): void {
  cache = null;
}

export async function videosPublicados(): Promise<Video[]> {
  if (wordpress) return videosWP();
  if (cache && cache.caduca > Date.now()) return cache.valor;

  try {
    await ensureVideosSchema();
    const { rows } = await getPool().query<Video>(
      `select id, youtube_id, titulo, orden, activo
         from videos where activo order by orden asc, id desc limit 40`
    );
    cache = { valor: rows, caduca: Date.now() + FRESCURA_MS };
    return rows;
  } catch (error) {
    /*
      Sin vídeos la portada se pinta igual: el bloque simplemente no aparece.
      Es un bloque de más, no la portada, y tumbar la página principal del
      diario porque no se pudo leer una lista de vídeos sería desproporcionado.

      El fallo NO se cachea: si la base tropezó y ya se ha recuperado, dejar la
      lista vacía pegada un minuto haría creer que sigue rota.
    */
    console.warn('[videos] No se pudieron leer:', (error as Error).message);
    return [];
  }
}

/** Todos, activos o no. Es lo que ve el panel. */
export async function listarVideos(): Promise<Video[]> {
  await ensureVideosSchema();
  const { rows } = await getPool().query<Video>(
    `select id, youtube_id, titulo, orden, activo from videos order by orden asc, id desc`
  );
  return rows;
}

/**
 * Añade uno al final.
 *
 * `on conflict do nothing` sobre `youtube_id`: pegar dos veces la misma
 * dirección es lo más fácil que puede pasar aquí —se copia del móvil, se duda,
 * se vuelve a pegar—, y el resultado no debe ser el mismo vídeo dos veces en la
 * fila. Devuelve si entró de verdad para que el panel pueda decirlo.
 */
export async function anadirVideo(youtubeId: string, titulo: string): Promise<boolean> {
  await ensureVideosSchema();

  const { rows } = await getPool().query<{ orden: number | null }>(
    `select max(orden) as orden from videos`
  );
  const siguiente = (rows[0]?.orden ?? 0) + 10;

  const { rowCount } = await getPool().query(
    `insert into videos (youtube_id, titulo, orden) values ($1, $2, $3)
     on conflict (youtube_id) do nothing`,
    [youtubeId, titulo.slice(0, 300), siguiente]
  );

  olvidarVideosCacheados();
  return (rowCount ?? 0) > 0;
}

export async function actualizarVideo(
  id: number,
  cambios: { titulo?: string; activo?: boolean; orden?: number }
): Promise<void> {
  await ensureVideosSchema();

  /* Los nombres de columna son literales del código; lo que llega de fuera
     viaja siempre como parámetro. */
  const trozos: string[] = [];
  const valores: unknown[] = [];

  if (cambios.titulo !== undefined) {
    valores.push(cambios.titulo.slice(0, 300));
    trozos.push(`titulo = $${valores.length}`);
  }
  if (cambios.activo !== undefined) {
    valores.push(cambios.activo);
    trozos.push(`activo = $${valores.length}`);
  }
  if (cambios.orden !== undefined) {
    valores.push(cambios.orden);
    trozos.push(`orden = $${valores.length}`);
  }
  if (trozos.length === 0) return;

  valores.push(id);
  await getPool().query(
    `update videos set ${trozos.join(', ')} where id = $${valores.length}`,
    valores
  );
  olvidarVideosCacheados();
}

/**
 * Aquí SÍ se borra, al contrario que en los contactos.
 *
 * Un contacto es el registro de que alguien escribió y no debe poder
 * desaparecer; un vídeo en una fila decorativa es sólo una elección de portada,
 * y retirarlo tiene que ser un botón, no un cambio de estado que deje la lista
 * del panel llena de restos.
 */
export async function borrarVideo(id: number): Promise<void> {
  await ensureVideosSchema();
  await getPool().query(`delete from videos where id = $1`, [id]);
  olvidarVideosCacheados();
}

/* ── Los últimos del canal, para el panel ───────────────────────────────── */

export interface Sugerencia {
  youtubeId: string;
  titulo: string;
  fecha: string | null;
}

/**
 * Trae los últimos vídeos del canal desde su RSS público.
 *
 * Se consulta SÓLO desde el panel, jamás al pintar la portada: un tropiezo de
 * YouTube no puede tener efecto sobre la página principal del diario.
 *
 * Se parsea con expresiones regulares y no con un analizador de XML a
 * propósito. Traerse una dependencia para leer cuatro campos de un feed que no
 * cambia de forma desde hace años es peso que hay que mantener; y si YouTube
 * cambiara el formato, lo que pasa es que el panel se queda sin sugerencias
 * —se pegan las direcciones a mano, que es como se hacía— en vez de romperse.
 */
export async function ultimosDelCanal(): Promise<Sugerencia[]> {
  const respuesta = await fetch(CANAL_FEED, {
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'application/atom+xml' },
  });
  if (!respuesta.ok) throw new Error(`YouTube respondió ${respuesta.status}`);

  const xml = await respuesta.text();

  /* Se recorre entrada por entrada en vez de sacar tres listas y emparejarlas
     por posición: si una entrada viniera sin título, las listas se desalinean y
     cada vídeo acabaría con el título del siguiente. */
  const entradas = xml.split('<entry>').slice(1);

  return entradas
    .map((entrada) => {
      const id = entrada.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
      if (!id) return null;
      const titulo = entrada.match(/<media:title>([\s\S]*?)<\/media:title>/)?.[1] ?? '';
      const fecha = entrada.match(/<published>([^<]+)<\/published>/)?.[1] ?? null;
      return {
        youtubeId: id,
        /* El feed viene con entidades XML: sin deshacerlas, un título con
           comillas sale como `&quot;Fuimos los primeros&quot;`. */
        titulo: titulo
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .trim()
          .slice(0, 300),
        fecha,
      };
    })
    .filter((v): v is Sugerencia => v !== null);
}
