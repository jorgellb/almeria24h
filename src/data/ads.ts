/**
 * Modelo de datos de la publicidad.
 *
 * Formato 300×600 (el "half page" del IAB), 7 huecos por raíl. Dos avisos de
 * tamaño que conviene tener presentes al vender:
 *
 *  - ANCHO: contenido (1280) + dos raíles (600) + huecos (48) = 1928px. En una
 *    pantalla de 1920 no entran los dos si el contenido no encoge, así que la
 *    columna central se estrecha cuando aparecen.
 *  - ALTO: 7 anuncios ocupan 4.344px de raíl y la portada mide unos 2.655px.
 *    Por eso un hueco sin piezas no se pinta: si sólo se venden 4, se pintan 4
 *    y la página no se estira con cajas vacías.
 *
 * La forma de este fichero es la que consumirá el panel de administración:
 * un hueco es un registro con sus piezas y su velocidad de rotación.
 */

export const AD_WIDTH = 300;
export const AD_HEIGHT = 600;
export const SLOTS_PER_RAIL = 7;

/** Velocidad de rotación por defecto cuando un hueco tiene varias piezas. */
export const DEFAULT_ROTATION_MS = 6000;
export const MIN_ROTATION_MS = 2000;
export const MAX_ROTATION_MS = 30000;

export type AdMediaType = 'image' | 'video' | 'youtube';

export interface AdMedia {
  /**
   * `image`   → imagen por URL (propia o externa)
   * `video`   → fichero de vídeo por URL externa
   * `youtube` → se guarda el ID o la URL del vídeo; no se aloja nada
   */
  type: AdMediaType;
  url: string;
  /** Sólo para vídeo: imagen de portada mientras carga. */
  poster?: string;
}

/**
 * Extrae el identificador de un vídeo de YouTube.
 * Acepta lo que la gente pega de verdad: la URL de la barra, la de compartir,
 * la de incrustar, la de Shorts, o directamente el ID.
 */
export function youtubeId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;

  const patterns = [
    /[?&]v=([\w-]{11})/,
    /youtu\.be\/([\w-]{11})/,
    /youtube\.com\/embed\/([\w-]{11})/,
    /youtube\.com\/shorts\/([\w-]{11})/,
    /youtube\.com\/live\/([\w-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export interface AdSlot {
  /** Identificador estable del hueco: se usa para vender y para medir. */
  id: string;
  /** Rótulo interno para el panel. */
  label: string;
  /** Nombre del anunciante. Va como texto alternativo. */
  advertiser?: string;
  /** Destino del anuncio. */
  href?: string;
  /** Se abre en pestaña nueva salvo que se diga lo contrario. */
  sameTab?: boolean;
  /**
   * Piezas del hueco. Con una se muestra fija; con varias van pasando.
   * Pueden mezclarse imágenes y vídeos en el mismo carrusel.
   */
  media: AdMedia[];
  /** Milisegundos entre piezas. Se ignora si sólo hay una. */
  rotationMs?: number;
  /**
   * Código de una red publicitaria (AdSense, Ad Manager…).
   * Tiene prioridad sobre `media`. Se inyecta tal cual: sólo pegar aquí
   * código de redes en las que se confíe.
   */
  html?: string;
  /** Permite dejar una campaña cargada pero apagada. */
  active?: boolean;
}

function buildRail(side: 'izq' | 'der'): AdSlot[] {
  return Array.from({ length: SLOTS_PER_RAIL }, (_, index) => ({
    id: `${side}-${index + 1}`,
    label: `${side === 'izq' ? 'Izquierda' : 'Derecha'} ${index + 1}`,
    media: [],
    active: true,
  }));
}

/**
 * Para poner un anuncio, rellena el hueco que toque:
 *
 *   LEFT_RAIL[0].advertiser = 'Muebles Vera';
 *   LEFT_RAIL[0].href = 'https://cliente.es';
 *   LEFT_RAIL[0].media = [
 *     { type: 'image', url: '/anuncios/vera-1.jpg' },
 *     { type: 'image', url: '/anuncios/vera-2.jpg' },
 *     { type: 'video', url: '/anuncios/vera.mp4' },
 *   ];
 *   LEFT_RAIL[0].rotationMs = 5000;
 */
export const LEFT_RAIL: AdSlot[] = buildRail('izq');
export const RIGHT_RAIL: AdSlot[] = buildRail('der');

/** ¿Existe ese hueco? Se comprueba antes de tocar la base de datos. */
export function isKnownSlotId(id: string): boolean {
  return [...LEFT_RAIL, ...RIGHT_RAIL].some((slot) => slot.id === id);
}

/** Un hueco cuenta si está activo y tiene algo que mostrar. */
export function isFilled(slot: AdSlot): boolean {
  if (slot.active === false) return false;
  return Boolean(slot.html) || slot.media.length > 0;
}

/** La velocidad se acota para que nadie configure un parpadeo. */
export function rotationSpeed(slot: AdSlot): number {
  const raw = slot.rotationMs ?? DEFAULT_ROTATION_MS;
  return Math.min(MAX_ROTATION_MS, Math.max(MIN_ROTATION_MS, raw));
}

/**
 * Orden en el que se intercalan los anuncios en móvil.
 *
 * No hay huecos separados para móvil: la creatividad se sube una sola vez y el
 * mismo hueco sirve para las dos pantallas. Se alternan izquierda y derecha
 * (izq-1, der-1, izq-2…) para que los primeros huecos de cada raíl —los que se
 * ven antes en escritorio— sean también los que aparecen antes en móvil.
 */
export function mobileSequence(): AdSlot[] {
  const ordered: AdSlot[] = [];
  for (let i = 0; i < SLOTS_PER_RAIL; i++) {
    ordered.push(LEFT_RAIL[i], RIGHT_RAIL[i]);
  }
  return ordered.filter(isFilled);
}
