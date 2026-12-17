import React from 'react';
import { ArrowRight } from 'lucide-react';
import { fraseDe, repartirEntrevistas, tallaDeTitular } from '../lib/bandas';
import { fechaCorta, type BloqueDestacado, type PiezaDestacada } from '../lib/destacados';
import { propsDeFoto } from '../lib/fotos';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import '../styles/entrevistas.css';

/**
 * La banda de Entrevistas en portada.
 *
 * Una entrevista es una frase y quien la dice, así que eso es lo que manda: la
 * frase en grande con la comilla colgada fuera de la caja y, debajo, el nombre
 * tras la raya con que se abre un turno de palabra en la prensa en español. La
 * foto de quien abre va en color y a sangre; las otras tres, en la tinta de la
 * banda, y cogen su color al señalarlas.
 *
 * Quién habla sale del recuadro «Entrevista» del gestor. Si una no lo tiene,
 * sale la frase sola: el nombre no se adivina.
 *
 * La maqueta está en styles/entrevistas.css y depende del ancho de la banda.
 */

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

export const BandaEntrevistas: React.FC<Props> = ({ bloque, piezas }) => {
  const { abre, retratos, frases } = repartirEntrevistas(piezas);
  if (!abre) return null;

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;
  const { texto } = fraseDeLaPieza(abre);

  return (
    <section className="banda-charla -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden">
      <div className={`apertura-charla ${abre.imagen ? '' : 'sin-foto'}`}>
        <h2 className="titulo-charla">
          <a href={enlace}>{bloque.titulo}</a>
        </h2>

        {/* La foto repite el enlace de la frase: fuera del teclado y del lector de pantalla. */}
        {abre.imagen && (
          <a href={abre.href} className={`foto-charla ${esVertical(abre)}`} tabIndex={-1} aria-hidden="true">
            <img src={abre.imagen} {...propsDeFoto(abre.imagen, '(min-width: 640px) 620px, 100vw')} alt="" loading="lazy" />
          </a>
        )}

        <h3 className={`frase-charla es-${tallaDeTitular(texto)}`}>
          <a href={abre.href}>
            <Frase pieza={abre} />
          </a>
        </h3>

        <div className="quien-charla">
          <Voz pieza={abre} />
          <Fecha iso={abre.fecha} />
        </div>
      </div>

      <div className="resto-charla">
        {retratos.length > 0 && (
          <ul className="retratos-charla">
            {retratos.map((pieza) => (
              <li key={pieza.id}>
                <a href={pieza.href}>
                  <span className={`retrato-charla ${esVertical(pieza)}`}>
                    {pieza.imagen ? (
                      <img src={pieza.imagen} {...propsDeFoto(pieza.imagen, '(min-width: 640px) 480px, 200px')} alt="" loading="lazy" />
                    ) : (
                      <span className="vacio-charla" aria-hidden="true">
                        “
                      </span>
                    )}
                  </span>
                  <Turno pieza={pieza} />
                </a>
              </li>
            ))}
          </ul>
        )}

        {frases.length > 0 && (
          <ul className="frases-charla">
            {frases.map((pieza) => (
              <li key={pieza.id}>
                <a href={pieza.href}>
                  <Turno pieza={pieza} />
                </a>
              </li>
            ))}
          </ul>
        )}

        <a href={enlace} className="todo-charla">
          Todas las entrevistas
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
};

/** En una foto vertical la cara está más arriba: el recorte sube con ella. */
const esVertical = (pieza: PiezaDestacada) => (pieza.proporcion && pieza.proporcion < 0.9 ? 'es-vertical' : '');

const fraseDeLaPieza = (pieza: PiezaDestacada) => fraseDe(sinPrefijoMancomunidad(pieza.titulo), pieza.quien?.nombre);

const Frase: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => {
  const { texto, cita } = fraseDeLaPieza(pieza);
  return cita ? (
    <>
      <span className="comilla-charla">“</span>
      {texto}”
    </>
  ) : (
    <>{texto}</>
  );
};

const Voz: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) =>
  pieza.quien ? (
    <span className="voz-charla">
      <span className="nombre-charla">{pieza.quien.nombre}</span>
      {pieza.quien.cargo && <span className="cargo-charla">{pieza.quien.cargo}</span>}
    </span>
  ) : null;

const Turno: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => (
  <span className="turno-charla">
    <span className="dicho-charla">
      <Frase pieza={pieza} />
    </span>
    {pieza.quien ? <Voz pieza={pieza} /> : <Fecha iso={pieza.fecha} />}
  </span>
);

const Fecha: React.FC<{ iso?: string | null }> = ({ iso }) =>
  iso ? (
    <time dateTime={iso} className="fecha-charla">
      {fechaCorta(iso)}
    </time>
  ) : null;
