import React from 'react';
import { Landmark } from 'lucide-react';

/**
 * Distintivo de las piezas de la Mancomunidad de Municipios.
 *
 * Existe para que se reconozcan de un vistazo, estén donde estén: en una
 * tarjeta de portada, en un archivo de sección o dentro de la propia noticia.
 * La banda de portada ya las identifica cuando salen agrupadas, pero fuera de
 * ella quedaban indistinguibles de cualquier otra.
 *
 * Es un componente de React sin estado, así que Astro lo pinta en el servidor
 * sin mandar JavaScript al navegador: sirve igual en las páginas estáticas que
 * dentro de las islas de la portada.
 *
 * El azul es el mismo de la banda institucional, no el azul de marca: lo que
 * se busca es que ambos se lean como la misma cosa.
 */

interface Props {
  /**
   * `etiqueta` para tarjetas y listados; `banda` para la cabecera de la
   * noticia, donde hay sitio para el nombre completo; `icono` para las
   * miniaturas de 80 píxeles, donde el rótulo no cabe.
   */
  variante?: 'etiqueta' | 'banda' | 'icono';
  className?: string;
}

export const SelloMancomunidad: React.FC<Props> = ({ variante = 'etiqueta', className = '' }) => {
  if (variante === 'icono') {
    /*
      Sólo el emblema. En una miniatura de 80×64 el rótulo entero taparía media
      foto, y el icono ya basta para reconocer la pieza cuando el antetítulo
      dice MANCOMUNIDAD justo al lado.
    */
    return (
      <span
        className={`inline-grid place-items-center rounded bg-[#003c86] dark:bg-[#00224d] w-5 h-5 ${className}`}
        title="Mancomunidad de Municipios"
        aria-label="Mancomunidad de Municipios"
      >
        <Landmark className="w-3 h-3 text-sky-300" aria-hidden="true" />
      </span>
    );
  }

  if (variante === 'banda') {
    return (
      <div
        className={`flex items-center gap-3 rounded-lg bg-[#003c86] dark:bg-[#00224d] text-white px-4 py-2.5 ${className}`}
      >
        <Landmark className="w-5 h-5 shrink-0 text-sky-300" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-[10px] font-bold uppercase tracking-[0.28em] text-sky-300">
            Levante Almeriense
          </span>
          <span className="block font-serif-title text-base font-bold leading-tight">
            Mancomunidad de Municipios
          </span>
        </span>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded bg-[#003c86] dark:bg-[#00224d] text-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] align-middle ${className}`}
    >
      <Landmark className="w-3 h-3 shrink-0 text-sky-300" aria-hidden="true" />
      Mancomunidad
    </span>
  );
};

/** Slug de la sección. Se compara contra él en todos los sitios. */
export const SLUG_MANCOMUNIDAD = 'mancomunidad';
