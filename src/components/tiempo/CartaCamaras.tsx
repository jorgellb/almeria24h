/**
 * La carta de un municipio con cámaras (Vera, Mojácar, Pulpí): su dibujo
 * (src/data/mapa<Municipio>.ts, que sale de scripts/dibujar-carta-camaras.mjs)
 * con las cámaras encima. Cada municipio la llama desde su envoltorio
 * (CartaVera, CartaMojacar, CartaPulpi), que se carga aparte con
 * React.lazy porque el dibujo pesa.
 *
 * Va grabada como una carta náutica: el mar con líneas de agua paralelas a la
 * costa, la tierra en cal y esparto, el casco rayado en ocre, las curvas de
 * nivel en gris. Los colores son las variables de .cielo-t (tiempo.css), así
 * que el modo oscuro le llega solo.
 *
 * En la pantalla ancha (`ancha`) se ve entera y cada cámara lleva la línea a
 * su tarjeta; en el móvil, recortada, y cada cámara con su número.
 */
import { useId } from 'react';

type Punto = readonly [number, number];
type Recuadro = { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number };

/** Lo que sale de scripts/dibujar-carta-camaras.mjs. */
export interface DibujoDeCarta {
  TERMINO: string;
  VECINOS: string;
  TIERRA: string;
  CASCO: string;
  PLAYAS: string;
  HUMEDALES: string;
  AGUA: string;
  RIO: string;
  VIAS: { readonly camino?: string; readonly comarcal?: string; readonly nacional?: string; readonly autovia?: string };
  CURVAS: readonly { readonly nivel: number; readonly maestra: boolean; readonly d: string }[];
  COSTA: string;
  LINEAS_DE_AGUA: readonly { readonly distancia: number; readonly d: string }[];
  RETICULA: {
    readonly meridianos: readonly { readonly x: number; readonly mayor: boolean; readonly rotulo?: string }[];
    readonly paralelos: readonly { readonly y: number; readonly mayor: boolean; readonly rotulo?: string }[];
  };
}

export interface Rotulo {
  x: number;
  y: number;
  texto: string;
  clase: string;
  ancla?: 'start' | 'middle' | 'end';
  giro?: number;
  /** Solo en la carta entera (en el recorte del móvil se saldría) o solo en el recorte. */
  solo?: 'ancha' | 'movil';
}

export interface CamaraEnCarta {
  id: string;
  /** Dónde está, en unidades del viewBox. */
  punto: Punto;
  /** La línea hasta su tarjeta (carta entera). */
  ruta: readonly Punto[];
  /** Hacia dónde se aparta su número en el móvil. */
  numero: Punto;
}

export interface Carta {
  dibujo: DibujoDeCarta;
  vista: { readonly ancho: number; readonly alto: number };
  recorteMovil: Recuadro;
  metrosPorUnidad: number;
  rotulos: readonly Rotulo[];
  camaras: readonly CamaraEnCarta[];
  /** Dónde van la rosa y el arranque de la escala: en el mar, donde no haya tarjetas. */
  rosa: Punto;
  escala: Punto;
  etiqueta: string;
}

const trazo = (puntos: readonly Punto[]) => `M${puntos.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}`;

