import { env } from './env';

/**
 * Predicción de AEMET.
 *
 * La API funciona en DOS pasos, cosa poco habitual: la primera llamada no
 * devuelve los datos sino una URL temporal en el campo `datos`, y hay que
 * pedirla aparte. Por eso cada consulta son dos peticiones.
 *
 * Se cachea en memoria porque el tiempo no cambia por minutos y AEMET aplica
 * límites de uso: sin caché, cada visita a la portada gastaría dos llamadas.
 */

const MUNICIPIO_POR_DEFECTO = '04013'; // Almería capital, código INE
const CACHE_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 12_000;

/*
  Un solo carril hacia AEMET, y con hueco entre coche y coche.

  AEMET reparte un CUPO POR MINUTO y lo dice en cada respuesta, en la cabecera
  `Remaining-request-endpoint`: empieza en dieciséis, baja de uno en uno y
  cuando se acaba contesta 429 hasta el minuto siguiente. Medido a mano:

      t=10s → quedan 15    t=40s → quedan 12
      t=20s → quedan 14    t=50s → quedan 11
      t=30s → quedan 13    t=60s → 429, y acto seguido vuelta a 15

  Con el mapa del Levante son catorce municipios y cada uno son DOS peticiones
  —la que pide la URL temporal y la que trae los datos—, o sea veintiocho: de
  dos en dos en paralelo, ocho de los catorce volvían con 429.

  Así que ninguna petición sale por su cuenta. Todas pasan por esta cola, que
  las pone en fila y deja hueco entre una y la siguiente, y además mira lo que
  queda de cupo: si baja del mínimo, espera al minuto siguiente en vez de
  gastar el último y comerse el 429. Sale una barrida completa por minuto
  largo, que para una predicción que dura el día entero sobra.
*/
const MINUTO_MS = 60_000;
/*
  Dieciséis por minuto son una cada 3,75 s. Se va justo por debajo.

  Con hueco de segundo y medio se gastaba la hucha en veinticuatro segundos y
  el resto del minuto se pasaba castigado: la barrida entera tardaba dos
  minutos y medio a base de arrancones y esperas. Yendo al paso que AEMET
  reparte no hay ni un 429 y las veintiocho peticiones salen en menos de dos
  minutos. Más despacio es antes.
*/
const HUECO_MS = 3_900;
/** Con menos de esto en la hucha, se espera al minuto siguiente. */
const CUPO_MINIMO = 2;

let carril: Promise<unknown> = Promise.resolve();
let ultimaSalida = 0;
let cupoRestante = Number.POSITIVE_INFINITY;

/**
 * Hasta cuándo AEMET nos tiene cortados.
 *
 * Tras un 429 no se hace esperar a nadie dentro de la cola: se apunta la hora
 * y las peticiones que lleguen mientras tanto fallan al momento. Así la
 * cabecera de la web enseña su último valor bueno sin quedarse un minuto
 * colgada esperando turno detrás de la barrida del mapa.
 */
let cortadoHasta = 0;

const dormir = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

/** Lo que falta para que AEMET vuelva a atender, en ms. Cero si atiende ya. */
export const esperaAemetMs = (): number => Math.max(0, cortadoHasta - Date.now());

function enCola<T>(tarea: () => Promise<T>): Promise<T> {
  const turno = carril.then(async () => {
    if (Date.now() < cortadoHasta) throw new ErrorAemet(429);

    const falta = ultimaSalida + HUECO_MS - Date.now();
    if (falta > 0) await dormir(falta);

    // Queda poco cupo: mejor esperar al reparto siguiente que gastar el último.
    if (cupoRestante <= CUPO_MINIMO) {
      await dormir(MINUTO_MS - (Date.now() % MINUTO_MS) + 500);
      cupoRestante = Number.POSITIVE_INFINITY;
    }

    ultimaSalida = Date.now();
    return tarea();
  });
  // El carril no se corta si una petición falla: la siguiente sigue su turno.
  carril = turno.catch(() => undefined);
  return turno;
}

export type IconoTiempo = 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';

export interface DiaTiempo {
  fecha: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: IconoTiempo;
  lluvia: number | null;
}

