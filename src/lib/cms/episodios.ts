import { getPool } from '../db';
import { wordpress, leerColeccion, leerWP, fechaUTC, esPublico, urlHttp } from '../wordpress/cliente';
import { conSello } from '../wordpress/conSello';
import { textoWP } from '../wordpress/noticias';
import semilla from '../../data/podcast.json';

/**
 * Los informativos de Radio Actualidad, en la base.
 *
 * Hasta ahora los 563 episodios vivían en un JSON estático: servía para no
 * romper las direcciones al apagar WordPress, pero no para que la redacción
 * subiera el informativo de mañana. Aquí pasan a ser contenido de verdad.
 *
 * LO QUE NO SE PUEDE TOCAR, y por eso está en columnas propias y no se calcula:
 *
 *   · EL `guid`. Es lo que identifica cada episodio en Spotify, Apple y los
 *     demás agregadores. Si cambiara, tratarían esos episodios como recién
 *     publicados y volverían a avisar a todos los suscriptores de cosas que ya
 *     oyeron. Eso no se arregla después.
 *   · EL `id`. Es el que llevan las URLs publicadas —`/podcast-download/<id>/…`—
 *     y hay enlaces sueltos por ahí desde hace años.
 *
 * De ahí que los 563 se importen CON SU IDENTIFICADOR de WordPress, del 4416 al
 * 21076, y que la secuencia se coloque por encima: los que suba la redacción a
 * partir de ahora reciben 21077 y siguientes, sin pisar a nadie.
 *
 * LA FECHA ES LA CLASIFICACIÓN. No hay tabla de categorías ni etiquetas que
 * mantener: un informativo diario se ordena por el día en que se emitió y punto.
 * El panel agrupa por año y mes a partir de `publicado_en`, así que la
 * clasificación no se puede quedar desfasada respecto al contenido.
 */

export type TipoEpisodio = 'informativo' | 'agenda' | 'otro';
export type EstadoEpisodio = 'publicado' | 'borrador';

export interface Episodio {
  id: number;
  titulo: string;
  slug: string;
  tipo: TipoEpisodio;
  estado: EstadoEpisodio;
  /** Ruta dentro del volumen de medios. `null` si aún no se ha subido el audio. */
  ruta: string | null;
  bytes: number | null;
  duracionS: number | null;
  publicadoEn: string | null;
  guid: string | null;
  creadoEn: string;
  editadoEn: string;
}

export interface EpisodioCompleto extends Episodio {
  descripcion: string | null;
  /**
   * Solo WordPress: la descarga de Seriously Simple Podcasting en el gestor
   * (`/podcast-download/…`). Pasar por ella es lo que cuenta la escucha.
   */
  descarga?: string | null;
}

interface Fila {
  id: number;
  titulo: string;
  slug: string;
  tipo: TipoEpisodio;
  estado: EstadoEpisodio;
  descripcion: string | null;
  ruta: string | null;
  bytes: string | null;
  duracion_s: number | null;
  publicado_en: Date | null;
  guid: string | null;
  creado_en: Date;
  editado_en: Date;
}

const aEpisodio = (f: Fila): EpisodioCompleto => ({
  id: f.id,
  titulo: f.titulo,
  slug: f.slug,
  tipo: f.tipo,
  estado: f.estado,
  descripcion: f.descripcion,
  ruta: f.ruta,
  bytes: f.bytes === null ? null : Number(f.bytes),
  duracionS: f.duracion_s,
  publicadoEn: f.publicado_en ? f.publicado_en.toISOString() : null,
  guid: f.guid,
  creadoEn: f.creado_en.toISOString(),
  editadoEn: f.editado_en.toISOString(),
});

/**
 * El tipo, deducido del título.
 *
 * Son dos programas distintos que se emiten el mismo día —292 informativos y
 * 269 agendas—, así que separarlos es información y no adorno.
 *
 * Los que no dicen ninguna de las dos cosas se quedan en «otro» A PROPÓSITO.
 * Son dos, titulados «Información», y podrían ser informativos con el nombre
 * escrito de otra manera; ponerlos ahí sería adivinar. Salen marcados en el
 * panel para que la redacción los coloque.
 */
export function tipoDelTitulo(titulo: string): TipoEpisodio {
  const t = titulo.toUpperCase();
  if (t.includes('AGENDA')) return 'agenda';
  if (t.includes('INFORMATIVO')) return 'informativo';
  return 'otro';
}

