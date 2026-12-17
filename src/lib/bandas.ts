/**
 * Lo que las bandas de Entrevistas y Opinión de la portada deciden antes de
 * pintar: cómo se reparten sus piezas, cómo se escribe la frase de una
 * entrevista y qué talla de letra le toca a un titular.
 *
 * Sin React y sin red. Pruebas: scripts/probar-bandas.mjs.
 */

/** Entrevistas: una abre, tres con su retrato y tres con su frase (la redacción, 16-dic). */
export function repartirEntrevistas<T>(piezas: readonly T[]): { abre: T | undefined; retratos: T[]; frases: T[] } {
  return { abre: piezas[0], retratos: piezas.slice(1, 4), frases: piezas.slice(4, 7) };
}

/** Opinión: dos filas de tres (la redacción, 16-dic). En la de arriba, la primera manda. */
export function repartirOpinion<T>(piezas: readonly T[]): { abre: T | undefined; junto: T[]; debajo: T[] } {
  return { abre: piezas[0], junto: piezas.slice(1, 3), debajo: piezas.slice(3, 6) };
}

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Cada comilla de apertura con la suya de cierre. */
const COMILLAS: Record<string, string> = { '“': '”', '«': '»', '"': '"' };

/**
 * La frase de una entrevista, sin sus comillas si todo el titular es la cita:
 * en el gestor unas vienen con “”, otras con «» y otras con "", y la banda pone
 * siempre las mismas, colgadas fuera de la caja.
 *
 * Alguna trae además el nombre delante («Diego Ramírez: “Se emociona…”»). Si la
 * banda ya dice quién habla, sobra.
 */
export function fraseDe(titulo: string, nombre?: string | null): { texto: string; cita: boolean } {
  let texto = titulo.trim();
  if (nombre && sinTildes(texto).startsWith(`${sinTildes(nombre)}:`)) {
    texto = texto.slice(texto.indexOf(':') + 1).trim();
  }
  const cierre = COMILLAS[texto[0]];
  if (cierre) {
    const entera = texto.replace(/\.$/, '');
    const dentro = entera.slice(1, -1).trim();
    if (entera.endsWith(cierre) && dentro && !dentro.includes(cierre)) return { texto: dentro, cita: true };
  }
  return { texto, cita: false };
}

export type Talla = 'corta' | 'media' | 'larga';

/** Un titular de tres palabras pide más letra que uno de doce. */
export function tallaDeTitular(texto: string): Talla {
  if (texto.length <= 32) return 'corta';
  return texto.length <= 76 ? 'media' : 'larga';
}
