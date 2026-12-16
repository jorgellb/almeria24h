import React from 'react';
import { fuerzaViento, vientoLocal } from '../../lib/cielo';

/**
 * La rosa de los vientos, en el mar, como en las cartas náuticas: con los
 * nombres que se dicen en esta costa y no los puntos cardinales. La flecha
 * señala hacia DÓNDE va el viento, que es lo que se ve en los trazos que
 * cruzan el mapa; el nombre que se enciende es el de dónde viene, que es como
 * se llama («sopla poniente»: viene del oeste y empuja hacia el mar).
 */

const NOMBRES = ['Tramontana', 'Gregal', 'Levante', 'Siroco', 'Mediodía', 'Lebeche', 'Poniente', 'Mistral'];

export const RosaVientos: React.FC<{
  x: number;
  y: number;
  r?: number;
  kmh: number | null;
  grados: number | null;
}> = ({ x, y, r = 96, kmh, grados }) => {
  const viento = vientoLocal(grados);
  const calma = kmh == null || kmh < 5 || !viento;
  const indiceSopla = viento ? NOMBRES.findIndex((n) => n.toLowerCase() === viento.nombre) : -1;
  const hacia = grados == null ? 0 : (grados + 180) % 360;

  return (
    <g className="rosa-t" transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle className="esfera" r={r} />
      <circle className="anillo" r={r - 12} />
      {Array.from({ length: 32 }, (_, i) => {
        const a = (i * Math.PI) / 16;
        const largo = i % 4 === 0 ? 12 : i % 2 === 0 ? 8 : 4;
        return (
          <line
            key={i}
            className="marca"
            x1={Math.sin(a) * (r - 12)}
            y1={-Math.cos(a) * (r - 12)}
            x2={Math.sin(a) * (r - 12 + largo)}
            y2={-Math.cos(a) * (r - 12 + largo)}
          />
        );
      })}

      {/* La estrella: puntas largas en los cuatro vientos principales, cortas en los otros. */}
      {Array.from({ length: 8 }, (_, i) => {
        const largo = i % 2 === 0 ? r - 22 : (r - 22) * 0.62;
        const ancho = i % 2 === 0 ? 11 : 8;
        return (
          <g key={i} transform={`rotate(${i * 45})`}>
            <path className="punta-clara" d={`M0,${-largo} L${ancho},${-ancho} L0,0Z`} />
            <path className="punta-oscura" d={`M0,${-largo} L${-ancho},${-ancho} L0,0Z`} />
          </g>
        );
      })}

      {NOMBRES.map((nombre, i) => {
        const angulo = i * 45;
        // Los de abajo se giran media vuelta para que no se lean cabeza abajo.
        const abajo = angulo > 90 && angulo < 270;
        return (
          <text
            key={nombre}
            className={`nombre-viento${i === indiceSopla && !calma ? ' sopla' : ''}`}
            textAnchor="middle"
            transform={abajo ? `rotate(${angulo + 180}) translate(0 ${r + 19})` : `rotate(${angulo}) translate(0 ${-r - 9})`}
          >
            {nombre}
          </text>
        );
      })}

      {!calma && (
        <g className="aguja" style={{ transform: `rotate(${hacia}deg)` }}>
          <g className="vaiven">
            <path className="flecha" d={`M0,${-r + 16} L13,${-r + 44} L4,${-r + 40} L4,${r - 30} L-4,${r - 30} L-4,${-r + 40} L-13,${-r + 44}Z`} />
            <circle r={r - 16} fill="none" />
          </g>
        </g>
      )}
      <circle r={6} fill="var(--tinta)" />

      <text className="rotulo-sopla" textAnchor="middle" y={r + 52}>
        {calma ? 'Calma' : `Sopla ${viento.nombre}`}
      </text>
      {!calma && (
        <text className="rotulo-fuerza" textAnchor="middle" y={r + 76}>
          {kmh} km/h · {fuerzaViento(kmh)}
        </text>
      )}
    </g>
  );
};

/** Una brújula pequeña para la ficha: la flecha hacia donde va el viento. */
export const BrujulaMini: React.FC<{ grados: number | null }> = ({ grados }) => (
  <svg viewBox="-24 -24 48 48" aria-hidden="true">
    <circle r={21} fill="none" stroke="var(--filete)" strokeWidth={2} />
    {[0, 90, 180, 270].map((a) => (
      <line key={a} x1={0} y1={-21} x2={0} y2={-16} stroke="var(--linde)" strokeWidth={2} transform={`rotate(${a})`} />
    ))}
    {grados != null && (
      <path
        d="M0,-15 L7,3 L0,-1 L-7,3Z M-2,0 L2,0 L2,14 L-2,14Z"
        fill="var(--ocre)"
        transform={`rotate(${(grados + 180) % 360})`}
      />
    )}
  </svg>
);
