import { getPool } from '../db';

/**
 * Almacén de estadísticas de visita.
 *
 * Diseñado sin cookies y sin guardar direcciones IP, a propósito: con
 * cualquiera de las dos cosas el sitio necesitaría banner de consentimiento y
 * registro de tratamiento. Aquí la IP se usa un instante para deducir el país y
 * para calcular un hash, y no se escribe en ninguna parte.
 *
 * El hash de visitante lleva una sal que cambia cada día, así que el mismo
 * navegador produce un identificador distinto mañana. Eso permite contar
 * visitantes únicos por día sin poder seguir a nadie a lo largo del tiempo,
 * que es justo el equilibrio que busca la normativa.
 *
 * Dos tablas:
 *   visitas   una fila por página vista
 *   sesiones  una fila por sesión, con su duración y de dónde vino
 *
 * Las sesiones van aparte porque casi todo lo interesante —duración media,
 * porcentaje de rebote, páginas por visita, procedencia— se responde sobre
 * ellas, y calcularlo agrupando las visitas en cada consulta sería mucho más
 * caro para el mismo resultado.
 */

export const STATS_SCHEMA_SQL = `
create table if not exists estadisticas_sal (
  fecha date primary key,
  sal   text not null
);

create table if not exists estadisticas_sesiones (
  id                text primary key,
  visitante         text        not null,
  inicio            timestamptz not null default now(),
  ultima_actividad  timestamptz not null default now(),
  paginas           integer     not null default 0,
  segundos          integer     not null default 0,
  -- Procedencia, congelada en la primera página de la sesión
  referente         text,
  referente_tipo    text,
  utm_source        text,
  utm_medium        text,
  utm_campaign      text,
  -- Contexto
  pais              text,
  region            text,
  ciudad            text,
  navegador         text,
  sistema           text,
  dispositivo       text,
  idioma            text,
  ancho             integer
);

create table if not exists estadisticas_visitas (
  id         bigserial primary key,
  sesion_id  text        not null,
  visitante  text        not null,
  ruta       text        not null,
  titulo     text,
  segundos   integer     not null default 0,
  creada_en  timestamptz not null default now()
);

/*
  Publicidad, agregada por día y hueco en lugar de una fila por suceso.

  Con catorce huecos y varios visibles en cada página, guardar cada impresión
  suelta multiplicaría por diez las filas de audiencia para responder siempre
  la misma pregunta: cuántas veces se vio y cuántas se pulsó. Agregado ocupa
  nada y el informe al anunciante sale igual de exacto.
*/
create table if not exists estadisticas_anuncios (
  fecha       date    not null,
  slot_id     text    not null,
  anunciante  text,
  impresiones integer not null default 0,
  clics       integer not null default 0,
  primary key (fecha, slot_id)
);

create index if not exists estadisticas_visitas_fecha_idx  on estadisticas_visitas (creada_en desc);
create index if not exists estadisticas_visitas_ruta_idx   on estadisticas_visitas (ruta);
create index if not exists estadisticas_visitas_sesion_idx on estadisticas_visitas (sesion_id);
create index if not exists estadisticas_sesiones_inicio_idx on estadisticas_sesiones (inicio desc);
`;

let creado = false;

/** Crea las tablas una vez por proceso. */
export async function ensureStatsSchema(): Promise<void> {
  if (creado) return;
  const pool = getPool();
  await pool.query(STATS_SCHEMA_SQL);

  /*
    Columnas añadidas después de que la tabla existiera. `profundidad` es hasta
    dónde bajó el lector, en porcentaje: distingue leer de abrir y cerrar, que
    para un director es la diferencia entre un titular que funciona y uno que
    engaña. `seccion` evita tener que deducirla de la ruta al consultar.
  */
  await pool.query(
    'alter table estadisticas_visitas add column if not exists profundidad smallint not null default 0'
  );
  await pool.query('alter table estadisticas_visitas add column if not exists seccion text');
  await pool.query(
    'create index if not exists estadisticas_visitas_seccion_idx on estadisticas_visitas (seccion)'
  );

  creado = true;
}

/**
 * Días que se conservan los datos en crudo.
 *
 * Una fila por página vista crece deprisa, y el disco del servidor no es
 * infinito por mucho que la base sea propia. Un año y pico es de sobra para
 * comparar temporadas, que es para lo que se miran estos datos.
 */
export const DIAS_RETENCION = 400;

/**
 * Borra lo que pasa de la retención.
 *
 * Se llama de vez en cuando desde el registro de visitas —no en cada una— para
 * no pagar un borrado en cada petición.
 */
export async function limpiarAntiguas(): Promise<void> {
  const pool = getPool();
  await pool.query(
    `delete from estadisticas_visitas where creada_en < now() - interval '${DIAS_RETENCION} days'`
  );
  await pool.query(
    `delete from estadisticas_sesiones where inicio < now() - interval '${DIAS_RETENCION} days'`
  );
  await pool.query(`delete from estadisticas_sal where fecha < current_date - 7`);
  /*
    La publicidad se conserva el doble: un anunciante puede pedir el histórico
    de una campaña de hace dos años al renovar, y son cuatro filas por día.
  */
  await pool.query(
    `delete from estadisticas_anuncios where fecha < current_date - ${DIAS_RETENCION * 2}`
  );
}
