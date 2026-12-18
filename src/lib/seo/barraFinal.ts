/**
 * Una sola dirección por página (plan SEO, 18-dic).
 *
 * `/seccion/vera` y `/seccion/vera/` respondían las dos con 200 y cada una se
 * declaraba canónica a sí misma: dos copias de la misma página para Google. Lo
 * mismo con los episodios del podcast y con las páginas sueltas de la web (las
 * de Astro: /agenda, /tiempo, /contacto, /podcast y /marau-9-aniversario). La
 * forma buena es sin barra (la de los menús, los enlaces y el mapa del sitio);
 * la otra redirige con 301.
 *
 * Las noticias (`/<slug>/`), las legales (`/legal/…/`) y las páginas del gestor
 * (`/<slug>/`) llevan la barra por diseño y no se tocan.
 */

const SUELTAS = new Set(['/agenda/', '/tiempo/', '/contacto/', '/podcast/', '/marau-9-aniversario/']);
const CON_SLUG = /^\/(?:seccion|podcast)\/[^/]+\/$/;

/** La dirección sin la barra final si esta ruta la lleva de más; si no, null. */
export function sinBarraFinal(ruta: string): string | null {
  return SUELTAS.has(ruta) || CON_SLUG.test(ruta) ? ruta.slice(0, -1) : null;
}
