/**
 * La cámara de Pulpí, para el bloque «Pulpí, ahora mismo» de /tiempo: la de
 * SkylineWebcams en la playa de los Cocedores, en la costa de Pulpí junto a
 * la raya con Murcia. La chincheta va en la playa (Cala Los Cocedores, en
 * OpenStreetMap): Skyline no dice desde dónde graba.
 *
 * Va con el código de su botón «Embed», sin tocarlo, como las de Mojácar
 * (ver src/data/camarasSkyline.ts).
 */
import { PROYECCION, proyectar, VISTA } from './mapaPulpiMarco';
import { type CamaraSkyline, rutaHastaTarjeta } from './camarasSkyline';

export { VISTA };
export { ALTO_IMAGEN, ALTO_PIE, ANCHO_TARJETA, imagenSkyline, rectanguloDeTarjeta } from './camarasSkyline';

export type CamaraPulpi = CamaraSkyline;

/*
  La tarjeta, en el mar a la derecha de la cala, con la imagen a la altura
  de la cámara: la línea va casi horizontal y no pisa la costa de Águilas,
  que sube hacia el nordeste.
*/
export const CAMARAS_PULPI: readonly CamaraPulpi[] = [
  {
    id: 'cocedores',
    nombre: 'Playa de los Cocedores',
    lat: 37.374916,
    lon: -1.6297735,
    zona: 'playa',
    skyline: 5987,
    pagina: 'https://www.skylinewebcams.com/es/webcam/espana/andalucia/almeria/pulpi-playa-de-los-cocedores.html',
    titulo: '【LIVE】 Cámara web en directo Pulpí - Playa de los Cocedores | SkylineWebcams',
    tarjeta: [745, 270],
    numero: [20, 16],
  },
];

/** Dónde está la cámara en la carta, en unidades del viewBox. */
export function chincheta(c: CamaraPulpi): [number, number] {
  return proyectar([c.lon, c.lat]);
}

/** La línea de la cámara a su tarjeta (ver rutaHastaTarjeta). */
export function rutaDeCamara(c: CamaraPulpi): [number, number][] {
  return rutaHastaTarjeta(chincheta(c), c);
}

/** En el móvil la carta se recorta a la costa: San Juan de los Terreros, la cala y el sur de Águilas. */
export const RECORTE_MOVIL = { x: 380, y: 130, ancho: 520, alto: 440 } as const;

/** La rosa, en el mar, debajo de la tarjeta. */
export const ROSA: readonly [number, number] = [955, 562];

/** La escala de 2 km, abajo a la izquierda, sobre la tierra de Cuevas. */
const KM = 1000 / PROYECCION.metrosPorUnidad;
export const ESCALA = { x: 24, y: 580, ancho: KM * 2 } as const;
