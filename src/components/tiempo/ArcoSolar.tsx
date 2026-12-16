import React from 'react';
import { faseLunar, rutaLuna, solDelDia } from '../../lib/cielo';

const RELOJ = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

/* La media elipse del sol: de la salida (izquierda) a la puesta (derecha). */
const CX = 160;
const BASE = 100;
const RX = 128;
const RY = 78;
const ARCO = `M${CX - RX},${BASE} A${RX},${RY} 0 0 1 ${CX + RX},${BASE}`;

const enArco = (t: number) => ({
  x: CX - RX * Math.cos(Math.PI * t),
  y: BASE - RY * Math.sin(Math.PI * t),
});

const duracion = (ms: number) => {
  const min = Math.round(ms / 60_000);
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
};

/** La luna con su fase, centrada en el origen. */
export const FaseLuna: React.FC<{ fraccion: number; r: number }> = ({ fraccion, r }) => {
  const iluminada = rutaLuna(fraccion, r);
  return (
    <g>
      <circle r={r} fill="var(--linde)" fillOpacity={0.28} stroke="var(--luna-borde)" strokeWidth={1.2} />
      {iluminada && <path d={iluminada} fill="var(--luna)" />}
      <circle r={r} fill="none" stroke="var(--luna-borde)" strokeWidth={1.2} />
    </g>
  );
};

/**
 * El día de hoy en un arco: el sol sale por la izquierda, se pone por la
 * derecha, y lo que ya ha recorrido va en ocre. Al abrir la página el sol
 * sube desde el horizonte hasta donde está ahora. De noche el arco se queda
 * en punteado y se enseña la luna, con su fase.
 *
 * Las horas son las de Vera, en el centro de la comarca: de Pulpí a Sorbas el
 * sol sale con un minuto de diferencia.
 */
export const ArcoSolar: React.FC<{ ahora: number; lat: number; lon: number; quieto: boolean }> = ({
  ahora,
  lat,
  lon,
  quieto,
}) => {
  const { salida, puesta } = solDelDia(ahora, lat, lon);
  const deDia = ahora >= salida && ahora <= puesta;
  const t = Math.min(1, Math.max(0, (ahora - salida) / (puesta - salida)));
  const sol = enArco(t);
  const luna = faseLunar(ahora);
  // Pasada la puesta, la salida que importa es la de mañana.
  const yaSePuso = ahora > puesta;
  const proximaSalida = yaSePuso ? solDelDia(ahora + 86_400_000, lat, lon).salida : salida;

  return (
    <svg
      viewBox="0 0 320 150"
      className="arco-t"
      role="img"
      aria-label={`Sale el sol a las ${RELOJ.format(salida)} y se pone a las ${RELOJ.format(puesta)}. ${luna.nombre}.`}
    >
      <line className="horizonte" x1={8} y1={BASE} x2={312} y2={BASE} />
      <path className="camino" d={ARCO} />
      {deDia && t > 0.005 && (
        <path
          className="recorrido"
          d={`M${CX - RX},${BASE} A${RX},${RY} 0 0 1 ${sol.x.toFixed(2)},${sol.y.toFixed(2)}`}
          pathLength={1}
          strokeDasharray={1}
        />
      )}

      {deDia ? (
        <g>
          {quieto ? (
            <g transform={`translate(${sol.x} ${sol.y})`}>
              <SolArco />
            </g>
          ) : (
            <g>
              <SolArco />
              {/* SMIL y no CSS: es lo único que mueve algo por un trazado en todos los navegadores. */}
              <animateMotion
                dur="1.6s"
                fill="freeze"
                path={ARCO}
                keyPoints={`0;${t.toFixed(4)}`}
                keyTimes="0;1"
                calcMode="spline"
                keySplines="0.3 0.1 0.2 1"
              />
            </g>
          )}
        </g>
      ) : (
        <g transform={`translate(${CX} ${BASE - RY + 10})`}>
          <FaseLuna fraccion={luna.fraccion} r={17} />
          <text className="luz" y={38} textAnchor="middle">
            {luna.nombre}
          </text>
        </g>
      )}

      <text className="que" x={CX - RX} y={BASE + 20} textAnchor="middle">{yaSePuso ? 'Mañana sale' : 'Sale'}</text>
      <text className="hora" x={CX - RX} y={BASE + 36} textAnchor="middle">{RELOJ.format(proximaSalida)}</text>
      <text className="que" x={CX + RX} y={BASE + 20} textAnchor="middle">{yaSePuso ? 'Se puso' : 'Se pone'}</text>
      <text className="hora" x={CX + RX} y={BASE + 36} textAnchor="middle">{RELOJ.format(puesta)}</text>
      {deDia && (
        <text className="luz" x={CX} y={BASE + 28} textAnchor="middle">
          {duracion(puesta - salida)} de luz
        </text>
      )}
    </svg>
  );
};

const SolArco: React.FC = () => (
  <>
    <circle r={20} fill="var(--sol-claro)" opacity={0.35} className="halo-arco" />
    <circle r={11} fill="var(--sol-claro)" stroke="var(--sol)" strokeWidth={3} />
  </>
);
