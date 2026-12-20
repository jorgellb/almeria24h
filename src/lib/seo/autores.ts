/**
 * Fase 8 del plan SEO (18-dic): quién firma en el periódico y qué ha firmado.
 *
 * Una firma es de una persona si tiene al menos dos palabras y no es la de la
 * redacción («Editor Actualidad Almanzora», «Redacción…»): las cuentas de una
 * palabra («ramon», «Jorge») son usuarios del gestor, no firmas. Cada persona
 * tiene su página en /autor/<slug> con lo que ha firmado; la biografía no se
 * inventa: solo sale lo que ella misma escribe en sus columnas («quién es»).
 *
 * Sin dependencias de servidor: se prueba suelto (scripts/probar-seo-autores.mjs).
 */
import { unificarFirmas } from '../tribuna';

const DE_LA_REDACCION = /actualidad\s+almanzora|^redacci[oó]n\b|^editor\b/i;
/** Lo que firma la redacción: así se lee en la noticia y así lo ve Google (datosEstructurados.ts). */
export const REDACCION = 'Redacción de Actualidad Almanzora';
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e']);

export interface Pieza {
  slug: string;
  titulo: string;
  /** ISO; null si no se sabe. */
  publicada: string | null;
  /** La firma tal y como la lee la página de la noticia. */
  firma: string | null;
  esColumna: boolean;
  /** «Alcalde de Vera», si la columna lo dice. */
  quienEs?: string | null;
  retrato?: string | null;
}

export interface Autor {
  slug: string;
  nombre: string;
  quienEs: string | null;
  retrato: string | null;
  /** Lo firmado, lo más reciente primero. */
  piezas: Pieza[];
}

export interface IndiceDeAutores {
  autores: Map<string, Autor>;
  /** Otras formas del nombre (y los slugs de la web antigua) → slug de su página. */
  alias: Map<string, string>;
}

export const slugDeAutor = (nombre: string): string =>
  nombre
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** ¿Es la firma de una persona (y no la de la redacción o una cuenta del gestor)? */
export function esPersona(firma: string | null | undefined): firma is string {
  const texto = firma?.trim() ?? '';
  return texto.length > 0 && texto.length <= 60 && !DE_LA_REDACCION.test(texto) && texto.split(/\s+/).length >= 2;
}

/** ¿Es la firma de la redacción («Editor Actualidad Almanzora», «Redacción…»)? */
export function esDeLaRedaccion(firma: string | null | undefined): boolean {
  return DE_LA_REDACCION.test(firma?.trim() ?? '');
}

/**
 * La firma que se lee encima de la noticia. La cuenta de la redacción
 * («Editor Actualidad Almanzora», en 1.530 noticias) parecía el nombre de un
 * usuario: se lee «Redacción de Actualidad Almanzora», lo mismo que ve Google
 * en sus datos (20-dic). Una persona, tal cual.
 */
export function firmaALaVista(firma: string | null | undefined): string | null {
  const texto = firma?.trim();
  if (!texto) return null;
  return esDeLaRedaccion(texto) ? REDACCION : texto;
}

/**
 * «JOSE Mª MARTÍNEZ DE HARO» → «Jose Mª Martínez de Haro». Lo que no va todo en
 * mayúsculas se deja. Fuera el asterisco que remite a la nota del pie («… BERNABÉ*»).
 */
export function nombreLegible(nombre: string): string {
  const limpio = nombre.trim().replace(/[\s*]+$/, '').replace(/\s+/g, ' ');
  if (limpio !== limpio.toUpperCase()) return limpio;
  return limpio
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

/** La dirección de la página de quien firma, o null si no la tiene. */
export function direccionDeAutor(firma: string | null | undefined): string | null {
  return esPersona(firma) ? `/autor/${slugDeAutor(firma)}` : null;
}

/**
 * La dirección de la página de quien firma, la buena: «Alfonso García» firma sus
 * columnas así, pero su página es /autor/alfonso-garcia-ramos porque el índice
 * junta las dos formas, y /autor/alfonso-garcia redirige allí. Sin índice (la web
 * recién arrancada) o con una firma que aún no conoce, la de direccionDeAutor:
 * un salto de más, pero llega (20-dic).
 */
export function direccionBuenaDeAutor(indice: IndiceDeAutores | null, firma: string | null | undefined): string | null {
  const directa = direccionDeAutor(firma);
  if (!directa || !indice) return directa;
  const slug = directa.slice('/autor/'.length);
  if (indice.autores.has(slug)) return directa;
  const buena = indice.alias.get(slug);
  return buena ? `/autor/${buena}` : directa;
}

/**
 * Agrupa lo firmado por persona. Las formas de un mismo nombre se juntan como
 * en la sección de Opinión («Clemente Flores» con «CLEMENTE FLORES MONTOYA»).
 * `antiguos` son los slugs de autor de la web de WordPress con su nombre, para
 * redirigir /author/<slug>/.
 */
export function indiceDeAutores(piezas: readonly Pieza[], antiguos: ReadonlyArray<[string, string]> = []): IndiceDeAutores {
  const nombres = [...piezas.map((p) => p.firma), ...antiguos.map(([, n]) => n)].filter(esPersona);
  const unificada = unificarFirmas(nombres);
  const autores = new Map<string, Autor>();
  const alias = new Map<string, string>();

  for (const pieza of piezas) {
    if (!esPersona(pieza.firma)) continue;
    const nombre = unificada.get(pieza.firma) ?? pieza.firma;
    const slug = slugDeAutor(nombre);
    if (!slug) continue;
    const autor = autores.get(slug) ?? { slug, nombre: nombreLegible(nombre), quienEs: null, retrato: null, piezas: [] };
    autor.piezas.push(pieza);
    autores.set(slug, autor);
    const forma = slugDeAutor(pieza.firma);
    if (forma && forma !== slug) alias.set(forma, slug);
  }

  const cuando = (p: Pieza) => Date.parse(p.publicada ?? '') || 0;
  for (const autor of autores.values()) {
    autor.piezas.sort((a, b) => cuando(b) - cuando(a));
    // Quién es y el retrato: los de su columna más reciente que los tenga.
    autor.quienEs = autor.piezas.find((p) => p.quienEs)?.quienEs ?? null;
    autor.retrato = autor.piezas.find((p) => p.retrato)?.retrato ?? null;
  }

  for (const [antiguo, nombre] of antiguos) {
    if (!esPersona(nombre)) continue;
    const slug = slugDeAutor(unificada.get(nombre) ?? nombre);
    if (autores.has(slug) && antiguo !== slug) alias.set(antiguo, slug);
  }
  return { autores, alias };
}

/** Lo que hay que hacer con /autor/<slug>: pintar la página, redirigir a la buena o un 404. */
export function resolverAutor(
  indice: IndiceDeAutores,
  slug: string
): { autor: Autor } | { redirigir: string } | null {
  const autor = indice.autores.get(slug);
  if (autor) return { autor };
  const destino = indice.alias.get(slug);
  return destino ? { redirigir: `/autor/${destino}` } : null;
}
