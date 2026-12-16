import React from 'react';

interface Props {
  /** Lo que se lee al entrar en la ventana: «Episodio 23912», «Elegir del archivo»… */
  etiqueta: string;
  onCerrar: () => void;
  /** Arriba y con desplazamiento, para las ventanas largas; si no, centrada. */
  arriba?: boolean;
  desenfoque?: boolean;
  /** Las clases de la caja: ancho, fondo, relleno. */
  className: string;
  children: React.ReactNode;
}

/**
 * La capa de las ventanas del panel: el velo oscuro, que cierra al pulsarlo, y
 * la caja encima.
 *
 * El velo es un botón, no un `div` con clic: así pulsar fuera es una acción
 * de verdad también para el lector de pantalla. Va fuera del tabulador porque
 * para cerrar con el teclado ya está el «Cerrar» de cada ventana. La caja va
 * después del velo y con `relative`, así que se pinta encima de él sin
 * necesidad de cortar el clic con `stopPropagation`.
 */
export const VentanaModal: React.FC<Props> = ({
  etiqueta,
  onCerrar,
  arriba = false,
  desenfoque = false,
  className,
  children,
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-label={etiqueta}
    className={`fixed inset-0 z-50 flex justify-center p-4 ${
      arriba ? 'items-start overflow-y-auto' : 'items-center'
    }`}
  >
    <button
      type="button"
      tabIndex={-1}
      aria-label="Cerrar la ventana"
      onClick={onCerrar}
      className={`fixed inset-0 cursor-default bg-black/60${desenfoque ? ' backdrop-blur-sm' : ''}`}
    />
    <div className={`relative ${className}`}>{children}</div>
  </div>
);
