/**
 * Las cámaras de Mojácar, para el bloque «Mojácar, ahora mismo» de /tiempo:
 * las tres de SkylineWebcams. Dos las enlaza la página del Ayuntamiento
 * (https://www.mojacar.es/informacion/webcam/), que les pone nombre; la de
 * Marina de la Torre está en el hotel Marina Playa, entre las playas de
 * Marina de la Torre y Rumina, junto a la desembocadura del río Aguas.
 *
 * Van con el código de su botón «Embed», sin tocarlo (ver
 * src/data/camarasSkyline.ts, con lo que comparten con la de Pulpí).
 *
 * Van de norte a sur, y ese es su número en la carta.
 */
import { PROYECCION, proyectar, VISTA } from './mapaMojacarMarco';
import { type CamaraSkyline, rutaHastaTarjeta } from './camarasSkyline';

export { VISTA };
export { ALTO_IMAGEN, ALTO_PIE, ANCHO_TARJETA, imagenSkyline, rectanguloDeTarjeta } from './camarasSkyline';

export type CamaraMojacar = CamaraSkyline;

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

/** Dónde está la cámara en la carta, en unidades del viewBox. */
export function chincheta(c: CamaraMojacar): [number, number] {
  return proyectar([c.lon, c.lat]);
}

/** La línea de la cámara a su tarjeta (ver rutaHastaTarjeta). */
export function rutaDeCamara(c: CamaraMojacar): [number, number][] {
  return rutaHastaTarjeta(chincheta(c), c);
}

/** En el móvil la carta se recorta al pueblo y la playa, de Marina de la Torre a Venta del Bancal. */
export const RECORTE_MOVIL = { x: 230, y: 110, ancho: 520, alto: 440 } as const;

/** La rosa, en el mar, a la derecha de la primera tarjeta. */
export const ROSA: readonly [number, number] = [955, 64];

/** La escala de 2 km, abajo a la izquierda: el mar lo ocupan las tarjetas. */
const KM = 1000 / PROYECCION.metrosPorUnidad;
export const ESCALA = { x: 24, y: 572, ancho: KM * 2 } as const;
