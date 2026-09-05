import React from 'react';
import { Headphones, Pause, Play, Square } from 'lucide-react';
import { recogerArticulo, useLocutor } from '../lib/voz';

/**
 * Escuchar la noticia, desde el pie de firma.
 *
 * El motor ya estaba: `voz.ts` sabe sacar el texto del artículo ya pintado,
 * trocearlo en frases, resaltar el párrafo que suena y —lo que más importa—
 * ELEGIR LA VOZ MENOS ROBÓTICA de las que tenga el aparato. Lo que faltaba era
 * la puerta de entrada: la ficha tuvo una barra de lectura, se retiró, y el
 * motor se quedó sin nadie que lo llamara. El comentario de `voz.ts` todavía
 * decía que lo usaban dos sitios cuando ya sólo quedaba uno.
 *
 * El texto NO se le pasa por props. `recogerArticulo` lo lee del HTML que ya
 * está en la página, así que no se descarga el artículo dos veces y se salta
 * solo lo que no se debe locutar: los anuncios, los pies de foto y todo lo
 * marcado como decorativo. Leer «Publicidad» en mitad de una noticia es lo
 * primero que haría abandonar a quien escucha.
 */

interface Props {
  /** El titular: se lee antes del cuerpo, con una pausa detrás. */
  titulo: string;
  /** Contenedor del artículo en la página. */
  cuerpo?: string;
}

export const EscucharEntrada: React.FC<Props> = ({ titulo, cuerpo = 'cuerpo-lectura' }) => {
  const { estado, progreso, soportado, hablar, alternarPausa, parar } = useLocutor();

  /*
    Sin síntesis de voz no se pinta nada. Un botón que no puede funcionar es
    peor que ningún botón: promete algo y no lo cumple.
  */
  if (!soportado) return null;

  const boton =
    'inline-flex items-center justify-center rounded-full p-1 transition-colors ' +
    'text-zinc-500 hover:text-brand-600 focus-visible:outline-none ' +
    'focus-visible:ring-2 focus-visible:ring-brand-600 ' +
    'dark:text-zinc-400 dark:hover:text-brand-500';

  if (estado === 'parado') {
    return (
      <button
        type="button"
        onClick={() => hablar(recogerArticulo(cuerpo, titulo), 'es')}
        className={boton}
        title="Escuchar la noticia"
        aria-label="Escuchar la noticia"
      >
        <Headphones className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  }

  const leyendo = estado === 'leyendo';
  /* Por dónde va. Son frases y no minutos: el navegador no dice cuánto va a
     tardar, y poner un tiempo calculado a ojo sería inventárselo. */
  const porcentaje = progreso.total
    ? Math.min(100, Math.round((progreso.actual / progreso.total) * 100))
    : 0;

  return (
    <span className="inline-flex items-center gap-0.5">
      <button
        type="button"
        onClick={alternarPausa}
        className={boton}
        title={leyendo ? 'Pausar la lectura' : 'Seguir escuchando'}
        aria-label={leyendo ? 'Pausar la lectura' : 'Seguir escuchando'}
      >
        {leyendo ? (
          <Pause className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        onClick={parar}
        className={boton}
        title="Dejar de escuchar"
        aria-label="Dejar de escuchar"
      >
        <Square className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <span className="ml-0.5 font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">
        {porcentaje}%
      </span>
    </span>
  );
};
