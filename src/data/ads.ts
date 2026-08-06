/**
 * Configuración de los espacios publicitarios.
 *
 * Formato 300×600 (el "half page" del IAB), 7 por raíl. Dos avisos de tamaño
 * que conviene tener presentes al venderlos:
 *
 *  - ANCHO: contenido (1280) + dos raíles (600) + huecos (48) = 1928px. En una
 *    pantalla de 1920 no entran los dos si el contenido no encoge, así que la
 *    columna central se estrecha cuando aparecen. Por debajo de 1400px no se
 *    muestra ningún raíl: no hay sitio.
 *  - ALTO: 7 anuncios ocupan 4.344px de raíl y la portada mide unos 2.655px.
 *    Por eso un hueco sin creatividad no se pinta: si sólo se venden 4, se
 *    pintan 4 y la página no se estira con cajas vacías.
 */

export const AD_WIDTH = 300;
export const AD_HEIGHT = 600;
export const SLOTS_PER_RAIL = 7;

export interface AdCreative {
  /** Imagen de 300×600. Puede ser una ruta de /public o una URL absoluta. */
  image: string;
  /** Destino del anuncio. */
  href: string;
  /** Texto alternativo: nombre del anunciante, no "publicidad". */
  alt: string;
  /** Por defecto se abre en pestaña nueva. */
  sameTab?: boolean;
}

export interface AdSlot {
  /** Identificador estable del hueco, útil para medir y para vender. */
  id: string;
  /** Rótulo interno para el panel de ventas. */
  label: string;
  /** Creatividad servida directamente (venta propia). */
  creative?: AdCreative;
  /**
   * Código de una red publicitaria (AdSense, Google Ad Manager…).
   * Tiene prioridad sobre `creative`. Se inyecta tal cual: sólo pegar aquí
   * código de redes en las que se confíe.
   */
  html?: string;
}

function buildRail(side: 'izq' | 'der'): AdSlot[] {
  return Array.from({ length: SLOTS_PER_RAIL }, (_, index) => ({
    id: `${side}-${index + 1}`,
    label: `${side === 'izq' ? 'Izquierda' : 'Derecha'} ${index + 1}`,
  }));
}

/**
 * Para poner un anuncio, rellena `creative` o `html` en el hueco que toque.
 * Ejemplo:
 *   LEFT_RAIL[0].creative = {
 *     image: '/anuncios/muebles-vera.jpg',
 *     href: 'https://ejemplo.es',
 *     alt: 'Muebles Vera',
 *   };
 */
export const LEFT_RAIL: AdSlot[] = buildRail('izq');
export const RIGHT_RAIL: AdSlot[] = buildRail('der');

export function isFilled(slot: AdSlot): boolean {
  return Boolean(slot.html || slot.creative);
}

/**
 * Orden en el que se van intercalando los anuncios en móvil.
 *
 * No hay huecos separados para móvil: la creatividad se sube una sola vez y el
 * mismo hueco sirve para las dos pantallas. En escritorio sale en su raíl y en
 * móvil entre las noticias.
 *
 * Se alternan izquierda y derecha (izq-1, der-1, izq-2, der-2…) para que los
 * primeros huecos de cada raíl —los que se ven antes en escritorio— sean
 * también los que aparecen antes en móvil.
 */
export function mobileSequence(): AdSlot[] {
  const ordered: AdSlot[] = [];
  for (let i = 0; i < SLOTS_PER_RAIL; i++) {
    ordered.push(LEFT_RAIL[i], RIGHT_RAIL[i]);
  }
  return ordered.filter(isFilled);
}
