import { wordpress } from '../wordpress/cliente';
import { getPool } from '../db';
import { CATEGORIAS } from '../../data/categorias';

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
 * Crea las tablas y siembra el árbol de categorías.
 *
 * Sembrarlas importa: la ingesta clasifica por estos mismos slugs, así que si
 * faltaran, las noticias de Almanzora y Almería Hoy quedarían sin sección. A
 * partir de aquí se pueden añadir, renombrar o esconder desde el panel.
 *
 * La siembra es idempotente y NO pisa lo editado a mano: sólo inserta lo que
 * no existe y coloca los padres. Si la redacción renombra «Sucesos» o le
 * escribe una descripción, un despliegue posterior no se lo lleva por delante.
 */
/*
  Una vez por proceso, y sin tumbar la página si falla.

  Antes se ejecutaba entero en CADA visita a una sección o una entrada: crear
  tablas, añadir columnas, sembrar categorías y recolocar padres. Con varias
  instancias sin servidor atendiendo a la vez, eso son varias tandas de DDL
  simultáneas sobre las mismas tablas, y basta con que una choque para que la
  petición devuelva un 500 en vez de la página.

  Las tablas ya existen desde el primer arranque, así que si la comprobación
  falla lo sensato es seguir: quien lee una noticia no tiene por qué pagar un
  error de mantenimiento del esquema.
*/
let listo: Promise<void> | null = null;

export function ensureCmsSchema(): Promise<void> {
  if (wordpress) return Promise.resolve();
  listo ??= construirEsquema().catch((error) => {
    console.error('[cms/schema] No se pudo asegurar el esquema:', (error as Error).message);
    // Se olvida el intento fallido para que el siguiente arranque reintente.
    listo = null;
  });
  return listo;
}

