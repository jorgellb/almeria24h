import React, { useCallback, useMemo, useState } from 'react';
import { Sprout } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { AdInline } from './AdRail';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import { MostrarMas, useReveladas, POR_TANDA } from './MostrarMas';
import { agruparPorPeriodo, porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';
import { anioMesDe } from '../lib/format';
import { planDeAnunciosEntreBloques } from '../lib/anunciosEntreBloques';
import { dondeDe } from '../lib/lugarDeLaPieza';
import { asuntosDe, lineaDeTiempo, piezasDelFiltro, repartoDeAgricultura, type Asunto, type Filtro } from '../lib/campoYAgua';

/**
 * Agricultura: campo y agua.
 *
 * Rediseño del 22-dic. Jorge, tras Sucesos y Cultura: «vamos a mejorar también
 * /seccion/agricultura, vamos a hacer algo espectacular».
 *
 * Leídos los 71 titulares seguidos, esta sección no es «el campo» en general:
 * es EL AGUA. El trasvase Tajo-Segura, la desaladora de la vergüenza, los pozos
 * de Antas, el Negratín, los regantes de Huércal Overa. Y la cuenta midiendo el
 * tiempo que pasa: «14 años después de ser inaugurada», «cumple dos años de
 * letargo», «anunciados hace 2 años siguen atascados». Son pleitos largos.
 *
 * De ahí la maqueta, de arriba abajo:
 *
 *   1. LA CABECERA, con un filete a dos aguas: el verde del olivo y, debajo,
 *      una línea del azul del agua. Son los dos colores de toda la sección.
 *   2. LA PORTADA, a dos aguas también: la foto de la última pieza y, a su
 *      lado —debajo en el móvil—, el titular entero sobre el verde, separados
 *      por una lámina de agua.
 *   3. LO MÁS RECIENTE: cuatro más, con foto, lugar y fecha.
 *   4. EL AGUA, ASUNTO POR ASUNTO. Los pleitos que más se repiten en los
 *      titulares (lib/campoYAgua.ts), cada uno con su número de piezas y su
 *      LÍNEA DE TIEMPO: una marca por pieza en los dos últimos años, en la
 *      misma escala para todos. Se ve de un golpe lo que la sección cuenta: que
 *      el Tajo vuelve una y otra vez, que lo de los pozos estalló en un mes.
 *      Pulsar uno deja en el archivo todas sus piezas; debajo, lo mismo por
 *      pueblo, como antes.
 *   5. EL ARCHIVO, año a año y mes a mes, colgado de la acequia: una línea de
 *      agua baja por la izquierda con una compuerta en cada año y en cada mes.
 *      El hilo dice que el orden es la información.
 *
 * Cada pieza dice DÓNDE —su pueblo, de sus categorías— y CUÁNDO, con la fecha
 * y sin la hora (Jorge, 22-dic, en Sucesos).
 *
 * LA PUBLICIDAD (lib/anunciosEntreBloques.ts), la de Sucesos y Cultura: los
 * centrales en orden —tras la portada, tras lo más reciente y por el
 * archivo— y, bajo 1.280 px, los de las bandas intercalados entre las filas.
 * Antes salían los once seguidos al final de la página, en el móvil.
 */

export interface MunicipioAgro {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Municipios de cada pieza, por slug. Los calcula la página de sección. */
  municipios: Record<string, MunicipioAgro[]>;
  nombreSeccion: string;
  descripcion?: string | null;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const ZONA = 'Europe/Madrid';
/** El verde del olivo, la tinta de la sección. */
const OLIVO = 'text-[#3d5a22] dark:text-lime-400';
/** El azul del agua: los asuntos y la acequia. */
const AGUA = 'text-[#17646c] dark:text-teal-300';
const FILETE = 'border-[#3d5a22]/15 dark:border-lime-200/10';
/** La acequia: la línea de agua que baja por el archivo. */
const ACEQUIA = 'border-l-[3px] border-[#17646c]/35 pl-4 sm:pl-7 dark:border-teal-300/25';
const TITULAR = 'font-serif-title font-bold transition-colors group-hover:text-[#3d5a22] dark:group-hover:text-lime-400';
const ENTRADILLA = 'font-news-body leading-relaxed text-zinc-700 dark:text-zinc-400';

/** «12 nov 2026». */
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }).replace('.', '');
/** «nov 2026». */
const mesCorto = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { month: 'short', year: 'numeric', timeZone: ZONA }).replace('.', '');
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const mesSolo = (iso: string) => mayuscula(new Date(iso).toLocaleDateString('es-ES', { month: 'long', timeZone: ZONA }));
const anioDe = (iso: string) => anioMesDe(iso).slice(0, 4);
const piezas_ = (n: number) => (n === 1 ? 'pieza' : 'piezas');

