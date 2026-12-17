import React from 'react';
import { ArrowRight } from 'lucide-react';
import { repartirOpinion, tallaDeTitular } from '../lib/bandas';
import { fechaCorta, iniciales, type BloqueDestacado, type PiezaDestacada } from '../lib/destacados';
import { sinFirmaEscrita } from '../lib/firma';
import { propsDeFoto } from '../lib/fotos';
import '../styles/opinion-portada.css';

/**
 * La banda de Opinión en portada.
 *
 * La página de tribunas de un diario en papel: una columna abre a lo grande y
 * las demás la acompañan, separadas por filetes. Los retratos van impresos en
 * el papel —en gris y fundidos con él— para que los fondos de colores de cada
 * foto no compitan: así las seis firmas parecen del mismo periódico. Al señalar
 * una columna, su retrato coge color.
 *
 * Son dos filas de tres (la redacción, 16-dic); en la de arriba, la primera
 * ocupa más. La firma es la escrita en la columna, no el usuario de WordPress.
 *
 * Los retratos del gestor miden 120 píxeles: no se pintan nunca más grandes.
 * La maqueta está en styles/opinion-portada.css y depende del ancho de la banda.
 */

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

export const BandaOpinion: React.FC<Props> = ({ bloque, piezas }) => {
  const { abre, junto, debajo } = repartirOpinion(piezas);
  if (!abre) return null;

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;

  return (
    <section className="banda-tribuna -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden">
      <div className="pliego-tribuna">
        <h2 className="titulo-tribuna">
          <a href={enlace}>{bloque.titulo}</a>
        </h2>

        <div className={`arriba-tribuna ${junto.length > 0 ? '' : 'sola'}`}>
          <Columna pieza={abre} principal />
          {junto.length > 0 && (
            <ul className="junto-tribuna">
              {junto.map((pieza) => (
                <li key={pieza.id}>
                  <Columna pieza={pieza} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {debajo.length > 0 && (
          <ul className="debajo-tribuna">
            {debajo.map((pieza) => (
              <li key={pieza.id}>
                <Columna pieza={pieza} />
              </li>
            ))}
          </ul>
        )}

        <a href={enlace} className="todo-tribuna">
          Todas las columnas
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
};

const Columna: React.FC<{ pieza: PiezaDestacada; principal?: boolean }> = ({ pieza, principal = false }) => {
  const firma = pieza.quien?.nombre ?? pieza.autor ?? 'Redacción';
  const entradilla = pieza.entradilla ? sinFirmaEscrita(pieza.entradilla) : null;

  return (
    <a href={pieza.href} className={`columna-tribuna ${principal ? `abre es-${tallaDeTitular(pieza.titulo)}` : ''}`}>
      <span className="retrato-tribuna">
        {pieza.imagen ? (
          <img src={pieza.imagen} {...propsDeFoto(pieza.imagen, '120px')} alt="" loading="lazy" />
        ) : (
          <span aria-hidden="true">{iniciales(firma)}</span>
        )}
      </span>

      <div className="texto-tribuna">
        <h3 className="titular-tribuna">{pieza.titulo}</h3>
        {principal && entradilla && <p className="entradilla-tribuna">{entradilla}</p>}
        <p className="firma-tribuna">
          <span className="nombre-tribuna">{firma}</span>
          {pieza.quien?.cargo && <span className="cargo-tribuna">{pieza.quien.cargo}</span>}
        </p>
        {principal && pieza.fecha && (
          <time dateTime={pieza.fecha} className="fecha-tribuna">
            {fechaCorta(pieza.fecha)}
          </time>
        )}
      </div>
    </a>
  );
};
