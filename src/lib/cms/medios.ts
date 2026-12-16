import { readdir, stat, mkdir, writeFile, unlink, rename } from 'node:fs/promises';
import { join, extname, resolve, sep, normalize } from 'node:path';
import { getPool } from '../db';
import { env } from '../env';
import { LICENCIAS } from './mediosTipos';

/**
 * Archivo de medios del diario.
 *
 * Los ficheros viven en un volumen persistente —el mismo del que salen las
 * 1775 imágenes y audios que se trajeron de WordPress— y se sirven en /medios/.
 * El disco es quien manda sobre qué existe; la tabla `medios` sólo guarda lo
 * que un fichero no sabe de sí mismo, que hoy es el texto alternativo.
 *
 * Al revés —la base como inventario— habría que sembrarla con lo ya subido y
 * mantener las dos cosas de acuerdo cada vez que alguien tocara el volumen por
 * su cuenta. Así, quien copie un fichero al volumen lo ve aparecer y punto.
 */

/** Carpeta del volumen. Coincide con la de servidor.mjs, que es quien sirve. */
export { LICENCIAS };

export const CARPETA = resolve(env('MEDIOS_DIR') ?? '/img');

/** Prefijo público. Ver el comentario de servidor.mjs sobre por qué no es /img/. */
export const PREFIJO_URL = '/medios/';

/*
  Lista blanca, la misma que sirve servidor.mjs. Si aquí entrara algo que allí
  no se sirve, el panel dejaría subir ficheros que después dan 404, que es la
  clase de incoherencia que nadie descubre hasta que molesta.

  Sin SVG a propósito: puede llevar scripts dentro y se ejecutarían en nuestro
  propio dominio.
*/
export const TIPOS: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
};

/**
 * El tope depende de lo que se suba.
 *
 * 40 MB sobran para una fotografía de prensa y son el freno correcto: una foto
 * más pesada que eso es una foto sin optimizar, y conviene que salte.
 *
 * Los audios necesitan mucho más. Un informativo de hora y media, ya
 * recomprimido a 96 kbps, ronda los 50 MB, y los hay de más: con el tope de las
 * fotos la redacción no podría subir el informativo del día, que es justo para
 * lo que se hace esto.
 */
export const MAXIMO_BYTES = 40 * 1024 * 1024;
export const MAXIMO_BYTES_AUDIO = 200 * 1024 * 1024;

const AUDIOS = new Set(['.mp3', '.ogg', '.m4a', '.wav']);

/** El tope que le toca a un fichero por su extensión. */
export const topeDe = (nombre: string): number =>
  AUDIOS.has(extname(nombre).toLowerCase()) ? MAXIMO_BYTES_AUDIO : MAXIMO_BYTES;

export interface Medio {
  /** Relativa al volumen: `2026/07/foto.jpg`. */
  ruta: string;
  /** Lo que se pone en un `src`: `/medios/2026/07/foto.jpg`. */
  url: string;
  nombre: string;
  bytes: number;
  modificado: string;
  tipo: string;
  esImagen: boolean;
  alt: string | null;
  /** Cuántas entradas lo usan. Sólo se calcula cuando se pide. */
  usos?: number;

  /* Lo que midió el navegador al subirlo. Nulo en las 1.775 del archivo, que
     entraron antes de que esto existiera: el panel las trata como «sin medir». */
  huella: string | null;
  colorHex: string | null;
  colorFamilia: string | null;
  /** Punto de interés, de 0 a 1. Ver `recortes.ts`. */
  foco: { x: number; y: number } | null;
  ancho: number | null;
  alto: number | null;
  /** Si el original traía metadatos, y si traía coordenadas. */
  teniaExif: boolean | null;
  teniaGps: boolean | null;

  /** Quién firma la foto: fotógrafo o agencia. Se publica al pie. */
  credito: string | null;
  /** `propia`, `agencia`, `cedida` o `libre`. Ver `LICENCIAS`. */
  licencia: string | null;
  /** Hasta cuándo se puede publicar, en AAAA-MM-DD. Sólo lo prestado la lleva. */
  licenciaCaduca: string | null;
  /** Lo que se dice en el audio. Sólo la tienen los que se han transcrito. */
  transcripcion: string | null;
}


/** Lo que el cliente manda tras procesar una foto. */
export interface Metadatos {
  huella?: string | null;
  colorHex?: string | null;
  colorFamilia?: string | null;
  ancho?: number | null;
  alto?: number | null;
  teniaExif?: boolean | null;
  teniaGps?: boolean | null;
}

