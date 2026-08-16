import { MUNICIPIOS_LEVANTE } from '../data/levante';
import type { DiaTiempo, IconoTiempo, Tiempo } from './tiempo';

/**
 * La predicción de los catorce municipios, en UNA sola petición.
 *
 * POR QUÉ SE CAMBIA DE PROVEEDOR. Con AEMET esto no funcionaba: su API va en
 * dos pasos —primero da una URL y luego se descarga— así que catorce municipios
 * son veintiocho peticiones, y sólo admite dieciséis por minuto y punto final.
 * Se montó una cola a cuentagotas, una cada cuatro segundos, y aun así el mapa
 * llegaba a producción con UNO de catorce y el registro lleno de «AEMET
 * respondió 429». No era un fallo de programación: era pedirle a esa API algo
 * que no puede dar.
 *
 * Open-Meteo devuelve los catorce DE UNA VEZ, porque admite varias coordenadas
 * en la misma llamada: 14 KB en poco más de un segundo. Sin clave, sin registro
 * y sin cupo por minuto. Y con eso desaparece toda la maquinaria que hacía
 * falta para sortear el límite: la cola, los reintentos escalonados, el mapa
 * rellenándose a trozos y el navegador preguntando cada tres segundos.
 *
 * Lo que se pierde: AEMET es el servicio meteorológico del Estado y su
 * predicción por municipio es la oficial. Open-Meteo es un modelo global
 * interpolado. Para decir si mañana hace 32 o 34 grados en Vera, sirve; si
 * algún día hiciera falta la predicción oficial —un aviso por temporal, por
 * ejemplo—, eso hay que ir a buscarlo a AEMET aparte y con calma, no en catorce
 * peticiones seguidas mientras alguien mira el mapa.
 */

const API = 'https://api.open-meteo.com/v1/forecast';

/** Cuánto vale la predicción antes de volver a pedirla. */
const FRESCURA_MS = 30 * 60 * 1000;

let cache: { valor: Tiempo[]; en: number } | null = null;
let enVuelo: Promise<Tiempo[]> | null = null;

/**
 * Los códigos de tiempo de la OMM, que es lo que devuelve Open-Meteo.
 *
 * Se traducen a las seis familias de icono que ya usa el mapa y a un texto en
 * español. La tabla es la de la OMM, no una interpretación: 0 es cielo
 * despejado, 45 y 48 niebla, la serie 60 lluvia, la 70 nieve, la 80 chubascos y
 * la 95 tormenta.
 */
const CODIGOS: Record<number, { cielo: string; icono: IconoTiempo }> = {
  0: { cielo: 'Despejado', icono: 'sol' },
  1: { cielo: 'Poco nuboso', icono: 'sol' },
  2: { cielo: 'Parcialmente nuboso', icono: 'nubes' },
  3: { cielo: 'Nuboso', icono: 'nubes' },
  45: { cielo: 'Niebla', icono: 'niebla' },
  48: { cielo: 'Niebla helada', icono: 'niebla' },
  51: { cielo: 'Llovizna débil', icono: 'lluvia' },
  53: { cielo: 'Llovizna', icono: 'lluvia' },
  55: { cielo: 'Llovizna intensa', icono: 'lluvia' },
  56: { cielo: 'Llovizna helada', icono: 'lluvia' },
  57: { cielo: 'Llovizna helada intensa', icono: 'lluvia' },
  61: { cielo: 'Lluvia débil', icono: 'lluvia' },
  63: { cielo: 'Lluvia', icono: 'lluvia' },
  65: { cielo: 'Lluvia fuerte', icono: 'lluvia' },
  66: { cielo: 'Lluvia helada', icono: 'lluvia' },
  67: { cielo: 'Lluvia helada fuerte', icono: 'lluvia' },
  71: { cielo: 'Nieve débil', icono: 'nieve' },
  73: { cielo: 'Nieve', icono: 'nieve' },
  75: { cielo: 'Nieve intensa', icono: 'nieve' },
  77: { cielo: 'Granos de nieve', icono: 'nieve' },
  80: { cielo: 'Chubascos débiles', icono: 'lluvia' },
  81: { cielo: 'Chubascos', icono: 'lluvia' },
  82: { cielo: 'Chubascos fuertes', icono: 'lluvia' },
  85: { cielo: 'Chubascos de nieve', icono: 'nieve' },
  86: { cielo: 'Chubascos de nieve fuertes', icono: 'nieve' },
  95: { cielo: 'Tormenta', icono: 'tormenta' },
  96: { cielo: 'Tormenta con granizo', icono: 'tormenta' },
  99: { cielo: 'Tormenta con granizo fuerte', icono: 'tormenta' },
};

