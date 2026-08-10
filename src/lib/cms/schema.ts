import { getPool } from '../db';
import { CATEGORIES } from '../../data/newsData';
import { BLOQUES_DESTACADOS } from '../destacados';

/**
 * Esquema del gestor de contenidos.
 *
 * Tres tablas, al estilo de WordPress:
 *   categorias        secciones del diario, con sus metas de SEO
 *   entradas          artículos propios, con slug y metas editables
 *   entrada_categoria relación muchos-a-muchos entre ambas
 *
 * Los campos de SEO están en las dos tablas porque tanto la ficha de una
 * entrada como el archivo de una categoría son páginas indexables por
 * derecho propio y cada una necesita su título y su descripción.
 */

export const SCHEMA_SQL = `
create table if not exists categorias (
  id           serial primary key,
  slug         text        not null unique,
  nombre       text        not null,
  descripcion  text,
  orden        integer     not null default 100,
  visible      boolean     not null default true,
  -- SEO
  meta_titulo      text,
  meta_descripcion text,
  meta_imagen      text,
  noindex          boolean not null default false,
  creada_en    timestamptz not null default now(),
  editada_en   timestamptz not null default now()
);

create table if not exists entradas (
  id           serial primary key,
  slug         text        not null unique,
  titulo       text        not null,
  entradilla   text,
  cuerpo_html  text        not null default '',
  imagen_url   text,
  imagen_pie   text,
  autor        text,
  estado       text        not null default 'borrador',
  publicada_en timestamptz,
  -- SEO
  meta_titulo      text,
  meta_descripcion text,
  meta_imagen      text,
  canonical        text,
  noindex          boolean not null default false,
  creada_en    timestamptz not null default now(),
  editada_en   timestamptz not null default now(),
  constraint estado_valido check (estado in ('borrador', 'publicada'))
);

create table if not exists entrada_categoria (
  entrada_id   integer not null references entradas(id)   on delete cascade,
  categoria_id integer not null references categorias(id) on delete cascade,
  primary key (entrada_id, categoria_id)
);

-- La portada pide las publicadas ordenadas por fecha: se indexa por ahí.
create index if not exists entradas_publicadas_idx
  on entradas (estado, publicada_en desc);

create index if not exists entrada_categoria_categoria_idx
  on entrada_categoria (categoria_id);
`;

/**
 * Crea las tablas y siembra las secciones que ya usaba la web.
 *
 * Sembrarlas importa: la ingesta de noticias clasifica por esos mismos slugs,
 * así que si faltaran, las noticias de Almanzora y Almería Hoy quedarían sin
 * sección. A partir de aquí se pueden añadir, renombrar o esconder desde el
 * panel sin tocar código.
 */
export async function ensureCmsSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(SCHEMA_SQL);

  /*
    Columna añadida después de que la tabla existiera, de ahí el `alter` en vez
    de meterla en el `create`: las bases ya creadas no vuelven a ejecutarlo.
  */
  await pool.query(
    `alter table entradas add column if not exists relacionadas jsonb not null default '[]'::jsonb`
  );

  const semillas = CATEGORIES.filter((c) => c.id !== 'todas');

  await pool.query(
    `insert into categorias (slug, nombre, orden)
     select * from unnest($1::text[], $2::text[], $3::int[])
     on conflict (slug) do nothing`,
    [
      semillas.map((c) => c.id),
      // El label viene en mayúsculas para el menú; aquí se guarda legible.
      semillas.map((c) => capitalizar(c.label)),
      semillas.map((_, index) => (index + 1) * 10),
    ]
  );

  /*
    Las categorías de los bloques destacados de portada. Se siembran igual que
    las demás para que existan en el panel, tengan su SEO y su archivo en
    /seccion; lo único distinto es cómo se pintan en la portada, y de eso se
    encarga la configuración de destacados, no la base.

    `opinion` ya viene en las semillas de arriba, y el `do nothing` la respeta.
  */
  await pool.query(
    `insert into categorias (slug, nombre, orden)
     select * from unnest($1::text[], $2::text[], $3::int[])
     on conflict (slug) do nothing`,
    [
      BLOQUES_DESTACADOS.map((b) => b.slug),
      BLOQUES_DESTACADOS.map((b) => b.nombreCategoria),
      BLOQUES_DESTACADOS.map((_, index) => 100 + index * 10),
    ]
  );
}

function capitalizar(texto: string): string {
  return texto
    .toLocaleLowerCase('es')
    .replace(/(^|\s|&\s)([a-zà-ÿ])/g, (m) => m.toLocaleUpperCase('es'));
}
