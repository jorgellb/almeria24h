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
import { rutaPropia, subidaDe } from '../subidas.ts';

/** La dirección propia (`/pdf/…`) de un PDF de la biblioteca de cms, o null. */
export const rutaDePdf = (url: string, cms: string): string | null => rutaPropia(url, cms, 'pdf');

/** La ruta en cms (`wp-content/uploads/…`) de lo que se pide en `/pdf/…`, o null. */
export const subidaDePdf = (ruta: string | undefined): string | null => subidaDe(ruta, 'pdf');

/**
 * A cada tarjeta de libro (`wp-block-file almanzora-flipbook`, la que pinta el
 * atajo [aal_flipbook] en cms) le añade `data-pdf` con su dirección propia. Va
 * DESPUÉS del saneado, que quita los `data-`: el valor lo pone este código y no
 * el gestor. Una tarjeta con el PDF fuera de cms se queda sin él, y sin él el
 * visor la deja como tarjeta.
 *
 * Un PDF cambiado con el mismo nombre se tiene que ver enseguida, y Cloudflare y
 * el navegador guardan `/pdf/…` horas (22-dic): con la fecha del fichero en la
 * dirección, el nuevo tiene otra y nadie ve el viejo ni trozos mezclados.
 */
export function librosConPdf(html: string, cms: string): string {
  return html.replace(
    /<div class="wp-block-file almanzora-flipbook"><a href="([^"]*)"/g,
    (entero, href: string) => {
      // `?v=` es la fecha del fichero, que pone el gestor (marcado_flipbook): se conserva.
      const [, limpia, version = ''] = /^(.*?)(\?v=\d+)?$/.exec(href.replace(/&amp;/g, '&')) ?? [];
      const ruta = rutaDePdf(limpia ?? '', cms);
      return ruta ? entero.replace('almanzora-flipbook"', `almanzora-flipbook" data-pdf="${ruta}${version}"`) : entero;
    },
  );
}

/** La dirección propia del PDF del primer libro de una página, o null si no lleva. */
export function pdfDelLibro(html: string): string | null {
  return /<div class="wp-block-file almanzora-flipbook" data-pdf="(\/pdf\/[^"]+)">/.exec(html)?.[1] ?? null;
}

/**
 * Si la página lleva un libro que se va a montar (una tarjeta con `data-pdf`).
 * Con libro, debajo del título va solo el libro: la portada del cuadernillo,
 * que es la misma que la del libro, no se repite encima.
 */
export function tieneLibro(html: string): boolean {
  return pdfDelLibro(html) !== null;
}
