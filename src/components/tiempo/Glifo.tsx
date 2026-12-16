import React from 'react';
import type { Glifo as TipoGlifo } from '../../lib/cielo';

/**
 * Los dibujos del cielo, animados con CSS (styles/tiempo.css).
 *
 * Cada uno cabe en una caja de 100 × 100 centrada en el origen, y `tam` lo
 * escala. Se dibujan con formas sencillas y un contorno común: primero todas
 * las piezas con un trazo grueso del color del borde y después las mismas sin
 * trazo encima, de modo que sólo queda visible el contorno de fuera. Así una
 * nube hecha de tres círculos se lee como una nube, no como tres círculos.
 *
 * Nada de esto lleva id: hay catorce en el mapa y no pueden pisarse.
 */

/* ---------------------------- Las piezas ---------------------------- */

const Sol: React.FC<{ x?: number; y?: number; s?: number }> = ({ x = 0, y = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle className="halo" r={34} fill="var(--sol-claro)" opacity={0.4} />
    <g className="rayos">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return (
          <line
            key={i}
            x1={Math.cos(a) * 28}
            y1={Math.sin(a) * 28}
            x2={Math.cos(a) * 40}
            y2={Math.sin(a) * 40}
            stroke="var(--sol)"
            strokeWidth={6}
            strokeLinecap="round"
          />
        );
      })}
    </g>
    <circle r={20} fill="var(--sol-claro)" stroke="var(--sol)" strokeWidth={4} />
  </g>
);

/*
  La luna en creciente: el círculo de radio 24 menos otro de radio 20 con el
  centro en (12, −10). Los dos puntos de corte están calculados a mano.
*/
const CRECIENTE = 'M-2.41,-23.87 A24,24 0 1 0 23.05,6.67 A20,20 0 0 1 -2.41,-23.87Z';

const Estrella: React.FC<{ x: number; y: number; r: number; retraso: number }> = ({ x, y, r, retraso }) => (
  <g transform={`translate(${x} ${y})`}>
    <path
      className="estrella"
      style={{ animationDelay: `${retraso}s` }}
      d={`M0,${-r} Q0,0 ${r},0 Q0,0 0,${r} Q0,0 ${-r},0 Q0,0 0,${-r}Z`}
      fill="var(--estrella)"
    />
  </g>
);

