/**
 * La carta de Vera del bloque de las cámaras: el dibujo de
 * src/data/mapaVera.ts (sale de scripts/dibujar-vera.mjs) con las cámaras
 * encima. Se carga aparte (React.lazy desde CamarasVera) porque pesa.
 *
 * Va grabada como una carta náutica: el mar con líneas de agua paralelas a la
 * costa, la tierra en cal y esparto, el casco rayado en ocre, las curvas de
 * nivel en gris. Los colores son las variables de .cielo-t (tiempo.css), así
 * que el modo oscuro le llega solo.
 *
 * En la pantalla ancha (`ancha`) se ve entera y cada cámara lleva la línea a
 * su tarjeta; en el móvil, recortada al pueblo y la costa, y cada cámara con
 * su número.
 */
import { useId } from 'react';
import { CAMARAS_VERA, chincheta, RECORTE_MOVIL, rutaDeCamara, VISTA } from '../../data/camarasVera';
import { PROYECCION } from '../../data/mapaVeraMarco';
import {
  AGUA,
  CASCO,
  COSTA,
  CURVAS,
  HUMEDALES,
  LINEAS_DE_AGUA,
  PLAYAS,
  RETICULA,
  RIO,
  TIERRA,
  VECINOS,
  VERA,
  VIAS,
} from '../../data/mapaVera';

interface Rotulo {
  x: number;
  y: number;
  texto: string;
  clase: string;
  ancla?: 'start' | 'middle' | 'end';
  giro?: number;
  /** Solo en la carta entera (en el recorte del móvil se saldría) o solo en el recorte. */
  solo?: 'ancha' | 'movil';
}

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

/** Un kilómetro en unidades de la carta, para la escala. */
const KM = 1000 / PROYECCION.metrosPorUnidad;

const trazo = (puntos: [number, number][]) => `M${puntos.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}`;

