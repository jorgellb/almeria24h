import { envSecreto } from '../env';

// El origen es de servidor. En pruebas puede apuntar al WordPress público.
// Un despliegue antiguo con DATABASE_URL sigue usando su gestor hasta optar por WP.
export const wordpress = (envSecreto('WORDPRESS_URL') ||
  (envSecreto('DATABASE_URL') ? '' : 'https://www.actualidadalmanzora.es')).replace(/\/+$/, '');

type Parametros = Record<string, string | number>;
type Pagina<T> = { filas: T[]; paginas: number };
type Cache = {
  datos: Promise<unknown>;
  hasta: number;
  caducidad: number;
  /** Ya contestó el gestor (bien o mal). */
  listo: boolean;
  /** Mientras se recarga, la copia anterior todavía servible. */
  respaldo?: Cache;
};
const respuestas = new Map<string, Cache>();

/*
  La última respuesta buena de cada consulta, para cuando el gestor se cae. Solo se
  usa si la lectura FALLA: con el gestor en marcha, una corrección o una retirada se
  ven igual de pronto que siempre. Sin ella, a los 35 s de caída una noticia publicada
  daba 404 y a los 160 s también la portada (caída simulada, 22-dic).
  Va aparte de `respuestas` para que un rastreador no la vacíe.
*/
export const COPIA_SI_FALLA_S = 3600;
const COPIAS_MAXIMAS = 400;
/** Tras un fallo se sirve la copia este rato antes de volver a preguntar (por detrás). */
const REINTENTO_TRAS_FALLO_MS = 15_000;
const copias = new Map<string, { datos: unknown; hasta: number }>();
let ultimoAviso = 0;

function guardarCopia(clave: string, datos: unknown, segundos: number) {
  copias.delete(clave);
  // Lo vacío no se guarda: una noticia retirada no debe volver con una caída.
  if (datos == null || (Array.isArray(datos) && !datos.length)) return;
  if (copias.size >= COPIAS_MAXIMAS) copias.delete(copias.keys().next().value!);
  copias.set(clave, { datos, hasta: Date.now() + segundos * 1000 });
}

function avisarDeCopia(clave: string, error: unknown) {
  if (Date.now() - ultimoAviso < 60_000) return;
  ultimoAviso = Date.now();
  console.warn('[wordpress] El gestor falla; se sirve la última copia buena de', clave.slice(0, 120), (error as Error)?.message);
}

// Compartir las peticiones simultáneas evita que cada lector consulte PHP.
// Límite también para consultas distintas del buscador y URL inexistentes.
// Al llenarse sale la que lleva más tiempo sin pedirse, no la más antigua: cada
// acierto la pasa al final. Antes, un rastreador que abría 250 noticias echaba
// la portada, las categorías y las listas caras aunque se pidieran a cada rato,
// y la siguiente visita las volvía a pedir enteras al gestor (revisión del 20-dic).
export function recordar<T>(clave: string, segundos: number, cargar: () => Promise<T>, margen = 0, siFalla = 0): Promise<T> {
  const ahora = Date.now();
  const previo = respuestas.get(clave);
  if (previo && previo.hasta > ahora) {
    respuestas.delete(clave);
    respuestas.set(clave, previo);
    // Mientras se recarga, la anterior para todos, no solo para el primero:
    // los demás se quedaban esperando al gestor (y con su error si fallaba).
    if (!previo.listo && previo.respaldo && previo.respaldo.caducidad > ahora) return previo.respaldo.datos as Promise<T>;
    return previo.datos as Promise<T>;
  }
  if (previo) respuestas.delete(clave);
  if (respuestas.size >= 250) respuestas.delete(respuestas.keys().next().value!);
  const hasta = ahora + segundos * 1000;
  const respaldo = previo && previo.caducidad > ahora ? previo : undefined;
  const datos = !siFalla ? cargar() : cargar().then(
    (buenos) => {
      guardarCopia(clave, buenos, siFalla);
      return buenos;
    },
    (error: unknown) => {
      const copia = copias.get(clave);
      if (!copia || copia.hasta <= Date.now()) {
        copias.delete(clave);
        throw error;
      }
      avisarDeCopia(clave, error);
      entrada.hasta = Math.min(copia.hasta, Date.now() + REINTENTO_TRAS_FALLO_MS);
      entrada.caducidad = copia.hasta;
      return copia.datos as T;
    },
  );
  const entrada: Cache = { datos, hasta, caducidad: hasta + margen * 1000, listo: false, respaldo };
  respuestas.set(clave, entrada);
  datos.then(
    () => {
      entrada.listo = true;
      entrada.respaldo = undefined;
    },
    () => {
      entrada.listo = true;
      if (respuestas.get(clave) !== entrada) return;
      if (respaldo && respaldo.caducidad > Date.now()) {
        respuestas.set(clave, { ...respaldo, hasta: Math.min(respaldo.caducidad, Date.now() + 5000) });
      } else respuestas.delete(clave);
    },
  );
  // En listados ya visitados, quien llega tras el vencimiento recibe la
  // última edición mientras se prepara la nueva. Las fichas esperan al CMS.
  if (respaldo) return respaldo.datos as Promise<T>;
  return datos;
}