export interface Tiempo {
  municipio: string;
  /** Código INE. Hace falta para cruzar con el mapa del Levante. */
  codigo?: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  /** Clave simplificada para elegir icono. */
  icono: IconoTiempo;
  /* Lo de abajo sólo lo usa la ficha del municipio; la cabecera se queda
     con la máxima, la mínima y el icono. */
  lluvia?: number | null;
  vientoKmh?: number | null;
  vientoDireccion?: string | null;
  humedadMax?: number | null;
  humedadMin?: number | null;
  sensacionMax?: number | null;
  sensacionMin?: number | null;
  uvMax?: number | null;
  proximos?: DiaTiempo[];
  actualizado: string;
}

/**
 * Por qué no hay predicción.
 *
 * Se devuelve al cliente porque «vacío» puede significar cosas muy distintas
 * —falta la clave, AEMET la rechaza, AEMET no responde— y desde fuera no había
 * manera de distinguirlas: las tres daban exactamente la misma respuesta.
 * No lleva nada secreto: ni la clave ni la URL, sólo el código de estado.
 */
export type MotivoSinTiempo = 'sin-clave' | 'aemet-rechaza' | 'aemet-sin-datos' | 'aemet-caido';

export interface ResultadoTiempo {
  tiempo: Tiempo | null;
  motivo?: MotivoSinTiempo;
  /** Detalle corto para diagnosticar. Nunca incluye la clave. */
  detalle?: string;
}

/*
  Una entrada de caché POR MUNICIPIO.

  Antes era una sola, con el código al lado para no servir la predicción de un
  pueblo cuando pedían la de otro. Bastaba mientras la web preguntaba por uno.
  Con el mapa del Levante son catorce, y con una sola entrada cada consulta
  echaría a la anterior: catorce llamadas a AEMET por visita, que limita el uso
  por clave y acabaría cortándonos.
*/
const cache = new Map<string, { valor: Tiempo; expira: number }>();

interface RespuestaInicial {
  estado: number;
  datos?: string;
  descripcion?: string;
}

interface DiaAemet {
  fecha: string;
  temperatura?: { maxima?: number; minima?: number };
  estadoCielo?: Array<{ value?: string; descripcion?: string; periodo?: string }>;
  probPrecipitacion?: Array<{ value?: number; periodo?: string }>;
  humedadRelativa?: { maxima?: number; minima?: number };
  viento?: FranjaViento[];
  sensTermica?: { maxima?: number; minima?: number };
  uvMax?: number;
}

/** Error de AEMET con su código de estado, para poder distinguir causas. */
class ErrorAemet extends Error {
  constructor(readonly estado: number) {
    super(`AEMET respondió ${estado}`);
  }
}

async function unaVez<T>(url: string): Promise<T> {
  const respuesta = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  // AEMET dice en cada respuesta cuánto cupo queda; se hace caso.
  const queda = Number(respuesta.headers.get('Remaining-request-endpoint'));
  if (Number.isFinite(queda)) cupoRestante = queda;

  if (respuesta.status === 429) {
    cortadoHasta = Date.now() + MINUTO_MS - (Date.now() % MINUTO_MS) + 1_000;
    cupoRestante = 0;
    throw new ErrorAemet(429);
  }
  if (!respuesta.ok) throw new ErrorAemet(respuesta.status);
  return (await respuesta.json()) as T;
}

/**
 * Una petición a AEMET: por la cola, y con un segundo intento si se cae.
 *
 * El reintento es por el 500: la URL temporal del segundo paso falla sola de
 * vez en cuando y a la siguiente va bien. El 429 no se reintenta aquí —hay
 * que esperar al minuto siguiente y eso no se hace dentro de la cola—, de él
 * se encarga la barrida del mapa, que sabe esperar.
 */
async function pedir<T>(url: string): Promise<T> {
  return enCola(async () => {
    try {
      return await unaVez<T>(url);
    } catch (error) {
      const pasajero = error instanceof ErrorAemet && error.estado >= 500;
      if (!pasajero) throw error;
      await dormir(1_500);
      ultimaSalida = Date.now();
      return unaVez<T>(url);
    }
  });
}

/**
 * Lo que haya en caché de un municipio, sin llamar a AEMET.
 *
 * Lo usa el mapa del Levante para servir al momento lo que ya tiene mientras
 * el resto se va rellenando por detrás. Devuelve también si está fresco, que
 * es lo que decide si hay que volver a preguntar.
 */
