/**
 * Recortes que respetan el punto de interés de una foto.
 *
 * El problema es viejo y se ve todos los días: la misma foto tiene que salir
 * apaisada en la portada, cuadrada en Instagram y vertical en una historia. Un
 * recorte desde el centro —lo que hace todo el mundo, WordPress incluido— deja
 * fuera al alcalde que está hablando en un lado y encuadra la pared del fondo.
 *
 * La solución no es guardar tres recortes, que multiplica los ficheros y hay
 * que rehacerlos cuando cambia el diseño. Es guardar UN punto: dónde está lo que
 * importa. De ahí sale cualquier encuadre, ahora y el día que la portada cambie
 * de proporciones.
 *
 * Dos formas de aplicarlo, y la primera resuelve casi todo:
 *
 *  1. `posicionCss` da un `object-position` para usar con `object-fit: cover`.
 *     El navegador recorta solo, no se genera ningún fichero y funciona en
 *     cualquier tamaño de pantalla. Es lo que usa la web.
 *  2. `recorteDe` da el rectángulo en píxeles, para cuando hace falta un
 *     fichero de verdad: la imagen que se manda a Facebook o a WhatsApp, que no
 *     ejecutan CSS.
 */

/** Punto de interés, en proporción desde la esquina superior izquierda. */
export interface Foco {
  x: number;
  y: number;
}

/** Si nadie ha marcado nada, el centro: el comportamiento de toda la vida. */
export const FOCO_CENTRO: Foco = { x: 0.5, y: 0.5 };

const acotar = (n: number) => Math.min(1, Math.max(0, n));

/**
 * `object-position` para CSS.
 *
 * El porcentaje de `object-position` NO es «píntalo en este punto del recuadro»
 * sino «alinea este punto de la imagen con el mismo punto del recuadro», que es
 * justo lo que hace falta y por lo que la conversión es directa. Es también el
 * motivo de que funcione igual recorte lo que recorte.
 */
export function posicionCss(foco: Foco | null): string {
  const f = foco ?? FOCO_CENTRO;
  const pc = (n: number) => `${(acotar(n) * 100).toFixed(1)}%`;
  return `${pc(f.x)} ${pc(f.y)}`;
}

export interface Recorte {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/**
 * El mayor rectángulo con la proporción pedida que quepa en la imagen,
 * colocado lo más centrado posible sobre el punto de interés.
 *
 * «Lo más posible» es la parte que importa: con el punto pegado a un borde no
 * se puede centrar sin salirse de la foto, así que el rectángulo se pega a ese
 * borde. Sin ese ajuste saldrían recortes con franjas vacías, que es peor que
 * no respetar el punto.
 */
export function recorteDe(
  ancho: number,
  alto: number,
  relacion: number,
  foco: Foco | null
): Recorte {
  if (ancho <= 0 || alto <= 0 || !Number.isFinite(relacion) || relacion <= 0) {
    return { x: 0, y: 0, ancho: Math.max(0, ancho), alto: Math.max(0, alto) };
  }

  const f = foco ?? FOCO_CENTRO;
  const propia = ancho / alto;

  /* Si la proporción pedida es más ancha que la de la foto, manda el ancho y se
     recorta por arriba y por abajo. Si es más estrecha, al revés. */
  let w: number;
  let h: number;
  if (relacion >= propia) {
    w = ancho;
    h = ancho / relacion;
  } else {
    h = alto;
    w = alto * relacion;
  }

  /* Centrado en el punto, y después empujado hacia dentro si se sale. */
  const x = Math.min(Math.max(acotar(f.x) * ancho - w / 2, 0), ancho - w);
  const y = Math.min(Math.max(acotar(f.y) * alto - h / 2, 0), alto - h);

  return { x: Math.round(x), y: Math.round(y), ancho: Math.round(w), alto: Math.round(h) };
}

/**
 * Los encuadres que se usan de verdad en esta casa.
 *
 * Están aquí y no en cada componente para que salgan todos del mismo sitio: el
 * día que la portada cambie de proporción, se cambia una línea y no siete.
 */
export const RELACIONES = {
  /** Apertura de portada y cabecera de noticia. */
  portada: 16 / 9,
  /** Lo que piden Facebook, WhatsApp y X al compartir (1200x630). */
  social: 1200 / 630,
  /** Cuadrado de Instagram. */
  cuadrado: 1,
  /** Historia vertical. */
  vertical: 9 / 16,
  /** Tarjeta de la rejilla de sección. */
  tarjeta: 4 / 3,
} as const;

export type NombreRelacion = keyof typeof RELACIONES;

export const ETIQUETAS_RELACION: Record<NombreRelacion, string> = {
  portada: 'Portada 16:9',
  social: 'Compartir 1.91:1',
  cuadrado: 'Cuadrado 1:1',
  vertical: 'Vertical 9:16',
  tarjeta: 'Tarjeta 4:3',
};

/**
 * Dónde queda el punto de interés después de recortar la foto.
 *
 * Al recortar cambian las proporciones, y el punto está guardado EN
 * PROPORCIÓN: sin recalcularlo, un punto que estaba sobre una cara acaba
 * señalando cualquier otra cosa, y los recortes automáticos de la web salen mal
 * sin que nadie lo haya tocado. El fallo aparecería semanas después y en una
 * página distinta de donde se hizo el recorte.
 *
 * Si el punto se queda FUERA de lo recortado, se devuelve `null`: ya no señala
 * nada de la foto, y conservarlo sería peor que no tener ninguno, porque el
 * centro —lo que se usa a falta de punto— al menos es una posición razonable.
 *
 * `recorte` va en proporción de la foto original, igual que las regiones.
 */
export function mapearFoco(
  foco: Foco | null,
  recorte: { x: number; y: number; ancho: number; alto: number }
): Foco | null {
  if (!foco) return null;
  if (recorte.ancho <= 0 || recorte.alto <= 0) return null;

  const x = (foco.x - recorte.x) / recorte.ancho;
  const y = (foco.y - recorte.y) / recorte.alto;

  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

/** Las proporciones que ofrece el recorte, con «libre» delante. */
export const RECORTES_OFRECIDOS: { id: string; etiqueta: string; relacion: number | null }[] = [
  { id: 'libre', etiqueta: 'Libre', relacion: null },
  { id: 'portada', etiqueta: '16:9', relacion: RELACIONES.portada },
  { id: 'tarjeta', etiqueta: '4:3', relacion: RELACIONES.tarjeta },
  { id: 'cuadrado', etiqueta: '1:1', relacion: RELACIONES.cuadrado },
  { id: 'vertical', etiqueta: '9:16', relacion: RELACIONES.vertical },
];