export default function CartaVera({ ancha, realzada }: { ancha: boolean; realzada: string | null }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const vista = ancha ? `0 0 ${VISTA.ancho} ${VISTA.alto}` : `${RECORTE_MOVIL.x} ${RECORTE_MOVIL.y} ${RECORTE_MOVIL.ancho} ${RECORTE_MOVIL.alto}`;
  const rotulos = ROTULOS.filter((r) => !r.solo || r.solo === (ancha ? 'ancha' : 'movil'));

  return (
    <svg viewBox={vista} className="carta-svg-v" role="img" aria-label="Carta de Vera y su costa, con el sitio de cada cámara">
      <defs>
        <pattern id={`${id}-casco`} width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="3.2" className="raya-casco-c" />
        </pattern>
        <pattern id={`${id}-arena`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.55" className="grano-c" />
          <circle cx="3.7" cy="3.7" r="0.55" className="grano-c" />
        </pattern>
        <clipPath id={`${id}-tierra`}>
          <path d={TIERRA} />
        </clipPath>
      </defs>

      {/* El mar y sus líneas de agua, más tenues mar adentro. */}
      <rect x="-20" y="-20" width={VISTA.ancho + 40} height={VISTA.alto + 40} className="mar-fondo-c" />
      <g className="aguas-c">
        {LINEAS_DE_AGUA.map((l, i) => (
          <path key={l.distancia} d={l.d} style={{ strokeOpacity: 0.55 - i * 0.045 }} />
        ))}
      </g>

      {/* La tierra: los vecinos en esparto, Vera en cal. */}
      <path d={VECINOS} className="vecinos-c" />
      <path d={VERA} className="vera-c" />
      <g clipPath={`url(#${id}-tierra)`} className="curvas-c">
        {CURVAS.map((c) => (
          <path key={c.nivel} d={c.d} className={c.maestra ? 'maestra' : undefined} />
        ))}
      </g>
      <path d={HUMEDALES} className="humedal-c" />
      <path d={PLAYAS} className="playa-c" />
      <path d={PLAYAS} fill={`url(#${id}-arena)`} />
      <path d={CASCO} className="casco-c" />
      <path d={CASCO} fill={`url(#${id}-casco)`} />
      <path d={AGUA} className="agua-dulce-c" />
      <path d={RIO} className="rio-c" />

      {/* Carreteras: caminos finos, la autovía con su doble filete. */}
      <g className="vias-c">
        <path d={VIAS.camino} className="camino" />
        <path d={VIAS.comarcal} className="comarcal" />
        <path d={VIAS.nacional} className="nacional" />
        <path d={VIAS.autovia} className="autovia" />
        <path d={VIAS.autovia} className="autovia-dentro" />
      </g>

      <path d={VERA} className="linde-vera-c" />
      <path d={COSTA} className="costa-c" />

      {rotulos.map((r) => (
        <text
          key={`${r.texto}-${r.solo ?? ''}`}
          x={r.x}
          y={r.y}
          className={`rotulo-c ${r.clase}`}
          textAnchor={r.ancla ?? 'start'}
          transform={r.giro ? `rotate(${r.giro} ${r.x} ${r.y})` : undefined}
        >
          {r.texto}
        </text>
      ))}

      {/* La retícula de la carta: un minuto de arco en los bordes. */}
      {ancha && (
        <g className="reticula-c" aria-hidden="true">
          {RETICULA.meridianos.map((m) => (
            <g key={m.x}>
              <line x1={m.x} y1={VISTA.alto} x2={m.x} y2={VISTA.alto - (m.mayor ? 9 : 5)} />
              {m.mayor && (
                <text x={m.x + 3} y={VISTA.alto - 4}>
                  {m.rotulo}
                </text>
              )}
            </g>
          ))}
          {RETICULA.paralelos.map((p) => (
            <g key={p.y}>
              <line x1={0} y1={p.y} x2={p.mayor ? 9 : 5} y2={p.y} />
              {p.mayor && (
                <text x={4} y={p.y - 3}>
                  {p.rotulo}
                </text>
              )}
            </g>
          ))}
        </g>
      )}

      {/* La rosa y la escala, en el mar de arriba. */}
      {ancha && (
        <g className="rosa-c" aria-hidden="true" transform="translate(955 64)">
          <circle r="22" className="aro" />
          <path d="M0,-30 L6,0 L0,-6 L-6,0 Z" className="norte" />
          <path d="M0,30 L6,0 L0,6 L-6,0 Z" className="sur" />
          <text y="-35" textAnchor="middle">
            N
          </text>
        </g>
      )}
      {ancha && (
        <g className="escala-c" aria-hidden="true" transform={`translate(${920 - KM * 2} 118)`}>
          <rect width={KM} height="4" className="lleno" />
          <rect x={KM} width={KM} height="4" className="hueco" />
          <text y="-5">0</text>
          <text x={KM * 2} y="-5" textAnchor="middle">
            2 km
          </text>
        </g>
      )}

      {/* Las líneas a las tarjetas: solo donde las tarjetas van encima. */}
      {ancha && (
        <g className="rutas-c">
          {CAMARAS_VERA.map((c, i) => {
            const ruta = rutaDeCamara(c);
            const fin = ruta.at(-1)!;
            return (
              <g key={c.id} className={realzada === c.id ? 'realzada' : undefined} style={{ ['--orden' as string]: i }}>
                <path d={trazo(ruta)} pathLength={1} className="ruta-c" />
                <circle cx={fin[0]} cy={fin[1]} r="2.6" className="remate-c" />
              </g>
            );
          })}
        </g>
      )}

      {/* Las cámaras. */}
      <g className="camaras-c">
        {CAMARAS_VERA.map((c, i) => {
          const [x, y] = chincheta(c);
          const [dx, dy] = c.numero;
          return (
            <g key={c.id} className={realzada === c.id ? 'realzada' : undefined}>
              <circle cx={x} cy={y} r="9" className="onda-c" />
              <circle cx={x} cy={y} r="4.2" className="punto-c" />
              {!ancha && (
                <g className="numero-c" transform={`translate(${x + dx} ${y + dy})`}>
                  <line x1={-dx * 0.55} y1={-dy * 0.55} x2={0} y2={0} />
                  <circle r="12" />
                  <text dy="5" textAnchor="middle">
                    {i + 1}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
