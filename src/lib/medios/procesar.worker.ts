/// <reference lib="webworker" />
import { leerExif, EXIF_VACIO, type DatosExif } from './exif';
import { huellaDe, type ImagenCruda } from './huella';
import { colorDominante } from './color';
import { nombreConFormato, type MedioProcesado, type Opciones } from './procesar';
import { estampar } from './marcaAgua';

/**
 * El trabajo pesado, fuera del hilo que pinta el panel.
 *
 * Aquí no hay nada de interfaz: entra un fichero, sale procesado. Todo lo que
 * decide qué se hace está en `procesar.ts`.
 */

declare const self: DedicatedWorkerGlobalScope;

interface Encargo {
  fichero: File;
  indice: number;
  opciones: Opciones;
  /*
    Medir y nada más: ni girar, ni reducir, ni recomprimir.

    Lo usa el relleno del archivo. Las 1.367 fotos que ya están NO deben
    tocarse: sólo hay que calcularles la huella y el color que les faltan. Con
    la tubería completa se recomprimirían 1.367 fotos publicadas para tirar el
    resultado, que es trabajo inútil y riesgo de estropear lo que ya está bien.
  */
  soloMedir?: boolean;
}

/* Se comprueba UNA vez si el navegador sabe escribir AVIF. Chrome sí; otros
   devuelven un PNG disfrazado, que pesaría más que el original. */
let sabeAvif: boolean | null = null;

async function compruebaAvif(): Promise<boolean> {
  if (sabeAvif !== null) return sabeAvif;
  try {
    const lienzo = new OffscreenCanvas(2, 2);
    lienzo.getContext('2d')!.fillRect(0, 0, 2, 2);
    const blob = await lienzo.convertToBlob({ type: 'image/avif', quality: 0.8 });
    sabeAvif = blob.type === 'image/avif';
  } catch {
    sabeAvif = false;
  }
  return sabeAvif;
}

/** Reduce a un tamaño manejable para medir huella y color, no para publicar. */
function paraMedir(bitmap: ImageBitmap): ImagenCruda {
  const lado = 128;
  const k = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));

  const lienzo = new OffscreenCanvas(w, h);
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** Huella y color de una imagen, sin tocarla. */
async function medir(fichero: File): Promise<MedioProcesado> {
  const bitmap = await createImageBitmap(await fichero.arrayBuffer().then(
    (b) => new Blob([b], { type: fichero.type })
  ), { imageOrientation: 'from-image' });

  const muestra = paraMedir(bitmap);
  const resultado: MedioProcesado = {
    /* No hay fichero nuevo que subir: el que hay se queda como está. El blob va
       vacío para no arrastrar megas por el paso de mensajes del worker. */
    blob: new Blob([]),
    nombre: fichero.name,
    ancho: bitmap.width,
    alto: bitmap.height,
    bytes: fichero.size,
    bytesOriginales: fichero.size,
    exif: EXIF_VACIO,
    huella: huellaDe(muestra),
    color: colorDominante(muestra),
    ahorro: 0,
    marcada: false,
  };
  bitmap.close();
  return resultado;
}

async function procesar({ fichero, opciones }: Encargo): Promise<MedioProcesado> {
  const bytesOriginales = fichero.size;
  const original = await fichero.arrayBuffer();

  /* El EXIF se lee del ORIGINAL y antes de tocar nada: a partir del decodificado
     ya no existe, porque un canvas sólo guarda píxeles. */
  let exif: DatosExif = EXIF_VACIO;
  try {
    exif = leerExif(original);
  } catch {
    /* EXIF ilegible no es motivo para no subir la foto. */
  }

  /*
    `imageOrientation: 'from-image'` aplica el giro que pide la cámara ANTES de
    que perdamos el EXIF. Sin esto, las fotos hechas en vertical con el móvil
    —que se guardan apaisadas con una etiqueta de «gírame»— se publicarían
    tumbadas, y el fallo aparecería sólo en algunos móviles, que es de los que
    más cuesta reproducir.
  */
  const bitmap = await createImageBitmap(new Blob([original], { type: fichero.type }), {
    imageOrientation: 'from-image',
  });

  const medida = paraMedir(bitmap);
  const huella = huellaDe(medida);
  const color = colorDominante(medida);

  /* Se guardan antes de cerrar el bitmap: `close()` deja su ancho y su alto a
     cero, y más abajo hacen falta para el caso en que se conserve el original. */
  const anchoOriginal = bitmap.width;
  const altoOriginal = bitmap.height;

  const mayor = Math.max(anchoOriginal, altoOriginal);
  const k = Math.min(1, opciones.maxLado / mayor);
  const ancho = Math.max(1, Math.round(anchoOriginal * k));
  const alto = Math.max(1, Math.round(altoOriginal * k));

  const lienzo = new OffscreenCanvas(ancho, alto);
  const ctx = lienzo.getContext('2d')!;
  /* Suavizado en alta: reducir sin él deja los bordes dentados, y en una foto
     de prensa eso se ve. */
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, ancho, alto);
  bitmap.close();

  /* Sobre el tamaño YA final: ver el comentario de marcaAgua.ts sobre por qué
     marcar antes de reducir deja el logotipo ilegible en las fotos pequeñas. */
  const marcada = opciones.marcaAgua
    ? await estampar(ctx, ancho, alto, opciones.marcaAgua)
    : false;

  let tipo = 'image/webp';
  if (opciones.formato === 'avif' && (await compruebaAvif())) tipo = 'image/avif';
  else if (opciones.formato === 'original') tipo = fichero.type === 'image/png' ? 'image/png' : 'image/jpeg';

  let blob = await lienzo.convertToBlob({ type: tipo, quality: opciones.calidad });

  /*
    Si lo procesado pesa MÁS que el original, se conserva el original.
    Pasa de verdad: una foto ya optimizada, o un PNG de un gráfico con cuatro
    colores planos, engordan al pasar por WebP con pérdida. Subir la versión
    peor y más pesada sería exactamente lo contrario de lo que hace esto.

    Sólo se puede conservar si no había nada sensible dentro: si llevaba GPS,
    manda la limpieza aunque cueste algún byte.
  */
  /* Con marca de agua NUNCA se conserva el original: el original no la lleva,
     y devolverlo por pesar menos sería publicar la foto sin marcar. */
  const conservarOriginal =
    !marcada && blob.size >= bytesOriginales && !exif.gps && k === 1;

  if (conservarOriginal) {
    blob = new Blob([original], { type: fichero.type });
    tipo = fichero.type;
  }

  return {
    blob,
    nombre: nombreConFormato(fichero.name, tipo),
    ancho: conservarOriginal ? anchoOriginal : ancho,
    alto: conservarOriginal ? altoOriginal : alto,
    bytes: blob.size,
    bytesOriginales,
    exif,
    huella,
    color,
    ahorro: bytesOriginales > 0 ? 1 - blob.size / bytesOriginales : 0,
    marcada,
  };
}

self.onmessage = async (evento: MessageEvent<Encargo>) => {
  const { indice, soloMedir } = evento.data;
  try {
    const resultado = soloMedir
      ? await medir(evento.data.fichero)
      : await procesar(evento.data);
    self.postMessage({ ok: true, indice, resultado });
  } catch (error) {
    self.postMessage({ ok: false, indice, motivo: (error as Error).message });
  }
};