/**
 * Ruta absoluta de un medio, o null si la pedida no es admisible.
 *
 * RECHAZA en vez de sanear. La primera versión normalizaba, así que
 * `../../etc/passwd` se convertía en `etc/passwd` y acababa dentro del volumen:
 * no se salía de la carpeta, pero aceptaba como buena una ruta que nadie
 * escribe por accidente y guardaba en la base filas que no corresponden a
 * ningún fichero. Reescribir en silencio lo que llega con mala intención
 * esconde el intento; negarlo lo deja a la vista.
 */
function dentro(relativa: string): string | null {
  if (!relativa || relativa.includes('\0')) return null;
  // Ni absolutas, ni con `..` en ningún tramo, ni con barras invertidas.
  if (relativa.startsWith('/') || relativa.includes('\\')) return null;
  if (relativa.split('/').some((t) => t === '..' || t === '.')) return null;

  const absoluta = resolve(CARPETA, normalize(relativa));
  if (absoluta !== CARPETA && !absoluta.startsWith(CARPETA + sep)) return null;
  return absoluta;
}

async function recorrer(carpeta: string, base = ''): Promise<Medio[]> {
  let entradas;
  try {
    entradas = await readdir(carpeta, { withFileTypes: true });
  } catch {
    return []; // El volumen puede no estar montado en local.
  }

  const salida: Medio[] = [];
  for (const e of entradas) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const relativa = base ? `${base}/${e.name}` : e.name;

    if (e.isDirectory()) {
      salida.push(...(await recorrer(join(carpeta, e.name), relativa)));
      continue;
    }

    const tipo = TIPOS[extname(e.name).toLowerCase()];
    if (!tipo) continue;

    const info = await stat(join(carpeta, e.name)).catch(() => null);
    if (!info) continue;

    salida.push({
      ruta: relativa,
      url: PREFIJO_URL + relativa,
      nombre: e.name,
      bytes: info.size,
      modificado: info.mtime.toISOString(),
      tipo,
      esImagen: tipo.startsWith('image/'),
      alt: null,
      huella: null,
      colorHex: null,
      colorFamilia: null,
      foco: null,
      ancho: null,
      alto: null,
      teniaExif: null,
      teniaGps: null,
      credito: null,
      licencia: null,
      licenciaCaduca: null,
      transcripcion: null,
    });
  }
  return salida;
}

/*
  El recorrido del volumen se cachea unos segundos. Son 1775 ficheros y el panel
  pide la lista en cada búsqueda y en cada cambio de página; sin esto, cada
  pulsación recorre el árbol entero.
*/
let cache: { hasta: number; medios: Medio[] } | null = null;
const CACHE_MS = 10_000;

export function olvidarCache(): void {
  cache = null;
}

async function todos(): Promise<Medio[]> {
  if (cache && cache.hasta > Date.now()) return cache.medios;
  const medios = (await recorrer(CARPETA)).sort((a, b) =>
    b.modificado.localeCompare(a.modificado)
  );
  cache = { hasta: Date.now() + CACHE_MS, medios };
  return medios;
}

export interface Consulta {
  busqueda?: string;
  /** `imagen`, `audio`, `video` o `documento`. */
  clase?: string;
  /** Familia de color dominante: `azul`, `tierra`… Ver lib/medios/color.ts. */
  color?: string;
  pagina?: number;
  porPagina?: number;
}

/* ------------------------------------------------------------------------- *
   Metadatos: lo que mide el navegador y el disco no sabe.
 * ------------------------------------------------------------------------- */

interface FilaMetadatos {
  ruta: string;
  alt: string | null;
  huella: string | null;
  color_hex: string | null;
  color_familia: string | null;
  foco_x: number | null;
  foco_y: number | null;
  ancho: number | null;
  alto: number | null;
  tenia_exif: boolean | null;
  tenia_gps: boolean | null;
  credito: string | null;
  licencia: string | null;
  licencia_caduca: string | null;
  transcripcion: string | null;
}

/*
  La tabla entera, cacheada como el recorrido del disco y por lo mismo.

  Antes bastaba con pedir el `alt` de las 48 miniaturas de la página. Ahora hay
  que filtrar POR estos datos —«fotos donde predomine el azul»— y eso obliga a
  tenerlos todos antes de paginar, no después. Son 1.775 filas de campos cortos:
  una consulta cada diez segundos en lugar de una por pulsación.
*/
let cacheMeta: { hasta: number; datos: Map<string, FilaMetadatos> } | null = null;

export function olvidarMetadatos(): void {
  cacheMeta = null;
}

