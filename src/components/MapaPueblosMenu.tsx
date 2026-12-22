import React, { useId } from 'react';
import { PUEBLOS } from '../data/categorias';
import { MUNICIPIOS_LEVANTE, RELIEVE, RIOS, VECINOS, VISTA } from '../data/levante';
import { ENCUADRE_MENU, enPorcentaje, formasDeLosPueblos } from '../lib/pueblosDelMenu';

/**
 * El mapa del desplegable de «Noticias» (22-dic): la comarca en oscuro, como la
 * barra de la que cuelga, con los catorce pueblos que tienen sección. El que se
 * señala en la lista, o con el ratón aquí, se ilumina y dice su nombre; el de
 * la página en la que se está queda marcado.
 *
 * Es un dibujo para el ratón: al lector de pantalla y al teclado se les oculta,
 * porque la lista de al lado hace lo mismo con enlaces de verdad, y tener los
 * catorce dos veces sólo alargaría el recorrido del tabulador. Al pulsar un
 * pueblo aquí se pulsa su enlace de la lista, que es quien sabe navegar.
 *
 * Va en su propio trozo de JavaScript y se pide la primera vez que alguien se
 * acerca a «Noticias»: la barra está en todas las páginas y no carga un trazo.
 */

interface Props {
  /** El pueblo señalado (con el ratón o el foco). */
  resaltado: string | null;
  /** El pueblo de la página actual, si se está en uno. */
  actual: string | null;
  onResaltar: (slug: string | null) => void;
  onElegir: (slug: string) => void;
}

const FORMAS = formasDeLosPueblos(PUEBLOS);
const NOMBRES = new Map(PUEBLOS.map((p) => [p.slug, p.nombre]));
const E = ENCUADRE_MENU;
const CAJA = `${E.x} ${E.y} ${E.ancho} ${E.alto}`;
/** Las ondas del mar a lo largo de la costa, de la más lejana a la orilla. */
const ONDAS = [44, 24];

/** Dónde se apoya el rótulo para no salirse del mapa por un borde. */
function apoyoDe(left: number, top: number) {
  const horizontal = left < 26 ? 'inicio' : left > 74 ? 'fin' : 'centro';
  return { horizontal, vertical: top < 14 ? 'debajo' : 'encima' } as const;
}

const puebloDe = (e: React.SyntheticEvent) => (e.target as Element).closest?.('[data-pueblo]')?.getAttribute('data-pueblo') ?? null;

export const MapaPueblosMenu: React.FC<Props> = ({ resaltado, actual, onResaltar, onElegir }) => {
  const id = useId().replace(/[^\w-]/g, '');
  const forma = resaltado ? FORMAS.get(resaltado) : undefined;
  const rotulo = forma && resaltado ? { nombre: NOMBRES.get(resaltado), ...enPorcentaje(forma.cx, forma.cy) } : null;
  const apoyo = rotulo ? apoyoDe(rotulo.left, rotulo.top) : null;

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- oculto al lector y al teclado: la lista de al lado tiene los mismos pueblos con enlaces de verdad
    <div
      aria-hidden="true"
      className="mapa-pueblos"
      style={{ aspectRatio: `${E.ancho} / ${E.alto}` }}
      onPointerOver={(e) => onResaltar(puebloDe(e))}
      onPointerLeave={() => onResaltar(null)}
      onClick={(e) => {
        const slug = puebloDe(e);
        if (slug) onElegir(slug);
      }}
    >
      <svg viewBox={CAJA} focusable="false">
        <defs>
          <path id={`${id}-vecinos`} d={VECINOS} />
          <g id={`${id}-comarca`}>
            {MUNICIPIOS_LEVANTE.map((m) => (
              <path key={m.codigo} id={`${id}-${m.codigo}`} d={m.d} />
            ))}
          </g>
          <g id={`${id}-tierra`}>
            <use href={`#${id}-vecinos`} />
            <use href={`#${id}-comarca`} />
          </g>
          {/* Un recorte sólo admite formas o <use> de formas, no de grupos: cada trazado por separado. */}
          <clipPath id={`${id}-recorte`}>
            <use href={`#${id}-vecinos`} />
            {MUNICIPIOS_LEVANTE.map((m) => (
              <use key={m.codigo} href={`#${id}-${m.codigo}`} />
            ))}
          </clipPath>
        </defs>
        <rect className="mar" x={E.x} y={E.y} width={E.ancho} height={E.alto} />
        {ONDAS.map((r, i) => (
          <g key={r}>
            <use href={`#${id}-tierra`} className="onda" strokeWidth={r * 2} />
            <use href={`#${id}-tierra`} className={i === ONDAS.length - 1 ? 'orilla' : 'entre-ondas'} strokeWidth={r * 2 - 3} />
          </g>
        ))}
        <use href={`#${id}-vecinos`} className="vecinos" />
        <use href={`#${id}-comarca`} className="comarca" />
        {[...FORMAS].map(([slug, f]) => {
          const clase = `pueblo${slug === actual ? ' actual' : ''}${slug === resaltado ? ' resaltado' : ''}`;
          /* Los de los catorce del tiempo ya están en <defs>; Arboleas y Zurgena traen su trazado. */
          return f.codigo ? (
            <use key={slug} href={`#${id}-${f.codigo}`} className={clase} data-pueblo={slug} />
          ) : (
            <path key={slug} d={f.d} className={clase} data-pueblo={slug} />
          );
        })}
        {/* El relieve de verdad, el del mapa del tiempo, encima de los pueblos: también el señalado lleva sus sierras. */}
        <image className="relieve" href={RELIEVE} x={0} y={0} width={VISTA.ancho} height={VISTA.alto} preserveAspectRatio="none" clipPath={`url(#${id}-recorte)`} />
        <g className="rios">
          {RIOS.map((r) => (
            <path key={r.nombre} d={r.d} />
          ))}
        </g>
        {forma && <path d={forma.d} className="filo" />}
        {[...FORMAS].map(([slug, f]) => (
          <circle key={slug} cx={f.cx} cy={f.cy} r={slug === resaltado ? 9 : 6} className={`punto${slug === resaltado ? ' resaltado' : ''}`} />
        ))}
        <text className="mar-rotulo" x={E.x + E.ancho - 26} y={E.y + E.alto - 70} textAnchor="end">
          Mar Mediterráneo
        </text>
      </svg>

      {rotulo && apoyo && (
        <span
          data-rotulo
          data-apoyo={`${apoyo.horizontal} ${apoyo.vertical}`}
          className="mapa-pueblos__rotulo"
          style={{ left: `${rotulo.left}%`, top: `${rotulo.top}%` }}
        >
          {rotulo.nombre}
        </span>
      )}
    </div>
  );
};

export default MapaPueblosMenu;
