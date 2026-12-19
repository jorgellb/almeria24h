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

/*
  El original es un JPG de 2.008 px y 85 KB, y se ve a 150-460 px: se bajaba
  en todas las páginas. Ahora va en WebP a tres anchos (scripts/hacer-logo.mjs)
  y el navegador elige según la pantalla: un móvil corriente baja el de 960
  (17 KB) y un portátil sin retina el de 480 (8 KB). El JPG sigue para la
  imagen de las redes y los datos estructurados, que no lo pintan aquí.

  `sizes` es el ancho al que se ve cada variante con los altos por defecto de
  global.css (y algo de margen por si el panel los sube).
*/
const ANCHOS = [480, 960, 1440];
const SRCSET = ANCHOS.map((ancho) => `/img/logo/actualidad-almanzora-${ancho}.webp ${ancho}w`).join(', ');
const SIZES: Record<NonNullable<LogoProps['variante']>, string> = {
  cabecera: '(min-width: 640px) 460px, 240px',
  pie: '240px',
  compacto: '160px',
};

export const Logo: React.FC<LogoProps> = ({ variante = 'cabecera', className = '' }) => (
  <img
    src="/img/logo/actualidad-almanzora-960.webp"
    srcSet={SRCSET}
    sizes={SIZES[variante]}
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
