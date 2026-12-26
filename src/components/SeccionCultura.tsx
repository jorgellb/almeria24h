import React, { useMemo } from 'react';
import { Amphora } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { AdInline } from './AdRail';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import { MostrarMas, useTandas, POR_TANDA } from './MostrarMas';
import { agruparPorPeriodo, porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';
import { anioMesDe } from '../lib/format';
import { repartoDeCultura } from '../lib/suplementoDeCultura';
import { planDeAnunciosEntreBloques } from '../lib/anunciosEntreBloques';
import { dondeDe } from '../lib/lugarDeLaPieza';

/**
 * Cultura: el suplemento. Jerarquía escalonada y ningún índice.
 *
 * Rediseño del 22-dic. Jorge, tras el de Sucesos: «vamos a hacer algo chulo
 * también en la sección cultura».
 *
 * Cultura sale a ritmo de suplemento, no de diario —de tres a quince piezas al
 * mes—, casi todas traen fotografía (102 de 105) y la mayoría son patrimonio:
 * el dolmen de Turre, la presa romana, el CICA de Antas, Baria, el monasterio
 * bizantino del Cabezo María. Por eso abre como abre un cuadernillo cultural:
 *
 *   1. LA PORTADA. La última pieza, con su foto a todo lo ancho y, encima, la
 *      cabecera —«Cultura», grande— y el titular entero, como la portada de
 *      una revista. Un velo oscurece solo arriba y abajo, donde va la letra, y
 *      deja limpio el centro de la foto. Sin foto, la portada es de barro.
 *   2. LO MÁS RECIENTE. Seis más, con foto, lugar, fecha y entradilla.
 *   3. EL ARCHIVO, mes a mes, con la foto delante para reconocerlas.
 *
 * Cada pieza dice DÓNDE —su pueblo, de sus categorías en el gestor; 88 de 105
 * lo llevan— y CUÁNDO, con la fecha y sin la hora (Jorge, 22-dic, en Sucesos).
 *
 * POR QUÉ NO LLEVA ÍNDICE. Se intentó, y los datos dijeron que no. Por asunto
 * no sale: buscando los nombres propios que se repiten, la clasificación
 * cubría 58 de 89 y encima erraba —el cajón de «El Argar» se tragaba todo lo
 * del CICA, Centro de Interpretación de la Cultura Argárica, y colgaba esa
 * etiqueta a un recital de lírica—. Por municipio saldría, pero ése es ya el
 * recurso de la Mancomunidad, de Agricultura y de Turismo. Aquí navega la
 * jerarquía, y el lugar va en cada pieza.
 *
 * El barro: el color sale de la cerámica argárica y de la tierra de la
 * comarca, más rosado que el crema de Opinión para que no se confundan.
 *
 * LA PUBLICIDAD (lib/anunciosEntreBloques.ts), la misma que Sucesos: los ocho
 * centrales en orden —tras la portada, tras lo más reciente y por el
 * archivo—; antes, con el reparto viejo, el octavo no salía a ningún ancho.
 * Bajo 1.280 px, los de las bandas van entre las filas en vez de los once
 * seguidos al final de la página.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
  /** Si el servidor guardó más piezas para las siguientes tandas. */
  hayMas?: boolean;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const ZONA = 'Europe/Madrid';
const TINTA = 'text-[#8a3d2a] dark:text-orange-300';
const FILETE = 'border-[#8a3d2a]/15 dark:border-orange-200/10';
const TITULAR = 'font-serif-title font-bold transition-colors group-hover:text-[#8a3d2a] dark:group-hover:text-orange-300';
const ENTRADILLA = 'font-news-body leading-relaxed text-zinc-700 dark:text-zinc-400';

/** «21 dic 2026». */
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }).replace('.', '');

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** «Diciembre de 2026». */
const mesEnLetra = (iso: string) =>
  mayuscula(new Date(iso).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: ZONA }));
const mesSolo = (iso: string) => mayuscula(new Date(iso).toLocaleDateString('es-ES', { month: 'long', timeZone: ZONA }));
const anioDe = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { year: 'numeric', timeZone: ZONA });

const entradillaDe = (p: ArticuloEnPortada) => sinFirmaDuplicada(p.subtitle, p.author);

/** La data: «ANTAS  21 dic 2026». Sin pueblo conocido, solo la fecha: nada se inventa. */
const Data: React.FC<{ p: ArticuloEnPortada; sobreFoto?: boolean; className?: string }> = ({
  p,
  sobreFoto = false,
  className = '',
}) => {
  const donde = dondeDe(p);
  return (
    <span className={`flex flex-wrap items-baseline gap-x-2.5 font-mono uppercase tracking-[0.14em] ${className}`}>
      {donde && <span className={`font-bold ${sobreFoto ? 'text-white' : TINTA}`}>{donde}</span>}
      <time
        dateTime={p.publishedAt}
        className={`whitespace-nowrap ${sobreFoto ? 'text-white/75' : 'text-zinc-500 dark:text-zinc-400'}`}
      >
        {fecha(p.publishedAt)}
      </time>
    </span>
  );
};