async function metadatosDeTodos(): Promise<Map<string, FilaMetadatos>> {
  if (cacheMeta && cacheMeta.hasta > Date.now()) return cacheMeta.datos;

  const { rows } = await getPool().query<FilaMetadatos>(
    `select ruta, alt, huella, color_hex, color_familia, foco_x, foco_y,
            ancho, alto, tenia_exif, tenia_gps,
            credito, licencia,
            -- Como TEXTO, no como fecha. Una columna date llega a Node como un
            -- objeto Date, que lleva hora y zona pegadas; al volver a texto con
            -- toISOString() se pasa a UTC, y con Madrid en +2 la medianoche local
            -- cae en el día ANTERIOR. Se guardaba el 14 y se leía el 13, y en una
            -- caducidad de licencia un día de menos es decir que algo venció
            -- antes de tiempo.
            to_char(licencia_caduca, 'YYYY-MM-DD') as licencia_caduca,
            transcripcion
       from medios`
  );

  const datos = new Map(rows.map((r) => [r.ruta, r]));
  cacheMeta = { hasta: Date.now() + CACHE_MS, datos };
  return datos;
}

/** Vuelca sobre un medio del disco lo que la base sepa de él. */
function fundir(medio: Medio, fila: FilaMetadatos | undefined): Medio {
  if (!fila) return medio;
  medio.alt = fila.alt;
  medio.huella = fila.huella;
  medio.colorHex = fila.color_hex;
  medio.colorFamilia = fila.color_familia;
  medio.ancho = fila.ancho;
  medio.alto = fila.alto;
  medio.teniaExif = fila.tenia_exif;
  medio.teniaGps = fila.tenia_gps;
  medio.credito = fila.credito;
  medio.licencia = fila.licencia;
  medio.licenciaCaduca = fila.licencia_caduca;
  medio.transcripcion = fila.transcripcion;
  medio.foco =
    fila.foco_x !== null && fila.foco_y !== null ? { x: fila.foco_x, y: fila.foco_y } : null;
  return medio;
}

export async function listarMedios(consulta: Consulta = {}) {
  const { busqueda = '', clase = '', color = '', pagina = 1, porPagina = 48 } = consulta;

  const meta = await metadatosDeTodos();
  /* Copia superficial: `todos()` devuelve el array cacheado, y fundir escribe
     sobre los objetos. Sin copiar, la caché del disco acabaría contaminada con
     los metadatos de una petición anterior. */
  let medios = (await todos()).map((m) => fundir({ ...m }, meta.get(m.ruta)));

  if (busqueda.trim()) {
    const q = busqueda.trim().toLowerCase();
    /* Se busca también en el texto alternativo: quien escribió «alcalde de Vera
       en el pleno» va a buscar por ahí, no por el nombre del fichero, que suele
       ser el número que le puso el móvil. */
    /*
      Se busca en la ruta, en el texto alternativo y EN LO QUE SE DICE EN LOS
      AUDIOS. Lo último es el motivo de transcribirlos: buscar «depuradora»
      encuentra ahora también la rueda de prensa donde se habló de ella, que
      hasta ahora sólo se encontraba acordándose del nombre del fichero.
    */
    medios = medios.filter(
      (m) =>
        m.ruta.toLowerCase().includes(q) ||
        (m.alt ?? '').toLowerCase().includes(q) ||
        (m.transcripcion ?? '').toLowerCase().includes(q)
    );
  }

  if (clase) {
    const familia =
      clase === 'documento' ? 'application/' : clase === 'imagen' ? 'image/' : `${clase}/`;
    medios = medios.filter((m) => m.tipo.startsWith(familia));
  }

  if (color) medios = medios.filter((m) => m.colorFamilia === color);

  const total = medios.length;
  const desde = Math.max(0, (pagina - 1) * porPagina);

  return { medios: medios.slice(desde, desde + porPagina), total, pagina, porPagina };
}

/**
 * Todas las huellas conocidas, para buscar duplicados desde el navegador.
 *
 * Se manda la lista entera y la comparación se hace en el cliente. Parece al
 * revés, pero la distancia de Hamming no se puede indexar: buscar en el
 * servidor sería recorrer las 1.775 filas EN CADA fichero de una tanda de
 * veinte. Así se recorren una vez, en una lista de unos 70 KB, y el aviso sale
 * al instante mientras la foto todavía se está procesando.
 */
export async function huellasConocidas(): Promise<{ ruta: string; huella: string }[]> {
  const meta = await metadatosDeTodos();
  const salida: { ruta: string; huella: string }[] = [];
  for (const fila of meta.values()) {
    if (fila.huella) salida.push({ ruta: fila.ruta, huella: fila.huella });
  }
  return salida;
}

/**
 * Las imágenes del archivo que aún no tienen huella ni color.
 *
 * Son las 1.367 que se trajeron de WordPress y todo lo subido antes de que la
 * tubería existiera. Sin medirlas, dos funciones ya desplegadas están apagadas:
 * el aviso de duplicado no puede compararlas con nada, y la búsqueda por color
 * devuelve vacío para casi todo el archivo.
 *
 * Sólo imágenes: de un audio o un PDF no hay huella visual que sacar.
 */
