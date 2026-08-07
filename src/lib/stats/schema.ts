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

create index if not exists estadisticas_visitas_fecha_idx  on estadisticas_visitas (creada_en desc);
create index if not exists estadisticas_visitas_ruta_idx   on estadisticas_visitas (ruta);
create index if not exists estadisticas_visitas_sesion_idx on estadisticas_visitas (sesion_id);
create index if not exists estadisticas_sesiones_inicio_idx on estadisticas_sesiones (inicio desc);
`;

let creado = false;

/** Crea las tablas una vez por proceso. */
export async function ensureStatsSchema(): Promise<void> {
  if (creado) return;
  await getPool().query(STATS_SCHEMA_SQL);
  creado = true;
}

/**
 * Días que se conservan los datos en crudo.
 *
 * La capa gratuita de Aiven tiene el disco contado, y una fila por página
 * vista crece deprisa. Un año es de sobra para comparar temporadas.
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
}
