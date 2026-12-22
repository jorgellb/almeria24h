import React, { useEffect } from 'react';
import { montarLibros } from '../lib/flipbook/montar';
import { VisitasDeNavidad } from './VisitasDeNavidad';

/**
 * El cuadernillo del momento en la portada, justo encima de Comercial Vera
 * (Jorge, 22-dic): el libro de verdad, que se hojea aquí mismo, más bajo que en
 * su página. Antes era una banda con un enlace.
 *
 * El visor (src/lib/flipbook/) se descarga al llegar el lector al bloque y pide
 * del PDF solo las páginas que se ven. Mientras tanto, y sin JavaScript, está la
 * tapa, que enlaza a la página del cuadernillo.
 *
 * Qué cuadernillo es se dice en src/lib/cms/cuadernilloDePortada.ts. No lleva el
 * rótulo «Publicidad» porque es una publicación de la casa.
 */
export interface LibroDePortada {
  titulo: string;
  /** La página del cuadernillo: a donde va el enlace y lo que se comparte. */
  pagina: string;
  /** La tapa, en public/. */
  tapa: string;
  /** La dirección propia del PDF; null si no se sabe: queda la tapa con su enlace. */
  pdf: string | null;
}

export const CuadernilloPortada: React.FC<LibroDePortada> = ({ titulo, pagina, tapa, pdf }) => {
  useEffect(() => montarLibros(), []);

  /* El visor cambia la tarjeta por el libro. React no la vuelve a tocar: sus datos no cambian, y al irse quita la sección entera. */
  return (
    <section aria-label={`Cuadernillo: ${titulo}`} className="cuadernillo-portada">
      <div
        className="almanzora-flipbook cp-espera"
        data-pdf={pdf ?? undefined}
        data-pagina={pagina}
      >
        <a href={pagina}>
          <img src={tapa} alt="" width={480} height={679} loading="lazy" decoding="async" />
          <span className="sr-only">{titulo}</span>
        </a>
      </div>
      <VisitasDeNavidad />
    </section>
  );
};
