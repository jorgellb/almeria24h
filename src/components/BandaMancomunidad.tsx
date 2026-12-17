import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Landmark, MapPin } from 'lucide-react';
import { fechaCorta, type BloqueDestacado, type PiezaDestacada } from '../lib/destacados';
import { sinFirmaEscrita } from '../lib/firma';
import { PUEBLO_POR_SLUG } from '../lib/pueblosLevante';
import { rondaDesde } from '../lib/rondaLevante';
import { RIOS_SILUETA, TERMINOS, VISTA_SILUETA, type TerminoSilueta } from '../data/levanteSilueta';
import '../styles/mancomunidad.css';
import { propsDeFoto } from '../lib/fotos';

/**
 * La banda de la Mancomunidad en portada.
 *
 * Es la sección que más pesa para la empresa (16-dic), así que no repite la
 * maqueta de las demás: lleva el mapa del Levante almeriense a toda la altura.
 * Al entrar en pantalla las lindes se dibujan de norte a sur y después el mapa
 * va encendiendo los catorce por turnos; al pasar por una noticia se enciende
 * su pueblo, al pasar por un pueblo se marcan sus noticias de la banda, y
 * pulsándolo se va a su sección.
 *
 * Sin puntos en los pueblos de las noticias (Jorge, 16-dic): la banda enseña
 * cinco y la sección tiene muchas más, y marcar unos pocos daba a entender que
 * los demás no tenían. Tampoco dice qué municipios son socios de la
 * Mancomunidad: enseña el territorio (ver lib/pueblosLevante.ts).
 */

