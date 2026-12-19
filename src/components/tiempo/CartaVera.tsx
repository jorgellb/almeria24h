/**
 * La carta de Vera del bloque de las cámaras: el dibujo de src/data/mapaVera.ts
 * con sus ocho cámaras, en CartaCamaras. Se carga aparte (React.lazy desde
 * CamarasVera) porque pesa.
 */
import CartaCamaras, { type Carta, type Rotulo } from './CartaCamaras';
import { CAMARAS_VERA, chincheta, RECORTE_MOVIL, rutaDeCamara, VISTA } from '../../data/camarasVera';
import { PROYECCION } from '../../data/mapaVeraMarco';
import * as dibujo from '../../data/mapaVera';

/*
  Puestos a mano sobre la carta: los términos en versalitas espaciadas, los
  pueblos más fuertes y el agua en cursiva, como en los mapas de siempre.
*/
const ROTULOS: Rotulo[] = [
  { x: 196, y: 86, texto: 'Vera', clase: 'pueblo-c', ancla: 'end', solo: 'ancha' },
  { x: 246, y: 98, texto: 'Vera', clase: 'pueblo-c', solo: 'movil' },
  { x: 420, y: 578, texto: 'Garrucha', clase: 'pueblo-c', ancla: 'middle' },
  { x: 640, y: 64, texto: 'Cuevas del Almanzora', clase: 'termino-c', ancla: 'middle', solo: 'ancha' },
  { x: 52, y: 250, texto: 'Antas', clase: 'termino-c', ancla: 'middle', giro: -90, solo: 'ancha' },
  { x: 255, y: 548, texto: 'Mojácar', clase: 'termino-c', ancla: 'middle' },
  { x: 874, y: 206, texto: 'Mar Mediterráneo', clase: 'mar-c', ancla: 'middle', solo: 'ancha' },
  { x: 610, y: 330, texto: 'Mediterráneo', clase: 'mar-c', ancla: 'middle', giro: -72, solo: 'movil' },
  { x: 318, y: 418, texto: 'Río Antas', clase: 'agua-c', ancla: 'middle', giro: 8 },
  { x: 464, y: 280, texto: 'Salar de los Carros', clase: 'agua-c chico-c', ancla: 'end' },
];

const KM = 1000 / PROYECCION.metrosPorUnidad;

const CARTA: Carta = {
  dibujo,
  vista: VISTA,
  recorteMovil: RECORTE_MOVIL,
  metrosPorUnidad: PROYECCION.metrosPorUnidad,
  rotulos: ROTULOS,
  camaras: CAMARAS_VERA.map((c) => ({ id: c.id, punto: chincheta(c), ruta: rutaDeCamara(c), numero: c.numero })),
  rosa: [955, 64],
  escala: [920 - KM * 2, 118],
  etiqueta: 'Carta de Vera y su costa, con el sitio de cada cámara',
};

export default function CartaVera({ ancha, realzada }: { ancha: boolean; realzada: string | null }) {
  return <CartaCamaras carta={CARTA} ancha={ancha} realzada={realzada} />;
}
