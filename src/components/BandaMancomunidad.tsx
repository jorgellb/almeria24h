import React from 'react';
import { ArrowRight, Landmark } from 'lucide-react';
import { fechaCorta, type BloqueDestacado, type PiezaDestacada } from '../lib/destacados';
import { sinFirmaEscrita } from '../lib/firma';
import { propsDeFoto } from '../lib/fotos';
import { proporcionDeCuadro, repartirBanda } from '../lib/mancomunidad';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import '../styles/mancomunidad.css';

/**
 * La banda de la Mancomunidad en portada.
 *
 * Es la sección que más pesa para la empresa, y sus noticias son casi todas de
 * patrimonio: el Argar, un dolmen, la geoda, Sotomayor. Así que la banda es una
 * sala de museo: una pared de un solo azul con la luz desde arriba, las fotos
 * colgadas ENTERAS, cada una en su proporción, y la cartela debajo. Entre
 * anuncios y rejillas de fotos, lo que la distingue es la calma: cuatro fotos,
 * cuatro titulares solos y mucho aire.
 *
 * Todas las noticias llevan la misma etiqueta, «Mancomunidad», y no se nombra
 * ningún pueblo (Jorge, 17-dic).
 *
 * La maqueta está en styles/mancomunidad.css y depende del ancho de la banda,
 * no del de la pantalla: entre 1280 y 1800 píxeles la columna de publicidad le
 * quita sitio.
 */

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

export const BandaMancomunidad: React.FC<Props> = ({ bloque, piezas }) => {
  const { abre, conFoto, enTexto } = repartirBanda(piezas);
  if (!abre) return null;

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;
  const entradilla = abre.entradilla ? sinFirmaEscrita(abre.entradilla) : null;

  return (
    <section className="banda-manco -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden">
      <div className="sala-manco">
        <div className="apertura-manco" style={proporcion(abre)}>
          {/* El espacio entre los dos tiempos va escrito para que el título se lea entero fuera de la pantalla. */}
          <h2 className="titulo-manco">
            <a href={enlace}>
              Mancomunidad <em>de Municipios</em>
            </a>
          </h2>

          {/* La foto repite el enlace del titular: fuera del teclado y del lector de pantalla. */}
          <a href={abre.href} className="cuadro-manco" tabIndex={-1} aria-hidden="true">
            <Foto pieza={abre} sizes="(min-width: 640px) 560px, 92vw" />
          </a>

          <article className="texto-manco">
            <Etiqueta />
            <h3>
              <a href={abre.href}>{sinPrefijoMancomunidad(abre.titulo)}</a>
            </h3>
            {entradilla && <p className="entradilla-manco">{entradilla}</p>}
            <Fecha iso={abre.fecha} />
          </article>
        </div>

        {conFoto.length > 0 && (
          <ul className="pared-manco">
            {conFoto.map((pieza) => (
              <li key={pieza.id} style={proporcion(pieza)}>
                <a href={pieza.href}>
                  <span className="cuadro-manco">
                    <Foto pieza={pieza} sizes="(min-width: 640px) 380px, 40vw" />
                  </span>
                  <Cartela pieza={pieza} />
                </a>
              </li>
            ))}
          </ul>
        )}

        {enTexto.length > 0 && (
          <ul className="lista-manco">
            {enTexto.map((pieza) => (
              <li key={pieza.id}>
                <a href={pieza.href}>
                  <Cartela pieza={pieza} />
                </a>
              </li>
            ))}
          </ul>
        )}

        <a href={enlace} className="todo-manco">
          Todas las noticias de la Mancomunidad
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
};

/** La proporción de la foto, para que la hoja de estilos reparta el sitio por ella. */
const proporcion = (pieza: PiezaDestacada) =>
  ({ '--proporcion': proporcionDeCuadro(pieza.proporcion).toFixed(3) }) as React.CSSProperties;

const Foto: React.FC<{ pieza: PiezaDestacada; sizes: string }> = ({ pieza, sizes }) =>
  pieza.imagen ? <img src={pieza.imagen} {...propsDeFoto(pieza.imagen, sizes)} alt="" loading="lazy" /> : null;

const Etiqueta: React.FC = () => (
  <span className="etiqueta-manco">
    <Landmark aria-hidden="true" />
    Mancomunidad
  </span>
);

const Cartela: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => (
  <span className="cartela-manco">
    <Etiqueta />
    <span className="titular-manco">{sinPrefijoMancomunidad(pieza.titulo)}</span>
    <Fecha iso={pieza.fecha} />
  </span>
);

const Fecha: React.FC<{ iso?: string | null }> = ({ iso }) =>
  iso ? (
    <time dateTime={iso} className="fecha-manco">
      {fechaCorta(iso)}
    </time>
  ) : null;
