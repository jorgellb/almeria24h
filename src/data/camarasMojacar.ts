/**
 * Las cámaras de Mojácar, para el bloque «Mojácar, ahora mismo» de /tiempo.
 * Son las dos que enlaza la página del Ayuntamiento (PAGINA_CAMARAS_MOJACAR),
 * con sus nombres: las pone SkylineWebcams.
 *
 * Por eso no van como las de Vera. Las condiciones de SkylineWebcams solo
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
import { proyectar, VISTA } from './mapaMojacarMarco';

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

export const PAGINA_CAMARAS_MOJACAR = 'https://www.mojacar.es/informacion/webcam/';

/** La tarjeta de la carta grande: la imagen de Skyline (450×264) y, debajo, el pie con el nombre. */
export const ANCHO_TARJETA = 300;
export const ALTO_IMAGEN = (ANCHO_TARJETA * 264) / 450;
export const ALTO_PIE = 48;

/*
  Las dos tarjetas, una encima de otra en el mar, cada una a la altura de su
  cámara: la línea va derecha desde la chincheta.
*/
const COLUMNA = 620;

export const CAMARAS_MOJACAR: readonly CamaraMojacar[] = [
  {
    id: 'plaza-nueva',
    nombre: 'Mirador de la Plaza Nueva',
    lat: 37.1409758,
    lon: -1.8515741,
    zona: 'pueblo',
    skyline: 4868,
    pagina: 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/mojacar-plaza-nueva.html',
    titulo: '【LIVE】 Cámara web en directo Mojácar - Plaza Nueva | SkylineWebcams',
    tarjeta: [COLUMNA, 92],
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
    tarjeta: [COLUMNA, 336],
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

/** La línea de la cámara a su tarjeta: derecha, hasta el borde izquierdo de la imagen. */
export function rutaDeCamara(c: CamaraMojacar): [number, number][] {
  const inicio = chincheta(c);
  const [x, y] = c.tarjeta;
  return [inicio, [x, Math.min(y + ALTO_IMAGEN - 14, Math.max(y + 14, inicio[1]))]];
}

/** En el móvil la carta se recorta al pueblo y la playa. */
export const RECORTE_MOVIL = { x: 230, y: 130, ancho: 520, alto: 440 } as const;
