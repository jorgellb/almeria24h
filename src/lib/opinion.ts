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
 * Las ANTIGUAS firmaban de otra forma: la web vieja pegaba el nombre al final
 * del título con una barra («Nazionalismos JOSÉ Mª MARTÍNEZ DE HARO/») y a
 * veces lo repetía solo en un párrafo. Eso también se lee, y el título se
 * queda limpio.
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

/**
 * La silueta gris de relleno («anonimo.png», «avatar…») no es un retrato:
 * entre caras reales, las iniciales de la firma quedan mejor.
 */
export function esSilueta(url: string | null | undefined): boolean {
  return Boolean(url) && /\/(anonimo|anonymous|avatar|sin-foto|placeholder)[^/]*$/i.test(url!);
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

/**
 * «Nazionalismos JOSÉ Mª MARTÍNEZ DE HARO/» → el título y la firma por separado.
 *
 * Solo si acaba en barra y lo de delante de la barra es un nombre entero en
 * mayúsculas: «¿Animalistas o animatontas/os/es? PEPE BALLESTA/» se parte por
 * el nombre, y «El 1/2 de la cuestión» se queda como está.
 */
export function firmaDelTitulo(titulo: string): { titulo: string; firma: string | null } {
  const limpio = titulo.trim();
  const m = /^(.*?\S)\s+(\p{Lu}[\p{Lu}ªº.'’\- ]*?)\s*\/$/u.exec(limpio);
  const nombre = m?.[2]?.trim();
  if (!m || !nombre || !pareceNombre(nombre) || nombre.replace(/[^\p{L}]/gu, '').length < 4) {
    return { titulo: limpio, firma: null };
  }
  return { titulo: m[1], firma: enCapital(nombre) };
}

/** Para comparar nombres: sin tildes, sin signos y en mayúsculas. */
const comparable = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

/** Un párrafo que solo repite la firma en mayúsculas («– JUAN LUIS PÉREZ TORNELL/»). */
function repiteLaFirma(bloque: string, firma: string): boolean {
  if (!esParrafo(bloque)) return false;
  const t = texto(bloque);
  if (!t || t !== t.toUpperCase() || !pareceNombre(t.replace(/^[–—\-*\s]+|[/*\s]+$/g, ''))) return false;
  const a = comparable(t);
  const b = comparable(firma);
  return a === b || a.startsWith(b + ' ');
}

const vacio = (bloque: string) => texto(bloque) === '' && !/<(img|iframe|audio|video|figure)/i.test(bloque);

export interface Columna {
  /** Quien firma, en capital; null si solo firma el periódico. */
  firma: string | null;
  /** El título sin la firma pegada de las columnas antiguas. */
  titulo: string;
  /** «Alcalde de Vera»: una línea para debajo de la firma. */
  quienEs: string | null;
  /** La nota entera del asterisco, para el pie. */
  nota: string | null;
  /** El cuerpo sin el párrafo de la firma ni la nota: ya se pintan aparte. */
  bloques: string[];
}

/** Lee la firma y la nota de una columna troceada en bloques (ver dividirEnBloques). */
export function leerColumna(bloques: string[], autor?: string | null, titulo = ''): Columna {
  let resto = [...bloques];
  // Los párrafos vacíos de los bordes no cuentan: tapaban la nota del final.
  while (resto.length > 1 && vacio(resto[resto.length - 1])) resto = resto.slice(0, -1);
  while (resto.length > 1 && vacio(resto[0])) resto = resto.slice(1);
  // Nunca se deja el cuerpo vacío: una columna que solo es la firma se pinta tal cual.
  const arriba = resto.length > 1 ? firmaDeArriba(resto[0]) : null;
  if (arriba) resto = resto.slice(1);
  const abajo = resto.length > 1 ? notaDeAbajo(resto[resto.length - 1]) : null;
  if (abajo) resto = resto.slice(0, -1);
  const delTitulo = firmaDelTitulo(titulo);
  const delAutor = autor && !esLaCasa(autor) ? enCapital(autor) : null;
  const firma = arriba ?? abajo?.nombre ?? delTitulo.firma ?? delAutor;

  // El nombre repetido solo en un párrafo, arriba o abajo, sobra: ya se pinta aparte.
  if (firma) {
    const bordes = new Set([0, 1, 2, resto.length - 2, resto.length - 1]);
    const sinRepetir = resto.filter((b, i) => !(bordes.has(i) && repiteLaFirma(b, firma)));
    if (sinRepetir.length > 0) resto = sinRepetir;
  }

  return {
    firma,
    titulo: delTitulo.titulo,
    quienEs: abajo?.quienEs ?? null,
    nota: abajo?.nota ?? null,
    bloques: resto,
  };
}
