/**
 * Lo que Cloudflare puede guardar de una página pintada con datos del gestor:
 * un minuto, y mientras se revalida se sirve lo viejo.
 *
 * Si la página se pintó sin ellos (el gestor no respondió y no había copia),
 * no se guarda: si no, Cloudflare la daba vacía hasta once minutos después de
 * que el gestor volviera (revisión del 20-dic).
 */
export const CACHE_DE_PAGINA = 'public, max-age=0, s-maxage=60, stale-while-revalidate=600';

export function cacheDePagina(sinDatos: boolean): string {
  return sinDatos ? 'no-store' : CACHE_DE_PAGINA;
}
