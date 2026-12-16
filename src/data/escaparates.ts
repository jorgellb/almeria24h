/**
 * La publicidad hecha a medida de la web, fuera de los 22 huecos de la
 * pantalla de Publicidad: hoy, el escaparate de Comercial Vera en la portada
 * (components/EscaparateComercialVera.tsx).
 *
 * Cuenta en las estadísticas como un anuncio más: el navegador anota sus vistas
 * y clics con este hueco y esta pieza, la web los deja pasar
 * (lib/stats/preparar.ts) y el gestor los reconoce porque tiene la misma ficha
 * escrita en `escaparates()` (wordpress/almanzora-astro/inc/publicidad.php). Si
 * cambia aquí, tiene que cambiar allí: el gestor descarta lo que no conoce.
 *
 * La empresa solo sirve al contador del navegador para no repetir la vista de
 * una misma marca; el gestor no se fía de ella y toma la de su ficha.
 */
export const ESCAPARATE_COMERCIAL_VERA = {
  slot: 'escaparate',
  pieza: 'comercialvera50',
  empresa: 'Comercial Vera',
} as const;

export function esHuecoEscaparate(id: string): boolean {
  return id === ESCAPARATE_COMERCIAL_VERA.slot;
}
