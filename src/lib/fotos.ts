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
 * Las otras webs cuyas fotos también se sirven reducidas, con su clave en la
 * dirección: `/foto/<clave>/<ancho>/<ruta>`. Una lista cerrada: la web solo
 * trae fotos de los sitios que se escriben aquí, nunca de uno que venga en la
 * petición.
 *
 *  - turismo: la agenda (17-dic). Sus carteles llegan en PNG y, en un móvil,
 *    el navegador elegía la copia de 768 px de la fuente: 1 MB por cartel.
 *
 * Las del gestor siguen en `/foto/<ancho>/<ruta>`, sin clave: sus direcciones
 * y las copias que ya hay en disco no cambian.
 */
const OTROS_ORIGENES = {
  turismo: 'https://www.turismolevantealmeriense.es',
} as const;

/** De qué web es una foto: `cms` (el gestor) o una de `OTROS_ORIGENES`. */
export type FuenteDeFoto = 'cms' | keyof typeof OTROS_ORIGENES;

const ORIGEN_DE: Record<FuenteDeFoto, string> = { cms: ORIGEN_DE_FOTOS, ...OTROS_ORIGENES };

/** El tramo de la dirección que va antes del ancho: nada para el gestor. */
const tramoDe = (fuente: FuenteDeFoto) => (fuente === 'cms' ? '' : `${fuente}/`);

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

/** De qué web es y su ruta dentro de las subidas, si `url` es una foto de una web de la lista; si no, null. */
function rutaDeFoto(url: string | null | undefined): { fuente: FuenteDeFoto; ruta: string } | null {
  if (!url) return null;
  let direccion: URL;
  try {
    direccion = new URL(url);
  } catch {
    return null;
  }
  const fuente = (Object.keys(ORIGEN_DE) as FuenteDeFoto[]).find((f) => ORIGEN_DE[f] === direccion.origin);
  if (!fuente) return null;
  if (!direccion.pathname.startsWith(SUBIDAS)) return null;
  const ruta = rutaLimpia(direccion.pathname.slice(SUBIDAS.length));
  return ruta ? { fuente, ruta } : null;
}

/** `/foto/<ancho>/<ruta>` para una foto del gestor (con su clave delante si es de otra web de la lista); null para cualquier otra. */
export function fotoReducida(url: string | null | undefined, ancho: number): string | null {
  const foto = rutaDeFoto(url);
  return foto ? `${PREFIJO}${tramoDe(foto.fuente)}${ancho}/${foto.ruta}` : null;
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
  const foto = rutaDeFoto(url);
  if (!foto) return undefined;
  return ANCHOS_DE_FOTO.filter((ancho) => ancho <= tope)
    .map((ancho) => `${PREFIJO}${tramoDe(foto.fuente)}${ancho}/${foto.ruta} ${ancho}w`)
    .join(', ');
}

/**
 * Lee `/foto/<ancho>/<ruta>` (del gestor) o `/foto/<clave>/<ancho>/<ruta>` (de
 * otra web de la lista). Null si la clave no está en la lista, el ancho no es
 * de la lista o la ruta no es limpia.
 */
export function pedidoDeFoto(camino: string): { ancho: number; ruta: string; fuente: FuenteDeFoto } | null {
  if (!camino.startsWith(PREFIJO)) return null;
  let resto = camino.slice(PREFIJO.length);
  let fuente: FuenteDeFoto = 'cms';
  const clave = resto.slice(0, resto.indexOf('/'));
  if (Object.hasOwn(OTROS_ORIGENES, clave)) {
    fuente = clave as FuenteDeFoto;
    resto = resto.slice(clave.length + 1);
  }
  const barra = resto.indexOf('/');
  if (barra < 1) return null;
  const ancho = Number(resto.slice(0, barra));
  if (!(ANCHOS_DE_FOTO as readonly number[]).includes(ancho)) return null;
  const ruta = rutaLimpia(resto.slice(barra + 1));
  return ruta ? { ancho, ruta, fuente } : null;
}

/** La dirección de la original en su web (el gestor, si no se dice otra). */
export function origenDeFoto(ruta: string, fuente: FuenteDeFoto = 'cms'): string {
  return `${ORIGEN_DE[fuente]}${SUBIDAS}${ruta}`;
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
