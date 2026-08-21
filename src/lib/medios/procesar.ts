import type { DatosExif } from './exif';
import type { ColorDominante } from './color';
import type { OpcionesMarca } from './marcaAgua';

/**
 * Tubería de preparación de una foto, ANTES de que salga del navegador.
 *
 * Es el cambio de fondo respecto a WordPress, donde se sube el fichero tal cual
 * y el servidor hace el trabajo. Aquí una foto de 12 MB del móvil se decodifica,
 * se gira, se reduce, se recomprime y se mide en la máquina del periodista, y al
 * servidor llegan 400 KB ya limpios. Tres cosas se ganan de golpe:
 *
 *  · La subida por 4G desde un pueblo pasa de un minuto a tres segundos, que es
 *    la diferencia entre publicar desde el sitio o esperar a volver.
 *  · El servidor no dedica ni un ciclo a procesar imágenes: sigue siendo un
 *    contenedor pequeño sirviendo un periódico.
 *  · LOS DATOS GPS NO LLEGAN A SALIR DEL MÓVIL. Esto no es optimización, es lo
 *    que separa proteger una fuente de confiar en que el servidor la proteja.
 *
 * El trabajo va en un Worker (`procesar.worker.ts`): decodificar y recomprimir
 * una foto grande bloquea el hilo cerca de un segundo, y hacerlo en el principal
 * congela el panel entero mientras se sube una tanda de veinte.
 */

/** Lo que se le pide a la tubería. */
export interface Opciones {
  /** Lado mayor máximo. Por encima, se reduce. */
  maxLado: number;
  /** Calidad de recompresión, de 0 a 1. */
  calidad: number;
  /** A qué formato se convierte. `original` sólo reduce y recomprime. */
  formato: 'webp' | 'avif' | 'original';
  /** Logotipo estampado sobre la foto. Sin esto, no se marca. */
  marcaAgua?: OpcionesMarca;
}

/**
 * Valores de partida.
 *
 * 2560 px de lado mayor es de sobra para un periódico: la foto más grande que
 * publica el diario ocupa 1200 px de ancho, y el doble deja margen para que
 * maquetación recorte sin quedarse corta. Subir originales de 6000 px llena el
 * volumen sin que nadie vea la diferencia.
 *
 * 0,82 de calidad en WebP es el punto donde deja de notarse a simple vista y el
 * peso ya ha bajado un orden de magnitud.
 */
export const POR_DEFECTO: Opciones = { maxLado: 2560, calidad: 0.82, formato: 'webp' };

export interface MedioProcesado {
  /** El fichero listo para subir. */
  blob: Blob;
  /** Nombre con la extensión que le toca al formato nuevo. */
  nombre: string;
  ancho: number;
  alto: number;
  bytes: number;
  bytesOriginales: number;
  /** Lo que llevaba dentro el original. Se enseña; no se sube. */
  exif: DatosExif;
  /** Huella perceptual, para avisar de duplicados. */
  huella: string;
  color: ColorDominante;
  /** Cuánto se ha ahorrado, de 0 a 1. */
  ahorro: number;
  /** Si se llegó a estampar el logotipo (puede pedirse y no encontrarse). */
  marcada: boolean;
}

export interface FalloProceso {
  nombre: string;
  motivo: string;
}

/** Formatos que la tubería sabe abrir. Los demás se suben sin tocar. */
export const PROCESABLES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

export const esProcesable = (fichero: File): boolean => PROCESABLES.has(fichero.type);

/** Extensión que corresponde a cada formato de salida. */
export function nombreConFormato(nombre: string, tipo: string): string {
  const base = nombre.replace(/\.[^.]+$/, '');
  const ext = tipo === 'image/webp' ? 'webp' : tipo === 'image/avif' ? 'avif' : (nombre.split('.').pop() ?? 'jpg');
  return `${base}.${ext}`;
}

type Respuesta =
  | { ok: true; indice: number; resultado: MedioProcesado }
  | { ok: false; indice: number; motivo: string };

/**
 * Procesa una tanda de ficheros y va avisando de cada uno según termina.
 *
 * Se informa uno a uno y no al final a propósito: con veinte fotos, una barra
 * que no se mueve durante medio minuto parece que se ha colgado, y quien lo mira
 * vuelve a pulsar el botón.
 */
export function procesarTanda(
  ficheros: File[],
  opciones: Opciones,
  alTerminarUno: (indice: number, resultado: MedioProcesado | null, motivo?: string) => void
): Promise<void> {
  if (ficheros.length === 0) return Promise.resolve();

  return new Promise((resolver) => {
    /*
      El Worker se crea con `new URL(..., import.meta.url)`: así lo empaqueta
      Vite y se sirve desde /_astro/, que la política de contenido admite por
      `'self'`. Creado desde un blob: también funcionaría —está permitido— pero
      dependería de que ese permiso siga ahí, y un fichero de verdad no depende
      de nada.
    */
    const worker = new Worker(new URL('./procesar.worker.ts', import.meta.url), { type: 'module' });

    let pendientes = ficheros.length;

    worker.onmessage = (evento: MessageEvent<Respuesta>) => {
      const datos = evento.data;
      if (datos.ok) alTerminarUno(datos.indice, datos.resultado);
      else alTerminarUno(datos.indice, null, datos.motivo);

      if (--pendientes === 0) {
        worker.terminate();
        resolver();
      }
    };

    worker.onerror = (evento) => {
      /* Si el Worker se cae entero, no se puede dejar la subida colgada: se da
         cada fichero por no procesado y el panel los subirá sin tocar. */
      const motivo = evento.message || 'el procesador de imágenes falló';
      for (let i = 0; i < ficheros.length; i++) alTerminarUno(i, null, motivo);
      worker.terminate();
      resolver();
    };

    ficheros.forEach((fichero, indice) => {
      worker.postMessage({ fichero, indice, opciones });
    });
  });
}