export async function sinMedir(limite = 500): Promise<Medio[]> {
  const meta = await metadatosDeTodos();
  return (await todos())
    .filter((m) => m.esImagen && !meta.get(m.ruta)?.huella)
    .slice(0, limite)
    .map((m) => ({ ...m }));
}

/** Cuántas quedan, para poder enseñar el avance sin traerse la lista entera. */
export async function cuantasSinMedir(): Promise<{ pendientes: number; total: number }> {
  const meta = await metadatosDeTodos();
  const imagenes = (await todos()).filter((m) => m.esImagen);
  return {
    pendientes: imagenes.filter((m) => !meta.get(m.ruta)?.huella).length,
    total: imagenes.length,
  };
}

/**
 * Guarda las medidas de varias a la vez.
 *
 * En una sola sentencia y no en un bucle de mil trescientas: el pool tiene DOS
 * conexiones, y mil trescientas idas y venidas lo dejarían ocupado el rato que
 * dure el relleno, que es el mismo pool del que come cada página que pinta el
 * diario mientras tanto.
 */
export async function guardarMedidas(
  lote: { ruta: string; datos: Metadatos }[]
): Promise<number> {
  const validas = lote.filter((x) => dentro(x.ruta));
  if (validas.length === 0) return 0;

  await getPool().query(
    `insert into medios (ruta, huella, color_hex, color_familia, ancho, alto)
     select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[], $6::int[])
     on conflict (ruta) do update set
       huella        = excluded.huella,
       color_hex     = excluded.color_hex,
       color_familia = excluded.color_familia,
       ancho         = excluded.ancho,
       alto          = excluded.alto`,
    [
      validas.map((x) => x.ruta),
      validas.map((x) => x.datos.huella ?? null),
      validas.map((x) => x.datos.colorHex ?? null),
      validas.map((x) => x.datos.colorFamilia ?? null),
      validas.map((x) => x.datos.ancho ?? null),
      validas.map((x) => x.datos.alto ?? null),
    ]
  );
  olvidarMetadatos();
  return validas.length;
}

/** Guarda lo que el navegador midió al procesar el fichero. */
export async function guardarMetadatos(ruta: string, datos: Metadatos): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');

  await getPool().query(
    `insert into medios (ruta, huella, color_hex, color_familia, ancho, alto, tenia_exif, tenia_gps)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (ruta) do update set
       huella        = excluded.huella,
       color_hex     = excluded.color_hex,
       color_familia = excluded.color_familia,
       ancho         = excluded.ancho,
       alto          = excluded.alto,
       tenia_exif    = excluded.tenia_exif,
       tenia_gps     = excluded.tenia_gps`,
    [
      ruta,
      datos.huella ?? null,
      datos.colorHex ?? null,
      datos.colorFamilia ?? null,
      datos.ancho ?? null,
      datos.alto ?? null,
      datos.teniaExif ?? null,
      datos.teniaGps ?? null,
    ]
  );
  olvidarMetadatos();
}

/**
 * Guarda el punto de interés, o lo quita si llega `null`.
 *
 * Se acota a 0..1 aquí y no sólo en la interfaz: esto llega por la API y un
 * valor fuera de rango dejaría recortes que se salen de la foto.
 */
export async function guardarFoco(ruta: string, foco: { x: number; y: number } | null): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');

  const acotar = (n: number) => Math.min(1, Math.max(0, n));
  const x = foco ? acotar(foco.x) : null;
  const y = foco ? acotar(foco.y) : null;

  if (foco && (!Number.isFinite(foco.x) || !Number.isFinite(foco.y))) {
    throw new Error('El punto de interés no es un par de números');
  }

  await getPool().query(
    `insert into medios (ruta, foco_x, foco_y) values ($1, $2, $3)
     on conflict (ruta) do update set foco_x = excluded.foco_x, foco_y = excluded.foco_y`,
    [ruta, x, y]
  );
  olvidarMetadatos();
}

export async function guardarAlt(ruta: string, alt: string): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');
  await getPool().query(
    `insert into medios (ruta, alt) values ($1, $2)
     on conflict (ruta) do update set alt = excluded.alt`,
    [ruta, alt.trim() || null]
  );
  olvidarMetadatos();
}

/**
 * En cuántas entradas se usa un fichero.
 *
 * Es lo que separa esto de un gestor de medios corriente: WordPress te deja
 * borrar una foto que está publicada en veinte artículos y te enteras cuando
 * alguien ve el hueco. Aquí se pregunta antes.
 */
