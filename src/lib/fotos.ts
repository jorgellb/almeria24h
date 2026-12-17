/**
 * Fotos de las noticias a su tamaño.
 *
 * POR QUÉ (17-dic). Cada foto iba en un solo tamaño a cualquier pantalla: las
 * listas, la copia de 1.024 px que guarda WordPress; la noticia, la original.
 * Muchas son PNG, y una tarjeta de 300 px bajaba un mapa de 500 KB. Las páginas
 * pesaban de 3,4 a 6,8 MB, casi todo fotos.
 *
 * CÓMO. La web sirve cada foto del gestor reducida y en WebP:
 *
 *   /foto/480/2026/12/palomares-1024x610.png
 *     → cms.../wp-content/uploads/2026/12/palomares-1024x610.png, a 480 px y en WebP
 *
 * y cada tarjeta da un `srcset` con los anchos de la lista y un `sizes` con lo
 * que mide en pantalla, para que el navegador baje la que le sirve. Se hace en
 * la web y no en el gestor para no tocar sus datos ni regenerar miles de
 * copias, y vale igual para las fotos que ya hay que para las que vengan.
 *
 * Este módulo no depende de nada: lo usan también los componentes de React en
 * el navegador, y allí tiene que dar exactamente lo mismo que en el servidor.
 * La conversión está en fotosServidor.ts.
 */

/**
 * De dónde salen las fotos. Fijo a propósito y no tomado de WORDPRESS_URL: el
 * navegador no ve esa variable, y la dirección reducida tiene que salir igual en
 * los dos lados. Si el gestor cambia de dominio, se cambia aquí.
 */
export const ORIGEN_DE_FOTOS = 'https://cms.actualidadalmanzora.es';
const SUBIDAS = '/wp-content/uploads/';
const PREFIJO = '/foto/';

/**
 * Los únicos anchos que se sirven. Una lista cerrada, porque cada ancho es una
 * conversión y una copia en disco: aceptar cualquiera dejaría a quien quisiera
 * pedir la misma foto a 1, 2, 3… píxeles y llenar el disco.
 */
export const ANCHOS_DE_FOTO = [160, 320, 480, 640, 800, 1024, 1280, 1600] as const;

/** El tope habitual: las listas parten de la copia de 1.024 px que guarda WordPress. */
const TOPE_DE_LISTA = 1024;

/** Sin SVG: puede llevar código dentro y no es una foto que reducir. */
const FOTO = /\.(?:jpe?g|png|webp|gif|avif)$/i;

/**
 * Comprueba la ruta dentro de las subidas, tal como va en la dirección (con
 * sus %XX). Cada tramo, ya descodificado, no puede estar vacío, empezar por
 * punto ni esconder una barra: así no hay forma de salir de las subidas ni de
 * pedir un fichero oculto.
 */
function rutaLimpia(ruta: string): string | null {
  if (!ruta || !FOTO.test(ruta)) return null;
  for (const tramo of ruta.split('/')) {
    let claro: string;
    try {
      claro = decodeURIComponent(tramo);
    } catch {
      return null;
    }
    if (!claro || claro.startsWith('.') || /[/\\\0]/.test(claro)) return null;
  }
  return ruta;
}

/** La ruta dentro de las subidas si `url` es una foto del gestor; si no, null. */
function rutaDeFoto(url: string | null | undefined): string | null {
  if (!url) return null;
  let direccion: URL;
  try {
    direccion = new URL(url);
  } catch {
    return null;
  }
  if (direccion.origin !== ORIGEN_DE_FOTOS) return null;
  if (!direccion.pathname.startsWith(SUBIDAS)) return null;
  return rutaLimpia(direccion.pathname.slice(SUBIDAS.length));
}

/** `/foto/<ancho>/<ruta>` para una foto del gestor; null para cualquier otra. */
export function fotoReducida(url: string | null | undefined, ancho: number): string | null {
  const ruta = rutaDeFoto(url);
  return ruta ? `${PREFIJO}${ancho}/${ruta}` : null;
}

/**
 * La misma foto, con sus mismos píxeles, pero en WebP: la copia al mayor
 * ancho de la lista, que nunca se agranda (como mucho 1.600 px). Para lo que
 * se pinta a su tamaño natural y no trae su ancho escrito (las fotos del
 * texto) o va en huecos de varios tamaños con un mismo componente (los
 * anuncios), donde un srcset podría estirarlas o pedir la copia equivocada.
 * Un GIF animado sale como WebP animado.
 */
export function fotoATamanoPropio(url: string | null | undefined): string | null {
  return fotoReducida(url, ANCHOS_DE_FOTO[ANCHOS_DE_FOTO.length - 1]);
}

/**
 * El `srcset` de una foto del gestor, con los anchos de la lista hasta `tope`;
 * undefined para cualquier otra, que va sola en su `src`.
 *
 * Siempre con su `sizes` al lado: sin él el navegador entiende que la foto
 * ocupa toda la pantalla y baja la mayor.
 */
export function srcsetDeFoto(url: string | null | undefined, tope: number = TOPE_DE_LISTA): string | undefined {
  const ruta = rutaDeFoto(url);
  if (!ruta) return undefined;
  return ANCHOS_DE_FOTO.filter((ancho) => ancho <= tope)
    .map((ancho) => `${PREFIJO}${ancho}/${ruta} ${ancho}w`)
    .join(', ');
}

/** Lee `/foto/<ancho>/<ruta>`. Null si el ancho no es de la lista o la ruta no es limpia. */
export function pedidoDeFoto(camino: string): { ancho: number; ruta: string } | null {
  if (!camino.startsWith(PREFIJO)) return null;
  const resto = camino.slice(PREFIJO.length);
  const barra = resto.indexOf('/');
  if (barra < 1) return null;
  const ancho = Number(resto.slice(0, barra));
  if (!(ANCHOS_DE_FOTO as readonly number[]).includes(ancho)) return null;
  const ruta = rutaLimpia(resto.slice(barra + 1));
  return ruta ? { ancho, ruta } : null;
}

/** La dirección de la original en el gestor. */
export function origenDeFoto(ruta: string): string {
  return `${ORIGEN_DE_FOTOS}${SUBIDAS}${ruta}`;
}

/**
 * `srcSet` y `sizes` para un `<img>` de React: `<img src={url} {...propsDeFoto(url, '96px')} />`.
 * Vacío si la foto no es del gestor, y entonces va sola en su `src`.
 *
 * `sizes` es lo que mide la foto EN PANTALLA en cada tramo, medido en la web
 * (17-dic, ver el commit): si se cambia el diseño de una tarjeta, hay que
 * cambiar también su `sizes`, o el navegador bajará una copia de otro tamaño.
 */
export function propsDeFoto(
  url: string | null | undefined,
  sizes: string,
  tope?: number
): { srcSet?: string; sizes?: string } {
  const srcSet = srcsetDeFoto(url, tope);
  return srcSet ? { srcSet, sizes } : {};
}

/** Lo mismo para Astro, que escribe los atributos tal cual: `srcset` en minúsculas. */
export function atributosDeFoto(
  url: string | null | undefined,
  sizes: string,
  tope?: number
): { srcset?: string; sizes?: string } {
  const srcset = srcsetDeFoto(url, tope);
  return srcset ? { srcset, sizes } : {};
}
