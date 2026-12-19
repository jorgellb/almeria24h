/**
 * Las cámaras del Ayuntamiento de Vera, para el bloque «Vera en directo» de
 * /tiempo. Son las de su página (PAGINA_CAMARAS_VERA): ahí están el nombre,
 * el sitio en el mapa y el número de cada una en su servidor de cámaras.
 *
 * La dirección de ese servidor no va aquí: lleva usuario y clave, y este
 * repositorio es público. Está en VERA_WEBCAMS_URL (ver src/lib/webcams.ts).
 *
 * Van de norte a sur, y ese es su número en la carta: primero las dos del
 * pueblo y luego la costa, de Cala Marqués a la pérgola del paseo.
 */
import { proyectarVera, VISTA } from './mapaVeraMarco';

export { VISTA };

export interface CamaraVera {
  /** Para la dirección: /api/webcams/vera/<id>. */
  id: string;
  nombre: string;
  /** Su número en el servidor de cámaras del Ayuntamiento. */
  monitor: number;
  lat: number;
  lon: number;
  zona: 'pueblo' | 'costa';
  /** La esquina de arriba a la izquierda de su tarjeta en la carta grande, en unidades del viewBox. */
  tarjeta: readonly [number, number];
  /**
   * Por dónde va la línea si no puede ir derecha: los puntos de paso, desde
   * la cámara. Las tarjetas de la segunda columna tienen la primera delante,
   * así que su línea entra por la calle que queda entre dos filas.
   */
  paso?: readonly (readonly [number, number])[];
  /** Hacia dónde se aparta el número de la chincheta en el móvil, para que las que están juntas no se pisen. */
  numero: readonly [number, number];
}

export const PAGINA_CAMARAS_VERA = 'https://www.vera.es/ciudad/index.php?page=webcams';

/** La tarjeta de la carta grande: la imagen tal cual, 16:9. */
export const ANCHO_TARJETA = 190;
export const ALTO_TARJETA = (ANCHO_TARJETA * 9) / 16;

/*
  La costa: dos columnas de tres filas en el mar. La de la izquierda (x 595)
  recibe su línea derecha; la de la derecha (x 800), por la calle que hay
  encima de su fila. Para que ninguna se cruce, cada fila lleva a la derecha
  la cámara que está más al norte de las dos: su calle va por arriba.
*/
const COLUMNA_A = 595;
const COLUMNA_B = 800;
const FILAS = [240, 362, 484];
const CALLE = COLUMNA_B - 10;

export const CAMARAS_VERA: readonly CamaraVera[] = [
  {
    id: 'plaza-mayor',
    nombre: 'Plaza Mayor',
    monitor: 6,
    lat: 37.247202,
    lon: -1.868524,
    zona: 'pueblo',
    tarjeta: [300, 30],
    numero: [-20, -14],
  },
  {
    id: 'calle-mayor',
    nombre: 'Calle Mayor',
    monitor: 5,
    lat: 37.246666,
    lon: -1.867231,
    zona: 'pueblo',
    tarjeta: [300, 151],
    numero: [-20, 16],
  },
  {
    id: 'cala-marques',
    nombre: 'Cala Marqués',
    monitor: 7,
    lat: 37.22902,
    lon: -1.79796,
    zona: 'costa',
    tarjeta: [COLUMNA_B, FILAS[0]],
    paso: [
      [585, FILAS[0] - 9],
      [CALLE, FILAS[0] - 9],
      [CALLE, FILAS[0] + 30],
    ],
    numero: [18, -12],
  },
  {
    id: 'el-playazo',
    nombre: 'El Playazo',
    monitor: 1,
    lat: 37.228784775107,
    lon: -1.7984847720521,
    zona: 'costa',
    tarjeta: [COLUMNA_A, FILAS[0]],
    numero: [18, 12],
  },
  {
    id: 'puerto-rey',
    nombre: 'Puerto Rey',
    monitor: 2,
    lat: 37.216510655359,
    lon: -1.8058245285535,
    zona: 'costa',
    tarjeta: [COLUMNA_B, FILAS[1]],
    paso: [
      [585, FILAS[1] - 9],
      [CALLE, FILAS[1] - 9],
      [CALLE, FILAS[1] + 30],
    ],
    numero: [18, 0],
  },
  {
    id: 'las-marinas',
    nombre: 'Las Marinas-Bolaga',
    monitor: 3,
    lat: 37.209623,
    lon: -1.809344,
    zona: 'costa',
    tarjeta: [COLUMNA_A, FILAS[1]],
    numero: [18, 0],
  },
  {
    id: 'laguna-puerto-rey',
    nombre: 'Laguna de Puerto Rey',
    monitor: 9,
    lat: 37.198792,
    lon: -1.813113,
    zona: 'costa',
    tarjeta: [COLUMNA_B, FILAS[2]],
    paso: [
      [585, FILAS[2] - 9],
      [CALLE, FILAS[2] - 9],
      [CALLE, FILAS[2] + 30],
    ],
    numero: [-18, 0],
  },
  {
    id: 'paseo-maritimo',
    nombre: 'Paseo Marítimo',
    monitor: 4,
    lat: 37.192326,
    lon: -1.816296,
    zona: 'costa',
    tarjeta: [COLUMNA_A, FILAS[2]],
    numero: [18, 0],
  },
];

const PORID = new Map(CAMARAS_VERA.map((c) => [c.id, c]));

export function camaraVera(id: string): CamaraVera | undefined {
  return PORID.get(id);
}

/** Dónde está la cámara en la carta, en unidades del viewBox. */
export function chincheta(c: CamaraVera): [number, number] {
  return proyectarVera([c.lon, c.lat]);
}

export function rectanguloDeTarjeta(c: CamaraVera) {
  return { x: c.tarjeta[0], y: c.tarjeta[1], ancho: ANCHO_TARJETA, alto: ALTO_TARJETA };
}

/**
 * La línea de la cámara a su tarjeta: sale de la chincheta, pasa por sus
 * puntos de paso y entra por el borde izquierdo de la tarjeta, a la altura
 * del último punto (sin pegarse a las esquinas).
 */
export function rutaDeCamara(c: CamaraVera): [number, number][] {
  const inicio = chincheta(c);
  const paso = (c.paso ?? []).map(([x, y]) => [x, y] as [number, number]);
  const r = rectanguloDeTarjeta(c);
  const altura = (paso.at(-1) ?? inicio)[1];
  const entrada: [number, number] = [r.x, Math.min(r.y + r.alto - 14, Math.max(r.y + 14, altura))];
  return [inicio, ...paso, entrada];
}

/** En el móvil la carta se recorta a lo que importa: el pueblo y la costa con las cámaras. */
export const RECORTE_MOVIL = { x: 140, y: 60, ancho: 520, alto: 440 } as const;
