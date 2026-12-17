import React from 'react';
import { ArrowRight, Landmark } from 'lucide-react';
import { fechaCorta, type BloqueDestacado, type PiezaDestacada } from '../lib/destacados';
import { sinFirmaEscrita } from '../lib/firma';
import { propsDeFoto } from '../lib/fotos';
import { nombreDeTerritorio, repartirBanda } from '../lib/mancomunidad';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import '../styles/mancomunidad.css';

/**
 * La banda de la Mancomunidad en portada: solo noticias (Jorge, 17-dic; hasta
 * entonces media banda era un mapa de la comarca).
 *
 * Es la sección que más pesa para la empresa, así que no repite la maqueta de
 * las demás. La forma sale del terreno: las noticias bajan en bancales, de la
 * sierra al mar. Cada bancal empieza un escalón más abajo y en un azul más
 * hondo que el anterior, y los dos últimos recortan en escalera la foto de la
 * apertura. El pie, el azul más oscuro, es el mar.
 *
 * Cada noticia va encabezada por su pueblo, que es la lógica de una
 * mancomunidad y lo mismo que hace su sección (SeccionMancomunidad.tsx). Las
 * que son de toda la comarca dicen «Levante».
 *
 * Toda la maqueta está en styles/mancomunidad.css y depende del ancho de la
 * banda, no del de la pantalla: entre 1400 y 1800 píxeles la columna de
 * publicidad le quita sitio.
 */

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

export const BandaMancomunidad: React.FC<Props> = ({ bloque, piezas }) => {
  const { abre, bancales, alPie } = repartirBanda(piezas);
  if (!abre) return null;

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;
  const entradilla = abre.entradilla ? sinFirmaEscrita(abre.entradilla) : null;

  return (
    <section className="banda-manco -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden text-white">
      <div className="ladera" style={{ ['--bancales' as string]: bancales.length }}>
        <div className="cima">
          <header>
            <div className="flex items-center justify-between gap-4">
              <p className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.28em] text-[#f0b24e]">
                <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                {bloque.antetitulo ?? 'Levante Almeriense'}
              </p>
              <a
                href={enlace}
                className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-200 transition-colors hover:text-[#f0b24e]"
              >
                Ver todo <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
            {/* El espacio entre los dos tiempos va escrito para que el título se lea entero fuera de la pantalla. */}
            <h2 className="titulo-manco font-serif-title">
              <span className="block font-black">Mancomunidad</span>{' '}
              <span className="block font-bold italic text-sky-200">de Municipios</span>
            </h2>
          </header>

          <a href={abre.href} className="titular-abre group">
            {abre.pueblo && <span className="pueblo-manco">{nombreDeTerritorio(abre.pueblo)}</span>}
            <h3 className="font-serif-title font-bold transition-colors group-hover:text-[#f7d194]">
              {sinPrefijoMancomunidad(abre.titulo)}
            </h3>
            {entradilla && <p className="entradilla-manco font-news-body">{entradilla}</p>}
            <Fecha iso={abre.fecha} />
          </a>
        </div>

        {/* La foto repite el enlace del titular: fuera del teclado y del lector de pantalla. */}
        <a href={abre.href} className="foto-abre" tabIndex={-1} aria-hidden="true">
          {abre.imagen && (
            <img
              src={abre.imagen}
              {...propsDeFoto(abre.imagen, '(min-width: 1800px) 620px, (min-width: 640px) 50vw, 100vw')}
              alt=""
              loading="lazy"
            />
          )}
        </a>

        {bancales.length > 0 && (
          <ul className="contents">
            {bancales.map((pieza, i) => (
              <li key={pieza.id} className="bancal" style={{ ['--escalon' as string]: i, ['--tramo' as string]: 12 / bancales.length }}>
                <a href={pieza.href} className="group">
                  <span className="texto-bancal">
                    <span className="pueblo-manco">{nombreDeTerritorio(pieza.pueblo)}</span>
                    <span className="titular-bancal font-serif-title font-bold transition-colors group-hover:text-[#f7d194]">
                      {sinPrefijoMancomunidad(pieza.titulo)}
                    </span>
                    <Fecha iso={pieza.fecha} />
                  </span>
                  <span className="foto-bancal">
                    {pieza.imagen && (
                      <img
                        src={pieza.imagen}
                        {...propsDeFoto(pieza.imagen, '(min-width: 1024px) 320px, 50vw')}
                        alt=""
                        loading="lazy"
                      />
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {alPie.length > 0 && (
        <ul className="pie-manco">
          {alPie.map((pieza) => (
            <li key={pieza.id}>
              <a href={pieza.href} className="group">
                <span className="foto-pie">
                  {pieza.imagen && (
                    <img src={pieza.imagen} {...propsDeFoto(pieza.imagen, '96px')} alt="" loading="lazy" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="pueblo-manco">{nombreDeTerritorio(pieza.pueblo)}</span>
                  <span className="titular-pie font-serif-title font-bold transition-colors group-hover:text-[#f7d194]">
                    {sinPrefijoMancomunidad(pieza.titulo)}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const Fecha: React.FC<{ iso?: string | null }> = ({ iso }) =>
  iso ? (
    <time dateTime={iso} className="fecha-manco">
      {fechaCorta(iso)}
    </time>
  ) : null;
