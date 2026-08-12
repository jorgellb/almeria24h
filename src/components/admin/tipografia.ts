import { Extension, textInputRule } from '@tiptap/core';

/**
 * Tipografía española, al escribir.
 *
 * Un periódico se distingue también en esto: comillas latinas «así», raya de
 * diálogo —así— y puntos suspensivos de un solo carácter. Escribirlos a mano
 * exige acordarse de tres combinaciones de teclas que nadie recuerda, así que
 * en la práctica el cuerpo acaba con las comillas rectas del teclado.
 *
 * Se resuelve al teclear y no al guardar a propósito: quien escribe ve el
 * resultado en el momento y puede deshacerlo con Ctrl+Z si en un caso concreto
 * no le conviene. Corrigiéndolo al publicar, la redacción nunca sabría qué se
 * le ha cambiado.
 *
 * Va como extensión propia y no con `@tiptap/extension-typography`, que existe
 * pero pone comillas inglesas “así” y habría que pelearse con su configuración
 * para el español. Son doce líneas de reglas; la dependencia no compensa.
 */
export const TipografiaEspanola = Extension.create({
  name: 'tipografiaEspanola',

  addInputRules() {
    return [
      /*
        Comilla de apertura. Se reconoce por lo que la precede: principio de
        párrafo, espacio o signo de apertura. El orden importa —esta regla va
        antes que la de cierre— porque si no, toda comilla se cerraría.
      */
      textInputRule({ find: /(^|[\s([{¡¿—–-])"$/, replace: '$1«' }),
      // Cualquier otra comilla doble cierra.
      textInputRule({ find: /"$/, replace: '»' }),

      /*
        Raya, no guion. La raya abre incisos y diálogos; el guion une palabras.
        Se escriben dos guiones seguidos, que es la convención de toda la vida
        en las redacciones que venían de la máquina de escribir.
      */
      textInputRule({ find: /--$/, replace: '—' }),

      // Puntos suspensivos: un solo carácter, que no se parte al final de línea.
      textInputRule({ find: /\.\.\.$/, replace: '…' }),

      /*
        Símbolos que en un periódico local salen a menudo y que nadie sabe
        teclear: grados para el tiempo, y los legales del pie.
        Se exige el paréntesis para no cambiar una «c» suelta.
      */
      textInputRule({ find: /\(c\)$/i, replace: '©' }),
      textInputRule({ find: /\(r\)$/i, replace: '®' }),
    ];
  },
});
