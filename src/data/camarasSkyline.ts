/**
 * Lo común a las cámaras de SkylineWebcams de los bloques de /tiempo
 * (Mojácar, Pulpí: src/data/camarasMojacar.ts, src/data/camarasPulpi.ts).
 *
 * No van como las de Vera. Las condiciones de SkylineWebcams solo dejan
 * ponerlas en otra web con el código de su botón «Embed» y sin tocarlo:
 *
 *   <a href="PAGINA" target="_blank"><img src="IMAGEN" alt="TITULO"></a>
 *
 * Su imagen, servida por ellos y renovada cada minuto, enlazada a su página
 * con el directo. Prohíben copiarla, pasarla por otro servidor y tapar sus
 * marcas o textos: la imagen se pone tal cual y lo nuestro (el número y el
 * nombre) va debajo, nunca encima.
 *
 * VisioRay, la empresa de SkylineWebcams, autorizó en diciembre de 2026 el
 * directo de las de Mojácar y Pulpí en nuestra web, con su marca de agua a la
 * vista. Hasta que su servidor de vídeo admita nuestro dominio, va el código
 * «Embed».
 */

export interface CamaraSkyline {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  zona: 'pueblo' | 'playa';
  /** Su número en SkylineWebcams: el de su imagen. */
  skyline: number;
  /** Su página en SkylineWebcams, con el directo: adonde lleva la imagen. */
  pagina: string;
  /** El título de esa página, que el código «Embed» pone de texto alternativo. */
  titulo: string;
  /** La esquina de arriba a la izquierda de su tarjeta en la carta grande, en unidades del viewBox. */
  tarjeta: readonly [number, number];
  /** Hacia dónde se aparta el número de la chincheta en el móvil. */
  numero: readonly [number, number];
}

/**
 * La tarjeta de la carta grande, de 1.000 unidades de ancho: la imagen de
 * Skyline (450×264) y, debajo, el pie con el nombre. Con 240 caben tres en
 * columna en el mar de Mojácar.
 */
export const ANCHO_TARJETA = 240;
export const ALTO_IMAGEN = (ANCHO_TARJETA * 264) / 450;
export const ALTO_PIE = 48;

/** La imagen del código «Embed»: la sirve SkylineWebcams y la renueva cada minuto. */
export function imagenSkyline(c: Pick<CamaraSkyline, 'skyline'>): string {
  return `https://embed.skylinewebcams.com/img/${c.skyline}.jpg`;
}

/** La tarjeta entera en la carta grande: la imagen y su pie. */
export function rectanguloDeTarjeta(c: Pick<CamaraSkyline, 'tarjeta'>) {
  return { x: c.tarjeta[0], y: c.tarjeta[1], ancho: ANCHO_TARJETA, alto: ALTO_IMAGEN + ALTO_PIE };
}

/**
 * La línea de la cámara a su tarjeta: recta, hasta el borde izquierdo de la
 * imagen, a la altura de la cámara si la imagen llega y, si no, por su borde.
 */
export function rutaHastaTarjeta(inicio: [number, number], c: Pick<CamaraSkyline, 'tarjeta'>): [number, number][] {
  const [x, y] = c.tarjeta;
  return [inicio, [x, Math.min(y + ALTO_IMAGEN - 14, Math.max(y + 14, inicio[1]))]];
}
