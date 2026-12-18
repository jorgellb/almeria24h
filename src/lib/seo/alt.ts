/**
 * Fase 7 del plan SEO (18-dic): el texto alternativo de las fotos de las
 * noticias, sin tocar el pie ni el crédito, que se siguen viendo igual.
 *
 * - Foto principal: el ALT propio de esa noticia (lo guarda el gestor en la
 *   meta `_almanzora_alt_destacada`, revisado), si no el del adjunto en Medios,
 *   si no el pie sin el crédito y, como último recurso, el titular. Un ALT que
 *   es un nombre de fichero («IMG_2345») no cuenta.
 * - Fotos del texto sin ALT dentro de una figura con pie: el pie sin el crédito.
 *
 * Sin dependencias: lo prueba Node tal cual (scripts/probar-seo-alt.mjs).
 */

/*
  El crédito: «Foto: Rodrigo Valero», «(Foto de Ian Barry)», «Imagen cedida»,
  «Foto de archivo», «Fuente: …», «Cortesía de …». Solo al principio o al final
  del pie y como trozo propio: «Foto de familia de los premiados» describe la
  foto y se queda.
*/
const MARCA_CREDITO = String.raw`(?:(?:[Ff]oto(?:graf[íi]a)?s?|FOTOS?|[Ii]magen)\s*(?::|\/|cedidas?\b|de archivo\b|de\s+\p{Lu}\p{Ll})|[Ff]uente\s*:|[Cc]edidas?\s+por\b|[Cc]ortes[íi]a\s+de\b|[Aa]rchivo\s*\.?\s*$)`;
const CREDITO_AL_FINAL = new RegExp(String.raw`(^|[.|–—]\s+|\s(?=\())\(?\s*${MARCA_CREDITO}[^.()]*\)?\.?\s*$`, 'u');
const CREDITO_DELANTE = new RegExp(String.raw`^\s*\(?\s*${MARCA_CREDITO}[^.()]*\)?\s*[.|–—]\s+`, 'u');
/* Lo que es un nombre de fichero o de cámara, no una descripción. */
const FICHERO =
  /(?:IMG|DSC|PXL|WhatsApp|Screenshot|Captura|FB_IMG|image|foto)[\s_-]*\d|^\d{5,}$|^[\w-]+\.(?:jpe?g|png|webp|gif)$|[0-9a-f]{8}-[0-9a-f]{4}/i;

const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', ndash: '–', mdash: '—',
};

function decodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entera, nombre: string) => {
    if (nombre[0] === '#') {
      const codigo = nombre[1] === 'x' || nombre[1] === 'X' ? parseInt(nombre.slice(2), 16) : parseInt(nombre.slice(1), 10);
      return Number.isFinite(codigo) && codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entera;
    }
    return ENTIDADES[nombre.toLowerCase()] ?? entera;
  });
}

const escapar = (texto: string) =>
  texto.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** ¿Es un ALT que describe algo? Vacío o con pinta de nombre de fichero, no. */
export function altUtil(alt: string | null | undefined): boolean {
  const texto = alt?.trim() ?? '';
  return texto.length > 0 && !FICHERO.test(texto);
}

/**
 * El pie de una foto convertido en ALT: sin el crédito, la primera frase y
 * como mucho 150 caracteres. Null si no queda nada que describa.
 */
export function altDePie(pie: string | null | undefined): string | null {
  if (!pie) return null;
  const texto = decodificar(pie.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  const sinCredito = texto
    .replace(CREDITO_DELANTE, '')
    .replace(CREDITO_AL_FINAL, '$1')
    .replace(/^[\s.,;:–|-]+|[\s,;:–|-]+$/gu, '');
  const primera = sinCredito.split(/(?<=[.!?])\s/u)[0]?.trim() ?? '';
  if (primera.length < 15 || FICHERO.test(primera)) return null;
  if (primera.length <= 150) return primera;
  const corte = primera.slice(0, 149);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), 100))}…`;
}

/** El ALT de la foto principal de una noticia. */
export function altDeFotoPrincipal(datos: {
  /** El revisado para esta noticia (meta `_almanzora_alt_destacada`). */
  porNoticia?: string | null;
  /** El del adjunto en Medios. */
  guardado?: string | null;
  pie?: string | null;
  titular: string;
}): string {
  if (altUtil(datos.porNoticia)) return datos.porNoticia!.trim();
  if (altUtil(datos.guardado)) return datos.guardado!.trim();
  return altDePie(datos.pie) ?? datos.titular;
}

/**
 * Las fotos del texto sin ALT (o con un nombre de fichero) que están en una
 * figura con pie reciben el pie sin el crédito. Las demás no cambian.
 */
export function conAltDesdeElPie(html: string): string {
  if (!html.includes('<figure')) return html;
  return html.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, (figura) => {
    const pie = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(figura)?.[1];
    const alt = altDePie(pie);
    if (!alt) return figura;
    return figura.replace(/<img\b[^>]*>/gi, (img) => {
      const actual = /\salt\s*=\s*"([^"]*)"/i.exec(img);
      if (actual && altUtil(decodificar(actual[1]))) return img;
      const sinAlt = img.replace(/\salt\s*=\s*"[^"]*"/i, '');
      return sinAlt.replace(/^<img\b/i, `<img alt="${escapar(alt)}"`);
    });
  });
}