/* Un código desconocido no se inventa: se deja sin texto y con nubes, que es
   lo menos comprometido de las seis familias. */
const traducir = (codigo: number | null | undefined) =>
  (codigo !== null && codigo !== undefined && CODIGOS[codigo]) || { cielo: null, icono: 'nubes' as const };

/** Los ocho rumbos, que es como se dice el viento en un parte. */
const RUMBOS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const rumbo = (grados: number | null | undefined) =>
  grados === null || grados === undefined ? null : RUMBOS[Math.round(grados / 45) % 8];

const redondear = (n: number | null | undefined) =>
  n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n);

interface RespuestaDia {
  time: string[];
  weather_code: (number | null)[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_probability_max: (number | null)[];
  wind_speed_10m_max: (number | null)[];
  wind_direction_10m_dominant: (number | null)[];
}

interface RespuestaSitio {
  daily?: RespuestaDia;
}

/**
 * Pide los catorce y los devuelve en el orden del mapa.
 *
 * Si la petición falla no se rompe nada: se devuelve lo último que hubiera en
 * caché aunque esté pasado, y sólo si nunca hubo nada se devuelve vacío. Un
 * mapa con la predicción de hace una hora es mejor que un mapa en blanco.
 */
export async function predecirLevante(): Promise<Tiempo[]> {
  const ahora = Date.now();
  if (cache && ahora - cache.en < FRESCURA_MS) return cache.valor;

  /* Si ya hay una petición en marcha, los demás esperan a ésa en vez de lanzar
     otra: con varias visitas a la vez se pedía lo mismo catorce veces. */
  if (enVuelo) return enVuelo;

  const lat = MUNICIPIOS_LEVANTE.map((m) => m.lat).join(',');
  const lon = MUNICIPIOS_LEVANTE.map((m) => m.lon).join(',');
  const url =
    `${API}?latitude=${lat}&longitude=${lon}` +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,' +
    'precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant' +
    '&timezone=Europe%2FMadrid&forecast_days=5';

  enVuelo = (async () => {
    try {
      /* Ocho segundos de tope: esto lo pide una página mientras alguien mira. */
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`Open-Meteo respondió ${r.status}`);

      const cuerpo = (await r.json()) as RespuestaSitio[] | RespuestaSitio;
      /* Con una sola coordenada devuelve un objeto; con varias, una lista. */
      const sitios = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
      if (sitios.length !== MUNICIPIOS_LEVANTE.length) {
        throw new Error(`Vinieron ${sitios.length} sitios y se pidieron ${MUNICIPIOS_LEVANTE.length}`);
      }

      const actualizado = new Date().toISOString();
      const valor = MUNICIPIOS_LEVANTE.map((m, i) => {
        const d = sitios[i]?.daily;
        const hoy = traducir(d?.weather_code?.[0]);

        const proximos: DiaTiempo[] = (d?.time ?? []).slice(1, 5).map((fecha, k) => {
          const j = k + 1;
          const t = traducir(d?.weather_code?.[j]);
          return {
            fecha,
            maxima: redondear(d?.temperature_2m_max?.[j]),
            minima: redondear(d?.temperature_2m_min?.[j]),
            cielo: t.cielo,
            icono: t.icono,
            lluvia: redondear(d?.precipitation_probability_max?.[j]),
          };
        });

        return {
          municipio: m.nombre,
          codigo: m.codigo,
          maxima: redondear(d?.temperature_2m_max?.[0]),
          minima: redondear(d?.temperature_2m_min?.[0]),
          cielo: hoy.cielo,
          icono: hoy.icono,
          lluvia: redondear(d?.precipitation_probability_max?.[0]),
          vientoKmh: redondear(d?.wind_speed_10m_max?.[0]),
          vientoDireccion: rumbo(d?.wind_direction_10m_dominant?.[0]),
          proximos,
          actualizado,
        } satisfies Tiempo;
      });

      cache = { valor, en: Date.now() };
      return valor;
    } catch (error) {
      console.error('[tiempo] No se pudo consultar Open-Meteo:', (error as Error).message);
      return cache?.valor ?? [];
    } finally {
      enVuelo = null;
    }
  })();

  return enVuelo;
}

/** Uno solo, para la cabecera. Sale de la misma petición que el mapa. */
export async function predecirMunicipio(codigo: string): Promise<Tiempo | null> {
  const todos = await predecirLevante();
  return todos.find((t) => t.codigo === codigo) ?? todos[0] ?? null;
}
