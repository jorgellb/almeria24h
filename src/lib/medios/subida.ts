import { distancia, SON_LA_MISMA } from './huella';
import { esProcesable, procesarTanda, POR_DEFECTO, type MedioProcesado, type Opciones } from './procesar';
import { tieneDatosSensibles } from './exif';

/**
 * Lo que pasa entre soltar una foto y que salga publicada.
 *
 * Antes era directo: el fichero iba al servidor tal cual. Ahora hay un paso
 * intermedio en el navegador que mide, limpia y avisa, y ese paso ES la función:
 * lo que sube ya va reducido y sin GPS, y lo que no debería subirse —una foto
 * que ya está en el archivo— se dice ANTES, no después.
 *
 * La decisión de fondo: aquí no se descarta nada por cuenta propia. Se prepara,
 * se avisa y decide quien está subiendo. Un duplicado casi siempre es un
 * descuido, pero a veces es una versión mejor de la misma foto, y un programa
 * no puede saber cuál de las dos cosas es.
 */

export interface Preparado {
  /** Lo que se soltó. */
  original: File;
  /** Listo para subir; `null` si no se pudo procesar (se sube tal cual). */
  procesado: MedioProcesado | null;
  /** Por qué no se procesó, si es el caso. */
  motivo?: string;
  /** Ruta del fichero del archivo que parece el mismo. */
  duplicadoDe?: string;
  /** A cuántos bits de distancia está de ese fichero. Cuanto menos, más seguro. */
  distancia?: number;
  /** Si el original traía coordenadas o modelo de cámara dentro. */
  llevabaDatos: boolean;
  /** Lo marca quien sube: si queda en falso, no se envía. */
  subir: boolean;
}

interface HuellaConocida {
  ruta: string;
  huella: string;
}

/**
 * Las huellas del archivo, pedidas una vez por tanda.
 *
 * Si falla, se sigue sin detección de duplicados en vez de impedir la subida:
 * avisar es una ayuda, no un requisito, y quedarse sin poder publicar porque no
 * cargó una lista auxiliar sería el peor de los dos males en una redacción.
 */
async function huellasDelArchivo(): Promise<HuellaConocida[]> {
  try {
    const r = await fetch('/api/admin/medios?huellas=1');
    if (!r.ok) return [];
    const d = await r.json();
    return Array.isArray(d.huellas) ? d.huellas : [];
  } catch {
    return [];
  }
}

/** El fichero del archivo que más se parece a esta huella, si hay alguno. */
function buscarParecido(
  huella: string,
  conocidas: HuellaConocida[]
): { ruta: string; distancia: number } | null {
  if (!huella) return null;

  let mejor: { ruta: string; distancia: number } | null = null;
  for (const candidata of conocidas) {
    const d = distancia(huella, candidata.huella);
    if (d <= SON_LA_MISMA && (!mejor || d < mejor.distancia)) {
      mejor = { ruta: candidata.ruta, distancia: d };
      if (d === 0) break; // idéntica: no hay nada mejor que encontrar
    }
  }
  return mejor;
}

/**
 * Prepara una tanda: procesa, compara y devuelve el informe.
 *
 * `alAvanzar` se llama según van terminando para poder mover una barra. Con
 * veinte fotos de móvil son unos quince segundos, y sin señal de avance
 * cualquiera piensa que se ha colgado y vuelve a pulsar.
 */
export async function prepararTanda(
  ficheros: File[],
  alAvanzar?: (hechos: number, total: number) => void,
  opciones: Opciones = POR_DEFECTO
): Promise<Preparado[]> {
  const preparados: Preparado[] = ficheros.map((original) => ({
    original,
    procesado: null,
    llevabaDatos: false,
    subir: true,
  }));

  /* Lo que la tubería no sabe abrir —un audio, un PDF, un vídeo— pasa de largo
     y se sube tal cual. No es un error: es que no hay nada que procesar. */
  const procesables = ficheros.filter(esProcesable);

  if (procesables.length === 0) {
    alAvanzar?.(ficheros.length, ficheros.length);
    return preparados;
  }

  const conocidas = await huellasDelArchivo();

  let hechos = 0;
  await procesarTanda(procesables, opciones, (indice, resultado, motivo) => {
    const fichero = procesables[indice];
    const destino = preparados.find((p) => p.original === fichero);
    hechos += 1;
    alAvanzar?.(hechos, procesables.length);
    if (!destino) return;

    if (!resultado) {
      destino.motivo = motivo ?? 'no se pudo procesar';
      return;
    }

    destino.procesado = resultado;
    destino.llevabaDatos = tieneDatosSensibles(resultado.exif);

    const parecido = buscarParecido(resultado.huella, conocidas);
    if (parecido) {
      destino.duplicadoDe = parecido.ruta;
      destino.distancia = parecido.distancia;
      /* Un duplicado llega DESMARCADO. Es la diferencia entre avisar y estorbar:
         quien de verdad quiere subirlo lo vuelve a marcar de un clic, y quien
         no se había dado cuenta no lo sube por inercia. */
      destino.subir = false;
    }
  });

  return preparados;
}

/** El formulario que se manda al servidor, con las medidas junto a cada fichero. */
export function cuerpoDeSubida(preparados: Preparado[]): FormData {
  const cuerpo = new FormData();

  for (const p of preparados) {
    if (!p.subir) continue;

    if (p.procesado) {
      cuerpo.append('archivo', new File([p.procesado.blob], p.procesado.nombre, {
        type: p.procesado.blob.type,
      }));
      /*
        Del EXIF sólo viaja la CONSTANCIA de que lo había, nunca el dato. Las
        coordenadas se quedan en el navegador y ahí mueren: mandarlas «para el
        registro» sería reintroducir por la puerta de atrás justo lo que esta
        función existe para evitar.
      */
      cuerpo.append('meta', JSON.stringify({
        huella: p.procesado.huella,
        colorHex: p.procesado.color.hex,
        colorFamilia: p.procesado.color.familia,
        ancho: p.procesado.ancho,
        alto: p.procesado.alto,
        teniaExif: p.procesado.exif.etiquetas > 0,
        teniaGps: p.procesado.exif.gps !== null,
      }));
    } else {
      cuerpo.append('archivo', p.original);
      /* Sin medidas, pero el hueco se manda igual para que los dos campos
         sigan emparejados por posición. */
      cuerpo.append('meta', 'null');
    }
  }

  return cuerpo;
}

/** Resumen de una tanda, para enseñarlo de un vistazo. */
export function resumir(preparados: Preparado[]) {
  const marcados = preparados.filter((p) => p.subir);
  const procesados = preparados.filter((p) => p.procesado);

  const antes = procesados.reduce((s, p) => s + (p.procesado?.bytesOriginales ?? 0), 0);
  const despues = procesados.reduce((s, p) => s + (p.procesado?.bytes ?? 0), 0);

  return {
    total: preparados.length,
    marcados: marcados.length,
    duplicados: preparados.filter((p) => p.duplicadoDe).length,
    conDatos: preparados.filter((p) => p.llevabaDatos).length,
    fallidos: preparados.filter((p) => p.motivo).length,
    bytesAntes: antes,
    bytesDespues: despues,
    ahorro: antes > 0 ? 1 - despues / antes : 0,
  };
}
