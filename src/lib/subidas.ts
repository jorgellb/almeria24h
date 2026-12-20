/**
 * Ficheros de la biblioteca de cms (`wp-content/uploads/<año>/<mes>/<fichero>`) que
 * la web sirve como suyos, trayéndolos de cms por dentro:
 *
 *   · `/pdf/…`: los PDF de los libros de feria. El visor los pide a trozos desde el
 *     navegador y la política de contenido solo deja conectar con la propia web.
 *   · `/audio/…`: los audios del texto de las noticias (20-dic). Iban directos a cms y,
 *     con el bloqueo de LaLiga a las IP de Cloudflare, la web se sirve sin Cloudflare y
 *     abre, pero cms sigue detrás de él y sus audios no sonaban. Por la propia web suenan
 *     mientras la web abra, y cms no tiene que abrirse a nadie.
 *
 * Solo año, mes y un nombre sin carpetas con la extensión de su clase: ni otros
 * ficheros de cms ni de otro sitio. Sin dependencias: se prueba suelto
 * (scripts/probar-subidas.mjs, scripts/probar-flipbook.mjs).
 */

export type ClaseDeSubida = 'pdf' | 'audio';

const EXTENSIONES: Record<ClaseDeSubida, RegExp> = {
  pdf: /\.pdf$/i,
  audio: /\.(?:mp3|m4a|ogg|oga|opus|wav|aac)$/i,
};

/** Año, mes y un nombre de fichero sin carpetas (sin el punto delante). */
const RUTA = /^(\d{4})\/(\d{2})\/([\p{L}\p{N}_-][\p{L}\p{N}._-]*)$/u;

function decodificar(texto: string): string | null {
  try {
    return decodeURIComponent(texto);
  } catch {
    return null;
  }
}

/** `2026/11/a.pdf` → sus tres partes, ya decodificadas, si es de la clase; si no, null. */
function partes(ruta: string, clase: ClaseDeSubida): [string, string, string] | null {
  const casa = RUTA.exec(ruta);
  return casa && EXTENSIONES[clase].test(casa[3]) ? [casa[1], casa[2], casa[3]] : null;
}

/** La dirección propia (`/pdf/…`, `/audio/…`) de un fichero de la biblioteca de cms, o null. */
export function rutaPropia(url: string, cms: string, clase: ClaseDeSubida): string | null {
  let destino: URL;
  try {
    destino = new URL(url);
  } catch {
    return null;
  }
  const base = new URL(cms.replace(/\/+$/, '') + '/');
  if (destino.origin !== base.origin || destino.search || destino.hash) return null;
  const prefijo = base.pathname + 'wp-content/uploads/';
  if (!destino.pathname.startsWith(prefijo)) return null;
  const ruta = decodificar(destino.pathname.slice(prefijo.length));
  const trozos = ruta === null ? null : partes(ruta, clase);
  return trozos && `/${clase}/${trozos[0]}/${trozos[1]}/${encodeURIComponent(trozos[2])}`;
}

/** La ruta en cms (`wp-content/uploads/…`) de lo que se pide en `/pdf/…` o `/audio/…`, o null. */
export function subidaDe(ruta: string | undefined, clase: ClaseDeSubida): string | null {
  // Por si llega tal cual se pidió (`Hu%C3%A9rcal.pdf`) y no decodificada.
  const limpia = ruta ? decodificar(ruta) : null;
  const trozos = limpia ? partes(limpia, clase) : null;
  return trozos && `wp-content/uploads/${trozos[0]}/${trozos[1]}/${encodeURIComponent(trozos[2])}`;
}
