import { normalize, resolve, sep } from 'node:path';
import { stat } from 'node:fs/promises';
import episodios from '../data/podcast.json';
import { CARPETA } from './cms/medios';

/**
 * Los informativos de Radio Actualidad.
 *
 * Son 563 episodios que llevan años publicados y que están dados de alta en
 * Spotify, Apple y compañía. Esas plataformas no guardan el audio: guardan la
 * URL, y van a buscarla cada vez. El día que se apague el WordPress, si esas
 * URLs dejan de responder, los suscriptores pierden el archivo entero.
 *
 * De ahí que este módulo no invente nada: reproduce EXACTAMENTE las direcciones
 * que ya están publicadas.
 *
 *   · El identificador de cada episodio, que es el que llevan sus enlaces.
 *   · El `guid` del feed, tal cual. Si cambiara, las plataformas tratarían los
 *     últimos cincuenta como recién publicados y volverían a avisar a todos los
 *     suscriptores de episodios que ya oyeron. Eso no se arregla después.
 *   · La forma `/podcast-download/<id>/<slug>.mp3`, comprobada contra los
 *     cincuenta que expone el feed público: los cincuenta cuadran.
 *
 * Los ficheros viven en el mismo volumen que las imágenes, con la ruta que
 * tenían en WordPress —`2025/04/informativo-31-03-2025.mp3`—, así que el
 * archivo se puede rehacer desde el original sin traducir nada.
 */

export interface Episodio {
  id: number;
  slug: string;
  titulo: string;
  publicado: string | null;
  guid: string | null;
  /** Ruta dentro del volumen de medios. */
  ruta: string | null;
  /** «1:54:14», sólo la traen los cincuenta que expone el feed público. */
  duracion: string | null;
  descripcion: string;
}

export const EPISODIOS = episodios as Episodio[];

const POR_ID = new Map(EPISODIOS.map((e) => [e.id, e]));

export const episodioPorId = (id: number): Episodio | undefined => POR_ID.get(id);

/**
 * La ruta en disco de un episodio, o `null` si no vale.
 *
 * Misma comprobación que la biblioteca de medios: se RECHAZA lo que se salga
 * de la carpeta en vez de sanearlo. Un `..` bien colocado en una ruta que se
 * "limpia" acaba sirviendo ficheros del servidor.
 */
export function ficheroDe(ep: { ruta: string | null }): string | null {
  const relativa = ep.ruta;
  if (!relativa || relativa.includes('\0')) return null;
  if (relativa.startsWith('/') || relativa.includes('\\')) return null;
  if (relativa.split('/').some((t) => t === '..' || t === '.')) return null;

  const absoluta = resolve(CARPETA, normalize(relativa));
  if (!absoluta.startsWith(CARPETA + sep)) return null;
  return absoluta;
}

/** Cuánto ocupa, para el `length` del enclosure. `null` si aún no está. */
export async function bytesDe(ep: Episodio): Promise<number | null> {
  const fichero = ficheroDe(ep);
  if (!fichero) return null;
  try {
    const info = await stat(fichero);
    return info.isFile() ? info.size : null;
  } catch {
    return null;
  }
}
