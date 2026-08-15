import { readdir, stat, mkdir, writeFile, unlink } from 'node:fs/promises';
import { join, extname, resolve, sep, normalize } from 'node:path';
import { getPool } from '../db';
import { env } from '../env';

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
  pagina?: number;
  porPagina?: number;
}

export async function listarMedios(consulta: Consulta = {}) {
  const { busqueda = '', clase = '', pagina = 1, porPagina = 48 } = consulta;

  let medios = await todos();

  if (busqueda.trim()) {
    const q = busqueda.trim().toLowerCase();
    medios = medios.filter((m) => m.ruta.toLowerCase().includes(q));
  }

  if (clase) {
    const familia =
      clase === 'documento' ? 'application/' : clase === 'imagen' ? 'image/' : `${clase}/`;
    medios = medios.filter((m) => m.tipo.startsWith(familia));
  }

  const total = medios.length;
  const desde = Math.max(0, (pagina - 1) * porPagina);
  const pagina_ = medios.slice(desde, desde + porPagina);

  // El alt se trae de la base sólo para lo que se va a pintar.
  if (pagina_.length > 0) {
    const { rows } = await getPool().query<{ ruta: string; alt: string | null }>(
      'select ruta, alt from medios where ruta = any($1::text[])',
      [pagina_.map((m) => m.ruta)]
    );
    const alt = new Map(rows.map((r) => [r.ruta, r.alt]));
    for (const m of pagina_) m.alt = alt.get(m.ruta) ?? null;
  }

  return { medios: pagina_, total, pagina, porPagina };
}

export async function guardarAlt(ruta: string, alt: string): Promise<void> {
  if (!dentro(ruta)) throw new Error('Ruta no válida');
  await getPool().query(
    `insert into medios (ruta, alt) values ($1, $2)
     on conflict (ruta) do update set alt = excluded.alt`,
    [ruta, alt.trim() || null]
  );
}

/**
 * En cuántas entradas se usa un fichero.
 *
 * Es lo que separa esto de un gestor de medios corriente: WordPress te deja
 * borrar una foto que está publicada en veinte artículos y te enteras cuando
 * alguien ve el hueco. Aquí se pregunta antes.
 */
export async function contarUsos(ruta: string): Promise<number> {
  const url = PREFIJO_URL + ruta;
  const { rows } = await getPool().query<{ n: number }>(
    `select count(*)::int as n from entradas
      where cuerpo_html like '%' || $1 || '%' or imagen_url = $1`,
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
  };
}

export async function borrarMedio(ruta: string, forzar = false): Promise<void> {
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

  /*
    El error de `unlink` no se propaga tal cual: trae la ruta absoluta del
    servidor dentro del mensaje, y eso acababa en la pantalla del panel y en
    cualquier respuesta de la API. Se cuenta qué pasó, no dónde.
  */
  try {
    await unlink(absoluta);
  } catch (error) {
    const codigo = (error as NodeJS.ErrnoException).code;
    throw new Error(codigo === 'ENOENT' ? 'Ese fichero ya no está.' : 'No se pudo borrar.');
  }

  await getPool().query('delete from medios where ruta = $1', [ruta]).catch(() => {});
  olvidarCache();
}
