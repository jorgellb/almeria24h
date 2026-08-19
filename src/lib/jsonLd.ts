/**
 * Datos estructurados para los buscadores, escritos sin abrir un agujero.
 *
 * `JSON.stringify` produce JSON válido, pero NO texto seguro dentro de un
 * `<script>`: no escapa `<`. El navegador cierra el bloque en cuanto encuentra
 * la secuencia `</script`, esté donde esté —también dentro de una cadena—, así
 * que un titular que contenga eso deja de ser un dato y pasa a ser HTML.
 *
 * Con qué llegaba a pasar, que no es teórico:
 *
 *   · El titular y el autor de una entrada, que se escriben en el panel y sólo
 *     se validan por longitud.
 *   · El nombre del sitio y del municipio de cada acto de la Agenda, que vienen
 *     tal cual de turismolevantealmeriense.es. Ahí el texto lo escribe alguien
 *     de fuera de esta casa, que es la definición de dato en el que no se puede
 *     confiar.
 *
 * Escapado queda igual de legible para quien lee el JSON —`<` ES `<` para
 * cualquier lector de JSON, incluido Google— y deja de serlo para quien busca
 * el final de la etiqueta. Se escapan también `>` y `&` por lo mismo, y los dos
 * separadores de línea de Unicode, que JavaScript trata como saltos de línea
 * reales y rompen el script sin necesidad de ninguna etiqueta.
 */
export function aJsonLd(datos: unknown): string {
  return JSON.stringify(datos)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
