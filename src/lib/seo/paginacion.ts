/**
 * Páginas rastreables del archivo de una sección: `/seccion/vera?pagina=2`.
 *
 * POR QUÉ (plan SEO, 18-dic). Una sección pintaba sus 30 piezas más nuevas y el
 * resto llegaba con el botón «Mostrar más», que las pide a `/api/seccion`. Un
 * buscador no pulsa botones y `/api/` está cerrado en robots.txt, así que 284
 * noticias no tenían ningún camino de enlaces desde la portada: Google solo las
 * conocía por el mapa del sitio. Google pide para esto páginas con dirección
 * propia enlazadas con `<a href>`, y que cada una sea su propia canónica.
 *
 * El botón sigue igual para el lector; estas páginas son el camino que se
 * puede seguir enlace a enlace.
 */

/** El parámetro de la dirección. La página 1 no lo lleva nunca. */
export const PARAMETRO_PAGINA = 'pagina';

/** Más allá no hay archivo que pintar; evita que se pida la página 10⁹. */
const PAGINA_MAXIMA = 9999;

export type LecturaDePagina = { pagina: number } | { redirigir: true };

/**
 * Lee `?pagina=`. Sin parámetro es la 1. Cualquier otra forma de escribirla
 * —`1`, `02`, `dos`, `0`— redirige a la dirección buena: una sola dirección
 * por página, sin copias con canónicas distintas.
 */
export function leerPagina(valor: string | null): LecturaDePagina {
  if (valor === null) return { pagina: 1 };
  if (!/^[1-9]\d{0,3}$/.test(valor)) return { redirigir: true };
  const pagina = Number(valor);
  if (pagina === 1 || pagina > PAGINA_MAXIMA) return { redirigir: true };
  return { pagina };
}

/** La dirección de la página `n` de un archivo. */
export function rutaDePagina(base: string, n: number): string {
  return n <= 1 ? base : `${base}?${PARAMETRO_PAGINA}=${n}`;
}

/** Cuántas páginas tiene un archivo de `total` piezas. Siempre al menos una. */
export function ultimaPagina(total: number, porPagina: number): number {
  return Math.max(1, Math.ceil(total / porPagina));
}

/**
 * Los números que se enseñan en la barra de páginas: la primera, la última y
 * dos a cada lado de la actual. `null` es un hueco («…»), y un hueco que
 * taparía una sola página enseña esa página en vez de los puntos.
 */
export function paginasVisibles(actual: number, ultima: number): Array<number | null> {
  const VECINAS = 2;
  const desde = Math.max(1, actual - VECINAS);
  const hasta = Math.min(ultima, actual + VECINAS);

  const numeros: Array<number | null> = [];
  if (desde > 1) numeros.push(1);
  if (desde === 3) numeros.push(2);
  else if (desde > 3) numeros.push(null);
  for (let n = desde; n <= hasta; n++) numeros.push(n);
  if (hasta === ultima - 2) numeros.push(ultima - 1);
  else if (hasta < ultima - 2) numeros.push(null);
  if (hasta < ultima) numeros.push(ultima);
  return numeros;
}
