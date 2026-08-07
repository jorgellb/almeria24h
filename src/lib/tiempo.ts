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

export interface Tiempo {
  municipio: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  /** Clave simplificada para elegir icono. */
  icono: 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';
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
  La caché guarda el municipio al que corresponde. Sin eso, cambiar el
  municipio en el panel no surtía efecto hasta media hora después: la consulta
  miraba la caché antes de fijarse en qué código le estaban pidiendo y devolvía
  la predicción del municipio anterior.
*/
let cache: { codigo: string; valor: Tiempo; expira: number } | null = null;

interface RespuestaInicial {
  estado: number;
  datos?: string;
  descripcion?: string;
}

interface DiaAemet {
  fecha: string;
  temperatura?: { maxima?: number; minima?: number };
  estadoCielo?: Array<{ value?: string; descripcion?: string; periodo?: string }>;
}

/** Error de AEMET con su código de estado, para poder distinguir causas. */
class ErrorAemet extends Error {
  constructor(readonly estado: number) {
    super(`AEMET respondió ${estado}`);
  }
}

async function pedir<T>(url: string): Promise<T> {
  const respuesta = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!respuesta.ok) throw new ErrorAemet(respuesta.status);
  return (await respuesta.json()) as T;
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

  if (cache && cache.codigo === codigo && cache.expira > Date.now()) {
    return { tiempo: cache.valor };
  }

  try {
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

    const registro = cuerpo[0];
    const hoy = registro?.prediccion?.dia?.[0];
    if (!hoy) throw new Error('La predicción no trae datos de hoy');

    /*
      El estado del cielo viene por franjas horarias. Se toma la primera con
      descripción: las primeras entradas del día suelen venir vacías porque
      corresponden a horas ya pasadas.
    */
    const cielo = hoy.estadoCielo?.find((e) => e.descripcion && e.descripcion.trim())?.descripcion ?? null;

    const valor: Tiempo = {
      municipio: registro?.nombre ?? 'Almería',
      maxima: hoy.temperatura?.maxima ?? null,
      minima: hoy.temperatura?.minima ?? null,
      cielo,
      icono: elegirIcono(cielo ?? ''),
      actualizado: new Date().toISOString(),
    };

    cache = { codigo, valor, expira: Date.now() + CACHE_MS };
    return { tiempo: valor };
  } catch (error) {
    const mensaje = (error as Error).message;
    console.warn('[tiempo] No se pudo consultar AEMET:', mensaje);

    /*
      Se conserva el último valor bueno aunque haya caducado: mejor una
      temperatura de hace una hora que un hueco en la cabecera. Sólo si es del
      mismo municipio: enseñar el de otro pueblo sería peor que no enseñar nada.
    */
    if (cache?.codigo === codigo) return { tiempo: cache.valor };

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
