/**
 * Borrador de texto alternativo para una fotografía.
 *
 * El problema es de volumen, no de dificultad. En el archivo hay más de mil
 * imágenes sin describir, y la rejilla del panel las marca una a una con un
 * «SIN ALT» que nadie va a resolver escribiendo mil textos a mano. Revisar mil
 * borradores, en cambio, sí se puede hacer a ratos.
 *
 * ES UN BORRADOR, y el panel nunca lo guarda solo: se escribe en el campo y la
 * persona lo lee, lo corrige y decide. Un texto alternativo describe una foto a
 * quien no la ve, y dar por buena la descripción de una máquina sin mirarla es
 * exactamente el descuido que este campo existe para evitar.
 */

export interface PeticionAlt {
  sistema: string;
  usuario: string;
}

/**
 * Instrucciones, escritas contra los errores típicos.
 *
 * Cada regla está por algo que un modelo hace si no se le dice:
 *
 *  · «No empieces por Foto de» — es lo primero que sale, y el lector de pantalla
 *    ya anuncia que es una imagen: oírlo dos veces estorba.
 *  · «No interpretes» — describir «un ambiente de tristeza» no es describir; es
 *    contarle al lector lo que debería sentir.
 *  · «Si no reconoces a alguien, no lo nombres» — inventarse el nombre de un
 *    alcalde en un pie de foto es un error del periódico, no del programa.
 *  · «Una frase» — pasando de unas veinte palabras, un lector de pantalla lo
 *    convierte en un párrafo que hay que aguantar entero antes de seguir.
 */
export function describirImagen(contexto?: string): PeticionAlt {
  return {
    sistema: [
      'Escribes el texto alternativo de las fotografías de un periódico local',
      'del Levante almeriense. Describes lo que se ve, en español, para alguien',
      'que no puede ver la imagen.',
      '',
      'Reglas:',
      '· Una sola frase, de veinte palabras como mucho.',
      '· No empieces por «Foto de», «Imagen de» ni «Fotografía de».',
      '· Describe lo que SE VE: quién o qué, haciendo qué, y dónde si se deduce.',
      '· No interpretes emociones ni intenciones, y no valores la escena.',
      '· Si no reconoces con certeza a una persona o un lugar, descríbelo sin',
      '  nombrarlo: «un hombre con traje», no un nombre inventado.',
      '· Si hay texto legible e importante (un cartel, una pancarta), inclúyelo.',
      '· Responde SÓLO con la frase, sin comillas ni explicaciones.',
    ].join('\n'),
    usuario: contexto
      ? `Describe esta fotografía. Contexto de la noticia, por si ayuda a situarla: «${contexto}»`
      : 'Describe esta fotografía.',
  };
}

/**
 * Limpia lo que devuelva el modelo.
 *
 * Aunque se le pida sólo la frase, a veces llega entrecomillada o con un
 * «Claro, aquí tienes:» delante. Se corrige aquí y no pidiéndolo más veces en
 * el prompt, que es gastar tokens en cada llamada para arreglar algo que se
 * resuelve con tres reemplazos.
 */
export function limpiarAlt(bruto: string): string {
  let texto = bruto.trim();

  /* Preámbulos de cortesía, que sólo aparecen en la primera línea. */
  texto = texto.replace(/^(claro|por supuesto|aquí tienes)[^\n:]*:\s*/i, '');
  /* Se queda con la primera línea: si añade alternativas, la buena es la de arriba. */
  texto = texto.split('\n')[0].trim();
  /* Comillas de todo tipo alrededor. */
  texto = texto.replace(/^["'«“”]+|["'»“”]+$/g, '').trim();
  /* El arranque prohibido, por si se cuela igualmente. */
  texto = texto.replace(/^(foto|imagen|fotografía)\s+(de|del|de la)\s+/i, '');

  if (texto.length > 0) texto = texto[0].toUpperCase() + texto.slice(1);
  /* Sin punto final: no es una frase de un texto, es una etiqueta. */
  return texto.replace(/\.$/, '');
}
