import React, { useCallback, useId, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { AdInline } from './AdRail';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import { MostrarMas, useReveladas, POR_TANDA } from './MostrarMas';
import { agruparPorPeriodo, porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';
import { planDeAnunciosEntreBloques } from '../lib/anunciosEntreBloques';
import { dondeDe } from '../lib/lugarDeLaPieza';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { MUNICIPIOS_LEVANTE, RELIEVE, RIOS, VECINOS, VISTA } from '../data/levante';
import {
  ENCUADRE,
  destinosDe,
  piezasDelDestino,
  pinesDelMapa,
  repartoDeTurismo,
  slugDelMunicipio,
  temporadaDe,
  type Destino,
  type NombreDeTemporada,
} from '../lib/guiaDelLevante';
import '../styles/turismo.css';

/**
 * Turismo (22-dic): la guía del Levante.
 *
 * Jorge: «algo también muy chulo en /seccion/turismo». Leída entera, la
 * sección va de DÓNDE —sesenta y siete de sus sesenta y nueve piezas llevan
 * pueblo, y todas traen foto— y de EN QUÉ ÉPOCA: la primavera de la Semana
 * Santa y las banderas azules, el verano de la ocupación hotelera.
 *
 * Así que la página es una guía:
 *
 *   1. La cabecera.
 *   2. La postal: la última pieza con su foto grande y, encima, el pueblo.
 *   3. Lo más reciente: cuatro, con foto.
 *   4. El Levante, pueblo a pueblo: el mapa real de la comarca —el de la
 *      página del tiempo, con su mar y su relieve— con un círculo por pueblo
 *      del tamaño de sus piezas. Al elegir uno, en el mapa o en la lista de
 *      al lado, el archivo enseña solo las suyas.
 *   5. El archivo por temporadas.
 *
 * Cada pieza dice dónde (de las categorías de pueblo del gestor) y cuándo,
 * solo la fecha: sin hora, como en Sucesos, Cultura y Agricultura.
 *
 * La publicidad, como allí (lib/anunciosEntreBloques.ts): las ocho centrales
 * en orden entre los bloques y las filas, y bajo 1.280 px las de las bandas
 * intercaladas entre las filas en vez de las once seguidas al final.
 */

export interface DestinoDeEntrada {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Municipios de cada pieza, por slug. Los calcula la página de sección. */
  municipios: Record<string, DestinoDeEntrada[]>;
  nombreSeccion: string;
  descripcion?: string | null;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const ZONA = 'Europe/Madrid';

/* El turquesa de la sección; el ocre del Indalo, solo para lo que se elige. */
const TURQUESA = 'text-[#0f5a54] dark:text-teal-300';
const FILETE = 'border-[#0f5a54]/15 dark:border-teal-200/10';
const TITULAR = 'font-serif-title font-bold transition-colors group-hover:text-[#0f5a54] dark:group-hover:text-teal-300';
const ENTRADILLA = 'font-news-body leading-relaxed text-zinc-700 dark:text-zinc-400';

/** «13 dic 2026». */
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }).replace('.', '');
const piezas_ = (n: number) => (n === 1 ? 'pieza' : 'piezas');

const entradillaDe = (p: ArticuloEnPortada) => sinFirmaDuplicada(p.subtitle, p.author);

type DondeDe = (p: ArticuloEnPortada) => string | undefined;

/** La data: «VERA  13 dic 2026». Sin pueblo conocido, solo la fecha: nada se inventa. */
const Data: React.FC<{ donde?: string; iso: string; className?: string }> = ({ donde, iso, className = '' }) => (
  <span className={`flex flex-wrap items-baseline gap-x-2.5 font-mono uppercase tracking-[0.14em] ${className}`}>
    {donde && <span className={`font-bold ${TURQUESA}`}>{donde}</span>}
    <time dateTime={iso} className="whitespace-nowrap text-zinc-500 dark:text-zinc-400">
      {fecha(iso)}
    </time>
  </span>
);

const Foto: React.FC<{ p: ArticuloEnPortada; sizes: string; className: string }> = ({ p, sizes, className }) => (
  <span className={`block overflow-hidden rounded-sm bg-[#0f5a54]/10 ring-1 ring-[#0f5a54]/10 dark:ring-teal-200/10 ${className}`}>
    <img
      src={p.imageUrl}
      {...propsDeFoto(p.imageUrl, sizes)}
      alt=""
      loading="lazy"
      className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.04]"
    />
  </span>
);