/** Una entrada que usa un fichero, con lo justo para ir a ella. */
export interface UsoDeMedio {
  id: number;
  slug: string;
  titulo: string;
  estado: string;
  publicadaEn: string | null;
  /** Dónde aparece: como imagen de apertura, dentro del texto, o las dos. */
  comoApertura: boolean;
  enElCuerpo: boolean;
}

/**
 * En qué entradas se usa un fichero, con nombre y enlace.
 *
 * Antes esto devolvía un NÚMERO, y un número no sirve para lo que hace falta.
 * «Se usa en 3 entradas» deja igual de parado al que va a borrar una foto que al
 * que ve caducar la licencia de una de agencia: en los dos casos lo que se
 * necesita saber es CUÁLES, para ir a mirarlas.
 *
 * Se marca además cómo se usa. No es lo mismo que la foto esté dentro del texto
 * —donde quitarla deja el artículo entero— que que sea la imagen de apertura,
 * que es la que sale en portada y al compartir en redes.
 */
export async function usosDe(ruta: string): Promise<UsoDeMedio[]> {
  const url = PREFIJO_URL + ruta;
  const { rows } = await getPool().query<{
    id: number;
    slug: string;
    titulo: string;
    estado: string;
    publicada_en: Date | null;
    apertura: boolean;
    cuerpo: boolean;
  }>(
    /* `is not distinct from` y no `=`: con imagen_url a NULL, una igualdad
       devuelve NULL en vez de falso, y el campo llegaba al panel como null
       diciendo ser un booleano. */
    `select id, slug, titulo, estado, publicada_en,
            (imagen_url is not distinct from $1) as apertura,
            (cuerpo_html like '%' || $1 || '%') as cuerpo
       from entradas
      where borrada_en is null
        and (imagen_url = $1 or cuerpo_html like '%' || $1 || '%')
      order by publicada_en desc nulls last
      limit 50`,
    [url]
  );

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    titulo: r.titulo,
    estado: r.estado,
    publicadaEn: r.publicada_en ? r.publicada_en.toISOString() : null,
    comoApertura: r.apertura,
    enElCuerpo: r.cuerpo,
  }));
}

export async function contarUsos(ruta: string): Promise<number> {
  const url = PREFIJO_URL + ruta;
  const { rows } = await getPool().query<{ n: number }>(
    `select count(*)::int as n from entradas
      where borrada_en is null
        and (imagen_url = $1 or cuerpo_html like '%' || $1 || '%')`,
    [url]
  );
  return rows[0]?.n ?? 0;
}

/** Nombre de fichero seguro, conservando algo reconocible del original. */
export function nombreSeguro(original: string): string {
  const ext = extname(original).toLowerCase();
  const base = original
    .slice(0, original.length - ext.length)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'archivo'}${ext}`;
}

export interface Subida {
  nombre: string;
  datos: Buffer;
}

/**
 * Guarda un fichero en el volumen, bajo año/mes como hacía WordPress.
 *
 * Se mantiene esa estructura por dos razones: las 1775 que ya están la usan, y
 * mil quinientos ficheros en una sola carpeta es incómodo para cualquiera que
 * entre por SSH a mirar.
 */
export async function subirMedio({ nombre, datos }: Subida): Promise<Medio> {
  const ext = extname(nombre).toLowerCase();
  const tipo = TIPOS[ext];
  if (!tipo) {
    throw new Error(`No se admiten ficheros ${ext || 'sin extensión'}`);
  }
  if (datos.length === 0) throw new Error('El fichero está vacío');
  const tope = topeDe(nombre);
  if (datos.length > tope) {
    throw new Error(`Pasa de ${Math.round(tope / 1048576)} MB`);
  }

  const ahora = new Date();
  const carpeta = `${ahora.getFullYear()}/${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  await mkdir(join(CARPETA, carpeta), { recursive: true });

  /*
    Si el nombre ya está ocupado se le añade un sufijo en vez de machacar. Dos
    fotos distintas llamadas «portada.jpg» son lo más normal del mundo, y
    sobrescribir la primera cambiaría la imagen de una entrada ya publicada sin
    que nadie tocara esa entrada.
  */
  const seguro = nombreSeguro(nombre);
  let relativa = `${carpeta}/${seguro}`;
  let intento = 1;
  while (await stat(join(CARPETA, relativa)).then(() => true).catch(() => false)) {
    const sinExt = seguro.slice(0, seguro.length - ext.length);
    relativa = `${carpeta}/${sinExt}-${intento}${ext}`;
    intento += 1;
  }

  const destino = dentro(relativa);
  if (!destino) throw new Error('Ruta no válida');

  await writeFile(destino, datos);
  olvidarCache();

  return {
    ruta: relativa,
    url: PREFIJO_URL + relativa,
    nombre: seguro,
    bytes: datos.length,
    modificado: ahora.toISOString(),
    tipo,
    esImagen: tipo.startsWith('image/'),
    alt: null,
    huella: null,
    colorHex: null,
    colorFamilia: null,
    foco: null,
    ancho: null,
    alto: null,
    teniaExif: null,
    teniaGps: null,
    credito: null,
    licencia: null,
    licenciaCaduca: null,
    transcripcion: null,
  };
}

