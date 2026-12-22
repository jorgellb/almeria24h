import React from 'react';
import { MarcaRadio, useSintonizando } from './MarcaRadio';

/**
 * La oreja derecha del título, debajo del botón de escuchar: la marca de Radio
 * Actualidad (22-dic; antes, un dial con la aguja en la frecuencia, que Jorge
 * quitó de todas partes). Al darle a escuchar, la señal entra: las rayas se
 * levantan en onda y, mientras suena, la onda corre.
 */
export const IndicativoRadio: React.FC<{ sonando: boolean }> = ({ sonando }) => {
  const sintonizando = useSintonizando();
  return (
    <MarcaRadio
      variante="oreja"
      sonando={sonando}
      sintonizando={sintonizando}
      // mr-2: el hueco de la luna dentro de su botón (p-2); así la marca acaba donde acaba la luna, no su caja.
      className="indicativo-radio mr-2"
      data-indicativo-radio=""
    />
  );
};