/*
  Cuántas lecturas a la vez se le hacen al gestor. Cada una es un proceso de PHP y
  una consulta a MariaDB: sin tope, una avalancha de direcciones inventadas (cada una
  sin caché) llenaba cms y, con él, la web y el escritorio de la redacción
  (auditoría del 18-dic, hallazgo 11; en la tienda pasó el 7-dic). Lo que pasa del
  tope espera su turno; si la espera se llena, se contesta 503 enseguida
  (middleware) en vez de amontonar.
*/
export const LECTURAS_A_LA_VEZ = 16;
export const LECTURAS_EN_ESPERA = 150;
/*
  Lo más que se espera turno. Sin tope, el último de una cola llena podía esperar
  más de 100 s: Cloudflare ya le había dado al lector un 524 y la web seguía
  trabajando para nadie. Pasado el tope, GestorSaturado (503 en el middleware).
*/
export const ESPERA_MAXIMA_MS = 10_000;
let enCurso = 0;
const enEspera: Array<() => void> = [];

export class GestorSaturado extends Error {
  constructor() {
    super('El gestor tiene demasiadas lecturas pendientes');
    this.name = 'GestorSaturado';
  }
}

/**
 * El gestor no contesta, tarda demasiado o da un error suyo (5xx). El middleware lo
 * convierte en 503: sin esto Astro daba 404 y Google podía dar la noticia por borrada.
 */
export class GestorCaido extends Error {
  constructor(mensaje: string, causa?: unknown) {
    super(mensaje, { cause: causa });
    this.name = 'GestorCaido';
  }
}

/** Un turno para leer del gestor; devuelve con qué soltarlo. */
export async function turnoDeLectura(esperaMaxima = ESPERA_MAXIMA_MS): Promise<() => void> {
  if (enCurso < LECTURAS_A_LA_VEZ) {
    enCurso += 1;
  } else {
    if (enEspera.length >= LECTURAS_EN_ESPERA) throw new GestorSaturado();
    // Quien suelta le pasa su sitio al primero de la cola: `enCurso` no cambia.
    await new Promise<void>((pasa, falla) => {
      const turno = () => {
        clearTimeout(reloj);
        pasa();
      };
      // Quien se cansa sale de la cola: su sitio no se le puede dar a nadie que ya se fue.
      const reloj = setTimeout(() => {
        const sitio = enEspera.indexOf(turno);
        if (sitio >= 0) enEspera.splice(sitio, 1);
        falla(new GestorSaturado());
      }, esperaMaxima);
      enEspera.push(turno);
    });
  }
  let suelto = false;
  return () => {
    if (suelto) return;
    suelto = true;
    const siguiente = enEspera.shift();
    if (siguiente) siguiente();
    else enCurso -= 1;
  };
}

/*
  La web lee del gestor por dentro (sin Cloudflare ni Access) y se identifica con su
  clave: desde la red de Docker, el gestor solo da por buena una petición que la
  traiga, así que otro contenedor del servidor no entra sin más (auditoría del
  18-dic, hallazgo 6). Sin clave (en local, contra un WordPress cualquiera) no se manda.
*/
function cabecerasDeLectura(): Record<string, string> {
  const clave = envSecreto('ALMANZORA_CLAVE');
  return clave ? { Accept: 'application/json', 'x-almanzora-clave': clave } : { Accept: 'application/json' };
}