/**
 * Sustituye el contenido de un fichero que ya existe, conservando su ruta.
 *
 * Lo necesita el tapado de caras: si al difuminar se guardara una copia con otro
 * nombre, la foto SIN tapar seguiría en su dirección de siempre, servida a
 * quien la pida. Eso no es proteger a nadie; es publicar las dos versiones.
 *
 * Por eso sustituye y no duplica, y por eso no hay copia de seguridad: una copia
 * del original dentro del volumen se serviría igual —`servidor.mjs` sirve todo
 * lo que hay bajo la carpeta— así que «guardarla por si acaso» sería dejar
 * publicada justo la que se quería retirar.
 *
 * Sólo sobre ficheros que YA existen: crear se hace por `subirMedio`, que asigna
 * nombre libre. Así una ruta inventada no puede escribir nada nuevo.
 */
export async function reemplazarMedio(ruta: string, datos: Buffer): Promise<Medio> {
  const absoluta = dentro(ruta);
  if (!absoluta) throw new Error('Ruta no válida');

  const ext = extname(ruta).toLowerCase();
  const tipo = TIPOS[ext];
  if (!tipo) throw new Error(`No se admiten ficheros ${ext || 'sin extensión'}`);
  if (datos.length === 0) throw new Error('El fichero está vacío');
  if (datos.length > topeDe(ruta)) throw new Error('El fichero es demasiado grande');

  const info = await stat(absoluta).catch(() => null);
  if (!info || !info.isFile()) throw new Error('Ese fichero no existe');

  /* Se escribe a un temporal y se renombra encima: el renombrado es atómico, así
     que si el proceso muere a mitad queda el original entero y no medio fichero
     ilegible en el archivo del diario. */
  const temporal = `${absoluta}.reemplazando`;
  await writeFile(temporal, datos);
  await rename(temporal, absoluta);

  olvidarCache();

  return {
    ruta,
    url: PREFIJO_URL + ruta,
    nombre: ruta.split('/').pop() ?? ruta,
    bytes: datos.length,
    modificado: new Date().toISOString(),
    tipo,
    esImagen: tipo.startsWith('image/'),
    alt: null,
    huella: null,
    colorHex: null,
    colorFamilia: null,
    foco: null,
    ancho: null,
    alto: null,
    teniaExif: null,
    teniaGps: null,
    credito: null,
    licencia: null,
    licenciaCaduca: null,
    transcripcion: null,
  };
}

/**
 * Guarda el crédito y las condiciones de uso.
 *
 * Va aparte del texto alternativo y del punto de interés a propósito: son datos
 * que se rellenan en otro momento —al recibir la foto, no al maquetarla— y
 * mandarlos juntos haría que anotar el crédito pisara un alt que otro acabara de
 * escribir.
 */
export async function guardarCredito(
  ruta: string,
  datos: { credito?: string | null; licencia?: string | null; licenciaCaduca?: string | null }
): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');

  const licencia = datos.licencia && LICENCIAS[datos.licencia] ? datos.licencia : null;

  /* La fecha sólo se guarda si el tipo de licencia caduca. Anotar una caducidad
     en una foto propia dejaría avisos que no significan nada, y el aviso vale
     justo por lo raro que es. */
  const caduca =
    licencia && LICENCIAS[licencia].caduca && datos.licenciaCaduca
      ? datos.licenciaCaduca
      : null;

  if (caduca && !/^\d{4}-\d{2}-\d{2}$/.test(caduca)) {
    throw new Error('La fecha de caducidad debe ser AAAA-MM-DD.');
  }

  await getPool().query(
    `insert into medios (ruta, credito, licencia, licencia_caduca) values ($1, $2, $3, $4)
     on conflict (ruta) do update set
       credito = excluded.credito,
       licencia = excluded.licencia,
       licencia_caduca = excluded.licencia_caduca`,
    [ruta, datos.credito?.trim() || null, licencia, caduca]
  );
  olvidarMetadatos();
}

export interface LicenciaEnRiesgo {
  ruta: string;
  url: string;
  credito: string | null;
  licencia: string | null;
  caduca: string;
  /** Negativo si ya venció. */
  diasRestantes: number;
  /** En qué noticias está publicada. Es lo que convierte el aviso en algo útil. */
  usos: UsoDeMedio[];
}