const Foto: React.FC<{ p: ArticuloEnPortada; sizes: string; className: string }> = ({ p, sizes, className }) => (
  <span className={`block overflow-hidden rounded-sm bg-[#8a3d2a]/10 ring-1 ring-[#8a3d2a]/10 dark:ring-orange-200/10 ${className}`}>
    <img
      src={p.imageUrl}
      {...propsDeFoto(p.imageUrl, sizes)}
      alt=""
      loading="lazy"
      className="h-full w-full object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.04]"
    />
  </span>
);

/* ── 1. La portada ────────────────────────────────────────────────────── */

const Portada: React.FC<{ p: ArticuloEnPortada; nombreSeccion: string; descripcion?: string | null }> = ({
  p,
  nombreSeccion,
  descripcion,
}) => {
  const entradilla = entradillaDe(p);
  return (
    <>
      {/* En el móvil, a sangre: de borde a borde, como una portada. */}
      <section
        data-bloque="portada"
        aria-labelledby="cultura-portada"
        className="group relative -mx-4 overflow-hidden bg-[#5b2619] text-white sm:mx-0 sm:rounded-sm"
      >
        {hayFoto(p.imageUrl) && (
          <img
            src={p.imageUrl}
            {...propsDeFoto(p.imageUrl, '(min-width: 1280px) 880px, (min-width: 640px) 96vw, 100vw')}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover object-[center_40%] transition-transform duration-[1400ms] ease-out group-hover:scale-[1.03]"
          />
        )}
        {/* El velo: oscuro arriba, bajo la cabecera, y abajo, bajo el titular; el centro de la foto, limpio. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(28,10,5,0.66)_0%,rgba(28,10,5,0.1)_32%,rgba(28,10,5,0.1)_44%,rgba(28,10,5,0.9)_100%)]"
        />
        {/* La caja manda la proporción y crece si el titular no cabe: nunca se corta. */}
        <div className="relative flex aspect-[4/5] flex-col justify-between gap-10 p-5 sm:aspect-[16/10] sm:p-8 lg:aspect-[16/9] lg:p-10">
          <header className="[text-shadow:0_2px_22px_rgba(0,0,0,0.35)]">
            <p className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.24em] text-white/85 sm:text-[11px]">
              <span className="flex items-center gap-2">
                <Amphora className="h-4 w-4 shrink-0" aria-hidden="true" />
                Patrimonio y creación
              </span>
              {/* En el móvil no cabe en el mismo renglón, y la fecha ya va sobre el titular. */}
              <span className="hidden whitespace-nowrap sm:inline">{mesEnLetra(p.publishedAt)}</span>
            </p>
            <h1 className="mt-2 font-serif-title text-[3.4rem] font-black leading-[0.88] tracking-[-0.01em] sm:text-[4.6rem] lg:text-[5.4rem]">
              {nombreSeccion}
            </h1>
            {descripcion && (
              <p className="mt-3 max-w-md font-news-body text-sm leading-relaxed text-white/85">{descripcion}</p>
            )}
          </header>

          <div className="max-w-3xl [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]">
            <Data p={p} sobreFoto className="text-[10px] sm:text-[11px]" />
            <h2 id="cultura-portada" className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.08] sm:text-[2.2rem] lg:text-[2.55rem]">
              {/* Toda la portada lleva a la pieza: el enlace se estira por encima con su ::after. */}
              <a
                href={enlace(p)}
                className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-8 focus-visible:after:outline-white"
              >
                {sinPrefijoMancomunidad(p.title)}
              </a>
            </h2>
          </div>
        </div>
      </section>
      {entradilla && <p className={`mt-4 max-w-3xl text-[1.05rem] line-clamp-4 ${ENTRADILLA}`}>{entradilla}</p>}
    </>
  );
};

/* ── 2. Lo más reciente ───────────────────────────────────────────────── */