export function tiempoEnCache(codigo: string): { valor: Tiempo; fresco: boolean } | null {
  const guardado = cache.get(codigo);
  if (!guardado) return null;
  return { valor: guardado.valor, fresco: guardado.expira > Date.now() };
}

/*
  AEMET da viento y lluvia por FRANJAS, y las mete todas en la misma lista:
  el resumen del día (`00-24`), las dos mitades, y las cuatro de seis horas.
  Y en el día en curso las franjas ya pasadas —incluido el resumen— vienen
  vacías. Para Mojácar, hoy:

      viento: 00-24 «» 0    00-12 «» 0    12-24 «E» 15    06-12 «E» 15 …
      lluvia: 00-24   0     00-12   0     12-24    5      12-18    5  …

  Coger la primera de la lista, que es lo que se hacía, devolvía el resumen
  vacío: los catorce municipios salían con «0 km/h» y sin lluvia un día en que
  soplaba levante de quince y había un 5%. Por eso cada uno tiene su regla.
*/

interface FranjaViento {
  direccion?: string;
  velocidad?: number;
  periodo?: string;
}

/**
 * El viento del día: el resumen si trae algo, y si no el más fuerte del día.
 *
 * Se exige DIRECCIÓN además de velocidad, porque la franja vacía también trae
 * `velocidad: 0` y por el número solo no se distingue de una calma de verdad
 * —que AEMET escribe con dirección «C»—.
 */
function vientoDelDia(franjas?: FranjaViento[]): FranjaViento | null {
  const conDato = (franjas ?? []).filter(
    (v) => typeof v.velocidad === 'number' && v.direccion && v.direccion.trim()
  );
  if (conDato.length === 0) return null;
  return (
    conDato.find((v) => v.periodo === '00-24') ??
    conDato.reduce((a, b) => ((b.velocidad ?? 0) > (a.velocidad ?? 0) ? b : a))
  );
}

/**
 * La probabilidad de lluvia del día: la mayor de todas las franjas.
 *
 * Aquí no se puede distinguir la franja vacía de un 0 de verdad, las dos son
 * `value: 0`. Pero como las franjas se solapan con el resumen, la mayor de
 * todas es la del día, venga del resumen o de una tarde suelta.
 */
function lluviaDelDia(franjas?: Array<{ value?: number }>): number | null {
  const valores = (franjas ?? []).map((p) => p.value).filter((v): v is number => typeof v === 'number');
  return valores.length > 0 ? Math.max(...valores) : null;
}

/**
 * Traduce la descripción de AEMET a una de las seis familias de icono.
 * Sus textos son muy variados ("Nuboso con lluvia escasa", "Intervalos
 * nubosos con tormenta"…), así que se busca por palabras clave y en orden de
 * prioridad: lo más severo manda.
 */
function elegirIcono(descripcion: string): Tiempo['icono'] {
  const t = descripcion.toLowerCase();
  if (t.includes('tormenta')) return 'tormenta';
  if (t.includes('nieve') || t.includes('nevada')) return 'nieve';
  if (t.includes('lluvia') || t.includes('chubasco') || t.includes('llovizna')) return 'lluvia';
  if (t.includes('niebla') || t.includes('bruma') || t.includes('calima')) return 'niebla';
  if (t.includes('nub') || t.includes('cubierto')) return 'nubes';
  return 'sol';
}

