/**
 * La firma escrita al principio de una columna: «ALFONSO GARCÍA*» o
 * «*DOMINGO RAMOS». Es costumbre en Opinión y WordPress la arrastra al
 * extracto automático, así que acababa delante del resumen en la portada, en
 * la sección y en la descripción que se manda a Google.
 *
 * Solo cuenta como firma un nombre en mayúsculas de dos a seis palabras
 * pegado a un asterisco: «EN ESE RASTRO que…» (sin asterisco) o
 * «Fotografía* Mojácar» (no está en mayúsculas) se quedan como están.
 *
 * Sin importaciones: lo usan una isla de React y la prueba con Node tal cual.
 */
const PALABRA = "[\\p{Lu}ªº.'’-]+";
const NOMBRE = `${PALABRA}(?:\\s+${PALABRA}){1,5}`;
const FIRMA_DELANTE = new RegExp(`^\\s*(?:\\*\\s*${NOMBRE}|${NOMBRE}\\s*\\*)\\s+(?=\\S)`, 'u');

export function sinFirmaEscrita(texto: string): string {
  const firma = FIRMA_DELANTE.exec(texto);
  return firma ? texto.slice(firma[0].length) : texto;
}
