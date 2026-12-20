/**
 * Las cámaras de Mojácar, para el bloque «Mojácar, ahora mismo» de /tiempo:
 * las tres de SkylineWebcams. Dos las enlaza la página del Ayuntamiento
 * (https://www.mojacar.es/informacion/webcam/), que les pone nombre; la de
 * Marina de la Torre está en el hotel Marina Playa, entre las playas de
 * Marina de la Torre y Rumina, junto a la desembocadura del río Aguas.
 *
 * No van como las de Vera. Las condiciones de SkylineWebcams solo
 * dejan ponerlas en otra web con el código de su botón «Embed» y sin tocarlo:
 *
 *   <a href="PAGINA" target="_blank"><img src="IMAGEN" alt="TITULO"></a>
 *
 * Su imagen, servida por ellos y renovada cada minuto, enlazada a su página
 * con el directo. Prohíben copiarla, pasarla por otro servidor y tapar sus
 * marcas o textos: aquí la imagen se pone tal cual y lo nuestro (el número y
 * el nombre) va debajo, nunca encima.
 *
 * Van de norte a sur, y ese es su número en la carta.
 */
import { PROYECCION, proyectar, VISTA } from './mapaMojacarMarco';

export { VISTA };

export interface CamaraMojacar {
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
 * La tarjeta de la carta grande: la imagen de Skyline (450×264) y, debajo, el
 * pie con el nombre. Con 240 caben las tres en columna en el mar.
 */
export const ANCHO_TARJETA = 240;
export const ALTO_IMAGEN = (ANCHO_TARJETA * 264) / 450;
export const ALTO_PIE = 48;

/*
  Las tres tarjetas, una encima de otra en el mar, a lo alto de toda la carta.
  Las del pueblo y Venta del Bancal quedan a la altura de su cámara y su línea
  va horizontal; la de Marina de la Torre, que está más al norte de lo que
  deja la columna, sube un poco.
*/
const COLUMNA = 670;

export const CAMARAS_MOJACAR: readonly CamaraMojacar[] = [
  {
    id: 'marina-de-la-torre',
    nombre: 'Marina de la Torre',
    lat: 37.156215,
    lon: -1.8265389,
    zona: 'playa',
    skyline: 2904,
    pagina: 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar.html',
    titulo: '【EN VIVO】 Cámara web en Mojácar | SkylineWebcams',
    tarjeta: [COLUMNA, 8],
    numero: [20, -14],
  },
  {
    id: 'plaza-nueva',
    nombre: 'Mirador de la Plaza Nueva',
    lat: 37.1409758,
    lon: -1.8515741,
    zona: 'pueblo',
    skyline: 4868,
    pagina: 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar-plaza-nueva.html',
    titulo: '【LIVE】 Cámara web en directo Mojácar - Plaza Nueva | SkylineWebcams',
    tarjeta: [COLUMNA, 209.5],
    numero: [-20, -14],
  },
  {
    id: 'venta-del-bancal',
    nombre: 'Playa Venta del Bancal',
    lat: 37.1019515,
    lon: -1.8464622,
    zona: 'playa',
    skyline: 4837,
    pagina: 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/playa-de-mojacar.html',
    titulo: '【LIVE】 Cámara web en directo Playa de Mojácar - Andalucía | SkylineWebcams',
    tarjeta: [COLUMNA, 411],
    numero: [-20, 14],
  },
];

/** La imagen del código «Embed»: la sirve SkylineWebcams y la renueva cada minuto. */
export function imagenSkyline(c: CamaraMojacar): string {
  return `https://embed.skylinewebcams.com/img/${c.skyline}.jpg`;
}

/** Dónde está la cámara en la carta, en unidades del viewBox. */
export function chincheta(c: CamaraMojacar): [number, number] {
  return proyectar([c.lon, c.lat]);
}

/** La tarjeta entera en la carta grande: la imagen y su pie. */
export function rectanguloDeTarjeta(c: CamaraMojacar) {
  return { x: c.tarjeta[0], y: c.tarjeta[1], ancho: ANCHO_TARJETA, alto: ALTO_IMAGEN + ALTO_PIE };
}

/**
 * La línea de la cámara a su tarjeta: recta, hasta el borde izquierdo de la
 * imagen, a la altura de la cámara si la imagen llega y, si no, por su borde.
 */
export function rutaDeCamara(c: CamaraMojacar): [number, number][] {
  const inicio = chincheta(c);
  const [x, y] = c.tarjeta;
  return [inicio, [x, Math.min(y + ALTO_IMAGEN - 14, Math.max(y + 14, inicio[1]))]];
}

/** En el móvil la carta se recorta al pueblo y la playa, de Marina de la Torre a Venta del Bancal. */
export const RECORTE_MOVIL = { x: 230, y: 110, ancho: 520, alto: 440 } as const;

/** La rosa, en el mar, a la derecha de la primera tarjeta. */
export const ROSA: readonly [number, number] = [955, 64];

/** La escala de 2 km, abajo a la izquierda: el mar lo ocupan las tarjetas. */
const KM = 1000 / PROYECCION.metrosPorUnidad;
export const ESCALA = { x: 24, y: 572, ancho: KM * 2 } as const;
