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
import { ANCHOS_DE_FOTO, origenDeFoto, type FuenteDeFoto } from './fotos.ts';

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
/** Fotos que se traen y convierten a la vez (la descarga cuenta: es memoria). Las demás esperan turno. */
const A_LA_VEZ = 2;
/** Las que pueden esperar turno. Si hay más, se sirve la original sin esperar. */
const COLA_MAXIMA = 40;
/** Una foto que cms no dio no se vuelve a pedir hasta pasado este tiempo. */
const OLVIDO_DE_FALLOS = 5 * 60_000;
/** Fallos que se recuerdan a la vez. Pasado el tope se olvidan los más viejos. */
const MAX_FALLOS = 2_000;
/**
 * Lo que vale una copia sin volver a preguntar a cms si la original sigue
 * ahí. Una foto borrada en el gestor deja de servirse, como mucho, en este
 * tiempo (más lo que la guarde el navegador: ver la cabecera de la ruta).
 */
const VIGENCIA = 15 * 60_000;
/** Lo que se espera a cms al comprobar. Si no contesta, la copia se sigue sirviendo. */
const ESPERA_COMPROBACION = 3_000;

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

/** La original de su web (el gestor, si no se dice otra), o null si no está, no es una imagen o es demasiado grande. */
export async function traerDelGestor(ruta: string, fuente: FuenteDeFoto = 'cms'): Promise<Uint8Array | null> {
  const respuesta = await fetch(origenDeFoto(ruta, fuente), {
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

/** Si una redirección lleva a la portada de la web de la foto. */
function llevaALaPortada(location: string | null, deLaFoto: string): boolean {
  if (!location) return false;
  try {
    const destino = new URL(location, deLaFoto);
    return destino.origin === new URL(deLaFoto).origin && destino.pathname === '/';
  } catch {
    return false;
  }
}

/** Lo que dice cms de una original: sigue, la quitaron, o no contestó. */
export type EstadoEnGestor = 'vale' | 'retirada' | 'no se sabe';

/** Pregunta a su web (el gestor, si no se dice otra), sin descargarla, si la original sigue publicada. */
export async function comprobarEnGestor(ruta: string, fuente: FuenteDeFoto = 'cms'): Promise<EstadoEnGestor> {
  try {
    const respuesta = await fetch(origenDeFoto(ruta, fuente), {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(ESPERA_COMPROBACION),
    });
    const { status } = respuesta;
    if (status === 200) return 'vale';
    if (status === 404 || status === 410) return 'retirada';
    /*
      Una foto que está la sirve Apache tal cual y nunca redirige. Una
      redirección a la portada de la misma web es WordPress diciendo que el
      fichero ya no existe (Rank Math manda ahí toda dirección perdida; la web
      de turismo también es un WordPress). Cualquier otra (una página de
      acceso, un aviso del servidor) no lo dice: antes contaba como retirada y
      habría borrado las copias de todas las fotos (revisión del 20-dic).
    */
    if (status >= 300 && status < 400 && llevaALaPortada(respuesta.headers.get('location'), origenDeFoto(ruta, fuente))) {
      return 'retirada';
    }
    return 'no se sabe';
  } catch {
    return 'no se sabe';
  }
}

export interface Reductor {
  /** La foto reducida, o null si no se pudo: entonces se sirve la original. */
  foto(ancho: number, ruta: string, fuente?: FuenteDeFoto): Promise<Uint8Array | null>;
}

interface Opciones {
  /** Carpeta de las copias. Se crea al guardar la primera. */
  dir?: string;
  /** Lo que pueden ocupar las copias. Al pasarse, se borran las menos usadas hasta el 80 %. */
  topeMB?: number;
  traer?: (ruta: string, fuente: FuenteDeFoto) => Promise<Uint8Array | null>;
  comprobar?: (ruta: string, fuente: FuenteDeFoto) => Promise<EstadoEnGestor>;
  colaMaxima?: number;
  maxFallos?: number;
  vigenciaMs?: number;
}

/** Lo que devuelve el turno cuando la cola está llena. */
const COLA_LLENA = Symbol('cola llena');

export function crearReductor({
  dir = join(tmpdir(), 'almanzora-fotos'),
  topeMB = 300,
  traer = traerDelGestor,
  comprobar = comprobarEnGestor,
  colaMaxima = COLA_MAXIMA,
  maxFallos = MAX_FALLOS,
  vigenciaMs = VIGENCIA,
}: Opciones = {}): Reductor {
  const tope = topeMB * 1024 * 1024;
  const enCurso = new Map<string, Promise<Uint8Array | null>>();
  const comprobando = new Map<string, Promise<EstadoEnGestor>>();
  const fallos = new Map<string, number>();
  let ocupado: number | null = null;

  /*
    El nombre de la copia. Las del gestor, como siempre (así siguen valiendo
    las que ya hay en disco); las de otra web llevan su clave dentro del
    resumen, para que una misma ruta en dos webs no comparta copia.
  */
  const nombreDe = (ancho: number, ruta: string, fuente: FuenteDeFoto) =>
    `${ancho}-${createHash('sha1')
      .update(fuente === 'cms' ? ruta : `${fuente}:${ruta}`)
      .digest('hex')}.webp`;

  /*
    Los fallos se recuerdan para no martillear a cms con la misma foto, pero
    con tope: si no, quien pida miles de direcciones que no existen haría
    crecer la lista sin fin. Al llenarse se va lo caducado y, si no basta, lo
    más viejo (un Map guarda el orden en que entró cada clave).
  */
  function apuntarFallo(clave: string) {
    const ahora = Date.now();
    if (fallos.size >= maxFallos) {
      for (const [otra, hasta] of fallos) if (hasta <= ahora) fallos.delete(otra);
      for (const otra of fallos.keys()) {
        if (fallos.size < maxFallos) break;
        fallos.delete(otra);
      }
    }
    fallos.delete(clave);
    fallos.set(clave, ahora + OLVIDO_DE_FALLOS);
  }

  function fallaTodavia(clave: string) {
    const hasta = fallos.get(clave);
    if (hasta === undefined) return false;
    if (hasta > Date.now()) return true;
    fallos.delete(clave);
    return false;
  }

  let activas = 0;
  const cola: (() => void)[] = [];
  async function conTurno<T>(trabajo: () => Promise<T>): Promise<T | typeof COLA_LLENA> {
    if (activas >= A_LA_VEZ) {
      if (cola.length >= colaMaxima) return COLA_LLENA;
      await new Promise<void>((seguir) => cola.push(seguir));
    }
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
          // atime = la última vez que se sirvió (mtime es otra cosa: ver foto()).
          return info ? { n, peso: info.size, usada: info.atimeMs } : null;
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

  /** Una pregunta a cms por foto, aunque la pidan a la vez en varios anchos. */
  function comprobarUnaVez(ruta: string, fuente: FuenteDeFoto) {
    const clave = `${fuente}:${ruta}`;
    const ya = comprobando.get(clave);
    if (ya) return ya;
    const pregunta = comprobar(ruta, fuente).finally(() => comprobando.delete(clave));
    comprobando.set(clave, pregunta);
    return pregunta;
  }

  /** Borra las copias de todos los anchos de una foto que ya no está en su web. */
  async function olvidarFoto(ruta: string, fuente: FuenteDeFoto) {
    await Promise.all(ANCHOS_DE_FOTO.map((ancho) => unlink(join(dir, nombreDe(ancho, ruta, fuente))).catch(() => {})));
    ocupado = null; // se recuenta al guardar la próxima
  }

  /*
    Cada copia lleva dos fechas: mtime es cuándo se comprobó por última vez
    que la original sigue en cms, y atime cuándo se sirvió por última vez
    (con eso se eligen las que se borran al llenarse el disco).
  */
  async function deDisco(ruta: string, fuente: FuenteDeFoto, fichero: string): Promise<Uint8Array | 'retirada' | null> {
    const info = await stat(fichero).catch(() => null);
    if (!info) return null;
    let comprobada = info.mtime;
    if (Date.now() - info.mtimeMs >= vigenciaMs) {
      const estado = await comprobarUnaVez(ruta, fuente);
      if (estado === 'retirada') {
        await olvidarFoto(ruta, fuente);
        return 'retirada';
      }
      // Si cms no contesta, la copia se sigue sirviendo y se vuelve a preguntar pasada la vigencia.
      comprobada = new Date();
    }
    const guardada = await readFile(fichero).catch(() => null);
    if (guardada) utimes(fichero, new Date(), comprobada).catch(() => {});
    return guardada;
  }

  return {
    async foto(ancho, ruta, fuente = 'cms') {
      const clave = nombreDe(ancho, ruta, fuente);
      const fichero = join(dir, clave);

      const guardada = await deDisco(ruta, fuente, fichero);
      if (guardada === 'retirada') {
        // En todos los anchos: que ninguno vuelva a pedirla a su web en un rato.
        for (const otro of ANCHOS_DE_FOTO) apuntarFallo(nombreDe(otro, ruta, fuente));
        return null;
      }
      if (guardada) return guardada;

      if (fallaTodavia(clave)) return null;
      const yaEnCurso = enCurso.get(clave);
      if (yaEnCurso) return yaEnCurso;

      const trabajo = (async () => {
        try {
          // La descarga va dentro del turno: es la que ocupa memoria (hasta PESO_MAXIMO por foto).
          const reducida = await conTurno(async () => {
            const original = await traer(ruta, fuente);
            if (!original) throw new Error(`${fuente} no la dio`);
            return reducirFoto(original, ancho);
          });
          // Cola llena: se sirve la original esta vez. No es culpa de la foto, así que no cuenta como fallo.
          if (reducida === COLA_LLENA) return null;
          await guardar(fichero, reducida);
          return reducida;
        } catch (error) {
          apuntarFallo(clave);
          console.error('[foto]', fuente, ruta, ancho, (error as Error).message);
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