/* ── 1 y 2. La cabecera y la postal ───────────────────────────────────── */

const Cabecera: React.FC<{ nombreSeccion: string; descripcion?: string | null }> = ({ nombreSeccion, descripcion }) => (
  <header>
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-4">
      <div>
        <p className={`flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] ${TURQUESA}`}>
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Guía del Levante
        </p>
        <h1 className="mt-1.5 font-serif-title text-[3.1rem] font-black leading-[0.9] tracking-[-0.01em] sm:text-[4.2rem] lg:text-[4.8rem]">
          {nombreSeccion}
        </h1>
      </div>
      {descripcion && <p className={`max-w-md text-sm ${ENTRADILLA}`}>{descripcion}</p>}
    </div>
    <span aria-hidden="true" className="block h-[3px] bg-[#0f5a54] dark:bg-teal-300" />
  </header>
);

/**
 * La postal: la foto a lo ancho y, encima, el pueblo en grande, que en una
 * guía es lo primero que se lee. El titular entero va debajo, sobre blanco.
 */
const Postal: React.FC<{ p: ArticuloEnPortada; donde?: string }> = ({ p, donde }) => {
  const conFoto = hayFoto(p.imageUrl);
  const entradilla = entradillaDe(p);
  const lugar = donde && (
    <p
      className={
        conFoto
          ? 'absolute inset-x-0 bottom-0 p-4 font-serif-title text-[2.3rem] font-black leading-[0.95] text-balance text-white [text-shadow:0_2px_18px_rgb(0_0_0/0.45)] sm:p-6 sm:text-[3.4rem] lg:p-8 lg:text-[4.4rem]'
          : `font-serif-title text-[2.3rem] font-black leading-[0.95] text-balance sm:text-[3.4rem] ${TURQUESA}`
      }
    >
      {donde}
    </p>
  );
  return (
    <section data-bloque="portada" aria-labelledby="turismo-portada" className="group relative mt-6">
      {conFoto ? (
        <div className="relative -mx-4 overflow-hidden bg-[#0f5a54]/10 sm:mx-0 sm:rounded-sm">
          <img
            src={p.imageUrl}
            {...propsDeFoto(p.imageUrl, '(min-width: 1280px) 1000px, (min-width: 640px) 94vw, 100vw')}
            alt=""
            fetchPriority="high"
            className="aspect-[4/3] w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.02] sm:aspect-[16/9] lg:aspect-[2.3/1]"
          />
          {donde && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-black/75 via-black/25 to-transparent"
            />
          )}
          {lugar}
        </div>
      ) : (
        lugar
      )}
      <div className="mt-4 max-w-4xl">
        <time dateTime={p.publishedAt} className="font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          {fecha(p.publishedAt)}
        </time>
        <h2
          id="turismo-portada"
          className="mt-1.5 font-serif-title text-[1.75rem] font-bold leading-[1.12] transition-colors group-hover:text-[#0f5a54] dark:group-hover:text-teal-300 sm:text-[2.2rem] lg:text-[2.5rem]"
        >
          {/* Toda la postal lleva a la pieza: el enlace se estira por encima con su ::after. */}
          <a
            href={enlace(p)}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-[#0f5a54]"
          >
            {sinPrefijoMancomunidad(p.title)}
          </a>
        </h2>
        {entradilla && <p className={`mt-3 text-base line-clamp-3 ${ENTRADILLA}`}>{entradilla}</p>}
      </div>
    </section>
  );
};

/* ── 3. Lo más reciente ───────────────────────────────────────────────── */