export default function CartaCamaras({ carta, ancha, realzada }: { carta: Carta; ancha: boolean; realzada: string | null }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { dibujo: d, vista: v, recorteMovil: r } = carta;
  const vista = ancha ? `0 0 ${v.ancho} ${v.alto}` : `${r.x} ${r.y} ${r.ancho} ${r.alto}`;
  const rotulos = carta.rotulos.filter((ro) => !ro.solo || ro.solo === (ancha ? 'ancha' : 'movil'));
  /** Un kilómetro en unidades de la carta, para la escala. */
  const km = 1000 / carta.metrosPorUnidad;

  return (
    <svg viewBox={vista} className="carta-svg-v" role="img" aria-label={carta.etiqueta}>
      <defs>
        <pattern id={`${id}-casco`} width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="3.2" className="raya-casco-c" />
        </pattern>
        <pattern id={`${id}-arena`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.55" className="grano-c" />
          <circle cx="3.7" cy="3.7" r="0.55" className="grano-c" />
        </pattern>
        <clipPath id={`${id}-tierra`}>
          <path d={d.TIERRA} />
        </clipPath>
      </defs>

      {/* El mar y sus líneas de agua, más tenues mar adentro. */}
      <rect x="-20" y="-20" width={v.ancho + 40} height={v.alto + 40} className="mar-fondo-c" />
      <g className="aguas-c">
        {d.LINEAS_DE_AGUA.map((l, i) => (
          <path key={l.distancia} d={l.d} style={{ strokeOpacity: 0.55 - i * 0.045 }} />
        ))}
      </g>

      {/* La tierra: los vecinos en esparto, el municipio en cal. */}
      <path d={d.VECINOS} className="vecinos-c" />
      <path d={d.TERMINO} className="municipio-c" />
      <g clipPath={`url(#${id}-tierra)`} className="curvas-c">
        {d.CURVAS.map((c) => (
          <path key={c.nivel} d={c.d} className={c.maestra ? 'maestra' : undefined} />
        ))}
      </g>
      <path d={d.HUMEDALES} className="humedal-c" />
      <path d={d.PLAYAS} className="playa-c" />
      <path d={d.PLAYAS} fill={`url(#${id}-arena)`} />
      <path d={d.CASCO} className="casco-c" />
      <path d={d.CASCO} fill={`url(#${id}-casco)`} />
      <path d={d.AGUA} className="agua-dulce-c" />
      <path d={d.RIO} className="rio-c" />

      {/* Carreteras: caminos finos, la autovía con su doble filete. */}
      <g className="vias-c">
        <path d={d.VIAS.camino} className="camino" />
        <path d={d.VIAS.comarcal} className="comarcal" />
        <path d={d.VIAS.nacional} className="nacional" />
        <path d={d.VIAS.autovia} className="autovia" />
        <path d={d.VIAS.autovia} className="autovia-dentro" />
      </g>

      <path d={d.TERMINO} className="linde-municipio-c" />
      <path d={d.COSTA} className="costa-c" />

      {rotulos.map((ro) => (
        <text
          key={`${ro.texto}-${ro.solo ?? ''}`}
          x={ro.x}
          y={ro.y}
          className={`rotulo-c ${ro.clase}`}
          textAnchor={ro.ancla ?? 'start'}
          transform={ro.giro ? `rotate(${ro.giro} ${ro.x} ${ro.y})` : undefined}
        >
          {ro.texto}
        </text>
      ))}

      {/* La retícula de la carta: un minuto de arco en los bordes. */}
      {ancha && (
        <g className="reticula-c" aria-hidden="true">
          {d.RETICULA.meridianos.map((m) => (
            <g key={m.x}>
              <line x1={m.x} y1={v.alto} x2={m.x} y2={v.alto - (m.mayor ? 9 : 5)} />
              {m.mayor && (
                <text x={m.x + 3} y={v.alto - 4}>
                  {m.rotulo}
                </text>
              )}
            </g>
          ))}
          {d.RETICULA.paralelos.map((p) => (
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

      {/* La rosa y la escala, en el mar. */}
      {ancha && (
        <g className="rosa-c" aria-hidden="true" transform={`translate(${carta.rosa[0]} ${carta.rosa[1]})`}>
          <circle r="22" className="aro" />
          <path d="M0,-30 L6,0 L0,-6 L-6,0 Z" className="norte" />
          <path d="M0,30 L6,0 L0,6 L-6,0 Z" className="sur" />
          <text y="-35" textAnchor="middle">
            N
          </text>
        </g>
      )}
      {ancha && (
        <g className="escala-c" aria-hidden="true" transform={`translate(${carta.escala[0]} ${carta.escala[1]})`}>
          <rect width={km} height="4" className="lleno" />
          <rect x={km} width={km} height="4" className="hueco" />
          <text y="-5">0</text>
          <text x={km * 2} y="-5" textAnchor="middle">
            2 km
          </text>
        </g>
      )}

      {/* Las líneas a las tarjetas: solo donde las tarjetas van encima. */}
      {ancha && (
        <g className="rutas-c">
          {carta.camaras.map((c, i) => {
            const fin = c.ruta.at(-1)!;
            return (
              <g key={c.id} className={realzada === c.id ? 'realzada' : undefined} style={{ ['--orden' as string]: i }}>
                <path d={trazo(c.ruta)} pathLength={1} className="ruta-c" />
                <circle cx={fin[0]} cy={fin[1]} r="2.6" className="remate-c" />
              </g>
            );
          })}
        </g>
      )}

      {/* Las cámaras. */}
      <g className="camaras-c">
        {carta.camaras.map((c, i) => {
          const [x, y] = c.punto;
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
