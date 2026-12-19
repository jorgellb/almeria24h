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

/**
 * Carril central: una banda horizontal dentro del cuerpo del diario.
 *
 * Admite dos formatos, y son los tamaños estándar del IAB para que un
 * anunciante pueda reutilizar creatividades que ya tenga:
 *   ancho   970×250 — "billboard", ocupa toda la columna
 *   pequeno 300×250 — "medium rectangle", el más vendido
 *
 * Con varios pequeños se forma una marquesina que pasa de derecha a
 * izquierda; con uno solo se queda quieto, porque animar una sola pieza sería
 * movimiento gratuito.
 */
/*
  LA ALTURA DEL BANNER ANCHO, medida sobre las creatividades de verdad.

  Estaba en 970×250, o sea proporción 3,88. Las cuatro que hay cargadas son
  1160×400 (2,90), 1134×378 (3,00), 1160×350 (3,31) y 1600×533 (3,00). El hueco
  era MÁS ANCHO que las imágenes que se le meten, y como se recortan al ocupar el
  hueco, el banner se comía una cuarta parte del alto de cada creatividad. De ahí
  la sensación de que quedaban bajos: no es que faltara altura al diseño, es que
  el recorte se la quitaba a la imagen.

  330 de alto son 2,94, que es lo que piden tres de las cuatro. Y las piezas
  pasan a encajarse SIN RECORTAR: en publicidad, un recorte puede llevarse un
  teléfono o un logotipo, y eso no se puede permitir por ganar un borde limpio.
*/
export const AD_CENTRAL_ANCHO = { width: 970, height: 330 };
export const AD_CENTRAL_PEQUENO = { width: 300, height: 250 };
export const CENTER_SLOTS = 8;

export type FormatoCentral = 'ancho' | 'pequeno';

/** Segundos que tarda la marquesina en dar una vuelta completa. */
export const DEFAULT_MARQUESINA_S = 40;
export const MIN_MARQUESINA_S = 10;
export const MAX_MARQUESINA_S = 120;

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
  /**
   * Lo que trae cada imagen desde que el gestor guarda una ficha por imagen:
   * su identificador (para contar sus vistas y clics), su enlace, dónde se abre
   * y la empresa. Sin ellos, manda lo del hueco, como antes.
   */
  id?: string;
  href?: string;
  destino?: DestinoEnlace;
  advertiser?: string;
  /**
   * Solo imágenes de huecos anchos: la de 300×250 que sale por debajo de 768 px,
   * porque el banner de 970×330 encogido a la columna del móvil no se lee.
   * Es la misma pieza (mismo id, enlace y cifras); sin ella, sale la de siempre.
   */
  urlMovil?: string;
}

/** Cuántas imágenes del carrusel pequeño se ven a la vez en cada aparato. */
export type Visibles = { escritorio: number; tableta: number; movil: number };

/** Las mismas que el gestor (publicidad.php) y la pantalla de Publicidad (logica.js). */
export const VISIBLES_DE_FABRICA: Readonly<Visibles> = { escritorio: 3, tableta: 3, movil: 1 };
export const VISIBLES_MAXIMO: Readonly<Visibles> = { escritorio: 5, tableta: 4, movil: 3 };

/**
 * Cuántas se ven en cada aparato, acotadas de 1 al máximo de cada uno. Lo que
 * falte o no sea un número se queda en el de fábrica.
 */