const Luna: React.FC<{ x?: number; y?: number; s?: number; estrellas?: boolean }> = ({
  x = 0,
  y = 0,
  s = 1,
  estrellas = true,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g className="luna-cuerpo">
      <path d={CRECIENTE} fill="var(--luna)" stroke="var(--luna-borde)" strokeWidth={3} strokeLinejoin="round" />
    </g>
    {estrellas && (
      <>
        <Estrella x={26} y={-22} r={7} retraso={0} />
        <Estrella x={36} y={2} r={4.5} retraso={1.1} />
      </>
    )}
  </g>
);

/** Las tres pelotas y la base de una nube. Una sola forma, sin color propio. */
const FormaNube: React.FC = () => (
  <>
    <circle cx={-17} cy={4} r={15} />
    <circle cx={3} cy={-6} r={21} />
    <circle cx={22} cy={6} r={13} />
    <rect x={-33} y={4} width={68} height={16} rx={8} />
  </>
);

const Nube: React.FC<{
  x?: number;
  y?: number;
  s?: number;
  color?: string;
  clase?: string;
}> = ({ x = 0, y = 0, s = 1, color = 'var(--nube)', clase = 'deriva' }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g className={clase}>
      <g fill="var(--nube-borde)" stroke="var(--nube-borde)" strokeWidth={5} strokeLinejoin="round">
        <FormaNube />
      </g>
      <g fill={color}>
        <FormaNube />
      </g>
    </g>
  </g>
);

const Gotas: React.FC<{ xs: number[]; y?: number; largo?: number }> = ({ xs, y = 26, largo = 11 }) => (
  <g stroke="var(--lluvia)" strokeWidth={4.5} strokeLinecap="round">
    {xs.map((x, i) => (
      <line key={x} className="gota" style={{ animationDelay: `${(i * 0.37) % 1.3}s` }} x1={x} y1={y} x2={x - 3} y2={y + largo} />
    ))}
  </g>
);

const Copos: React.FC<{ xs: number[] }> = ({ xs }) => (
  <g stroke="var(--copo-borde)" strokeWidth={2.4} strokeLinecap="round" fill="none">
    {xs.map((x, i) => (
      <g key={x} transform={`translate(${x} ${32 + (i % 2) * 8})`}>
        <g className="copo" style={{ animationDelay: `${i * 0.9}s` }}>
          <circle r={6.5} fill="var(--copo)" stroke="none" />
          <path d="M0,-6 V6 M-5.2,-3 L5.2,3 M-5.2,3 L5.2,-3" />
        </g>
      </g>
    ))}
  </g>
);

/* ---------------------------- Los dibujos ---------------------------- */

const astro = (noche: boolean, x: number, y: number, s: number) =>
  noche ? <Luna x={x} y={y} s={s} estrellas={false} /> : <Sol x={x} y={y} s={s} />;

function Dibujo({ tipo, noche }: { tipo: TipoGlifo; noche: boolean }) {
  switch (tipo) {
    case 'despejado':
      return noche ? <Luna s={1.15} /> : <Sol s={1.05} />;
    case 'pocasNubes':
      return (
        <>
          {astro(noche, -9, -10, 0.85)}
          <Nube x={14} y={16} s={0.62} />
        </>
      );
    case 'entreNubes':
      return (
        <>
          {astro(noche, -14, -14, 0.72)}
          <Nube x={6} y={8} s={0.92} />
        </>
      );
    case 'nuboso':
      return (
        <>
          <Nube x={-12} y={-12} s={0.72} color="var(--nube-gris)" clase="deriva-contra" />
          <Nube x={6} y={8} s={0.95} />
        </>
      );
    case 'niebla':
      return (
        <>
          <Nube x={0} y={-14} s={0.78} color="var(--nube-gris)" />
          <g stroke="var(--niebla)" strokeWidth={6} strokeLinecap="round">
            <line className="banda" x1={-34} y1={18} x2={26} y2={18} />
            <line className="banda" x1={-24} y1={30} x2={36} y2={30} />
            <line className="banda" x1={-32} y1={42} x2={20} y2={42} />
          </g>
        </>
      );
    case 'llovizna':
      return (
        <>
          <Nube x={0} y={-10} s={0.9} color="var(--nube-gris)" />
          <Gotas xs={[-14, 4, 22]} y={22} largo={8} />
        </>
      );
    case 'chubascos':
      return (
        <>
          {astro(noche, -18, -20, 0.6)}
          <Nube x={4} y={-4} s={0.86} color="var(--nube-gris)" />
          <Gotas xs={[-10, 8, 26]} y={26} />
        </>
      );
    case 'lluvia':
      return (
        <>
          <Nube x={0} y={-12} s={1} color="var(--nube-oscura)" />
          <Gotas xs={[-22, -8, 6, 20]} y={22} />
        </>
      );
    case 'tormenta':
      return (
        <>
          <Nube x={0} y={-14} s={1} color="var(--nube-oscura)" />
          <path
            className="rayo"
            d="M2,10 L-10,32 L1,32 L-6,50 L14,24 L3,24 L10,10Z"
            fill="var(--rayo)"
            stroke="var(--nube-borde)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Gotas xs={[-22, 24]} y={20} />
        </>
      );
    case 'nieve':
      return (
        <>
          <Nube x={0} y={-12} s={0.95} color="var(--nube-gris)" />
          <Copos xs={[-18, 2, 22]} />
        </>
      );
  }
}

/** El dibujo dentro de un SVG ajeno (el mapa, la curva). */
export const GlifoG: React.FC<{
  tipo: TipoGlifo;
  noche?: boolean;
  x?: number;
  y?: number;
  tam?: number;
  quieto?: boolean;
}> = ({ tipo, noche = false, x = 0, y = 0, tam = 100, quieto = false }) => (
  <g className={`glifo-t${quieto ? ' glifo-quieto' : ''}`} transform={`translate(${x} ${y}) scale(${tam / 100})`}>
    <Dibujo tipo={tipo} noche={noche} />
  </g>
);

/** El dibujo suelto, como una imagen más del texto. */
export const Glifo: React.FC<{
  tipo: TipoGlifo;
  noche?: boolean;
  quieto?: boolean;
  className?: string;
  titulo?: string;
}> = ({ tipo, noche = false, quieto = false, className, titulo }) => (
  <svg
    viewBox="-50 -50 100 100"
    className={`glifo-t${quieto ? ' glifo-quieto' : ''}${className ? ` ${className}` : ''}`}
    role={titulo ? 'img' : undefined}
    aria-label={titulo}
    aria-hidden={titulo ? undefined : true}
    overflow="visible"
  >
    <Dibujo tipo={tipo} noche={noche} />
  </svg>
);