export async function ensureEpisodiosSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    create table if not exists episodios (
      id           integer primary key,
      titulo       text not null,
      slug         text not null unique,
      tipo         text not null default 'otro',
      estado       text not null default 'publicado',
      descripcion  text,
      ruta         text,
      bytes        bigint,
      duracion_s   integer,
      publicado_en timestamptz,
      guid         text unique,
      creado_en    timestamptz not null default now(),
      editado_en   timestamptz not null default now()
    )
  `);

  /* El listado del panel y el feed van siempre por fecha descendente. */
  await pool.query(
    'create index if not exists episodios_fecha on episodios (publicado_en desc)'
  );

  /*
    La secuencia de los nuevos.

    No es `serial` porque los 563 importados traen SU identificador de
    WordPress, que es el que llevan las URLs publicadas. La secuencia arranca
    por encima del mayor de ellos para que lo que suba la redacción no pise a
    ninguno.
  */
  await pool.query('create sequence if not exists episodios_id_seq');

  await sembrar();
}

/** Cuántos hay. Sirve para saber si la importación ya se hizo. */
async function cuantos(): Promise<number> {
  const { rows } = await getPool().query<{ n: string }>('select count(*) n from episodios');
  return Number(rows[0]?.n ?? 0);
}

/**
 * La importación de los 563, una sola vez.
 *
 * Va con `on conflict do nothing` para que se pueda repetir sin miedo: si
 * alguien ya editó un título en el panel, este arranque no se lo pisa.
 */
async function sembrar(): Promise<void> {
  const pool = getPool();
  if ((await cuantos()) > 0) {
    await ajustarSecuencia();
    return;
  }

  const lista = semilla as {
    id: number;
    slug: string;
    titulo: string;
    publicado: string | null;
    guid: string | null;
    ruta: string | null;
    duracion: string | null;
    descripcion: string;
  }[];

  /*
    UNA SOLA SENTENCIA para los 563, no 563 sentencias.

    Con una por episodio, cada una paga su viaje de ida y vuelta a la base: en
    pruebas contra la base de producción a través del túnel eso pasaba del minuto
    y medio, y esto corre dentro de la PRIMERA PETICIÓN que toque la tabla. Nadie
    debe esperar eso porque abrió el panel. Con una sentencia son 5.067
    parámetros, muy por debajo del límite de Postgres, y se resuelve de una vez.
  */
  const valores: unknown[] = [];
  const filas = lista.map((e, i) => {
    valores.push(
      e.id,
      e.titulo,
      e.slug,
      tipoDelTitulo(e.titulo),
      e.descripcion || null,
      e.ruta,
      segundosDe(e.duracion),
      e.publicado,
      e.guid
    );
    const b = i * 9;
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},'publicado',$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9})`;
  });

  if (filas.length > 0) {
    await pool.query(
      `insert into episodios (id, titulo, slug, tipo, estado, descripcion, ruta,
                              duracion_s, publicado_en, guid)
       values ${filas.join(',')}
       on conflict (id) do nothing`,
      valores
    );
  }

  await ajustarSecuencia();
  console.log(`[episodios] Importados ${lista.length} episodios del archivo de WordPress.`);
}

/** «1:54:14» o «14:02» a segundos. `null` si no viene, que es lo normal. */
export function segundosDe(texto: string | null | undefined): number | null {
  if (!texto) return null;
  const partes = texto.split(':').map((p) => Number(p));
  if (partes.some((n) => !Number.isFinite(n))) return null;
  return partes.reduce((total, n) => total * 60 + n, 0);
}

async function ajustarSecuencia(): Promise<void> {
  await getPool().query(
    `select setval('episodios_id_seq', greatest((select coalesce(max(id), 0) from episodios), 1))`
  );
}

/** El siguiente identificador libre, por encima de todos los de WordPress. */
async function siguienteId(): Promise<number> {
  const { rows } = await getPool().query<{ id: string }>(
    `select nextval('episodios_id_seq') id`
  );
  return Number(rows[0].id);
}

const COLUMNAS =
  'id, titulo, slug, tipo, estado, ruta, bytes, duracion_s, publicado_en, guid, creado_en, editado_en';

/**
 * El listado del panel: todo menos la descripción.
 *
 * Son 563 filas y sus descripciones ocupan 147 KB; mandarlas en cada apertura
 * del panel sería pagar eso para pintar una lista de títulos y fechas. La
 * descripción se pide al abrir un episodio.
 */
export async function listarEpisodios(): Promise<Episodio[]> {
  await ensureEpisodiosSchema();
  const { rows } = await getPool().query<Fila>(
    `select ${COLUMNAS}, null::text descripcion from episodios
      order by publicado_en desc nulls first, id desc`
  );
  return rows.map(aEpisodio);
}

