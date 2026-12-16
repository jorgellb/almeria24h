/**
 * Los libros de las ferias (flipbooks): del PDF de cms a la dirección propia.
 *
 * El visor pide el PDF a trozos (Range) para no bajar entero uno de 50 MB, y lo
 * pide desde el navegador: con el PDF en cms, otro dominio, la política de
 * contenido (`connect-src 'self'`) lo bloquearía y cms tampoco da permiso (CORS).
 * Por eso va por la propia web, en `/pdf/<año>/<mes>/<fichero>.pdf`, que lo trae
 * de la biblioteca de cms (src/pages/pdf/[...ruta].ts). Solo PDF de la biblioteca:
 * la ruta no deja pedir ningún otro fichero de cms ni de otro sitio.
 */

/** Año, mes y un nombre de fichero sin carpetas que acaba en .pdf. */
const RUTA = /^(\d{4})\/(\d{2})\/([\p{L}\p{N}_-][\p{L}\p{N}._-]*\.pdf)$/iu;

function decodificar(texto: string): string | null {
  try {
    return decodeURIComponent(texto);
  } catch {
    return null;
  }
}

/** `2026/11/a.pdf` → sus tres partes, ya decodificadas, o null. */
function partes(ruta: string): [string, string, string] | null {
  const casa = RUTA.exec(ruta);
  return casa ? [casa[1], casa[2], casa[3]] : null;
}

/** La dirección propia (`/pdf/…`) de un PDF de la biblioteca de cms, o null. */
export function rutaDePdf(url: string, cms: string): string | null {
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
  const trozos = ruta === null ? null : partes(ruta);
  return trozos && `/pdf/${trozos[0]}/${trozos[1]}/${encodeURIComponent(trozos[2])}`;
}

/** La ruta en cms (`wp-content/uploads/…`) de lo que se pide en `/pdf/…`, o null. */
export function subidaDePdf(ruta: string | undefined): string | null {
  // Por si llega tal cual se pidió (`Hu%C3%A9rcal.pdf`) y no decodificada.
  const limpia = ruta ? decodificar(ruta) : null;
  const trozos = limpia ? partes(limpia) : null;
  return trozos && `wp-content/uploads/${trozos[0]}/${trozos[1]}/${encodeURIComponent(trozos[2])}`;
}

/**
 * A cada tarjeta de libro (`wp-block-file almanzora-flipbook`, la que pinta el
 * atajo [aal_flipbook] en cms) le añade `data-pdf` con su dirección propia. Va
 * DESPUÉS del saneado, que quita los `data-`: el valor lo pone este código y no
 * el gestor. Una tarjeta con el PDF fuera de cms se queda sin él, y sin él el
 * visor la deja como tarjeta.
 */
export function librosConPdf(html: string, cms: string): string {
  return html.replace(
    /<div class="wp-block-file almanzora-flipbook"><a href="([^"]*)"/g,
    (entero, href: string) => {
      const ruta = rutaDePdf(href.replace(/&amp;/g, '&'), cms);
      return ruta ? entero.replace('almanzora-flipbook"', `almanzora-flipbook" data-pdf="${ruta}"`) : entero;
    },
  );
}

/**
 * Si la página lleva un libro que se va a montar (una tarjeta con `data-pdf`).
 * Con libro, debajo del título va solo el libro: la portada del cuadernillo,
 * que es la misma que la del libro, no se repite encima.
 */
export function tieneLibro(html: string): boolean {
  return /<div class="wp-block-file almanzora-flipbook" data-pdf="\/pdf\//.test(html);
}
