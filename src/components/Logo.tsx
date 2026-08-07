import React from 'react';

/**
 * Logo de la cabecera.
 *
 * El fichero es un JPG con fondo blanco, así que en modo oscuro quedaría un
 * recuadro blanco flotando. Se resuelve con `invert(1) hue-rotate(180deg)`:
 *   - el fondo blanco pasa a negro y se funde con el fondo oscuro,
 *   - el texto negro pasa a blanco y se lee,
 *   - el azul, al invertirse, se vuelve naranja y la rotación de tono lo
 *     devuelve a azul claro.
 *
 * Es un apaño conocido y funciona bien con logos de dos tintas como este. Lo
 * ideal sería un PNG o SVG con fondo transparente y una versión en claro; con
 * eso el filtro sobraría.
 */

interface LogoProps {
  /** Alto en píxeles. El ancho sale solo de la proporción 2008×442. */
  alto?: number;
  className?: string;
}

const PROPORCION = 2008 / 442;

export const Logo: React.FC<LogoProps> = ({ alto = 52, className = '' }) => (
  <img
    src="/img/Actualidad-Almanzora_Logo2.jpg"
    alt="Actualidad Almanzora"
    width={Math.round(alto * PROPORCION)}
    height={alto}
    style={{ height: alto, width: 'auto' }}
    className={`logo-marca max-w-full ${className}`}
  />
);