export async function obtenerEpisodio(id: number): Promise<EpisodioCompleto | null> {
  if (wordpress) return (await episodiosWP()).find(e => e.id === id) ?? null;
  await ensureEpisodiosSchema();
  const { rows } = await getPool().query<Fila>('select * from episodios where id = $1', [id]);
  return rows[0] ? aEpisodio(rows[0]) : null;
}

export async function episodioPorSlug(slug: string): Promise<EpisodioCompleto | null> {
  if (wordpress) return (await episodiosWP()).find(e => e.slug === slug) ?? null;
  await ensureEpisodiosSchema();
  const { rows } = await getPool().query<Fila>('select * from episodios where slug = $1', [slug]);
  return rows[0] ? aEpisodio(rows[0]) : null;
}

/** Para el feed y el archivo público: sólo lo publicado y con audio. */
export async function episodiosPublicos(): Promise<EpisodioCompleto[]> {
  if (wordpress) return episodiosWP();
  await ensureEpisodiosSchema();
  const { rows } = await getPool().query<Fila>(
    `select * from episodios
      where estado = 'publicado' and ruta is not null
        and (publicado_en is null or publicado_en <= now())
      order by publicado_en desc nulls last`
  );
  return rows.map(aEpisodio);
}

interface EmisionWP {
  id: number;
  slug: string;
  title: { rendered: string };
  excerpt: { rendered: string; protected?: boolean };
  status: string;
  date_gmt: string;
  modified_gmt: string;
  ssp_episode_guid?: string;
  meta?: { audio_file?: string; duration?: string; filesize_raw?: string };
  /** Seriously Simple Podcasting lo deja vacío si `_fields` no incluye `meta`. */
  download_link?: string;
}

/*
  Toda la web (archivo, ficha, descarga del audio, portada, feed) pregunta por la
  misma lista. Se relee solo cuando cambia: ver conSello.ts. Antes se guardaba
  5 minutos y un título corregido o un episodio recién subido tardaban en salir.
*/
const episodiosWP = conSello(selloEpisodiosWP, () =>
  leerColeccion<EmisionWP, EpisodioCompleto>('podcast', {
    status: 'publish',
    _fields: 'id,slug,title,excerpt,status,date_gmt,modified_gmt,meta,ssp_episode_guid,download_link',
  }, Infinity, (ep) => {
    const ruta = urlHttp(ep.meta?.audio_file);
    if (!esPublico(ep) || !ruta) return null;
    const titulo = textoWP(ep.title.rendered);
    const fecha = fechaUTC(ep.date_gmt)!;
    return {
      id: ep.id, titulo, slug: ep.slug, tipo: tipoDelTitulo(titulo), estado: 'publicado',
      descripcion: textoWP(ep.excerpt?.rendered) || null, ruta,
      bytes: Number(ep.meta?.filesize_raw) || null, duracionS: segundosDe(ep.meta?.duration),
      publicadoEn: fecha, creadoEn: fecha, editadoEn: fechaUTC(ep.modified_gmt) ?? fecha,
      guid: textoWP(ep.ssp_episode_guid) || null,
      descarga: urlHttp(ep.download_link) ?? null,
    };
  }));

/**
 * El sello del archivo: cuántos hay publicados y cuál se tocó el último.
 * Con una página de uno, el total de páginas es el total de episodios.
 */
async function selloEpisodiosWP(): Promise<string> {
  const { datos, paginas } = await leerWP<Array<{ id: number; modified_gmt: string }>>('wp/v2/podcast', {
    status: 'publish', per_page: 1, orderby: 'modified', order: 'desc', _fields: 'id,modified_gmt',
  });
  const ultimo = Array.isArray(datos) ? datos[0] : undefined;
  return `${paginas}|${ultimo?.id ?? ''}|${ultimo?.modified_gmt ?? ''}`;
}

/** Un hueco por si el slug ya existe: nunca dos episodios con la misma URL. */
async function slugLibre(base: string, exceptoId?: number): Promise<string> {
  const limpio =
    base
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 90) || 'episodio';

  let intento = limpio;
  for (let n = 2; ; n++) {
    const { rows } = await getPool().query<{ id: number }>(
      'select id from episodios where slug = $1',
      [intento]
    );
    if (!rows[0] || rows[0].id === exceptoId) return intento;
    intento = `${limpio}-${n}`;
  }
}

export interface DatosEpisodio {
  titulo: string;
  tipo?: TipoEpisodio;
  estado?: EstadoEpisodio;
  descripcion?: string | null;
  ruta?: string | null;
  bytes?: number | null;
  duracionS?: number | null;
  publicadoEn?: string | null;
  slug?: string;
}