const Recientes: React.FC<{ piezas: ArticuloEnPortada[] }> = ({ piezas }) => (
  <section data-bloque="recientes" aria-labelledby="cultura-recientes" className="@container pt-8">
    <h2
      id="cultura-recientes"
      className={`flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-[0.22em] after:h-px after:flex-1 after:bg-[#8a3d2a]/30 dark:after:bg-orange-200/20 ${TINTA}`}
    >
      Lo más reciente
    </h2>
    <ul className="mt-5 grid grid-cols-1 gap-y-5 @2xl:grid-cols-3 @2xl:gap-x-8 @2xl:gap-y-10">
      {piezas.map((p) => (
        <li key={p.id} className={`border-b pb-5 last:border-b-0 @2xl:border-b-0 @2xl:pb-0 ${FILETE}`}>
          <a href={enlace(p)} className="group flex flex-row-reverse items-start gap-4 @2xl:flex-col @2xl:items-stretch @2xl:gap-3.5">
            {hayFoto(p.imageUrl) && (
              <Foto
                p={p}
                sizes="(min-width: 1024px) 280px, 112px"
                className="aspect-[4/3] w-28 shrink-0 @2xl:aspect-[3/2] @2xl:w-full"
              />
            )}
            <span className="min-w-0 flex-1">
              <Data p={p} className="text-[10px]" />
              <h3 className={`mt-1.5 text-[1.08rem] leading-snug @2xl:text-[1.2rem] ${TITULAR}`}>
                {sinPrefijoMancomunidad(p.title)}
              </h3>
              {entradillaDe(p) && (
                <p className={`mt-2 hidden text-[15px] @2xl:line-clamp-3 ${ENTRADILLA}`}>{entradillaDe(p)}</p>
              )}
            </span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

/* ── 3. El archivo ────────────────────────────────────────────────────── */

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

export const SeccionCultura: React.FC<Props> = ({ piezas, nombreSeccion, descripcion, hayMas: hayMasAlPrincipio }) => {
  const { piezas: cargadas, hayMas, cargando, fallo, mas } = useTandas('cultura', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(() => [...cargadas].sort(porOrdenEditorial), [cargadas]);
  const { portada, recientes, archivo } = useMemo(() => repartoDeCultura(todas), [todas]);

  /*
    Los meses, del más reciente al más antiguo; dentro, el orden de la
    redacción. Cada fila lleva su número en el archivo entero, de corrido por
    encima de los meses: es lo que dice tras cuál va cada anuncio.
  */
  const meses = useMemo(() => {
    let antes = 0;
    return agruparPorPeriodo(archivo, (p) => anioMesDe(p.publishedAt)).map(({ clave, piezas: delMes }) => {
      const desde = antes;
      antes += delMes.length;
      return {
        clave,
        mes: mesSolo(delMes[0].publishedAt),
        anio: anioDe(delMes[0].publishedAt),
        filas: delMes.map((p, i) => ({ p, numero: desde + i + 1 })),
      };
    });
  }, [archivo]);

  /*
    La publicidad se reparte sobre las filas QUE HAY AL CARGAR: las que trae
    «mostrar más» se añaden debajo sin mover ningún anuncio de su sitio.
  */
  const filasAlCargar = useMemo(() => repartoDeCultura(piezas).archivo.length, [piezas]);
  const { slots } = useAdSlots();
  const deLasBandas = useMemo(() => mobileOrder(slots), [slots]);
  const centrales = useUnidadesCentrales().length;
  const plan = useMemo(
    () =>
      planDeAnunciosEntreBloques({
        destacadas: recientes.length,
        filas: filasAlCargar,
        laterales: deLasBandas.length,
        centrales,
      }),
    [recientes.length, filasAlCargar, deLasBandas.length, centrales]
  );
  const central = (sitio: string) => {
    const n = plan.centro.get(sitio);
    return n === undefined ? null : <AdCentralUnidad indice={n} />;
  };

  if (!portada) {
    return <p className="py-16 text-center font-serif-title text-2xl">Todavía no hay piezas en esta sección.</p>;
  }

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        <Portada p={portada} nombreSeccion={nombreSeccion} descripcion={descripcion} />
        {central('apertura')}

        {recientes.length > 0 && <Recientes piezas={recientes} />}
        {central('destacadas')}

        {meses.length > 0 && (
          <div data-bloque="archivo" className="mt-2">
            {meses.map((mes, i) => (
              <section key={mes.clave} data-mes={mes.clave} className="pt-9" aria-labelledby={`cultura-${mes.clave}`}>
                <h2
                  id={`cultura-${mes.clave}`}
                  className="flex items-baseline gap-2 border-b-2 border-[#8a3d2a]/70 pb-1.5 dark:border-orange-300/60"
                >
                  <span className={`font-serif-title text-xl font-bold ${TINTA}`}>{mes.mes}</span>
                  <span className="font-serif-title text-xl text-zinc-500 dark:text-zinc-400">{mes.anio}</span>
                  <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {/* El último mes puede seguir en la tanda siguiente: su cifra no se da hasta tenerlo entero. */}
                    {(i < meses.length - 1 || !hayMas) && `${mes.filas.length} ${mes.filas.length === 1 ? 'pieza' : 'piezas'}`}
                  </span>
                </h2>

                <ul>
                  {mes.filas.map(({ p, numero }) => {
                    const sitio = `fila:${numero}`;
                    const deBanda = plan.movil.get(sitio);
                    const centro = central(sitio);
                    return (
                      <React.Fragment key={p.id}>
                        <li className={`border-b last:border-b-0 ${FILETE}`}>
                          <Pieza p={p} />
                        </li>
                        {deBanda !== undefined && (
                          <li>
                            <AdInline slot={deLasBandas[deBanda]} />
                          </li>
                        )}
                        {centro && <li>{centro}</li>}
                      </React.Fragment>
                    );
                  })}
                </ul>
              </section>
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
          restantes={0}
          hay={hayMas}
          cargando={cargando}
          fallo={fallo}
          onMas={mas}
          className="border-[#8a3d2a]/45 text-[#8a3d2a] hover:bg-[#8a3d2a] hover:text-white dark:border-orange-300/40 dark:text-orange-300 dark:hover:bg-orange-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