const entradillaDe = (p: ArticuloEnPortada) => sinFirmaDuplicada(p.subtitle, p.author);

/** La data: «ANTAS  12 nov 2026». Sin pueblo conocido, solo la fecha: nada se inventa. */
const Data: React.FC<{ p: ArticuloEnPortada; sobreVerde?: boolean; className?: string }> = ({
  p,
  sobreVerde = false,
  className = '',
}) => {
  const donde = dondeDe(p);
  return (
    <span className={`flex flex-wrap items-baseline gap-x-2.5 font-mono uppercase tracking-[0.14em] ${className}`}>
      {donde && <span className={`font-bold ${sobreVerde ? 'text-lime-200' : OLIVO}`}>{donde}</span>}
      <time
        dateTime={p.publishedAt}
        className={`whitespace-nowrap ${sobreVerde ? 'text-white/70' : 'text-zinc-600 dark:text-zinc-400'}`}
      >
        {fecha(p.publishedAt)}
      </time>
    </span>
  );
};

const Foto: React.FC<{ p: ArticuloEnPortada; sizes: string; className: string }> = ({ p, sizes, className }) => (
  <span className={`block overflow-hidden rounded-sm bg-[#3d5a22]/10 ring-1 ring-[#3d5a22]/10 dark:ring-lime-200/10 ${className}`}>
    <img
      src={p.imageUrl}
      {...propsDeFoto(p.imageUrl, sizes)}
      alt=""
      loading="lazy"
      className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.04]"
    />
  </span>
);

/* ── 1 y 2. La cabecera y la portada ──────────────────────────────────── */

const Cabecera: React.FC<{ nombreSeccion: string; descripcion?: string | null }> = ({ nombreSeccion, descripcion }) => (
  <header>
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-4">
      <div>
        <p className={`flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] ${OLIVO}`}>
          <Sprout className="h-4 w-4" aria-hidden="true" />
          Campo y agua
        </p>
        <h1 className="mt-1.5 font-serif-title text-[3.1rem] font-black leading-[0.9] tracking-[-0.01em] sm:text-[4.2rem] lg:text-[4.8rem]">
          {nombreSeccion}
        </h1>
      </div>
      {descripcion && <p className={`max-w-md text-sm ${ENTRADILLA}`}>{descripcion}</p>}
    </div>
    {/* El filete a dos aguas: el olivo y, debajo, el agua. */}
    <span
      aria-hidden="true"
      className="block h-[7px] border-t-[3px] border-b border-t-[#3d5a22] border-b-[#17646c] dark:border-t-lime-400 dark:border-b-teal-300"
    />
  </header>
);