const Recientes: React.FC<{ piezas: ArticuloEnPortada[]; donde: DondeDe }> = ({ piezas, donde }) => (
  <section data-bloque="recientes" aria-labelledby="turismo-recientes" className="@container pt-10">
    <h2
      id="turismo-recientes"
      className={`flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-[0.22em] after:h-px after:flex-1 after:bg-[#0f5a54]/30 dark:after:bg-teal-200/20 ${TURQUESA}`}
    >
      Lo más reciente
    </h2>
    <ul className="mt-5 grid grid-cols-1 gap-y-5 @xl:grid-cols-2 @xl:gap-x-7 @xl:gap-y-9 @4xl:grid-cols-4">
      {piezas.map((p) => (
        <li key={p.id} className={`border-b pb-5 last:border-b-0 @xl:border-b-0 @xl:pb-0 ${FILETE}`}>
          <a href={enlace(p)} className="group flex items-start gap-4 @xl:flex-col @xl:items-stretch @xl:gap-3">
            {hayFoto(p.imageUrl) && (
              <Foto p={p} sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 112px" className="aspect-[4/3] w-28 shrink-0 @xl:aspect-[3/2] @xl:w-full" />
            )}
            <span className="min-w-0 flex-1">
              <Data donde={donde(p)} iso={p.publishedAt} className="text-[10px]" />
              <h3 className={`mt-1.5 text-[1.06rem] leading-snug @xl:text-[1.15rem] ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
              {entradillaDe(p) && <p className={`mt-2 hidden text-[15px] @xl:line-clamp-3 ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

/* ── 4. El Levante, pueblo a pueblo ───────────────────────────────────── */

/** Las ondas del mar a lo largo de la costa, de la más lejana a la orilla (en unidades del lienzo). */
const ONDAS = [60, 36, 16];

const porciento = (n: number) => `${(n * 100).toFixed(3)}%`;

/** El relieve cubre el lienzo entero; se coloca para que coincida con el recorte. */
const POSICION_RELIEVE: React.CSSProperties = {
  left: porciento(-ENCUADRE.x / ENCUADRE.ancho),
  top: porciento(-ENCUADRE.y / ENCUADRE.alto),
  width: porciento(VISTA.ancho / ENCUADRE.ancho),
  height: porciento(VISTA.alto / ENCUADRE.alto),
};

const CAJA = `${ENCUADRE.x} ${ENCUADRE.y} ${ENCUADRE.ancho} ${ENCUADRE.alto}`;

const SLUG_DE = new Map(MUNICIPIOS_LEVANTE.map((m) => [m.codigo, slugDelMunicipio(m.nombre)]));

/**
 * El mapa, para el dedo y el ratón. Para el lector de pantalla y el teclado
 * está oculto: la lista de destinos de al lado hace lo mismo con botones, y
 * dos veces los mismos once botones solo estorbarían.
 *
 * Cada trazado va una sola vez en el HTML (en <defs>) y el resto son <use>:
 * las ondas, las lindes y el contorno del elegido lo reutilizan.
 */
const Mapa: React.FC<{ destinos: Destino[]; elegido: string | null; elegir: (slug: string | null) => void }> = ({
  destinos,
  elegido,
  elegir,
}) => {
  const id = useId().replace(/[^\w-]/g, '');
  const pines = useMemo(() => pinesDelMapa(destinos), [destinos]);
  const conPiezas = useMemo(() => new Set(pines.map((p) => p.slug)), [pines]);
  const elegidoM = MUNICIPIOS_LEVANTE.find((m) => SLUG_DE.get(m.codigo) === elegido);

  const alPulsar = (e: React.MouseEvent) => {
    const slug = (e.target as Element).closest('[data-destino]')?.getAttribute('data-destino');
    if (slug) elegir(slug === elegido ? null : slug);
  };

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- el mapa está oculto al lector y al teclado; la lista de destinos de al lado hace lo mismo con botones
    <div aria-hidden="true" onClick={alPulsar} className="mapa-turismo -mx-4 sm:mx-0">
      <svg viewBox={CAJA} className="capa-tierra" focusable="false">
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
        </defs>
        <rect className="mar" x={ENCUADRE.x} y={ENCUADRE.y} width={ENCUADRE.ancho} height={ENCUADRE.alto} />
        {ONDAS.map((r, i) => (
          <g key={r}>
            <use href={`#${id}-tierra`} className="onda" strokeWidth={r * 2} strokeOpacity={0.35 + i * 0.15} />
            <use href={`#${id}-tierra`} className={i === ONDAS.length - 1 ? 'orilla' : 'entre-ondas'} strokeWidth={r * 2 - 3} />
          </g>
        ))}
        <use href={`#${id}-vecinos`} className="vecinos" />
        {MUNICIPIOS_LEVANTE.map((m) => {
          const slug = SLUG_DE.get(m.codigo) ?? '';
          const con = conPiezas.has(slug);
          return (
            <use
              key={m.codigo}
              href={`#${id}-${m.codigo}`}
              className={`termino${con ? ' con-piezas' : ''}${elegido === slug ? ' elegido' : ''}`}
              data-destino={con ? slug : undefined}
            />
          );
        })}
      </svg>

      <img src={RELIEVE} alt="" loading="lazy" decoding="async" width={VISTA.ancho} height={VISTA.alto} className="relieve" style={POSICION_RELIEVE} />

      <svg viewBox={CAJA} className="capa-trazos" focusable="false">
        <g className="rios">
          {RIOS.map((r) => (
            <path key={r.nombre} d={r.d} />
          ))}
        </g>
        <use href={`#${id}-comarca`} className="lindes" />
        {elegidoM && <use href={`#${id}-${elegidoM.codigo}`} className="elegido-filo" />}
        <text className="lugar-mar" x={708} y={1004} textAnchor="middle">
          Mar Mediterráneo
        </text>
        <text className="lugar-sierra" x={287} y={939} textAnchor="middle">
          Sierra Cabrera
        </text>
        {MUNICIPIOS_LEVANTE.filter((m) => !conPiezas.has(SLUG_DE.get(m.codigo) ?? '')).map((m) => {
          /* Sorbas asoma por el borde izquierdo: su nombre empieza dentro del mapa en vez de centrarse y cortarse. */
          const alBorde = m.cx - ENCUADRE.x < 70;
          return (
            <text
              key={m.codigo}
              className="sin-piezas"
              x={alBorde ? ENCUADRE.x + 8 : m.cx}
              y={m.cy}
              textAnchor={alBorde ? 'start' : 'middle'}
            >
              {m.nombre}
            </text>
          );
        })}
      </svg>

      {pines.map((p) => (
        <span
          key={p.slug}
          data-pin={p.slug}
          data-destino={p.slug}
          data-rotulo={p.rotulo}
          className={`pin${elegido === p.slug ? ' elegido' : ''}`}
          style={{ left: `${p.x.toFixed(3)}%`, top: `${p.y.toFixed(3)}%`, '--d': `${p.diametro}px` } as React.CSSProperties}
        >
          <span className="burbuja">{p.cuenta}</span>
          <span className="nombre">{p.nombre}</span>
        </span>
      ))}
    </div>
  );
};

const PuebloAPueblo: React.FC<{ destinos: Destino[]; elegido: string | null; elegir: (slug: string | null) => void }> = ({
  destinos,
  elegido,
  elegir,
}) => {
  const mayor = destinos[0]?.cuenta ?? 1;
  return (
    <section
      data-bloque="mapa"
      aria-labelledby="turismo-mapa"
      className="@container mt-12 border-t-[3px] border-[#0f5a54] pt-5 dark:border-teal-300"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="turismo-mapa" className="font-serif-title text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]">
          El Levante, pueblo a pueblo
        </h2>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">Elige un pueblo para ver sus piezas</p>
      </div>

      <div className="mt-5 grid gap-x-10 gap-y-6 @3xl:grid-cols-12">
        <div className="@3xl:col-span-7">
          <Mapa destinos={destinos} elegido={elegido} elegir={elegir} />
        </div>

        <div className="@3xl:col-span-5">
          <p className={`font-mono text-[10px] font-bold uppercase tracking-[0.22em] ${TURQUESA}`}>Destinos</p>
          <ul className="mt-1 grid grid-cols-2 gap-x-6 @3xl:grid-cols-1">
            {destinos.map((d) => {
              const activo = elegido === d.slug;
              return (
                <li key={d.slug} className={`border-b ${FILETE}`}>
                  <button
                    type="button"
                    aria-pressed={activo}
                    aria-controls="turismo-archivo"
                    onClick={() => elegir(activo ? null : d.slug)}
                    className="group flex w-full flex-col gap-1.5 py-2.5 text-left"
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span
                        className={`font-serif-title text-[15px] font-bold leading-tight transition-colors ${
                          activo ? 'text-[#b35e12] dark:text-orange-300' : 'group-hover:text-[#0f5a54] dark:group-hover:text-teal-300'
                        }`}
                      >
                        {d.nombre}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {d.cuenta}
                        <span className="sr-only"> {piezas_(d.cuenta)}</span>
                      </span>
                    </span>
                    {/* La barra: cuántas tiene, al lado de la que más. */}
                    <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-[#0f5a54]/10 dark:bg-teal-200/10">
                      <span
                        className={`block h-full rounded-full ${activo ? 'bg-[#b35e12] dark:bg-orange-300' : 'bg-[#0f5a54] dark:bg-teal-300'}`}
                        style={{ width: `${((d.cuenta / mayor) * 100).toFixed(1)}%` }}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
};

/* ── 5. El archivo, por temporadas ────────────────────────────────────── */

/* El color de cada temporada, en una raya corta junto a su nombre: el verde de la primavera, el sol del verano… */
const COLOR_TEMPORADA: Record<NombreDeTemporada, string> = {
  Primavera: 'bg-[#6a8f3c] dark:bg-lime-400',
  Verano: 'bg-[#e0a10b] dark:bg-amber-300',
  Otoño: 'bg-[#a8642c] dark:bg-orange-400',
  Invierno: 'bg-[#3f86ba] dark:bg-sky-400',
};

const Ficha: React.FC<{ p: ArticuloEnPortada; donde?: string }> = ({ p, donde }) => (
  <a href={enlace(p)} className="group flex items-start gap-4 py-4 sm:gap-6">
    {hayFoto(p.imageUrl) && <Foto p={p} sizes="(min-width: 640px) 176px, 112px" className="aspect-[4/3] w-28 shrink-0 sm:w-44" />}
    <span className="min-w-0 flex-1">
      <Data donde={donde} iso={p.publishedAt} className="text-[10px]" />
      <h3 className={`mt-1.5 text-[1.04rem] leading-snug sm:text-[1.2rem] ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
      {entradillaDe(p) && <p className={`mt-1.5 hidden text-[15px] md:line-clamp-2 ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
    </span>
  </a>
);

export const SeccionTurismo: React.FC<Props> = ({ piezas, municipios, nombreSeccion, descripcion }) => {
  const [elegido, setElegido] = useState<string | null>(null);

  /* La página manda el archivo entero: los recuentos del mapa son los de la sección. */
  const todas = useMemo(() => [...piezas].sort(porOrdenEditorial), [piezas]);
  const { portada, recientes, archivo } = useMemo(() => repartoDeTurismo(todas), [todas]);

  const pueblosDe = useCallback((p: ArticuloEnPortada) => municipios[p.slug] ?? [], [municipios]);
  const slugsDe = useCallback((p: ArticuloEnPortada) => pueblosDe(p).map((m) => m.slug), [pueblosDe]);
  /* Las de la Mancomunidad dicen «Mancomunidad», nunca un pueblo (Jorge, 17-dic). */
  const donde = useCallback<DondeDe>(
    (p) => dondeDe(p) ?? (slugsDe(p).includes(SLUG_MANCOMUNIDAD) ? 'Mancomunidad' : undefined),
    [slugsDe]
  );
  const destinos = useMemo(() => destinosDe(todas, pueblosDe), [todas, pueblosDe]);

  /*
    El archivo: sin destino, lo que sigue a lo más reciente; con destino,
    TODAS sus piezas —también la postal y las recientes—, para que el número
    del mapa y el del archivo sean el mismo. El botón solo destapa: la lista
    ya está entera en el navegador.
  */
  const lista = useMemo(() => (elegido ? piezasDelDestino(todas, elegido, slugsDe) : archivo), [elegido, todas, archivo, slugsDe]);
  const { visibles: aLaVista, restantes, mas, reiniciar } = useReveladas(lista, POR_TANDA);
  React.useEffect(reiniciar, [elegido, reiniciar]);

  /* Cuántas tiene cada temporada en la lista entera, aunque «Mostrar más» aún no las enseñe todas. */
  const porTemporada = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of lista) {
      const clave = temporadaDe(p.publishedAt).clave;
      cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1);
    }
    return cuenta;
  }, [lista]);

  /* Las temporadas, de la más reciente a la más antigua; cada fila con su número de corrido, que dice tras cuál va cada anuncio. */
  const temporadas = useMemo(() => {
    let antes = 0;
    return agruparPorPeriodo(aLaVista, (p) => temporadaDe(p.publishedAt).clave).map(({ clave, piezas: suyas }) => {
      const desde = antes;
      antes += suyas.length;
      return { ...temporadaDe(suyas[0].publishedAt), clave, filas: suyas.map((p, i) => ({ p, numero: desde + i + 1 })) };
    });
  }, [aLaVista]);

  /*
    La publicidad, sobre las filas de la primera tanda: las que trae «mostrar
    más» se añaden debajo sin mover ningún anuncio. Con un destino de pocas
    piezas el reparto se rehace sobre ellas, y lo que no cabe va al final:
    ninguno se queda sin salir.
  */
  const { slots } = useAdSlots();
  const deLasBandas = useMemo(() => mobileOrder(slots), [slots]);
  const centrales = useUnidadesCentrales().length;
  const filasDelPlan = Math.min(aLaVista.length, POR_TANDA);
  const plan = useMemo(
    () => planDeAnunciosEntreBloques({ destacadas: recientes.length, filas: filasDelPlan, laterales: deLasBandas.length, centrales }),
    [recientes.length, filasDelPlan, deLasBandas.length, centrales]
  );
  const central = (sitio: string) => {
    const n = plan.centro.get(sitio);
    return n === undefined ? null : <AdCentralUnidad indice={n} />;
  };

  /* Al elegir, el archivo cambia debajo del mapa: si queda fuera de la vista, se baja hasta él. */
  const elegir = useCallback((slug: string | null) => {
    setElegido(slug);
    if (!slug || typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      const archivoEl = document.getElementById('turismo-archivo');
      if (!archivoEl || archivoEl.getBoundingClientRect().top < window.innerHeight * 0.7) return;
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      archivoEl.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    });
  }, []);

  if (!portada) {
    return <p className="py-16 text-center font-serif-title text-2xl">Todavía no hay piezas en esta sección.</p>;
  }

  const nombreDelElegido = elegido ? destinos.find((d) => d.slug === elegido)?.nombre : undefined;

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        <Cabecera nombreSeccion={nombreSeccion} descripcion={descripcion} />
        <Postal p={portada} donde={donde(portada)} />
        {central('apertura')}

        {recientes.length > 0 && <Recientes piezas={recientes} donde={donde} />}
        {central('destacadas')}

        {destinos.length > 1 && <PuebloAPueblo destinos={destinos} elegido={elegido} elegir={elegir} />}

        {lista.length > 0 && (
          <div id="turismo-archivo" data-bloque="archivo" className="mt-12 scroll-mt-24">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-[#0f5a54]/70 pb-2 dark:border-teal-300/50">
              <h2 className="font-serif-title text-[1.6rem] font-bold leading-tight" aria-live="polite">
                {nombreDelElegido ?? 'Todas las piezas'}
              </h2>
              {elegido && (
                <>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {lista.length} {piezas_(lista.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() => elegir(null)}
                    className={`ml-auto font-mono text-[10px] uppercase tracking-[0.18em] underline underline-offset-4 hover:text-[#b35e12] dark:hover:text-orange-300 ${TURQUESA}`}
                  >
                    Ver todas
                  </button>
                </>
              )}
            </div>

            {temporadas.map((t) => (
              <div key={t.clave} data-temporada={t.clave}>
                <div className={`flex flex-wrap items-baseline gap-x-3 border-b pb-2 pt-9 ${FILETE}`}>
                  <span aria-hidden="true" className={`h-[5px] w-7 self-center rounded-full ${COLOR_TEMPORADA[t.nombre]}`} />
                  <p className="font-serif-title text-[2rem] font-black leading-none">{t.nombre}</p>
                  <p className="font-mono text-[11px] tabular-nums tracking-[0.12em] text-zinc-500 dark:text-zinc-400">{t.anios}</p>
                  <p className="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {porTemporada.get(t.clave)} {piezas_(porTemporada.get(t.clave) ?? 0)}
                  </p>
                </div>
                <ul>
                  {t.filas.map(({ p, numero }) => {
                    const sitio = `fila:${numero}`;
                    const deBanda = plan.movil.get(sitio);
                    const centro = central(sitio);
                    return (
                      <React.Fragment key={p.id}>
                        <li className={`border-b last:border-b-0 ${FILETE}`}>
                          <Ficha p={p} donde={donde(p)} />
                        </li>
                        {deBanda !== undefined && (
                          <li>
                            <AdInline slot={deLasBandas[deBanda]} />
                          </li>
                        )}
                        {centro && <li className="py-2">{centro}</li>}
                      </React.Fragment>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* Lo que no tuvo sitio entre las filas: al final, para que ninguno se quede sin salir. */}
        {plan.movilSobrantes.map((n) => (
          <AdInline key={`banda-${n}`} slot={deLasBandas[n]} />
        ))}
        {plan.centroSobrantes.map((n) => (
          <AdCentralUnidad key={`centro-${n}`} indice={n} />
        ))}

        <MostrarMas
          restantes={restantes}
          conCifra
          onMas={mas}
          className="border-[#0f5a54]/45 text-[#0f5a54] hover:bg-[#0f5a54] hover:text-white dark:border-teal-300/40 dark:text-teal-300 dark:hover:bg-teal-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
