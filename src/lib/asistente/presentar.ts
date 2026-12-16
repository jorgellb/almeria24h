/**
 * Cómo se pone en página lo que contesta el redactor de guardia.
 * Sin importaciones: lo usan la isla de React y la prueba tal cual.
 */

export interface Frase {
  texto: string;
  /** El número de la fuente que cita, o null. */
  fuente: number | null;
}

/**
 * Trocea la respuesta en frases y se queda con la fuente que cita cada una.
 *
 * El modelo escribe las referencias como [2] dentro del texto. Aquí se
 * convierten en el vínculo con la fuente: sin esto, las fuentes serían una
 * lista al final que nadie relaciona con nada de lo que ha leído.
 */
export function frasear(texto: string): Frase[] {
  // «…este mes. [1] En noviembre…»: la cita de detrás del punto es de la frase
  // que acaba. Se pasa delante del punto; si no, se la llevaba la siguiente y
  // el número enlazaba con la fuente equivocada.
  const citasDentro = texto.replace(/([.!?…]+)((?:\s*,?\s*\[\d+\])+)/g, '$2$1');
  const crudas = citasDentro.match(/[^.!?…]+[.!?…]*/g) ?? [citasDentro];
  return crudas
    .map((cruda) => {
      const frase = cruda.trim();
      const cita = frase.match(/\[(\d+)\]/);
      return {
        texto: frase.replace(/\s*\[\d+\](?:,\s*\[\d+\])*/g, '').trim(),
        fuente: cita ? Number(cita[1]) : null,
      };
    })
    .filter((f) => f.texto.length > 0);
}

/**
 * Una traducción viene como titular y párrafos separados por saltos de línea.
 * Pintarla de un tirón dejaba un bloque de treinta líneas sin aire.
 */
export function enParrafos(texto: string): string[] {
  return texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
