import React, { useEffect, useRef, useState } from 'react';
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
 * tras la raya con que se abre un turno de palabra en la prensa en español.
 *
 * En el móvil, una voz en grande y las demás en lista. En pantallas anchas, lo
 * mismo a dos columnas, y con ratón la lista da la palabra: la entrevista que se
 * señala ocupa el sitio grande, con su foto y su frase. Al salir de la banda
 * vuelve la primera. Esas otras tomas no están en el HTML servido: se montan al
 * entrar el ratón, y las fotos grandes solo se bajan entonces.
 *
 * Quién habla sale del recuadro «Entrevista» del gestor. Si una no lo tiene,
 * sale la frase sola: el nombre no se adivina.
 *
 * La maqueta está en styles/entrevistas.css y depende del ancho de la banda.
 */

/** Lo que hay que parar en una voz para que hable: cruzar la lista camino de la foto no cuenta. */
const PAUSA_MS = 110;

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

export const BandaEntrevistas: React.FC<Props> = ({ bloque, piezas }) => {
  const { abre, retratos, frases } = repartirEntrevistas(piezas);
  const [conRaton, setConRaton] = useState(false);
  const [habla, setHabla] = useState<PiezaDestacada['id'] | null>(null);
  const pausa = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pausa.current), []);
  if (!abre) return null;

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;
  const quienHabla = habla ?? abre.id;
  // Con el dedo no hay señalar: el toque abre la entrevista.
  const alEntrar = (e: React.PointerEvent) => e.pointerType === 'mouse' && setConRaton(true);
  const alSenalar = (e: React.PointerEvent, id: PiezaDestacada['id']) => {
    if (e.pointerType !== 'mouse') return;
    setConRaton(true);
    clearTimeout(pausa.current);
    pausa.current = setTimeout(() => setHabla(id), PAUSA_MS);
  };
  const alSalir = () => {
    clearTimeout(pausa.current);
    setHabla(null);
  };
  const lista = (voces: PiezaDestacada[], clase: string) =>
    voces.length > 0 && (
      <ul className={clase}>
        {voces.map((pieza) => (
          <li key={pieza.id}>
            <a
              href={pieza.href}
              className={pieza.id === quienHabla ? 'habla' : undefined}
              onPointerEnter={(e) => alSenalar(e, pieza.id)}
              onPointerLeave={() => clearTimeout(pausa.current)}
            >
              <Retrato pieza={pieza} />
              <Turno pieza={pieza} />
            </a>
          </li>
        ))}
      </ul>
    );

  return (
    <section
      className="banda-charla -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden"
      onPointerEnter={alEntrar}
      onPointerLeave={alSalir}
    >
      <div className="mesa-charla">
        <h2 className="titulo-charla">
          <a href={enlace}>{bloque.titulo}</a>
        </h2>

        <div className="escena-charla">
          <Toma pieza={abre} activa={quienHabla === abre.id} abre />
          {conRaton &&
            [...retratos, ...frases].map((pieza) => (
              <Toma key={pieza.id} pieza={pieza} activa={pieza.id === quienHabla} />
            ))}
        </div>

        <div className="resto-charla">
          {lista(retratos, 'voces-charla')}
          {lista(frases, 'voces-charla solo-frase')}
          <a href={enlace} className="todo-charla">
            Todas las entrevistas
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
};

/**
 * La voz que ocupa el sitio grande. Las que no abren repiten lo que ya dice la
 * lista, así que el teclado y el lector de pantalla no las ven.
 */
const Toma: React.FC<{ pieza: PiezaDestacada; activa: boolean; abre?: boolean }> = ({ pieza, activa, abre = false }) => {
  const { texto } = fraseDeLaPieza(pieza);
  const Frasear = abre ? 'h3' : 'p';

  return (
    <div
      className={`toma-charla ${abre ? 'abre' : ''} ${activa ? 'activa' : ''} ${pieza.imagen ? '' : 'sin-foto'}`}
      aria-hidden={abre ? undefined : true}
    >
      {/* La foto repite el enlace de la frase: fuera del teclado y del lector de pantalla. */}
      {pieza.imagen && (
        <a href={pieza.href} className={`foto-charla ${esVertical(pieza)}`} tabIndex={-1} aria-hidden="true">
          <img
            src={pieza.imagen}
            // A lo ancho sobresale por los lados (cubre un hueco casi cuadrado): se pide lo que mide entera.
            {...propsDeFoto(pieza.imagen, '(min-width: 1024px) 900px, 100vw')}
            alt=""
            loading={abre ? 'lazy' : 'eager'}
          />
        </a>
      )}
      <Frasear className={`frase-charla es-${tallaDeTitular(texto)}`}>
        <a href={pieza.href} tabIndex={abre ? undefined : -1}>
          <Frase pieza={pieza} />
        </a>
      </Frasear>
      <div className="quien-charla">
        <Voz pieza={pieza} />
        <Fecha iso={pieza.fecha} />
      </div>
    </div>
  );
};

const Retrato: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => (
  <span className={`retrato-charla ${esVertical(pieza)}`}>
    {pieza.imagen ? (
      <img src={pieza.imagen} {...propsDeFoto(pieza.imagen, '(min-width: 1024px) 128px, 200px')} alt="" loading="lazy" />
    ) : (
      <span className="vacio-charla" aria-hidden="true">
        “
      </span>
    )}
  </span>
);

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
