/**
 * La carta de Pulpí del bloque de las cámaras: el dibujo de
 * src/data/mapaPulpi.ts con su cámara, en CartaCamaras. Se carga aparte
 * (React.lazy desde CamarasPulpi) porque pesa.
 */
import CartaCamaras, { type Carta, type Rotulo } from './CartaCamaras';
import { CAMARAS_PULPI, chincheta, ESCALA, RECORTE_MOVIL, ROSA, rutaDeCamara, VISTA } from '../../data/camarasPulpi';
import { PROYECCION } from '../../data/mapaPulpiMarco';
import * as dibujo from '../../data/mapaPulpi';

/*
  Puestos a mano sobre la carta, como en las de Vera y Mojácar. Los nombres,
  los de OpenStreetMap: la sierra del Aguilón es la loma del centro del
  término, y la de los Pinos, la del sur, ya en Cuevas.
*/
const ROTULOS: Rotulo[] = [
  { x: 252, y: 104, texto: 'Pulpí', clase: 'pueblo-c', solo: 'ancha' },
  { x: 528, y: 286, texto: 'San Juan de los Terreros', clase: 'pueblo-c', ancla: 'middle', solo: 'ancha' },
  { x: 392, y: 285, texto: 'S. Juan de los Terreros', clase: 'pueblo-c', solo: 'movil' },
  { x: 880, y: 186, texto: 'Águilas', clase: 'pueblo-c', ancla: 'middle', solo: 'ancha' },
  { x: 846, y: 180, texto: 'Águilas', clase: 'pueblo-c', ancla: 'middle', solo: 'movil' },
  { x: 372, y: 232, texto: 'Sierra del Aguilón', clase: 'termino-c', ancla: 'middle', solo: 'ancha' },
  { x: 150, y: 470, texto: 'Cuevas del Almanzora', clase: 'termino-c', ancla: 'middle', solo: 'ancha' },
  { x: 790, y: 545, texto: 'Mar Mediterráneo', clase: 'mar-c', ancla: 'middle', solo: 'ancha' },
  { x: 720, y: 505, texto: 'Mediterráneo', clase: 'mar-c', ancla: 'middle', solo: 'movil' },
];

const CARTA: Carta = {
  dibujo,
  vista: VISTA,
  recorteMovil: RECORTE_MOVIL,
  metrosPorUnidad: PROYECCION.metrosPorUnidad,
  rotulos: ROTULOS,
  camaras: CAMARAS_PULPI.map((c) => ({ id: c.id, punto: chincheta(c), ruta: rutaDeCamara(c), numero: c.numero })),
  rosa: [ROSA[0], ROSA[1]],
  escala: [ESCALA.x, ESCALA.y],
  etiqueta: 'Carta de la costa de Pulpí, con el sitio de la cámara',
};

export default function CartaPulpi({ ancha, realzada }: { ancha: boolean; realzada: string | null }) {
  return <CartaCamaras carta={CARTA} ancha={ancha} realzada={realzada} />;
}