/**
 * Fotos cuya licencia ha vencido o está a punto.
 *
 * Y VIENEN CON SUS NOTICIAS DENTRO. Ésa es la diferencia entre un aviso y un
 * recordatorio inútil: «esta foto de agencia caducó el martes» no dice qué hacer;
 * «caducó el martes y está en estas cuatro noticias, dos de ellas en portada» sí.
 *
 * Se miran sólo las que tienen fecha, que son pocas: el resto del archivo es
 * propio y no caduca.
 */
export async function licenciasEnRiesgo(dentroDeDias = 30): Promise<LicenciaEnRiesgo[]> {
  const { rows } = await getPool().query<{
    ruta: string;
    credito: string | null;
    licencia: string | null;
    licencia_caduca: string;
    dias: number;
  }>(
    /* La fecha, como texto, por lo mismo que arriba. Y los días se cuentan en la
       propia base contra current_date, que es su fecha civil: haciéndolo en
       JavaScript habría que reconstruir un Date y reaparecería el desfase de
       zona que esto viene a evitar. */
    `select ruta, credito, licencia,
            to_char(licencia_caduca, 'YYYY-MM-DD') as licencia_caduca,
            (licencia_caduca - current_date) as dias
       from medios
      where licencia_caduca is not null
        and licencia_caduca <= current_date + ($1 || ' days')::interval
      order by licencia_caduca`,
    [String(dentroDeDias)]
  );

  const salida: LicenciaEnRiesgo[] = [];
  for (const r of rows) {
    /* Los usos se piden uno a uno, pero son pocas filas: lo normal es que no
       haya ninguna, y cuando la hay son dos o tres. */
    const usos = await usosDe(r.ruta).catch(() => []);
    salida.push({
      ruta: r.ruta,
      url: PREFIJO_URL + r.ruta,
      credito: r.credito,
      licencia: r.licencia,
      caduca: r.licencia_caduca,
      diasRestantes: Number(r.dias),
      usos,
    });
  }
  return salida;
}


/** Guarda lo que se ha transcrito de un audio. */
export async function guardarTranscripcion(ruta: string, texto: string): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');
  await getPool().query(
    `insert into medios (ruta, transcripcion, transcrita_en) values ($1, $2, now())
     on conflict (ruta) do update set
       transcripcion = excluded.transcripcion,
       transcrita_en = excluded.transcrita_en`,
    [ruta, texto]
  );
  olvidarMetadatos();
}

/** Audios del archivo que todavía no se han transcrito. */
export async function audiosSinTranscribir(): Promise<Medio[]> {
  const meta = await metadatosDeTodos();
  return (await todos())
    .filter((m) => m.tipo.startsWith('audio/') && !meta.get(m.ruta)?.transcripcion)
    .map((m) => ({ ...m }));
}


/** Carpeta de la papelera, dentro del volumen. El punto la hace no servible. */
const PAPELERA = '.papelera';

/** Días que se guarda lo borrado antes de irse de verdad. */
export const DIAS_EN_PAPELERA = 30;

export interface EnPapelera {
  archivo: string;
  rutaOriginal: string;
  borradoEn: string;
  borradoPor: string | null;
  /** Cuántos días le quedan antes de desaparecer. */
  diasRestantes: number;
}

/**
 * Aparta un fichero en vez de borrarlo.
 *
 * Se MUEVE a `.papelera/`, dentro del mismo volumen. Tiene que quedarse dentro
 * porque el volumen es lo único que sobrevive a un despliegue; y ahí dentro no
 * está publicado, porque `servidor.mjs` rechaza cualquier ruta con un tramo que
 * empiece por punto. O sea: deja de verse al instante, que es lo que se pide al
 * borrar, y sigue existiendo, que es lo que hace falta cuando el clic fue un
 * error. En un archivo con diecisiete años de fotografías, eso segundo importa.
 *
 * El nombre lleva la fecha delante y la ruta original aplanada: así dos ficheros
 * que se llamaban igual en carpetas distintas no se pisan, y mirando la carpeta
 * por SSH se entiende qué es cada cosa sin consultar la base.
 */
