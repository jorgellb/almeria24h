/**
 * Escapado para los feeds (RSS, podcast). Además de lo de siempre, quita los
 * caracteres que XML 1.0 no admite: un salto de línea vertical (U+000B) pegado
 * desde Word en un titular invalidaba el feed entero para los lectores
 * estrictos, como Apple Podcasts o Google News (revisión del 20-dic).
 */
// oxlint-disable-next-line no-control-regex -- quitar esos caracteres es justo lo que se busca
export const NO_VALEN_EN_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export const limpiarXml = (texto: string) => texto.replace(NO_VALEN_EN_XML, '');

export const escaparXml = (texto: string) =>
  limpiarXml(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Dentro de CDATA sólo hay que partir el cierre (y quitar lo que XML no admite). */
export const cdata = (texto: string) => `<![CDATA[${limpiarXml(texto).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
