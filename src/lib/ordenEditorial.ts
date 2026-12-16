/**
 * El orden de la redacción.
 *
 * En el gestor, la redacción coloca las noticias a mano en «Entradas →
 * Ordenar» (el plugin Post Types Order). La web de siempre las enseña en ese
 * orden en la portada y en las secciones, y la API del gestor ya las da así;
 * cada noticia trae además su posición (`orden`, el menu_order de WordPress)
 * en el campo `almanzora`. Aquí se ordena por esa posición, de menor a mayor,
 * y la fecha solo desempata (lo más nuevo primero), que es lo mismo que hace el
 * plugin. Una noticia recién publicada que nadie ha colocado aún llega con 0 y
 * sube arriba del todo, como en la web de siempre.
 *
 * Si a alguna de las dos le falta la posición (un gestor anterior, otra
 * fuente), se ordena por fecha.
 *
 * El teletipo de «última hora» es la excepción: va siempre por hora.
 *
 * Sin dependencias, para poder probarlo tal cual (scripts/probar-orden.mjs).
 */

export interface Ordenable {
  /** Posición en «Entradas → Ordenar»: menor, antes. */
  orden?: number | null;
  /** ISO 8601. Las noticias la llevan aquí… */
  publishedAt?: string | null;
  /** …y las piezas de los bloques de portada, aquí. */
  fecha?: string | null;
}

function instante(x: Ordenable): number {
  const valor = Date.parse(x.publishedAt ?? x.fecha ?? '');
  return Number.isNaN(valor) ? 0 : valor;
}

const tieneOrden = (x: Ordenable): x is Ordenable & { orden: number } =>
  typeof x.orden === 'number' && Number.isFinite(x.orden);

/** Comparador para `sort`: el orden de la redacción y, a igualdad, lo más nuevo primero. */
export function porOrdenEditorial(a: Ordenable, b: Ordenable): number {
  if (tieneOrden(a) && tieneOrden(b) && a.orden !== b.orden) return a.orden - b.orden;
  return instante(b) - instante(a);
}

/** Una copia de la lista en el orden de la redacción. */
export function ordenarPorRedaccion<T extends Ordenable>(lista: readonly T[]): T[] {
  return [...lista].sort(porOrdenEditorial);
}

/** Cuántas noticias alimentan el teletipo de última hora. */
const EN_TELETIPO = 5;

/**
 * Pone la portada en el orden de la redacción y marca:
 * - la apertura automática (`isLead`): la primera del orden que no tenga
 *   bloque propio en la portada (Mancomunidad, Entrevistas, Opinión), igual
 *   que la parrilla principal de la web de siempre;
 * - el teletipo (`isBreaking`): las cinco más recientes por hora, estén donde
 *   estén en el orden.
 *
 * La apertura elegida a mano (Almanzora → Portada) la aplica la portada por su
 * cuenta y manda sobre esta.
 */
export function marcarPortada<T extends Ordenable & { id: string }>(
  lista: readonly T[],
  tieneBloquePropio: (pieza: T) => boolean,
): (T & { isLead: boolean; isBreaking: boolean })[] {
  const ordenadas = ordenarPorRedaccion(lista);
  const apertura = ordenadas.find((pieza) => !tieneBloquePropio(pieza)) ?? ordenadas[0];
  const ultimaHora = new Set(
    [...lista].sort((a, b) => instante(b) - instante(a)).slice(0, EN_TELETIPO).map((pieza) => pieza.id),
  );
  return ordenadas.map((pieza) => ({
    ...pieza,
    isLead: pieza.id === apertura?.id,
    isBreaking: ultimaHora.has(pieza.id),
  }));
}

/**
 * Agrupa una lista ya puesta en el orden de la redacción por periodos (día,
 * mes, año): los periodos, del más reciente al más antiguo; dentro de cada uno,
 * el orden de la redacción tal cual. Así una noticia del 13 colocada entre dos
 * del 14 no parte el día 14 en dos grupos.
 *
 * `claveDe` tiene que dar una clave que ordenada como texto vaya por fecha:
 * «2026-12-14», «2026-12», «2026».
 */
export function agruparPorPeriodo<T>(
  lista: readonly T[],
  claveDe: (pieza: T) => string,
): { clave: string; piezas: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const pieza of lista) {
    const clave = claveDe(pieza);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(pieza);
    else grupos.set(clave, [pieza]);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([clave, piezas]) => ({ clave, piezas }));
}
