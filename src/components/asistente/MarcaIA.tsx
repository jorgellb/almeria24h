import React from 'react';

/**
 * La marca del asistente.
 *
 * Un diafragma: cuatro arcos finos que dejan un hueco en el centro. Es un
 * objeto de óptica, no de robótica —la idea es enfocar, no computar—, y con
 * trazo de un píxel se comporta como un signo tipográfico más de la página en
 * vez de como un logotipo de aplicación.
 *
 * Cuando el asistente está trabajando, los arcos giran despacio y el punto
 * central late. Nada más: ni destellos, ni colores, ni engranajes.
 */

interface Props {
  /** `pensando` gira los arcos; `quieto` los deja fijos. */
  estado?: 'quieto' | 'pensando';
  tamano?: number;
  className?: string;
}

export const MarcaIA: React.FC<Props> = ({ estado = 'quieto', tamano = 20, className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    width={tamano}
    height={tamano}
    fill="none"
    stroke="currentColor"
    strokeWidth="1"
    strokeLinecap="round"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <g className={estado === 'pensando' ? 'marca-ia-gira' : undefined}>
      {/* Cuatro arcos de 70°, separados por hueco: el diafragma. */}
      <path d="M12 3.2 a8.8 8.8 0 0 1 7.6 4.4" />
      <path d="M20.8 12 a8.8 8.8 0 0 1 -4.4 7.6" />
      <path d="M12 20.8 a8.8 8.8 0 0 1 -7.6 -4.4" />
      <path d="M3.2 12 a8.8 8.8 0 0 1 4.4 -7.6" />
    </g>
    <circle
      cx="12"
      cy="12"
      r="2.6"
      className={estado === 'pensando' ? 'marca-ia-late' : undefined}
    />
  </svg>
);
