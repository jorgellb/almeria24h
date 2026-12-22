/**
 * La señal de la marca de Radio Actualidad (22-dic).
 *
 * La marca se construye como la cabecera del diario —allí «ALMANZORA» entre dos
 * rayas azules; aquí «RADIO» entre dos rayas rojas— y esas rayas son la señal de
 * la emisora: con la radio apagada, una onda aplastada que se ve como una raya
 * lisa; sonando, la onda se levanta y corre (src/styles/marca-radio.css).
 *
 * Se dibuja en un lienzo de LARGO_SENAL × ALTO_SENAL que la raya recorta por la
 * derecha: así la onda conserva su forma mida lo que mida la raya. Empieza un
 * periodo antes del borde para que, al correr un periodo hacia la izquierda, la
 * vuelta empalme sin salto.
 */

/** De cresta a cresta, en unidades del dibujo. */
export const PERIODO_SENAL = 16;

/** Más que la raya más larga que se pinta (la de la tarjeta de la portada, en un móvil ancho). */
export const LARGO_SENAL = 240;

/** El alto del dibujo; la onda va por el medio. */
export const ALTO_SENAL = 8;

/**
 * El trazo de la onda: media onda por tramo, la primera con una curva de Bézier
 * cuadrática y las demás con su continuación simétrica (t), que alterna cresta y
 * valle. El punto de control sube el doble de lo que sube la curva: con 5, la
 * cresta queda a 2,5 del medio, dentro del alto.
 */
export function trazoDeLaSenal(): string {
  const medio = PERIODO_SENAL / 2;
  let trazo = `M${-PERIODO_SENAL} ${ALTO_SENAL / 2} q${PERIODO_SENAL / 4} -5 ${medio} 0`;
  for (let x = -PERIODO_SENAL + medio; x < LARGO_SENAL; x += medio) trazo += ` t${medio} 0`;
  return trazo;
}