const Portada: React.FC<{ p: ArticuloEnPortada }> = ({ p }) => {
  const conFoto = hayFoto(p.imageUrl);
  const entradilla = entradillaDe(p);
  return (
    <section
      data-bloque="portada"
      aria-labelledby="agricultura-portada"
      className="@container group relative -mx-4 mt-6 overflow-hidden bg-[#25371a] text-white sm:mx-0 sm:rounded-sm dark:bg-[#1c2a14]"
    >
      <div className="grid @2xl:grid-cols-12">
        {conFoto && (
          <div className="relative aspect-[4/3] overflow-hidden @2xl:col-span-7 @2xl:aspect-auto @2xl:min-h-[25rem]">
            <img
              src={p.imageUrl}
              {...propsDeFoto(p.imageUrl, '(min-width: 1280px) 500px, (min-width: 1024px) 580px, (min-width: 768px) 60vw, 100vw')}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.03]"
            />
          </div>
        )}
        {/* El titular, sobre el verde; la lámina de agua lo separa de la foto. */}
        <div
          className={`flex flex-col justify-end gap-3 border-t-4 border-[#4fa3ab] p-5 sm:p-7 @2xl:p-8 ${
            conFoto ? '@2xl:col-span-5 @2xl:border-t-0 @2xl:border-l-4' : '@2xl:col-span-12'
          }`}
        >
          <Data p={p} sobreVerde className="text-[10px] sm:text-[11px]" />
          <h2
            id="agricultura-portada"
            className="font-serif-title text-[1.7rem] font-bold leading-[1.1] @2xl:text-[1.85rem] @4xl:text-[2.2rem]"
          >
            {/* Toda la portada lleva a la pieza: el enlace se estira por encima con su ::after. */}
            <a
              href={enlace(p)}
              className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-8 focus-visible:after:outline-white"
            >
              {sinPrefijoMancomunidad(p.title)}
            </a>
          </h2>
          {entradilla && <p className="font-news-body text-[15px] leading-relaxed text-white/80 line-clamp-4 @2xl:line-clamp-6">{entradilla}</p>}
        </div>
      </div>
    </section>
  );
};

/* ── 3. Lo más reciente ───────────────────────────────────────────────── */