export async function leerWP<T>(ruta: string, params: Parametros = {}) {
  const url = new URL(wordpress + '/wp-json/' + ruta);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const soltar = await turnoDeLectura();
  try {
    const respuesta = await fetch(url, {
      headers: cabecerasDeLectura(),
      signal: AbortSignal.timeout(12_000),
    });
    if (!respuesta.ok) {
      // Sin leer, Node retiene la conexión hasta que pasa el recolector (revisión del 20-dic).
      await respuesta.body?.cancel().catch(() => {});
      const mensaje = 'WordPress ' + ruta + ' HTTP ' + respuesta.status;
      throw respuesta.status >= 500 ? new GestorCaido(mensaje) : new Error(mensaje);
    }
    const datos = (await respuesta.json()) as T;
    return { datos, paginas: Number(respuesta.headers.get('x-wp-totalpages')) || 1 };
  } catch (error) {
    // Sin conexión (TypeError), a destiempo (TimeoutError) o con algo que no es JSON (SyntaxError).
    if (error instanceof TypeError || error instanceof SyntaxError || (error as Error)?.name === 'TimeoutError') {
      throw new GestorCaido('WordPress ' + ruta + ': ' + (error as Error).message, error);
    }
    throw error;
  } finally {
    soltar();
  }
}

/**
 * REST da 100 por página como mucho. Con un límite mayor, páginas iguales: para 120, dos de
 * 60 y no dos de 100, que hacía preparar al gestor 80 noticias que nadie miraba.
 */
export function porPagina(limite: number): number {
  if (!Number.isFinite(limite)) return 100;
  const cuantas = Math.max(1, Math.ceil(limite));
  return Math.ceil(cuantas / Math.ceil(cuantas / 100));
}

/** Una colección entera, guardada: se cachea el resultado ya transformado. */
export function coleccion<T, R>(
  recurso: string,
  params: Parametros,
  limite: number,
  transformar: (fila: T) => R | null,
  segundos = 30,
): Promise<R[]> {
  const cantidad = porPagina(limite);
  const clave = JSON.stringify([recurso, params, cantidad, limite]);
  return recordar(clave, segundos, () => leerColeccion(recurso, params, limite, transformar),
    params.slug || params.search || params.offset ? 0 : 90,
    // Cada búsqueda es distinta: guardarlas echaría las copias de las noticias.
    params.search ? 0 : COPIA_SI_FALLA_S);
}

/** La colección entera, página a página y SIN caché: para quien lleva la suya (conSello.ts). */
export async function leerColeccion<T, R>(
  recurso: string,
  params: Parametros,
  limite: number,
  transformar: (fila: T) => R | null,
): Promise<R[]> {
  const cantidad = porPagina(limite);
  async function pagina(page: number): Promise<Pagina<R>> {
    const { datos, paginas } = await leerWP<T[]>('wp/v2/' + recurso, {
      ...params, per_page: cantidad, page,
    });
    if (!Array.isArray(datos)) throw new Error('Respuesta inesperada de WordPress en ' + recurso);
    const filas: R[] = [];
    for (const fila of datos) {
      const valor = transformar(fila);
      if (valor !== null) filas.push(valor);
    }
    return { filas, paginas };
  }

  const { filas, paginas } = await pagina(1);
  const tope = Math.min(paginas, Math.ceil(limite / cantidad));
  // Dos lecturas en paralelo como máximo para el histórico.
  for (let i = 2; i <= tope; i += 2) {
    const siguientes = await Promise.all(i < tope ? [pagina(i), pagina(i + 1)] : [pagina(i)]);
    for (const tanda of siguientes) filas.push(...tanda.filas);
  }
  return filas.slice(0, limite);
}

export function fechaUTC(fecha?: string | null): string | undefined {
  if (!fecha) return;
  const ms = Date.parse(fecha.endsWith('Z') ? fecha : fecha + 'Z');
  if (Number.isFinite(ms)) return new Date(ms).toISOString();
}

export function esPublico(item: { status: string; date_gmt: string; content?: { protected?: boolean }; excerpt?: { protected?: boolean } }) {
  const fecha = fechaUTC(item.date_gmt);
  return item.status === 'publish' && !!fecha && Date.parse(fecha) <= Date.now() &&
    !item.content?.protected && !item.excerpt?.protected;
}

export function urlHttp(valor?: string): string | undefined {
  if (!valor) return;
  try {
    const url = new URL(valor);
    if (['https:', 'http:'].includes(url.protocol)) return url.href;
  } catch { /* Se omiten medios sin una URL válida. */ }
}
