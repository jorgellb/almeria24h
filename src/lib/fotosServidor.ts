/**
 * La conversión de las fotos reducidas (ver fotos.ts): traer la original del
 * gestor, pasarla a WebP al ancho pedido y guardarla en disco para no volver a
 * hacerlo. Solo servidor: usa sharp y el disco.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { origenDeFoto } from './fotos.ts';

/*
  Una conversión cada vez por hilo de sharp, y sin su caché en memoria: el
  servidor es compartido y lo que importa es no comerse la memoria; la caché
  de verdad es la del disco.
*/
sharp.concurrency(1);
sharp.cache(false);

/** Calidad del WebP. 75 en una foto de prensa no se distingue a simple vista y pesa la mitad que a 90. */
const CALIDAD = 75;
/** Por encima, la original se rechaza: una imagen así es un error o un intento de tumbar el servidor. */
const PIXELES_MAXIMOS = 60_000_000;
const PESO_MAXIMO = 25 * 1024 * 1024;
/** Lo que se espera a cms. Si tarda más, la web redirige a la original. */
const ESPERA = 15_000;
/** Conversiones a la vez. Las demás esperan turno. */
const A_LA_VEZ = 2;
/** Una foto que cms no dio no se vuelve a pedir hasta pasado este tiempo. */
const OLVIDO_DE_FALLOS = 5 * 60_000;

const esGif = (datos: Uint8Array) =>
  datos.length > 3 && datos[0] === 0x47 && datos[1] === 0x49 && datos[2] === 0x46 && datos[3] === 0x38;

/** La foto en WebP a `ancho` px, sin agrandarla nunca. Un GIF animado sigue animado. */
export async function reducirFoto(original: Uint8Array, ancho: number): Promise<Buffer> {
  const animada = esGif(original);
  return sharp(original, {
    animated: animada,
    limitInputPixels: PIXELES_MAXIMOS,
    // Gira según la orientación de la cámara. Los metadatos (con el GPS, si lo hay) no pasan a la copia.
    autoOrient: !animada,
  })
    .resize({ width: ancho, withoutEnlargement: true })
    .webp({ quality: CALIDAD, effort: 4 })
    .toBuffer();
}

/** La original del gestor, o null si no está, no es una imagen o es demasiado grande. */
export async function traerDelGestor(ruta: string): Promise<Uint8Array | null> {
  const respuesta = await fetch(origenDeFoto(ruta), {
    // Una redirección podría llevar a cualquier sitio: no se sigue.
    redirect: 'manual',
    signal: AbortSignal.timeout(ESPERA),
  });
  const tipo = respuesta.headers.get('content-type') ?? '';
  const peso = Number(respuesta.headers.get('content-length') ?? 0);
  if (respuesta.status !== 200 || !tipo.startsWith('image/') || peso > PESO_MAXIMO || !respuesta.body) {
    await respuesta.body?.cancel();
    return null;
  }
  // El tope se vigila también mientras llega, por si cms no dijo el tamaño.
  const trozos: Uint8Array[] = [];
  let llevado = 0;
  for await (const trozo of respuesta.body) {
    llevado += trozo.byteLength;
    if (llevado > PESO_MAXIMO) return null;
    trozos.push(trozo);
  }
  return Buffer.concat(trozos);
}

export interface Reductor {
  /** La foto reducida, o null si no se pudo: entonces se sirve la original. */
  foto(ancho: number, ruta: string): Promise<Uint8Array | null>;
}

interface Opciones {
  /** Carpeta de las copias. Se crea al guardar la primera. */
  dir?: string;
  /** Lo que pueden ocupar las copias. Al pasarse, se borran las menos usadas hasta el 80 %. */
  topeMB?: number;
  traer?: (ruta: string) => Promise<Uint8Array | null>;
}

export function crearReductor({
  dir = join(tmpdir(), 'almanzora-fotos'),
  topeMB = 300,
  traer = traerDelGestor,
}: Opciones = {}): Reductor {
  const tope = topeMB * 1024 * 1024;
  const enCurso = new Map<string, Promise<Uint8Array | null>>();
  const fallos = new Map<string, number>();
  let ocupado: number | null = null;

  let activas = 0;
  const cola: (() => void)[] = [];
  async function conTurno<T>(trabajo: () => Promise<T>): Promise<T> {
    if (activas >= A_LA_VEZ) await new Promise<void>((seguir) => cola.push(seguir));
    activas++;
    try {
      return await trabajo();
    } finally {
      activas--;
      cola.shift()?.();
    }
  }

  async function copias() {
    const nombres = await readdir(dir).catch(() => [] as string[]);
    const lista = await Promise.all(
      nombres
        .filter((n) => n.endsWith('.webp'))
        .map(async (n) => {
          const info = await stat(join(dir, n)).catch(() => null);
          return info ? { n, peso: info.size, usada: info.mtimeMs } : null;
        })
    );
    return lista.filter((c) => c !== null);
  }

  /**
   * Borra las menos usadas (la fecha se renueva al servirlas) hasta dejar el
   * 80 % del tope. Nunca la que se acaba de guardar: es la que se está pidiendo.
   */
  async function barrer(recien: string) {
    const lista = (await copias()).sort((a, b) => a.usada - b.usada);
    let total = lista.reduce((suma, c) => suma + c.peso, 0);
    for (const copia of lista) {
      if (total <= tope * 0.8) break;
      if (copia.n === recien) continue;
      await unlink(join(dir, copia.n)).catch(() => {});
      total -= copia.peso;
    }
    ocupado = total;
  }

  async function guardar(fichero: string, datos: Uint8Array) {
    await mkdir(dir, { recursive: true });
    // Primero a un temporal y luego se renombra: nadie lee una copia a medias.
    const temporal = `${fichero}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporal, datos);
    await rename(temporal, fichero);
    if (ocupado === null) ocupado = (await copias()).reduce((suma, c) => suma + c.peso, 0);
    else ocupado += datos.byteLength;
    if (ocupado > tope) await barrer(basename(fichero));
  }

  return {
    async foto(ancho, ruta) {
      const clave = `${ancho}-${createHash('sha1').update(ruta).digest('hex')}.webp`;
      const fichero = join(dir, clave);

      try {
        const guardada = await readFile(fichero);
        const ahora = new Date();
        utimes(fichero, ahora, ahora).catch(() => {});
        return guardada;
      } catch {
        // No estaba: se hace.
      }

      if ((fallos.get(clave) ?? 0) > Date.now()) return null;
      const yaEnCurso = enCurso.get(clave);
      if (yaEnCurso) return yaEnCurso;

      const trabajo = (async () => {
        try {
          const original = await traer(ruta);
          if (!original) throw new Error('cms no la dio');
          const reducida = await conTurno(() => reducirFoto(original, ancho));
          await guardar(fichero, reducida);
          return reducida;
        } catch (error) {
          fallos.set(clave, Date.now() + OLVIDO_DE_FALLOS);
          console.error('[foto]', ruta, ancho, (error as Error).message);
          return null;
        } finally {
          enCurso.delete(clave);
        }
      })();
      enCurso.set(clave, trabajo);
      return trabajo;
    },
  };
}