export function visiblesDe(v?: Partial<Record<keyof Visibles, unknown>> | null): Visibles {
  const fuente = v && typeof v === 'object' ? v : {};
  const uno = (aparato: keyof Visibles): number => {
    const valor = fuente[aparato];
    const numero = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : NaN;
    if (!Number.isFinite(numero)) return VISIBLES_DE_FABRICA[aparato];
    return Math.min(VISIBLES_MAXIMO[aparato], Math.max(1, Math.trunc(numero)));
  };
  return { escritorio: uno('escritorio'), tableta: uno('tableta'), movil: uno('movil') };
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

export type DestinoEnlace = 'auto' | 'misma' | 'nueva';

/**
 * ¿Esta dirección lleva a nuestro propio sitio?
 *
 * Cuenta como interna la que empieza por `/` —que es como se escriben aquí— y
 * la absoluta que apunte a este dominio. Lo que no se pueda interpretar se trata
 * como externa, que es la opción prudente: abrir fuera de más nunca rompe nada,
 * y abrir dentro algo ajeno sí.
 */
export function esEnlaceInterno(href: string, dominio: string): boolean {
  const limpio = href.trim();
  if (!limpio) return false;
  if (limpio.startsWith('/') && !limpio.startsWith('//')) return true;
  try {
    return new URL(limpio).hostname.replace(/^www\./, '') === dominio.replace(/^www\./, '');
  } catch {
    return false;
  }
}

/** Si al final se abre aquí o en otra pestaña, resuelto. */
export function seAbreAqui(
  destino: DestinoEnlace | undefined,
  href: string,
  dominio: string
): boolean {
  if (destino === 'misma') return true;
  if (destino === 'nueva') return false;
  return esEnlaceInterno(href, dominio);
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
  /**
   * Dónde se abre el enlace.
   *
   *   `auto`   — lo decide la propia dirección: si apunta a este periódico se
   *              abre aquí; si se va fuera, en pestaña nueva. Es lo que hay que
   *              hacer casi siempre y por eso es lo de fábrica.
   *   `misma`  — siempre en esta ventana.
   *   `nueva`  — siempre en pestaña nueva.
   *
   * La distinción importa: mandar a un lector a una pestaña nueva para llevarlo
   * a otra página del propio periódico le deja dos pestañas abiertas del mismo
   * sitio y le rompe el botón de volver.
   */
  destino?: DestinoEnlace;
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
  /**
   * Sólo para los huecos del carril central: si la pieza ocupa todo el ancho
   * o si es una de las pequeñas que van pasando.
   */
  formato?: FormatoCentral;
  /** Segundos por vuelta del carrusel de los huecos pequeños del centro. */
  marquesinaS?: number;
  /** Solo los pequeños del centro: cuántas imágenes se ven a la vez en cada aparato. */
  visibles?: Visibles;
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

/**
 * Carril central. El primero nace como banner ancho y el resto pequeños,
 * que es el reparto habitual: una pieza destacada y una tira de patrocinadores.
 * Cada hueco puede cambiar de formato desde el panel.
 */
export const CENTER_RAIL: AdSlot[] = Array.from({ length: CENTER_SLOTS }, (_, index) => ({
  id: `centro-${index + 1}`,
  label: `Central ${index + 1}`,
  media: [],
  active: true,
  formato: index === 0 ? ('ancho' as const) : ('pequeno' as const),
}));

/** Todos los huecos, en el orden en que se siembran y se listan. */
export const ALL_SLOTS: AdSlot[] = [...LEFT_RAIL, ...RIGHT_RAIL, ...CENTER_RAIL];

/** ¿Existe ese hueco? Se comprueba antes de tocar la base de datos. */
export function isKnownSlotId(id: string): boolean {
  return ALL_SLOTS.some((slot) => slot.id === id);
}

/** Un hueco cuenta si está activo y tiene algo que mostrar. */
export function isFilled(slot: AdSlot): boolean {
  if (slot.active === false) return false;
  return Boolean(slot.html) || slot.media.length > 0;
}

/**
 * Las bandas laterales sin ninguna campaña puesta. Lo calcula el servidor al
 * pintar la página (Layout.astro): una banda vacía no se reserva desde el
 * principio, y la columna no salta cuando el navegador recibe la lista.
 */
export function bandasSinCampana(slots: AdSlot[]): Array<'left' | 'right'> {
  const porBanda = anunciosPorBanda(slots);
  return (['left', 'right'] as const).filter((lado) => porBanda[lado] === 0);
}

/**
 * Cuántos huecos con campaña lleva cada banda. Lo usa el servidor para
 * reservar desde el primer pintado el alto que van a ocupar (Layout.astro y
 * global.css): en una página corta —la de un autor, por ejemplo— la banda
 * crecía al llegar la lista y empujaba el pie hacia abajo de golpe.
 */
export function anunciosPorBanda(slots: AdSlot[]): { left: number; right: number } {
  const cuantos = (prefijo: string) => slots.filter((slot) => slot.id.startsWith(prefijo) && isFilled(slot)).length;
  return { left: cuantos('izq-'), right: cuantos('der-') };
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

/** Acota la velocidad de la marquesina para que no quede ilegible. */
export function marquesinaSegundos(segundos?: number | null): number {
  const bruto = segundos ?? DEFAULT_MARQUESINA_S;
  return Math.min(MAX_MARQUESINA_S, Math.max(MIN_MARQUESINA_S, bruto));
}
