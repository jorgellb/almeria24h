import React from 'react';

/**
 * El orbe del asistente.
 *
 * Es la única parte del Modo Servicio que se mueve, y existe para responder a
 * una pregunta que si no queda en el aire: ¿me está escuchando, está pensando
 * o está hablando? Sin una señal así, el lector se queda mirando un panel
 * quieto sin saber si ha pasado algo.
 *
 * Deliberadamente sobrio: una esfera, dos anillos finos y un halo. Nada de
 * caras, ni ojos, ni ondas de colores. Va dentro de un periódico.
 *
 * Todo es SVG y CSS —sin lienzo ni animación por JavaScript—, así que no
 * consume batería cuando está quieto y se detiene solo si el lector ha pedido
 * menos movimiento en su sistema.
 */

export type EstadoOrbe = 'quieto' | 'hablando' | 'escuchando' | 'pensando';

interface Props {
  estado: EstadoOrbe;
  /** Lado en píxeles. 28 en la pastilla flotante, 44 en la cabecera del panel. */
  tamano?: number;
  className?: string;
}

export const Orbe: React.FC<Props> = ({ estado, tamano = 40, className = '' }) => {
  const activo = estado !== 'quieto';

  return (
    <span
      className={`orbe orbe--${estado} ${className}`}
      style={{ width: tamano, height: tamano }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className="block w-full h-full overflow-visible">
        <defs>
          {/*
            El brillo desplazado arriba a la izquierda es lo que convierte un
            círculo plano en una esfera. Sin él parece un botón.
          */}
          <radialGradient id="orbe-cuerpo" cx="36%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#bfe3ff" />
            <stop offset="42%" stopColor="#4d94f0" />
            <stop offset="100%" stopColor="#00347a" />
          </radialGradient>

          <radialGradient id="orbe-halo" cx="50%" cy="50%" r="50%">
            <stop offset="55%" stopColor="#4d94f0" stopOpacity="0" />
            <stop offset="100%" stopColor="#4d94f0" stopOpacity="0.55" />
          </radialGradient>
        </defs>

        {/* Halo: respira despacio, y sólo cuando hay algo que decir. */}
        <circle className="orbe-halo" cx="50" cy="50" r="46" fill="url(#orbe-halo)" />

        <circle className="orbe-cuerpo" cx="50" cy="50" r="30" fill="url(#orbe-cuerpo)" />

        {/*
          Dos anillos girando en sentidos opuestos y a distinta velocidad. Es
          lo que da la sensación de mecanismo sin dibujar ningún mecanismo.
        */}
        {activo && (
          <>
            <circle
              className="orbe-anillo orbe-anillo--1"
              cx="50"
              cy="50"
              r="38"
              fill="none"
              stroke="#9ecbff"
              strokeOpacity="0.75"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="26 200"
            />
            <circle
              className="orbe-anillo orbe-anillo--2"
              cx="50"
              cy="50"
              r="43"
              fill="none"
              stroke="#4d94f0"
              strokeOpacity="0.55"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeDasharray="12 260"
            />
          </>
        )}

        {/* Reflejo fijo: ancla la esfera y evita que parezca una burbuja. */}
        <ellipse cx="40" cy="38" rx="9" ry="6" fill="#ffffff" fillOpacity="0.5" />
      </svg>
    </span>
  );
};