export async function borrarMedio(ruta: string, forzar = false, quien?: string): Promise<void> {
  const absoluta = dentro(ruta);
  if (!absoluta) throw new Error('Ruta no válida');

  if (!forzar) {
    const usos = await contarUsos(ruta);
    if (usos > 0) {
      throw new Error(
        `Se usa en ${usos} ${usos === 1 ? 'entrada' : 'entradas'}. ` +
          'Quítalo de ahí primero, o confirma que quieres borrarlo igualmente.'
      );
    }
  }

  const marca = new Date().toISOString().slice(0, 19).replace(/[:T-]/g, '');
  const archivo = `${PAPELERA}/${marca}-${ruta.replace(/\//g, '_')}`;
  const destino = resolve(CARPETA, archivo);

  await mkdir(join(CARPETA, PAPELERA), { recursive: true });

  /*
    El error de mover no se propaga tal cual: trae la ruta absoluta del servidor
    dentro del mensaje, y eso acababa en la pantalla del panel. Se cuenta qué
    pasó, no dónde.
  */
  try {
    await rename(absoluta, destino);
  } catch (error) {
    const codigo = (error as NodeJS.ErrnoException).code;
    throw new Error(codigo === 'ENOENT' ? 'Ese fichero ya no está.' : 'No se pudo borrar.', { cause: error });
  }

  await getPool()
    .query(
      `insert into medios_papelera (archivo, ruta_original, borrado_por) values ($1, $2, $3)
       on conflict (archivo) do nothing`,
      [archivo, ruta, quien ?? null]
    )
    .catch((error) =>
      /* El fichero ya está apartado y despublicado, que es lo importante. Sin la
         fila no se podrá restaurar desde el panel, pero sigue en disco. */
      console.warn('[medios] Apartado sin registrar en la papelera:', (error as Error).message)
    );

  await getPool().query('delete from medios where ruta = $1', [ruta]).catch(() => {});
  olvidarCache();
  olvidarMetadatos();
}

/** Lo que hay en la papelera, lo más reciente primero. */
export async function listarPapelera(): Promise<EnPapelera[]> {
  const { rows } = await getPool().query<{
    archivo: string;
    ruta_original: string;
    borrado_en: Date;
    borrado_por: string | null;
  }>('select * from medios_papelera order by borrado_en desc limit 200');

  const ahora = Date.now();
  return rows.map((r) => ({
    archivo: r.archivo,
    rutaOriginal: r.ruta_original,
    borradoEn: r.borrado_en.toISOString(),
    borradoPor: r.borrado_por,
    diasRestantes: Math.max(
      0,
      DIAS_EN_PAPELERA - Math.floor((ahora - r.borrado_en.getTime()) / 86_400_000)
    ),
  }));
}

/**
 * Devuelve un fichero a su sitio.
 *
 * Si mientras tanto alguien subió otro con el mismo nombre, se restaura con un
 * sufijo en vez de pisarlo: recuperar algo borrado por error no puede convertirse
 * en borrar algo que sí estaba bien.
 */
export async function restaurarDePapelera(archivo: string): Promise<string> {
  const { rows } = await getPool().query<{ ruta_original: string }>(
    'select ruta_original from medios_papelera where archivo = $1',
    [archivo]
  );
  const original = rows[0]?.ruta_original;
  if (!original) throw new Error('Ese fichero no está en la papelera.');

  const origen = dentro(archivo);
  if (!origen) throw new Error('Ruta no válida');

  const ext = extname(original);
  let destinoRelativo = original;
  let intento = 1;
  while (await stat(join(CARPETA, destinoRelativo)).then(() => true).catch(() => false)) {
    destinoRelativo = `${original.slice(0, original.length - ext.length)}-recuperado-${intento}${ext}`;
    intento += 1;
  }

  const destino = dentro(destinoRelativo);
  if (!destino) throw new Error('Ruta no válida');

  const carpeta = destinoRelativo.split('/').slice(0, -1).join('/');
  if (carpeta) await mkdir(join(CARPETA, carpeta), { recursive: true });
  await rename(origen, destino);
  await getPool().query('delete from medios_papelera where archivo = $1', [archivo]);

  olvidarCache();
  olvidarMetadatos();
  return destinoRelativo;
}

/**
 * Tira lo que lleve más de `DIAS_EN_PAPELERA` apartado.
 *
 * Se llama al abrir la papelera y al borrar algo, no con un reloj: este proyecto
 * no tiene tareas programadas, y montar una para vaciar una carpeta sería más
 * pieza de la que el problema merece. Con que se limpie cuando alguien pasa por
 * ahí basta, porque lo caducado no molesta a nadie mientras espera.
 */
export async function vaciarCaducados(): Promise<number> {
  const { rows } = await getPool().query<{ archivo: string }>(
    `delete from medios_papelera
      where borrado_en < now() - ($1 || ' days')::interval
      returning archivo`,
    [String(DIAS_EN_PAPELERA)]
  );

  let tirados = 0;
  for (const { archivo } of rows) {
    const absoluta = dentro(archivo);
    if (!absoluta) continue;
    await unlink(absoluta)
      .then(() => {
        tirados += 1;
      })
      .catch(() => {});
  }
  return tirados;
}