async function construirEsquema(): Promise<void> {
  const pool = getPool();
  await pool.query(SCHEMA_SQL);

  /*
    Columnas añadidas después de que las tablas existieran, de ahí los `alter`
    en vez de meterlas en el `create`: las bases ya creadas no vuelven a
    ejecutarlo.
  */
  await pool.query(
    `alter table entradas add column if not exists relacionadas jsonb not null default '[]'::jsonb`
  );

  /*
    Descripción de la imagen principal, para quien no la ve.

    El `alt` de la foto de apertura salía del pie de foto y, si no había —y sólo
    34 de 1.507 entradas lo tienen—, del propio titular. No es que faltara el
    atributo: es que a un lector de pantalla se le leía dos veces el mismo
    titular, el de la página y el de la foto, en vez de que le contaran qué se
    ve en la fotografía.
  */
  await pool.query(`alter table entradas add column if not exists imagen_alt text`);

  /*
    Papelera. Borrar era definitivo y además se llevaba por delante el
    historial de la entrada, así que un clic de más no tenía arreglo ninguno.
    Con esta columna, borrar sólo aparta: la entrada deja de verse en la web y
    en los listados, y se puede devolver.
  */
  await pool.query(`alter table entradas add column if not exists borrada_en timestamptz`);

  /*
    Jerarquía de categorías. `on delete set null` y no `cascade`: borrar
    «Pueblos» no puede llevarse por delante los catorce municipios con todo lo
    que tengan dentro; se quedan sueltos y se recolocan a mano.
  */
  await pool.query(
    `alter table categorias add column if not exists padre_id integer
       references categorias(id) on delete set null`
  );
  await pool.query(
    'create index if not exists categorias_padre_idx on categorias (padre_id)'
  );

  /*
    Metadatos de los ficheros del archivo de medios.

    El disco manda sobre qué existe: los ficheros viven en el volumen y esta
    tabla sólo guarda lo que un fichero no sabe de sí mismo, que hoy es el texto
    alternativo. Al revés —la base como inventario— habría obligado a sembrar
    las 1775 imágenes ya subidas y a mantener las dos cosas de acuerdo cada vez
    que alguien tocara el volumen por su cuenta.

    `ruta` es la relativa dentro del volumen, sin la barra inicial:
    `2026/07/foto.jpg` para lo que se sirve en /medios/2026/07/foto.jpg.
  */
  await pool.query(`
    create table if not exists medios (
      ruta       text primary key,
      alt        text,
      subido_en  timestamptz not null default now()
    )
  `);

  /*
    Lo que el navegador del periodista mide al subir una foto.

    Va en columnas añadidas aparte, como el resto de este esquema, porque la
    tabla ya estaba en uso con las 1.775 del archivo. Las que ya están se quedan
    con estos campos a nulo y siguen funcionando igual: el panel las trata como
    «sin medir», y sólo se rellenan si alguien las vuelve a procesar.

    Ninguno de estos datos se puede sacar del fichero desde el servidor sin
    volver a decodificar la imagen, que es justo el trabajo que se hace en el
    cliente para no hacerlo aquí.
  */
  for (const columna of [
    // Huella perceptual (dHash de 64 bits en hexadecimal), para los duplicados.
    'huella text',
    // Color dominante: el hexadecimal para pintar la muestra, la familia para buscar.
    'color_hex text',
    'color_familia text',
    /*
      Punto de interés, en proporción de 0 a 1 desde la esquina superior
      izquierda. Es lo que permite que un recorte cuadrado para una red social y
      uno apaisado para la portada conserven los dos la cara de quien habla.
      Sin valor, se recorta desde el centro, que es lo de siempre.
    */
    'foco_x real',
    'foco_y real',
    // Dimensiones ya procesadas, para poder maquetar sin abrir el fichero.
    'ancho integer',
    'alto integer',
    /*
      Qué traía dentro el original. NO se guarda el dato sensible —eso es lo que
      se está quitando—, sólo la constancia de que lo había: sirve para saber
      que la limpieza actuó y para poder auditar el archivo después.
    */
    'tenia_exif boolean',
    'tenia_gps boolean',
    /*
      Autoría y condiciones de uso.

      `credito` es lo que se publica al pie: el nombre del fotógrafo o de la
      agencia. Publicar una foto de agencia sin crédito no es un descuido de
      estilo, es incumplir el contrato que la trajo.

      `licencia` distingue lo propio de lo prestado, que es lo que decide si hay
      fecha que vigilar. Y `licencia_caduca` es esa fecha: pasada, la foto no se
      puede seguir publicando aunque siga en el archivo, y hasta ahora no había
      dónde anotarlo ni quién avisara.
    */
    'credito text',
    'licencia text',
    'licencia_caduca date',
    /*
      Lo que se dice en un audio.

      Más de cien declaraciones y entrevistas del archivo eran inbuscables: para
      saber si alguien dijo algo había que acordarse del fichero y escucharlo.
      Con el texto aquí, la lupa del panel encuentra también lo que se dijo.
    */
    'transcripcion text',
    'transcrita_en timestamptz',
  ]) {
    await pool.query(`alter table medios add column if not exists ${columna}`);
  }

  /* La búsqueda por color la usa maquetación para encajar una foto con el
     diseño de portada, y recorre la tabla entera. */
  await pool.query(
    'create index if not exists medios_color_idx on medios (color_familia)'
  );

  /* Las que caducan se consultan por fecha, y son pocas: el índice es parcial
     para no cargar con una entrada por cada foto del archivo. */
  await pool.query(
    `create index if not exists medios_caducidad_idx
       on medios (licencia_caduca) where licencia_caduca is not null`
  );

  /*
    Buscar en qué entradas se usa una foto.

    Son dos condiciones. La de la imagen de apertura es una igualdad, y ésta sí
    se indexa: cuesta 40 kB y no se nota al escribir.

    La del cuerpo es un `like '%…%'`, que ningún índice normal aprovecha. Se
    probó con `pg_trgm`, que sí sabe resolverlo, y SE DESCARTÓ CON LOS NÚMEROS
    DELANTE. Medido sobre 1.504 entradas con cuerpos de 6,7 KB, que es el
    tamaño real de este archivo:

      · el índice ocupaba 3.096 kB para una tabla de datos de 528 kB, seis
        veces lo que indexa;
      · guardar una entrada pasaba de 0,23 ms a 0,80 ms, tres veces y media más
        en CADA edición de un artículo;
      · y a cambio la consulta bajaba de 9,5 ms a 4,5 ms… pero sólo forzándolo,
        porque el planificador prefería recorrer la tabla y acertaba.

    O sea: pagar en cada guardado para ahorrar cinco milisegundos al abrir la
    ficha de un fichero. Nueve milisegundos y medio no es lento. Si algún día lo
    fuera —al doblar el archivo, o al empezar a buscar texto libre— la respuesta
    tampoco sería este índice, sino una tabla de relación entrada-medio que se
    escribe al guardar y se lee por clave.
  */
  await pool.query(
    'create index if not exists entradas_imagen_url_idx on entradas (imagen_url)'
  );

  /*
    Papelera del archivo de medios.

    Borrar era definitivo: `unlink` y se acabó. En un archivo con diecisiete años
    de fotografías, un clic de más no tenía arreglo ninguno.

    El fichero NO se borra: se mueve a `.papelera/` dentro del propio volumen.
    Tiene que quedarse ahí porque el volumen es lo único que sobrevive a un
    despliegue, y `servidor.mjs` se niega a servir cualquier ruta con un tramo
    que empiece por punto, así que dentro de la papelera no está publicado.

    `ruta_original` es a dónde vuelve al restaurar; `archivo`, dónde está
    mientras tanto.
  */
  await pool.query(`
    create table if not exists medios_papelera (
      archivo       text primary key,
      ruta_original text not null,
      borrado_en    timestamptz not null default now(),
      borrado_por   text
    )
  `);
  await pool.query(
    'create index if not exists medios_papelera_fecha_idx on medios_papelera (borrado_en)'
  );

  await pool.query(
    `insert into categorias (slug, nombre, orden)
     select * from unnest($1::text[], $2::text[], $3::int[])
     on conflict (slug) do nothing`,
    [
      CATEGORIAS.map((c) => c.slug),
      CATEGORIAS.map((c) => c.nombre),
      CATEGORIAS.map((_, indice) => (indice + 1) * 10),
    ]
  );

  /*
    Los municipios cuelgan de Pueblos. Se hace en una sola sentencia por padre
    en vez de una por hijo, y sólo sobre las que aún no tienen padre, para no
    deshacer una recolocación hecha desde el panel.
  */
  const conPadre = CATEGORIAS.filter((c) => c.padre);
  const padres = [...new Set(conPadre.map((c) => c.padre!))];

  for (const padre of padres) {
    await pool.query(
      `update categorias
          set padre_id = (select id from categorias where slug = $1)
        where slug = any($2::text[]) and padre_id is null`,
      [padre, conPadre.filter((c) => c.padre === padre).map((c) => c.slug)]
    );
  }
}
