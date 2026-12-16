import { decodeHTML } from 'entities';

/**
 * Las columnas de Opinión por dentro: quién firma, quién es y si la foto
 * destacada es su retrato.
 *
 * En cms la firma de una columna no está en un campo: va escrita. Las de hoy
 * abren con un párrafo que solo es el nombre en mayúsculas con un asterisco
 * («ALFONSO GARCÍA*» o «*DOMINGO RAMOS») y cierran con la nota de ese asterisco
 * («*Alfonso García es alcalde de Vera. (VEA NUESTRA PORTADA DE HOY)»). El autor
 * de WordPress es quien la subió —a menudo «Editor Actualidad Almanzora»—, así
 * que lo escrito manda.
 *
 * La foto destacada de una columna es el retrato del columnista (120×120 en la
 * mayoría), salvo en algunas antiguas que llevan una foto del tema, apaisada y
 * grande. Se distinguen por las medidas.
 *
 * Sin importaciones relativas: la prueba (scripts/probar-opinion.mjs) lo carga
 * con Node tal cual.
 */

const CASA = /^(editor\s+)?actualidad\s+almanzora$/i;

/** «Actualidad Almanzora» y «Editor Actualidad Almanzora» no son una firma: son el periódico. */
export const esLaCasa = (autor?: string | null) => Boolean(autor && CASA.test(autor.trim()));

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'van', 'von', 'di', 'el']);

/**
 * El nombre en capital: en la base vienen gritados («JOSÉ Mª MARTÍNEZ DE HARO»).
 * Solo se toca lo que viene entero en mayúsculas, y las partículas quedan en
 * minúscula, como se escribe un apellido en español.
 */
export function enCapital(nombre: string): string {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  if (limpio !== limpio.toUpperCase()) return limpio;
  return limpio
    .toLowerCase()
    .split(' ')
    .map((palabra, i) => (i > 0 && PARTICULAS.has(palabra) ? palabra : palabra.charAt(0).toUpperCase() + palabra.slice(1)))
    .join(' ');
}

/** Un retrato de firma es pequeño y cuadrado o vertical; una foto del tema, apaisada o grande. */
export function esRetrato(ancho?: number | null, alto?: number | null): boolean {
  if (typeof ancho !== 'number' || typeof alto !== 'number') return false;
  if (!(ancho > 0) || !(alto > 0)) return false;
  return ancho <= 640 && ancho / alto <= 1.15;
}

const texto = (html: string) =>
  decodeHTML(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();

const esParrafo = (bloque: string) => /^<p[\s>]/i.test(bloque.trim());

/** ¿Parece un nombre? Pocas palabras, sin cifras y con alguna letra. */
const pareceNombre = (s: string) => s.split(/\s+/).length <= 6 && !/\d/.test(s) && /\p{L}/u.test(s);

/** «ALFONSO GARCÍA*» o «*DOMINGO RAMOS»: el nombre en capital, o null si el párrafo es otra cosa. */
function firmaDeArriba(bloque: string): string | null {
  if (!esParrafo(bloque)) return null;
  const m = /^\*\s*([^*]+?)$|^([^*]+?)\s*\*$/.exec(texto(bloque));
  const nombre = (m?.[1] ?? m?.[2])?.trim();
  if (!nombre || nombre !== nombre.toUpperCase() || !pareceNombre(nombre)) return null;
  return enCapital(nombre);
}

interface Nota {
  nombre: string;
  nota: string;
  quienEs: string | null;
}

/** La nota del asterisco: «*Nombre (partido) es cargo.», sin el enlace a la portada de la web vieja. */
function notaDeAbajo(bloque: string): Nota | null {
  if (!esParrafo(bloque)) return null;
  const crudo = texto(bloque);
  if (!crudo.startsWith('*')) return null;
  const limpio = crudo
    .slice(1)
    .replace(/\(?\s*VEA NUESTRA PORTADA DE HOY\s*\)?/i, '')
    .trim();
  const es = /^(.+?)\s+es\s+(.+)$/su.exec(limpio);
  if (!es) return null;
  const partes = /^([^()]+?)\s*(\([^)]*\))?$/.exec(es[1].trim());
  const base = partes?.[1]?.trim() ?? '';
  if (!base || !pareceNombre(base)) return null;

  const nombre = enCapital(base);
  const cargo = es[2].trim();
  const frase = `${nombre}${partes?.[2] ? ` ${partes[2]}` : ''} es ${cargo}`;
  const sinPunto = cargo.replace(/[.\s]+$/, '');
  return {
    nombre,
    nota: /[.!?…]$/.test(frase) ? frase : `${frase}.`,
    // Arriba, junto a la firma, solo cabe una línea.
    quienEs: sinPunto.length <= 64 ? sinPunto.charAt(0).toUpperCase() + sinPunto.slice(1) : null,
  };
}

export interface Columna {
  /** Quien firma, en capital; null si solo firma el periódico. */
  firma: string | null;
  /** «Alcalde de Vera»: una línea para debajo de la firma. */
  quienEs: string | null;
  /** La nota entera del asterisco, para el pie. */
  nota: string | null;
  /** El cuerpo sin el párrafo de la firma ni la nota: ya se pintan aparte. */
  bloques: string[];
}

/** Lee la firma y la nota de una columna troceada en bloques (ver dividirEnBloques). */
export function leerColumna(bloques: string[], autor?: string | null): Columna {
  let resto = [...bloques];
  // Nunca se deja el cuerpo vacío: una columna que solo es la firma se pinta tal cual.
  const arriba = resto.length > 1 ? firmaDeArriba(resto[0]) : null;
  if (arriba) resto = resto.slice(1);
  const abajo = resto.length > 1 ? notaDeAbajo(resto[resto.length - 1]) : null;
  if (abajo) resto = resto.slice(0, -1);
  const delAutor = autor && !esLaCasa(autor) ? enCapital(autor) : null;
  return {
    firma: arriba ?? abajo?.nombre ?? delAutor,
    quienEs: abajo?.quienEs ?? null,
    nota: abajo?.nota ?? null,
    bloques: resto,
  };
}