interface Props {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

/** El lead y cuatro más: lo que cabe junto al mapa sin que la banda crezca. */
const EN_LISTA = 4;
/** Cada cuánto pasa la ronda al siguiente pueblo. */
const MS_POR_PUEBLO = 3000;

/* De norte a sur: el orden en que se dibujan las lindes al entrar. */
const DE_NORTE_A_SUR = [...TERMINOS].sort((a, b) => a.y - b.y);
const TERMINO_POR_SLUG = new Map(TERMINOS.map((t) => [t.slug, t]));

const nombreDe = (slug?: string | null) => (slug ? PUEBLO_POR_SLUG.get(slug)?.nombre ?? null : null);

export const BandaMancomunidad: React.FC<Props> = ({ bloque, piezas }) => {
  const [principal, ...resto] = piezas;
  const lista = resto.slice(0, EN_LISTA);

  /*
    Lo que señala el lector, venga de una noticia o de un pueblo del mapa.
    `null` es «nada»; la cadena vacía, «una noticia sin pueblo», que apaga el
    mapa en vez de volver al pueblo de la apertura.
  */
  const [senalado, setSenalado] = useState<string | null>(null);

  /*
    La ronda: sin nadie señalando, el mapa va encendiendo los catorce por
    turnos y dice su nombre, empezando por el de la apertura. Se para mientras
    el lector señala algo, fuera de pantalla y con «reducir movimiento».
  */
  const enRonda = useMemo(() => rondaDesde(principal.pueblo), [principal.pueblo]);
  const [turno, setTurno] = useState(0);
  const [enVista, setEnVista] = useState(false);
  /*
    En qué punto va la entrada del mapa (null: no hay entrada y el mapa sale
    dibujado). El nombre grande va fuera del SVG y sale cuando se enciende el
    primer pueblo:
    se pinta en ese momento para que su animación empiece entonces y no al
    cargar la página.
  */
  const [fase, setFase] = useState<FaseEntrada | null>(null);
  const nombreFuera = fase === 'listo' || fase === 'visto';
  const parada = senalado !== null || !enVista;

  useEffect(() => {
    if (parada || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const reloj = window.setInterval(() => setTurno((t) => t + 1), MS_POR_PUEBLO);
    return () => window.clearInterval(reloj);
  }, [parada]);

  const activo = senalado === null ? enRonda[turno % enRonda.length] : senalado || null;
  const nombreActivo = nombreDe(activo);

  /** Lo que hace falta en cada pieza para que encienda su pueblo. */
  const alSenalar = (pieza: PiezaDestacada) => ({
    onMouseEnter: () => setSenalado(pieza.pueblo ?? ''),
    onMouseLeave: () => setSenalado(null),
    onFocus: () => setSenalado(pieza.pueblo ?? ''),
    onBlur: () => setSenalado(null),
    // Solo mientras se señala un pueblo: la apertura no va marcada de fábrica.
    'data-encendida': senalado && pieza.pueblo === senalado ? '1' : undefined,
  });

  const enlace = bloque.enlace ?? `/seccion/${bloque.slug}`;
  const entradilla = principal.entradilla ? sinFirmaEscrita(principal.entradilla) : null;
  const puebloLead = nombreDe(principal.pueblo);

  return (
    <section className="banda-manco @container -mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden text-white">
      <div className="px-4 sm:px-7 lg:px-9 py-7 sm:py-9 lg:py-10 grid grid-cols-1 lg:grid-cols-[7fr_5fr] gap-x-9 gap-y-7">
        <header className="lg:col-start-1">
          <p className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.32em] text-[#e8a33d]">
            <Landmark className="w-4 h-4" aria-hidden="true" />
            {bloque.antetitulo ?? 'Levante Almeriense'}
          </p>
          {/*
            El nombre partido en dos tiempos: «Mancomunidad» en negra y «de
            Municipios» en cursiva clara. El espacio entre los dos va escrito
            para que el título se lea entero fuera de la pantalla.
          */}
          <h2 className="mt-2.5 font-serif-title text-[2.15rem] sm:text-[2.7rem] lg:text-[3.1rem] leading-[0.98] tracking-[-0.01em]">
            <span className="block font-black">Mancomunidad</span>{' '}
            <span className="block italic font-normal text-sky-200">de Municipios</span>
          </h2>
          <div className="mt-5 flex items-center gap-4">
            <span className="h-px flex-1 bg-linear-to-r from-[#e8a33d]/70 via-white/20 to-transparent" />
            <a
              href={enlace}
              className="shrink-0 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-sky-200 transition-colors hover:text-[#e8a33d]"
            >
              Ver todo <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </header>

        {/* La apertura, con su pueblo en una placa ocre. */}
        <a
          href={principal.href}
          {...alSenalar(principal)}
          className="lg:col-start-1 group relative block overflow-hidden rounded-xl aspect-16/10 bg-white/10 transition-shadow"
        >
          {principal.imagen && (
            <img
              src={principal.imagen} {...propsDeFoto(principal.imagen, '(min-width: 1024px) 672px, (min-width: 640px) 89vw, 92vw')}
              alt=""
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
          )}
          <span className="absolute inset-0 bg-linear-to-t from-[#001b3d] via-[#001b3d]/70 to-transparent" />
          {puebloLead && <PlacaPueblo nombre={puebloLead} className="absolute left-4 top-4 sm:left-5 sm:top-5" />}
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
            <h3 className="font-serif-title text-xl sm:text-[1.9rem] font-bold leading-[1.15] drop-shadow-sm transition-colors group-hover:text-[#f3c77a]">
              {principal.titulo}
            </h3>
            {entradilla && (
              <p className="hidden sm:line-clamp-2 mt-2.5 font-news-body text-[15px] text-sky-50/80 leading-relaxed">
                {entradilla}
              </p>
            )}
            <p className="mt-2.5 text-[11px] font-mono uppercase tracking-wide text-sky-200/80">
              {fechaCorta(principal.fecha)}
            </p>
          </div>
        </a>

        {/*
          El mapa. En el ordenador ocupa la columna derecha a toda la altura de
          la banda; en el móvil va entre la apertura y la lista, a 340 píxeles
          de alto. Es un solo elemento que la rejilla coloca en un sitio u otro:
          pintarlo dos veces duplicaría los identificadores del recorte.
        */}
        <div className="panel-manco lg:col-start-2 lg:row-start-1 lg:row-span-3 flex flex-col rounded-2xl ring-1 ring-white/10 overflow-hidden">
          <div className="relative h-[340px] sm:h-[420px] lg:h-auto lg:flex-1 lg:min-h-0">
            <MapaManco
              activo={activo}
              onSenalar={setSenalado}
              onVista={setEnVista}
              onFase={setFase}
              className="absolute inset-0 h-full w-full p-4 lg:p-6"
            />
            {/*
              El pueblo encendido, en grande, en la esquina que el mapa deja
              libre (al norte de Pulpí ya es Murcia). Cambia con la ronda; la
              misma información está en las piezas, así que es decorativo para
              el lector de pantalla y no se anuncia cada tres segundos.
            */}
            {nombreActivo && !nombreFuera && (
              <div key={activo} className="nombre-manco pointer-events-none absolute right-5 top-4 lg:right-6 lg:top-6 text-right" aria-hidden="true">
                <p className="font-serif-title italic text-[1.75rem] lg:text-[2.5rem] leading-none text-[#f3c77a]">{nombreActivo}</p>
              </div>
            )}
          </div>
          <p className="border-t border-white/10 px-5 py-3 text-[11px] text-sky-100/75">
            Pulsa un pueblo para ver sus noticias
          </p>
        </div>

        {/*
          Junto al mapa, la lista va a dos columnas solo si la banda es ancha:
          entre 1400 y 1800 píxeles de pantalla la portada lleva a la derecha
          la columna de publicidad, la banda se queda en unos 1000 y a dos
          columnas cada titular cabía en dos palabras por línea.
        */}
        {lista.length > 0 && (
          <ul className="lg:col-start-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 lg:@min-[70rem]:grid-cols-2 gap-x-7 gap-y-5">
            {lista.map((pieza) => {
              const pueblo = nombreDe(pieza.pueblo);
              return (
                <li key={pieza.id}>
                  <a
                    href={pieza.href}
                    {...alSenalar(pieza)}
                    className="group flex gap-4 rounded-lg p-1.5 -m-1.5 transition-shadow"
                  >
                    <span className="shrink-0 block w-28 aspect-4/3 overflow-hidden rounded-lg bg-white/10">
                      {pieza.imagen && (
                        <img
                          src={pieza.imagen} {...propsDeFoto(pieza.imagen, '160px')}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex flex-col">
                      {pueblo && (
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#e8a33d]">{pueblo}</span>
                      )}
                      <span className="mt-0.5 font-serif-title text-[15px] font-bold leading-snug line-clamp-3 transition-colors group-hover:text-[#f3c77a]">
                        {pieza.titulo}
                      </span>
                      <span className="mt-auto pt-1.5 text-[10px] font-mono uppercase text-sky-200/60">
                        {fechaCorta(pieza.fecha)}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

const PlacaPueblo: React.FC<{ nombre: string; className?: string }> = ({ nombre, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full bg-[#e8a33d] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#241400] shadow-lg ${className}`}
  >
    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
    {nombre}
  </span>
);

/**
 * La entrada del mapa: escondido («listo»), dibujándose («visto»), con los
 * primer pueblo ya encendido («encendido») y acabada («hecho»).
 */
type FaseEntrada = 'listo' | 'visto' | 'encendido' | 'hecho';

interface MapaProps {
  activo: string | null;
  onSenalar: (slug: string | null) => void;
  /** Avisa de si el mapa está en pantalla: la ronda solo corre mientras se ve. */
  onVista: (enVista: boolean) => void;
  /** Avisa de cada paso de la entrada. */
  onFase: (fase: FaseEntrada) => void;
  className?: string;
}

/**
 * Lo que dura la entrada entera (los ríos acaban a los 2,9 s; ver
 * mancomunidad.css): después, los cambios de pueblo no esperan.
 */
const MS_ENTRADA = 3000;
/** Cuando se enciende el primer pueblo (el realce, ver mancomunidad.css). */
const MS_ENCENDIDO = 2000;

const MapaManco: React.FC<MapaProps> = ({ activo, onSenalar, onVista, onFase, className = '' }) => {
  const ref = useRef<SVGSVGElement>(null);
  const recorte = `recorte-manco-${useId().replace(/[^\w-]/g, '')}`;

  /*
    La entrada se prepara después de hidratar, tocando el atributo a mano y no
    con estado de React: sin JavaScript, o con «reducir movimiento», el mapa
    sale ya dibujado. Con él, se esconde («listo») y se dibuja al entrar en
    pantalla («visto»); acabada la entrada pasa a «hecho», para que el realce
    de cada pueblo de la ronda salga en el acto y no con el retraso de la
    entrada. Fuera de pantalla las animaciones se paran («quieto»).
  */
  useEffect(() => {
    const svg = ref.current;
    if (!svg || !('IntersectionObserver' in window)) return;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paso = (fase: FaseEntrada) => {
      if (fase !== 'encendido') svg.dataset.anima = fase;
      onFase(fase);
    };
    if (!quieto) paso('listo');
    const relojes: number[] = [];
    const observador = new IntersectionObserver(
      ([entrada]) => {
        onVista(entrada.isIntersecting);
        svg.dataset.quieto = entrada.isIntersecting ? '0' : '1';
        if (entrada.isIntersecting && svg.dataset.anima === 'listo') {
          paso('visto');
          relojes.push(
            window.setTimeout(() => paso('encendido'), MS_ENCENDIDO),
            window.setTimeout(() => paso('hecho'), MS_ENTRADA)
          );
        }
      },
      { threshold: 0.25 }
    );
    observador.observe(svg);
    return () => {
      observador.disconnect();
      relojes.forEach((reloj) => window.clearTimeout(reloj));
    };
  }, [onVista, onFase]);

  const encendido = activo ? TERMINO_POR_SLUG.get(activo) : undefined;

  return (
    <svg
      ref={ref}
      className={`mapa-manco ${className}`}
      viewBox={`0 0 ${VISTA_SILUETA.ancho} ${VISTA_SILUETA.alto}`}
      role="group"
      aria-label="Mapa del Levante almeriense: pulsa un pueblo para ver sus noticias"
    >
      <defs>
        <clipPath id={recorte}>
          {TERMINOS.map((t) => (
            <path key={t.slug} d={t.d} />
          ))}
        </clipPath>
      </defs>

      <g className="contorno" aria-hidden="true">
        {TERMINOS.map((t) => (
          <path key={t.slug} d={t.d} />
        ))}
      </g>

      <g className="terminos">
        {DE_NORTE_A_SUR.map((t, indice) => (
          <Termino
            key={t.slug}
            termino={t}
            retraso={indice * 70}
            activo={activo === t.slug}
            onSenalar={onSenalar}
          />
        ))}
      </g>

      {/* El mar, en la esquina de abajo a la derecha: la costa va de Pulpí a Carboneras. */}
      <text className="mar-manco" x={VISTA_SILUETA.ancho * 0.86} y={VISTA_SILUETA.alto * 0.77} textAnchor="middle" aria-hidden="true">
        <tspan x={VISTA_SILUETA.ancho * 0.86}>Mar</tspan>
        <tspan x={VISTA_SILUETA.ancho * 0.86} dy="1.15em">Mediterráneo</tspan>
      </text>

      <g className="rios" clipPath={`url(#${recorte})`} aria-hidden="true">
        {RIOS_SILUETA.map((r) => (
          <path key={r.nombre} d={r.d} pathLength={1} />
        ))}
      </g>

      {/* `key` con el pueblo: al cambiar, el realce vuelve a aparecer en vez de saltar. */}
      {encendido && <path key={encendido.slug} className="realce" d={encendido.d} aria-hidden="true" />}

    </svg>
  );
};

interface TerminoProps {
  termino: TerminoSilueta;
  retraso: number;
  activo: boolean;
  onSenalar: (slug: string | null) => void;
}

/** Un término: enlace a su sección si la tiene; si no, solo forma. */
const Termino: React.FC<TerminoProps> = ({ termino, retraso, activo, onSenalar }) => {
  const clases = ['termino', activo && 'activo'].filter(Boolean).join(' ');
  const comun = {
    className: clases,
    style: { ['--d' as string]: `${retraso}ms` },
    onMouseEnter: () => onSenalar(termino.slug),
    onMouseLeave: () => onSenalar(null),
  };
  const forma = <path d={termino.d} pathLength={1} />;

  if (PUEBLO_POR_SLUG.get(termino.slug)?.conSeccion) {
    return (
      <a
        href={`/seccion/${termino.slug}`}
        aria-label={`Noticias de ${termino.nombre}`}
        onFocus={() => onSenalar(termino.slug)}
        onBlur={() => onSenalar(null)}
        {...comun}
      >
        <title>{termino.nombre}</title>
        {forma}
      </a>
    );
  }
  return (
    <g {...comun}>
      <title>{termino.nombre}</title>
      {forma}
    </g>
  );
};