export async function crearEpisodio(datos: DatosEpisodio): Promise<EpisodioCompleto> {
  await ensureEpisodiosSchema();
  const titulo = datos.titulo.trim();
  if (titulo.length < 2) throw new Error('Falta el título del episodio.');

  const id = await siguienteId();
  const slug = await slugLibre(datos.slug || titulo);

  /*
    El `guid` de los nuevos NO imita al de WordPress.

    Los importados llevan el suyo porque ya está publicado en las plataformas y
    cambiarlo sería reenviar avisos. Los que nacen aquí estrenan uno propio y
    estable, atado a este sitio y a su identificador.
  */
  const guid = `https://almerianoticias24h.es/podcast/${id}`;

  const { rows } = await getPool().query<Fila>(
    `insert into episodios (id, titulo, slug, tipo, estado, descripcion, ruta, bytes,
                            duracion_s, publicado_en, guid)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
    [
      id,
      titulo,
      slug,
      datos.tipo ?? tipoDelTitulo(titulo),
      datos.estado ?? 'borrador',
      datos.descripcion ?? null,
      datos.ruta ?? null,
      datos.bytes ?? null,
      datos.duracionS ?? null,
      datos.publicadoEn ?? new Date().toISOString(),
      guid,
    ]
  );
  return aEpisodio(rows[0]);
}

export async function actualizarEpisodio(
  id: number,
  datos: Partial<DatosEpisodio>
): Promise<EpisodioCompleto> {
  await ensureEpisodiosSchema();
  const campos: string[] = [];
  const valores: unknown[] = [];

  const poner = (columna: string, valor: unknown) => {
    valores.push(valor);
    campos.push(`${columna} = $${valores.length}`);
  };

  if (datos.titulo !== undefined) {
    const t = datos.titulo.trim();
    if (t.length < 2) throw new Error('Falta el título del episodio.');
    poner('titulo', t);
  }
  if (datos.slug !== undefined) poner('slug', await slugLibre(datos.slug, id));
  if (datos.tipo !== undefined) poner('tipo', datos.tipo);
  if (datos.estado !== undefined) poner('estado', datos.estado);
  if (datos.descripcion !== undefined) poner('descripcion', datos.descripcion);
  if (datos.ruta !== undefined) poner('ruta', datos.ruta);
  if (datos.bytes !== undefined) poner('bytes', datos.bytes);
  if (datos.duracionS !== undefined) poner('duracion_s', datos.duracionS);
  if (datos.publicadoEn !== undefined) poner('publicado_en', datos.publicadoEn);

  if (campos.length === 0) throw new Error('No hay nada que cambiar.');
  campos.push('editado_en = now()');

  valores.push(id);
  const { rows } = await getPool().query<Fila>(
    `update episodios set ${campos.join(', ')} where id = $${valores.length} returning *`,
    valores
  );
  if (!rows[0]) throw new Error('El episodio no existe.');
  return aEpisodio(rows[0]);
}

/**
 * Borra la ficha, NO el audio.
 *
 * El fichero se queda en la biblioteca de medios. Un episodio dado de alta en
 * las plataformas se sigue pidiendo por su URL durante años, y borrar el mp3
 * desde una pantalla de gestión dejaría a los suscriptores con un hueco sin que
 * nadie se enterara. Si de verdad hay que quitarlo, se quita desde Medios, que
 * es donde se ve lo que se está borrando.
 */
export async function borrarEpisodio(id: number): Promise<void> {
  await ensureEpisodiosSchema();
  await getPool().query('delete from episodios where id = $1', [id]);
}

/** Recuento por año y mes, para la cabecera del panel. */
export interface ResumenMes {
  anio: number;
  mes: number;
  total: number;
  informativos: number;
  agendas: number;
  sinAudio: number;
}

export async function resumenPorMes(): Promise<ResumenMes[]> {
  await ensureEpisodiosSchema();
  const { rows } = await getPool().query<{
    anio: string;
    mes: string;
    total: string;
    informativos: string;
    agendas: string;
    sin_audio: string;
  }>(
    `select extract(year from publicado_en)::int anio,
            extract(month from publicado_en)::int mes,
            count(*) total,
            count(*) filter (where tipo = 'informativo') informativos,
            count(*) filter (where tipo = 'agenda') agendas,
            count(*) filter (where ruta is null) sin_audio
       from episodios
      where publicado_en is not null
      group by 1, 2
      order by 1 desc, 2 desc`
  );
  return rows.map((r) => ({
    anio: Number(r.anio),
    mes: Number(r.mes),
    total: Number(r.total),
    informativos: Number(r.informativos),
    agendas: Number(r.agendas),
    sinAudio: Number(r.sin_audio),
  }));
}
