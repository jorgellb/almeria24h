import React, { useEffect, useState } from 'react';
import { alCambiarLaRadio, radioSuena } from '../lib/radioStore';
import { ALTO_SENAL, LARGO_SENAL, trazoDeLaSenal } from '../lib/radio/senal';
import '../styles/marca-radio.css';

/*
  La marca de Radio Actualidad (22-dic). Jorge quitó la frecuencia de todas partes
  y pidió que, sin el número, quedara espectacular: la emisora se dice ahora por
  su nombre, con una cabecera hermana de la del diario. Allí, «ACTUALIDAD» con
  «ALMANZORA» entre dos rayas azules; aquí, «RADIO» entre dos rayas rojas encima
  de «Actualidad». Las rayas son la señal (lib/radio/senal.ts): lisas con la
  radio apagada, una onda que corre mientras suena.

  Va en la cabecera («oreja»), en la tarjeta de la portada («tarjeta»), en el
  menú del móvil («menu») y en el pie («pie»). Sin atributo `style`: la política
  de seguridad no lo deja pintar, así que los tamaños van por clase.
*/

export type VarianteMarca = 'oreja' | 'tarjeta' | 'menu' | 'pie';

type Props = React.HTMLAttributes<HTMLSpanElement> & {
  variante: VarianteMarca;
  sonando?: boolean;
  /** El momento de encender la radio: la onda se levanta de golpe (ver useSintonizando). */
  sintonizando?: boolean;
};

const TRAZO = trazoDeLaSenal();

const Raya: React.FC = () => (
  <svg
    className="marca-radio__raya"
    viewBox={`0 0 ${LARGO_SENAL} ${ALTO_SENAL}`}
    preserveAspectRatio="xMinYMid slice"
    aria-hidden="true"
    focusable="false"
  >
    <g className="marca-radio__amplitud">
      <g className="marca-radio__onda">
        <path d={TRAZO} />
      </g>
    </g>
  </svg>
);

export const MarcaRadio: React.FC<Props> = ({ variante, sonando, sintonizando, className, ...resto }) => (
  <span
    data-marca-radio=""
    className={`marca-radio marca-radio--${variante}${className ? ` ${className}` : ''}`}
    data-sonando={sonando || undefined}
    data-sintonizando={sintonizando || undefined}
    {...resto}
  >
    <span className="marca-radio__linea">
      <Raya />
      <span className="marca-radio__radio">Radio</span>
      <Raya />
    </span>
    <span className="marca-radio__nombre">Actualidad</span>
  </span>
);

/**
 * Verdadero durante el segundo de después de encender la radio.
 *
 * Sale de los cambios de la radio de verdad y no de si suena: la cabecera se
 * vuelve a montar en cada cambio de página y se hidrata creyendo que la radio
 * está apagada (lo que pinta el servidor), así que comparar con lo que valía
 * antes hacía entrar la señal en cada página con la radio puesta. Al apagarla,
 * se acaba aunque no hubiera terminado.
 */
export function useSintonizando(): boolean {
  const [sintonizando, setSintonizando] = useState(false);

  useEffect(() => {
    let antes = radioSuena();
    let fin: ReturnType<typeof setTimeout> | undefined;
    const quitar = alCambiarLaRadio(() => {
      const ahora = radioSuena();
      if (ahora === antes) return;
      antes = ahora;
      clearTimeout(fin);
      setSintonizando(ahora);
      if (ahora) fin = setTimeout(() => setSintonizando(false), 1200);
    });
    return () => {
      quitar();
      clearTimeout(fin);
    };
  }, []);

  return sintonizando;
}