export async function obtenerTiempo(municipio?: string): Promise<ResultadoTiempo> {
  /*
    Se recorta la clave: al pegarla en el panel de Vercel es fácil arrastrar un
    salto de línea o un espacio al final, y sin recortar acababa codificado
    como %0A dentro de la URL y AEMET devolvía 401 sin más explicación.
  */
  const clave = env('AEMET_API_KEY')?.trim();
  if (!clave) return { tiempo: null, motivo: 'sin-clave' };

  const codigo = (municipio || env('AEMET_MUNICIPIO') || MUNICIPIO_POR_DEFECTO).trim();

  const guardado = cache.get(codigo);
  if (guardado && guardado.expira > Date.now()) return { tiempo: guardado.valor };

  try {
    /*
      Los dos pasos van juntos, y si el segundo sale en blanco se repiten los
      DOS. La URL de `datos` es de un solo uso y de vida corta: de vez en
      cuando devuelve un cuerpo que no es la predicción, y entonces no sirve de
      nada volver a pedir esa misma URL —hay que pedir otra—. Le pasó a Lubrín
      una vez y se quedó sin su hueco en el mapa mientras los otros trece
      estaban puestos; consultado a mano un segundo después, respondía bien.
    */
    let registro: { nombre?: string; prediccion?: { dia?: DiaAemet[] } } | undefined;
    let hoy: DiaAemet | undefined;

    for (let intento = 0; intento < 2 && !hoy; intento += 1) {
      if (intento > 0) await dormir(1_500);

      const inicial = await pedir<RespuestaInicial>(
        `https://opendata.aemet.es/opendata/api/prediccion/especifica/municipio/diaria/${encodeURIComponent(codigo)}?api_key=${encodeURIComponent(clave)}`
      );
      if (!inicial.datos) {
        throw new Error(inicial.descripcion ?? 'AEMET no devolvió la URL de datos');
      }

      // Segundo paso: la URL temporal con la predicción de verdad.
      const cuerpo = await pedir<Array<{ nombre?: string; prediccion?: { dia?: DiaAemet[] } }>>(
        inicial.datos
      );

      registro = Array.isArray(cuerpo) ? cuerpo[0] : undefined;
      hoy = registro?.prediccion?.dia?.[0];
    }

    if (!hoy) throw new Error('La predicción no trae datos de hoy');

    /*
      El estado del cielo viene por franjas horarias. Se toma la primera con
      descripción: las primeras entradas del día suelen venir vacías porque
      corresponden a horas ya pasadas.
    */
    const cielo = hoy.estadoCielo?.find((e) => e.descripcion && e.descripcion.trim())?.descripcion ?? null;

    const lluvia = lluviaDelDia(hoy.probPrecipitacion);
    const viento = vientoDelDia(hoy.viento);

    const valor: Tiempo = {
      municipio: registro?.nombre ?? 'Almería',
      codigo,
      maxima: hoy.temperatura?.maxima ?? null,
      minima: hoy.temperatura?.minima ?? null,
      cielo,
      icono: elegirIcono(cielo ?? ''),
      lluvia,
      vientoKmh: viento?.velocidad ?? null,
      vientoDireccion: viento?.direccion ?? null,
      humedadMax: hoy.humedadRelativa?.maxima ?? null,
      humedadMin: hoy.humedadRelativa?.minima ?? null,
      sensacionMax: hoy.sensTermica?.maxima ?? null,
      sensacionMin: hoy.sensTermica?.minima ?? null,
      uvMax: hoy.uvMax ?? null,
      /* Los próximos días, para la ficha. Sin el de hoy, que ya va arriba. */
      proximos: (registro?.prediccion?.dia ?? []).slice(1, 5).map((d) => ({
        fecha: d.fecha,
        maxima: d.temperatura?.maxima ?? null,
        minima: d.temperatura?.minima ?? null,
        cielo: d.estadoCielo?.find((e) => e.descripcion && e.descripcion.trim())?.descripcion ?? null,
        icono: elegirIcono(
          d.estadoCielo?.find((e) => e.descripcion && e.descripcion.trim())?.descripcion ?? ''
        ),
        lluvia: lluviaDelDia(d.probPrecipitacion),
      })),
      actualizado: new Date().toISOString(),
    };

    cache.set(codigo, { valor, expira: Date.now() + CACHE_MS });
    return { tiempo: valor };
  } catch (error) {
    const mensaje = (error as Error).message;
    console.warn('[tiempo] No se pudo consultar AEMET:', mensaje);

    /*
      Se conserva el último valor bueno aunque haya caducado: mejor una
      temperatura de hace una hora que un hueco en la cabecera. Sólo si es del
      mismo municipio: enseñar el de otro pueblo sería peor que no enseñar nada.
    */
    const caducado = cache.get(codigo);
    if (caducado) return { tiempo: caducado.valor };

    /*
      401 y 403 significan que la clave no vale: o está mal copiada, o no se
      confirmó el correo con el que AEMET la activa. 429 es tope de peticiones.
      Distinguirlos ahorra horas de mirar dónde está el fallo.
    */
    const motivo: MotivoSinTiempo =
      error instanceof ErrorAemet
        ? error.estado === 401 || error.estado === 403
          ? 'aemet-rechaza'
          : 'aemet-caido'
        : 'aemet-sin-datos';

    return { tiempo: null, motivo, detalle: mensaje };
  }
}
