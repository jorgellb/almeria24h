/**
 * La carta de Mojácar del bloque de las cámaras: el dibujo de
 * src/data/mapaMojacar.ts con sus tres cámaras, en CartaCamaras. Se carga
 * aparte (React.lazy desde CamarasMojacar) porque pesa.
 */
import CartaCamaras, { type Carta, type Rotulo } from './CartaCamaras';
import {
  CAMARAS_MOJACAR,
  chincheta,
  ESCALA,
  RECORTE_MOVIL,
  ROSA,
  rutaDeCamara,
  VISTA,
} from '../../data/camarasMojacar';
import { PROYECCION } from '../../data/mapaMojacarMarco';
import * as dibujo from '../../data/mapaMojacar';

/*
  Puestos a mano sobre la carta, como en la de Vera. En la grande, el nombre
  del pueblo va a la izquierda de su cámara (a la derecha sale la línea); en
  el móvil, a la derecha (a la izquierda va el número).
*/
const ROTULOS: Rotulo[] = [
  { x: 430, y: 257, texto: 'Mojácar', clase: 'pueblo-c', ancla: 'end', solo: 'ancha' },
  { x: 458, y: 244, texto: 'Mojácar', clase: 'pueblo-c', solo: 'movil' },
  { x: 530, y: 62, texto: 'Garrucha', clase: 'pueblo-c', ancla: 'middle', solo: 'ancha' },
  { x: 236, y: 262, texto: 'Turre', clase: 'pueblo-c', ancla: 'middle', solo: 'ancha' },
  { x: 300, y: 540, texto: 'Sierra Cabrera', clase: 'termino-c', ancla: 'middle', solo: 'ancha' },
  // Río arriba, encima de la curva del cauce: en la desembocadura está la cámara de Marina de la Torre.
  { x: 368, y: 134, texto: 'Río Aguas', clase: 'agua-c', ancla: 'middle', solo: 'ancha' },
  { x: 972, y: 330, texto: 'Mar Mediterráneo', clase: 'mar-c', ancla: 'middle', giro: -90, solo: 'ancha' },
  { x: 640, y: 420, texto: 'Mediterráneo', clase: 'mar-c', ancla: 'middle', giro: -72, solo: 'movil' },
];

const CARTA: Carta = {
  dibujo,
  vista: VISTA,
  recorteMovil: RECORTE_MOVIL,
  metrosPorUnidad: PROYECCION.metrosPorUnidad,
  rotulos: ROTULOS,
  camaras: CAMARAS_MOJACAR.map((c) => ({ id: c.id, punto: chincheta(c), ruta: rutaDeCamara(c), numero: c.numero })),
  rosa: [ROSA[0], ROSA[1]],
  escala: [ESCALA.x, ESCALA.y],
  etiqueta: 'Carta de Mojácar y su playa, con el sitio de cada cámara',
};

export default function CartaMojacar({ ancha, realzada }: { ancha: boolean; realzada: string | null }) {
  return <CartaCamaras carta={CARTA} ancha={ancha} realzada={realzada} />;
}
