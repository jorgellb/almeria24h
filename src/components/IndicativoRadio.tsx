import React, { useEffect, useState } from 'react';
import { alCambiarLaRadio, radioSuena } from '../lib/radioStore';
import { posicionEnDial } from '../lib/tiempoCabecera';

const FRECUENCIA = 105.6;

/*
  Las rayas del dial, una por megahercio de 88 a 108, más largas cada cuatro
  (88, 92, 96, 100, 104, 108), como en el receptor de la portada. Se calculan
  una vez: son siempre las mismas.
*/
const RAYAS = Array.from({ length: 21 }, (_, i) => 88 + i).map((mhz) => ({
  mhz,
  x: posicionEnDial(mhz),
  larga: mhz % 4 === 0,
}));
const AGUJA = posicionEnDial(FRECUENCIA);

/**
 * La oreja derecha del título: «Radio Actualidad» y su dial de FM con la aguja
 * roja en el 105.6, debajo del botón de escuchar. Al darle a escuchar, la aguja
 * barre el dial hasta su sitio y, mientras suena, brilla.
 *
 * El barrido sale de los cambios de la radio de verdad y no de `sonando`: la
 * cabecera se vuelve a montar en cada cambio de página y se hidrata creyendo que
 * la radio está apagada (lo que pinta el servidor), así que comparar con lo que
 * valía `sonando` antes la hacía barrer en cada página con la radio puesta.
 */
export const IndicativoRadio: React.FC<{ sonando: boolean }> = ({ sonando }) => {
  const [sintonizando, setSintonizando] = useState(false);

  useEffect(() => {
    let antes = radioSuena();
    let fin: ReturnType<typeof setTimeout> | undefined;
    const quitar = alCambiarLaRadio(() => {
      const ahora = radioSuena();
      if (ahora === antes) return;
      antes = ahora;
      clearTimeout(fin);
      // Al apagarla, la aguja vuelve a su sitio aunque no hubiera acabado de barrer.
      setSintonizando(ahora);
      if (ahora) fin = setTimeout(() => setSintonizando(false), 1200);
    });
    return () => {
      quitar();
      clearTimeout(fin);
    };
  }, []);

  return (
    <span
      data-indicativo-radio
      data-sonando={sonando || undefined}
      data-sintonizando={sintonizando || undefined}
      className="indicativo-radio flex flex-col items-end gap-1"
    >
      <span className="whitespace-nowrap text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-zinc-600 sm:text-[10px] sm:tracking-[0.2em] dark:text-zinc-300">
        Radio Actualidad
      </span>
      <span className="flex items-end gap-1.5 leading-none">
        <svg
          viewBox="0 -2 100 14"
          preserveAspectRatio="none"
          className="dial-fm mb-px h-3.5 w-12 overflow-visible text-zinc-400 sm:w-16 lg:w-20 dark:text-zinc-600"
          aria-hidden="true"
        >
          <line x1="0" x2="100" y1="12" y2="12" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {RAYAS.map(({ mhz, x, larga }) => (
            <line
              key={mhz}
              x1={x}
              x2={x}
              y1={larga ? 4 : 8}
              y2="12"
              stroke="currentColor"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line data-aguja-dial className="aguja" x1={AGUJA} x2={AGUJA} y1="-2" y2="12" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="font-serif-title text-[17px] font-bold leading-[0.8] tabular-nums lining-nums text-zinc-900 dark:text-zinc-50">
          {FRECUENCIA.toFixed(1)}
        </span>
        <span className="font-util text-[9px] font-medium uppercase leading-none tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
          FM
        </span>
      </span>
    </span>
  );
};