const Recientes: React.FC<{ piezas: ArticuloEnPortada[] }> = ({ piezas }) => (
  <section data-bloque="recientes" aria-labelledby="agricultura-recientes" className="@container pt-9">
    <h2
      id="agricultura-recientes"
      className={`flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-[0.22em] after:h-px after:flex-1 after:bg-[#3d5a22]/30 dark:after:bg-lime-200/20 ${OLIVO}`}
    >
      Lo más reciente
    </h2>
    <ul className="mt-5 grid grid-cols-1 gap-y-5 @xl:grid-cols-2 @xl:gap-x-8 @xl:gap-y-9">
      {piezas.map((p) => (
        <li key={p.id} className={`border-b pb-5 last:border-b-0 @xl:border-b-0 @xl:pb-0 ${FILETE}`}>
          <a href={enlace(p)} className="group flex flex-row-reverse items-start gap-4 @xl:flex-col @xl:items-stretch @xl:gap-3">
            {hayFoto(p.imageUrl) && (
              <Foto
                p={p}
                sizes="(min-width: 1024px) 400px, 112px"
                className="aspect-[4/3] w-28 shrink-0 @xl:aspect-[16/9] @xl:w-full"
              />
            )}
            <span className="min-w-0 flex-1">
              <Data p={p} className="text-[10px]" />
              <h3 className={`mt-1.5 text-[1.06rem] leading-snug @xl:text-[1.2rem] ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
              {entradillaDe(p) && <p className={`mt-2 hidden text-[15px] @xl:line-clamp-2 ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

/* ── 4. El agua, asunto por asunto ────────────────────────────────────── */

/**
 * La línea de tiempo de un asunto: una marca por pieza en los dos últimos años
 * y, debajo, dónde empieza cada año. Decorativa para el lector de pantalla: el
 * número de piezas y las fechas de la primera y la última ya van en texto.
 */
const Linea: React.FC<{ fechas: string[]; fin: string; activo: boolean }> = ({ fechas, fin, activo }) => {
  const { marcas, anios } = lineaDeTiempo(fechas, fin);
  return (
    <span aria-hidden="true" className="mt-3 block">
      <span className="relative block h-4">
        <span className="absolute inset-x-0 bottom-0 h-px bg-current opacity-30" />
        {anios.map((a) => (
          <span key={a.anio} className="absolute bottom-0 h-full w-px bg-current opacity-25" style={{ left: `${a.donde * 100}%` }} />
        ))}
        {marcas.map((m, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- marcas fijas y sin estado; dos piezas del mismo mes caen en el mismo sitio
          <span key={i}
            className={`absolute bottom-0 h-3 w-[3px] -translate-x-1/2 rounded-t-full ${
              activo ? 'bg-white/85 dark:bg-zinc-900/80' : 'bg-[#17646c]/75 dark:bg-teal-300/75'
            }`}
            style={{ left: `${m * 100}%` }}
          />
        ))}
      </span>
      <span className="relative mt-1 block h-3 font-mono text-[9px] leading-none tabular-nums opacity-60">
        {anios.map((a) => (
          <span key={a.anio} className="absolute top-0 pl-1" style={{ left: `${a.donde * 100}%` }}>
            {a.anio}
          </span>
        ))}
      </span>
    </span>
  );
};

const Asuntos: React.FC<{
  asuntos: Asunto<ArticuloEnPortada>[];
  pueblos: [string, { nombre: string; n: number }][];
  filtro: Filtro;
  fin: string;
  elegir: (f: Filtro) => void;
}> = ({ asuntos, pueblos, filtro, fin, elegir }) => {
  const pulsado = (tipo: 'asunto' | 'pueblo', clave: string) => filtro?.tipo === tipo && filtro.clave === clave;
  return (
    <section
      data-bloque="asuntos"
      aria-labelledby="agricultura-asuntos"
      className="@container mt-10 border-y-2 border-[#3d5a22]/70 py-6 dark:border-lime-300/50"
    >
      {asuntos.length > 0 && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="agricultura-asuntos" className="font-serif-title text-[1.6rem] font-bold leading-tight sm:text-[1.9rem]">
              El agua, asunto por asunto
            </h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-600 dark:text-zinc-400">
              Elige uno para ver todas sus piezas
            </p>
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3 *:last:odd:col-span-2 @2xl:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] @2xl:*:last:odd:col-span-1">
            {asuntos.map((a) => {
              const activo = pulsado('asunto', a.clave);
              const fechas = a.piezas.map((p) => p.publishedAt).sort();
              return (
                <li key={a.clave}>
                  <button
                    type="button"
                    aria-pressed={activo}
                    aria-controls="agricultura-archivo"
                    onClick={() => elegir(activo ? null : { tipo: 'asunto', clave: a.clave })}
                    className={`flex h-full w-full flex-col rounded-sm p-3.5 text-left ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17646c] ${
                      activo
                        ? 'bg-[#25371a] text-white ring-[#25371a] dark:bg-lime-300 dark:text-zinc-900 dark:ring-lime-300'
                        : 'bg-white/65 ring-[#3d5a22]/20 hover:ring-[#3d5a22]/60 dark:bg-white/[0.04] dark:ring-lime-200/15 dark:hover:ring-lime-300/50'
                    }`}
                  >
                    <span className="font-serif-title text-[1.02rem] font-bold leading-tight text-balance">{a.nombre}</span>
                    <span className="mt-auto flex items-baseline gap-1.5 pt-4">
                      <span className={`font-serif-title text-[2.2rem] font-black leading-none tabular-nums ${activo ? '' : AGUA}`}>
                        {a.piezas.length}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-70">piezas</span>
                    </span>
                    <Linea fechas={fechas} fin={fin} activo={activo} />
                    <span className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.1em] opacity-70">
                      {mesCorto(fechas[0])} – {mesCorto(fechas[fechas.length - 1])}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {pueblos.length > 1 && (
        <div
          role="group"
          aria-label="Por pueblo"
          className={`flex flex-wrap items-baseline gap-x-4 gap-y-2 ${asuntos.length > 0 ? `mt-5 border-t pt-4 ${FILETE}` : ''}`}
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-600 dark:text-zinc-400">Por pueblo</span>
          {pueblos.map(([slug, { nombre, n }]) => {
            const activo = pulsado('pueblo', slug);
            return (
              <button
                key={slug}
                type="button"
                aria-pressed={activo}
                aria-controls="agricultura-archivo"
                onClick={() => elegir(activo ? null : { tipo: 'pueblo', clave: slug })}
                className={`flex items-baseline gap-1.5 border-b transition-colors ${
                  activo
                    ? 'border-[#3d5a22] text-[#3d5a22] dark:border-lime-400 dark:text-lime-400'
                    : 'border-transparent hover:border-[#3d5a22]/40 dark:hover:border-lime-400/40'
                }`}
              >
                <span className="font-serif-title text-[15px] font-bold">{nombre}</span>
                <span className="font-mono text-[10px] tabular-nums text-zinc-600 dark:text-zinc-400">{n}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* ── 5. El archivo ────────────────────────────────────────────────────── */

const Pieza: React.FC<{ p: ArticuloEnPortada }> = ({ p }) => (
  <a href={enlace(p)} className="group flex items-start gap-4 py-4 sm:gap-5">
    {hayFoto(p.imageUrl) && (
      <Foto p={p} sizes="(min-width: 640px) 144px, 96px" className="aspect-[4/3] w-24 shrink-0 sm:aspect-[3/2] sm:w-36" />
    )}
    <span className="min-w-0 flex-1">
      <Data p={p} className="text-[10px]" />
      <h3 className={`mt-1.5 text-[1.02rem] leading-snug sm:text-[1.12rem] ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
      {entradillaDe(p) && <p className={`mt-1.5 hidden text-[15px] md:line-clamp-2 ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
    </span>
  </a>
);

/** La compuerta de la acequia: un nudo sobre la línea de agua, grande en cada año y pequeño en cada mes. */
const Compuerta: React.FC<{ grande?: boolean }> = ({ grande = false }) => (
  <span
    aria-hidden="true"
    className={`absolute rounded-full border-[#17646c] bg-[#eaf0dc] dark:border-teal-300 dark:bg-[#151b0f] ${
      grande ? '-left-[9px] top-[2.45rem] h-[15px] w-[15px] border-[3px]' : '-left-[6px] top-[1.45rem] h-[9px] w-[9px] border-2'
    }`}
  />
);

export const SeccionAgricultura: React.FC<Props> = ({ piezas, municipios, nombreSeccion, descripcion }) => {
  const [filtro, setFiltro] = useState<Filtro>(null);

  /* La página manda el archivo entero: los recuentos de los asuntos y de los pueblos son los de la sección. */
  const todas = useMemo(() => [...piezas].sort(porOrdenEditorial), [piezas]);
  const { portada, recientes, archivo } = useMemo(() => repartoDeAgricultura(todas), [todas]);

  const de = useCallback((p: ArticuloEnPortada) => municipios[p.slug] ?? [], [municipios]);
  const slugsDe = useCallback((p: ArticuloEnPortada) => de(p).map((m) => m.slug), [de]);

  const asuntos = useMemo(() => asuntosDe(todas, slugsDe), [todas, slugsDe]);
  /* El último mes con piezas: ahí acaba la línea de tiempo de todos los asuntos. */
  const fin = useMemo(
    () => (todas.length ? anioMesDe(todas.reduce((max, p) => (p.publishedAt > max ? p.publishedAt : max), todas[0].publishedAt)) : ''),
    [todas]
  );

  const pueblos = useMemo(() => {
    const cuenta = new Map<string, { nombre: string; n: number }>();
    for (const p of todas) {
      for (const m of de(p)) cuenta.set(m.slug, { nombre: m.nombre, n: (cuenta.get(m.slug)?.n ?? 0) + 1 });
    }
    return [...cuenta.entries()].sort((a, b) => b[1].n - a[1].n || a[1].nombre.localeCompare(b[1].nombre));
  }, [todas, de]);

  /*
    El archivo: sin filtro, lo que sigue a lo más reciente; con filtro, TODAS
    las piezas que lo cumplen —también las de arriba—, para que el número del
    asunto y el de piezas del archivo sean el mismo.

    El botón solo destapa: la lista ya está entera en el navegador.
  */
  const lista = useMemo(() => (filtro ? piezasDelFiltro(todas, filtro, slugsDe) : archivo), [filtro, todas, archivo, slugsDe]);
  const { visibles: aLaVista, restantes, mas, reiniciar } = useReveladas(lista, POR_TANDA);
  React.useEffect(reiniciar, [filtro, reiniciar]);

  /* Años y meses, del más reciente al más antiguo; cada fila con su número de corrido, que es el que dice tras cuál va cada anuncio. */
  const anios = useMemo(() => {
    // Las piezas del mes se cuentan en la lista entera, no en lo que hay a la vista.
    const delMesEntero = new Map(agruparPorPeriodo(lista, (p) => anioMesDe(p.publishedAt)).map(({ clave, piezas: p }) => [clave, p.length]));
    let antes = 0;
    return agruparPorPeriodo(aLaVista, (p) => anioDe(p.publishedAt)).map(({ clave, piezas: delAnio }) => ({
      anio: clave,
      meses: agruparPorPeriodo(delAnio, (p) => anioMesDe(p.publishedAt)).map(({ clave: mes, piezas: delMes }) => {
        const desde = antes;
        antes += delMes.length;
        return { clave: mes, mes: mesSolo(delMes[0].publishedAt), piezas: delMesEntero.get(mes) ?? delMes.length, filas: delMes.map((p, i) => ({ p, numero: desde + i + 1 })) };
      }),
    }));
  }, [lista, aLaVista]);

  /*
    La publicidad, sobre las filas de la primera tanda: las que trae «mostrar
    más» se añaden debajo sin mover ningún anuncio. Con un filtro de pocas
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

  /* Al elegir, el archivo cambia debajo del panel: si queda fuera de la vista, se baja hasta él. */
  const elegir = useCallback((f: Filtro) => {
    setFiltro(f);
    if (!f || typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      const archivoEl = document.getElementById('agricultura-archivo');
      if (!archivoEl || archivoEl.getBoundingClientRect().top < window.innerHeight * 0.7) return;
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      archivoEl.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    });
  }, []);

  if (!portada) {
    return <p className="py-16 text-center font-serif-title text-2xl">Todavía no hay piezas en esta sección.</p>;
  }

  const nombreDelFiltro =
    filtro?.tipo === 'asunto'
      ? asuntos.find((a) => a.clave === filtro.clave)?.nombre
      : filtro
        ? pueblos.find(([s]) => s === filtro.clave)?.[1].nombre
        : undefined;

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        <Cabecera nombreSeccion={nombreSeccion} descripcion={descripcion} />
        <Portada p={portada} />
        {central('apertura')}

        {recientes.length > 0 && <Recientes piezas={recientes} />}
        {central('destacadas')}

        {(asuntos.length > 0 || pueblos.length > 1) && (
          <Asuntos asuntos={asuntos} pueblos={pueblos} filtro={filtro} fin={fin} elegir={elegir} />
        )}

        {lista.length > 0 && (
          <div id="agricultura-archivo" data-bloque="archivo" className="mt-10 scroll-mt-24">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-[#3d5a22]/70 pb-2 dark:border-lime-300/50">
              <h2 className="font-serif-title text-[1.6rem] font-bold leading-tight" aria-live="polite">
                {nombreDelFiltro ?? 'El archivo'}
              </h2>
              {filtro && (
                <>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-600 dark:text-zinc-400">
                    {lista.length} {piezas_(lista.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() => elegir(null)}
                    className={`ml-auto font-mono text-[10px] uppercase tracking-[0.18em] underline underline-offset-4 hover:text-[#3d5a22] dark:hover:text-lime-400 ${OLIVO}`}
                  >
                    Ver todas
                  </button>
                </>
              )}
            </div>

            {anios.map((anio) => (
              <div key={anio.anio} data-anio={anio.anio}>
                <div className={`relative pt-8 ${ACEQUIA}`}>
                  <Compuerta grande />
                  <p className={`font-serif-title text-[2.4rem] font-black leading-none tabular-nums ${OLIVO}`}>{anio.anio}</p>
                </div>
                {anio.meses.map((mes) => (
                  <div key={mes.clave} data-mes={mes.clave}>
                    <div className={`relative pt-5 ${ACEQUIA}`}>
                      <Compuerta />
                      <p className={`font-mono text-[10px] font-bold uppercase tracking-[0.2em] ${AGUA}`}>
                        {mes.mes}
                        <span className="font-normal text-zinc-600 dark:text-zinc-400">
                          {' '}
                          · {mes.piezas} {piezas_(mes.piezas)}
                        </span>
                      </p>
                    </div>
                    <ul>
                      {mes.filas.map(({ p, numero }) => {
                        const sitio = `fila:${numero}`;
                        const deBanda = plan.movil.get(sitio);
                        const centro = central(sitio);
                        return (
                          <React.Fragment key={p.id}>
                            <li className={`${ACEQUIA} last:*:border-b-0`}>
                              <div className={`border-b ${FILETE}`}>
                                <Pieza p={p} />
                              </div>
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
          className="border-[#3d5a22]/45 text-[#3d5a22] hover:bg-[#3d5a22] hover:text-[#eaf0dc] dark:border-lime-400/40 dark:text-lime-400 dark:hover:bg-lime-400 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
