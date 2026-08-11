import React from 'react';

/**
 * Logo de la cabecera.
 *
 * El tamaño NO llega por props: sale de variables CSS que el Layout inyecta a
 * partir de los ajustes del panel. Así el logo aparece en cabecera, fichas,
 * pie y panel sin tener que arrastrar el valor por toda la jerarquía de
 * componentes, y el cambio de móvil a escritorio lo resuelve una media query
 * en vez de JavaScript.
 *
 * Sobre el fondo blanco del JPG, ver los modos de fusión en global.css.
 */

interface LogoProps {
  /**
   * `cabecera` en toda la web · `pie` siempre invertido · `compacto` panel y
   * cajón móvil.
   *
   * Hubo una variante `interior`, más pequeña, para noticias y secciones. Se
   * retira: la cabecera es ahora la misma en todas las páginas, y con ella el
   * logo.
   */
  variante?: 'cabecera' | 'pie' | 'compacto';
  className?: string;
}

const PROPORCION = 2008 / 442;

export const Logo: React.FC<LogoProps> = ({ variante = 'cabecera', className = '' }) => (
  <img
    src="/img/Actualidad-Almanzora_Logo2.jpg"
    alt="Actualidad Almanzora"
    /*
      width y height nominales para que el navegador reserve el espacio con la
      proporción correcta y no salte la maqueta al cargar. El alto real lo
      manda el CSS.
    */
    width={Math.round(62 * PROPORCION)}
    height={62}
    className={`logo-marca logo-marca--${variante} ${className}`}
  />
);
