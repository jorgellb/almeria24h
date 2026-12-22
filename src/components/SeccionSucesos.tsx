import React, { useMemo } from 'react';
import { ClipboardList } from 'lucide-react';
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
import { horaDe, planDeAnunciosDelParte, repartoDelParte } from '../lib/parteDeSucesos';

/**
 * Sucesos: el parte. Un registro fechado, no un escaparate.
 *
 * Es con diferencia la sección más grande —227 piezas, dos veces y media
 * Cultura— y la que llega más a diario: están repartidas en 156 días
 * distintos, a razón de 1,46 por día. No es una revista que se hojea, es un
 * libro de registro que se consulta.
 *
 * LOS BLOQUES (22-dic, Jorge: «bloques profesionales y con rigor
 * periodístico»). El rigor de un suceso es decir DÓNDE y CUÁNDO, así que cada
 * pieza lleva su data: el pueblo —de sus categorías en el gestor, nunca
 * deducido del texto— y la fecha con la hora de publicación. Luego, de más a
 * menos peso:
 *   1. La apertura, con su entradilla, y al lado «Más recientes»: las cuatro
 *      siguientes como un teletipo, con la hora delante.
 *   2. Tres destacadas en columnas, con foto y entradilla.
 *   3. El registro, mes a mes: la fecha en columna a la izquierda —día, mes y
 *      hora—, el lugar, el titular entero y la entradilla donde cabe.
 *
 * POR QUÉ NO LLEVA ÍNDICE. Aquí el vocabulario es formulario —detenido,
 * incendio, accidente, robo, juicio— y parecía que clasificar sí saldría. Se
 * midió: con ocho reglas sobre el titular sólo se clasificaba el 65%, y del
 * resto se quedaban fuera reyertas, apuñalamientos, pateras, un terremoto y
 * una trata de personas. Peor aún, muchas piezas casan con dos reglas a la
 * vez —un incendio con víctimas es las dos cosas— y acababan donde mandara el
 * orden de las reglas, que es tanto como decir al azar. Sin índice.
 *
 * Los meses SÍ marcan, porque son ciertos y porque en esta sección el tiempo
 * es la información: en julio de 2026 hay 44 piezas y en diciembre de 2025
 * hay 3. Ese bulto es el incendio de Los Gallardos, y que se vea en el propio
 * archivo dice algo verdadero de lo que pasó aquí.
 *
 * El color es gris frío y deliberadamente sobrio: en esta sección murieron
 * catorce personas en un incendio y hay un niño asesinado. Ni rojos de alarma
 * ni fotografía a toda página.
 *
 * LA PUBLICIDAD (lib/parteDeSucesos.ts): los centrales en orden entre bloques
 * y por el registro; bajo 1.280 px, los de las bandas intercalados entre las
 * filas, en vez de los once seguidos al final de la página.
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
const TINTA = 'text-[#3a4452] dark:text-slate-300';
const FILETE = 'border-[#3a4452]/15 dark:border-slate-300/10';
const TITULAR = 'font-serif-title font-bold transition-colors group-hover:text-[#3a4452] dark:group-hover:text-slate-300';
const ENTRADILLA = 'font-news-body leading-relaxed text-zinc-700 dark:text-zinc-400';

/** «21 dic 2026». */
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }).replace('.', '');

const dia = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', timeZone: ZONA });
const mesCorto = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { month: 'short', timeZone: ZONA }).replace('.', '');

/* «2026-12», en la hora de Almería: lo de la última noche del mes es del siguiente. */
const mesDe = (iso: string) => anioMesDe(iso);

const mesEnLetra = (iso: string) => {
  const t = new Date(iso).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: ZONA });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** El dónde que se lee: su pueblo o, si es de la Mancomunidad, «Mancomunidad» (Jorge, 17-dic). */
const dondeDe = (p: ArticuloEnPortada) =>
  p.lugar ?? (p.categoryLabel === 'Mancomunidad' ? 'Mancomunidad' : undefined);

const entradillaDe = (p: ArticuloEnPortada) => sinFirmaDuplicada(p.subtitle, p.author);

/** La data: «VERA  21 dic 2026 · 17:51». Sin pueblo conocido, solo la fecha: nada se inventa. */
const Data: React.FC<{ p: ArticuloEnPortada; className?: string }> = ({ p, className = '' }) => {
  const donde = dondeDe(p);
  return (
    /* Sin punto entre el pueblo y la fecha: los separan el peso y el color, y
       en una columna estrecha, al partirse la línea, el punto se quedaba
       colgando de un renglón o abriendo el siguiente. */
    <span className={`flex flex-wrap items-baseline gap-x-2.5 font-mono text-[10px] uppercase tracking-[0.14em] ${className}`}>
      {donde && <span className={`font-bold ${TINTA}`}>{donde}</span>}
      <time dateTime={p.publishedAt} className="whitespace-nowrap text-zinc-500 dark:text-zinc-400">
        {fecha(p.publishedAt)} · {horaDe(p.publishedAt)}
      </time>
    </span>
  );
};

const Foto: React.FC<{ p: ArticuloEnPortada; sizes: string; className: string; prioridad?: boolean }> = ({
  p,
  sizes,
  className,
  prioridad = false,
}) => (
  <span className={`block overflow-hidden rounded-sm bg-[#3a4452]/10 ring-1 ring-[#3a4452]/10 dark:ring-slate-300/10 ${className}`}>
    <img
      src={p.imageUrl}
      {...propsDeFoto(p.imageUrl, sizes)}
      alt=""
      {...(prioridad ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
      className="h-full w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.03]"
    />
  </span>
);

/* ── 1. La apertura y «Más recientes» ─────────────────────────────────── */

const Apertura: React.FC<{ p: ArticuloEnPortada }> = ({ p }) => (
  <a href={enlace(p)} className="group block min-w-0">
    {hayFoto(p.imageUrl) && (
      <Foto
        p={p}
        prioridad
        sizes="(min-width: 1280px) 560px, (min-width: 1024px) 60vw, 94vw"
        className="mb-4 aspect-[16/9] w-full"
      />
    )}
    <Data p={p} />
    <h2 className={`mt-2 text-[1.65rem] leading-[1.14] sm:text-[2rem] lg:text-[2.15rem] ${TITULAR}`}>
      {sinPrefijoMancomunidad(p.title)}
    </h2>
    {entradillaDe(p) && <p className={`mt-3 line-clamp-4 text-base ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
  </a>
);

/**
 * «Más recientes»: un teletipo. La hora va delante, en columna, y un filete
 * vertical con su marca las ensarta en el orden en que se publicaron.
 */
const Recientes: React.FC<{ piezas: ArticuloEnPortada[] }> = ({ piezas }) => (
  <aside data-bloque="recientes" aria-labelledby="parte-recientes" className="min-w-0">
    <h2
      id="parte-recientes"
      className={`border-b-2 border-[#3a4452] pb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.22em] dark:border-slate-300 ${TINTA}`}
    >
      Más recientes
    </h2>
    <ol className="relative mt-1 before:absolute before:inset-y-3 before:left-[3px] before:w-px before:bg-[#3a4452]/25 dark:before:bg-slate-300/20">
      {piezas.map((p) => (
        <li key={p.id} className={`relative border-b pl-5 last:border-b-0 ${FILETE}`}>
          <span
            aria-hidden="true"
            className="absolute left-0 top-[1.15rem] h-[7px] w-[7px] bg-[#3a4452] dark:bg-slate-300"
          />
          <a href={enlace(p)} className="group block py-3.5">
            <Data p={p} />
            <h3 className={`mt-1.5 text-[1.05rem] leading-snug ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
          </a>
        </li>
      ))}
    </ol>
  </aside>
);

/* ── 2. Las destacadas ────────────────────────────────────────────────── */

/* El filete entre columnas va en un pseudoelemento a media calle: con
   `divide-x` y relleno, la columna central salía más estrecha que las otras
   (lo que pasó en la portada el 21-dic). */
const COLUMNA_CON_FILETE =
  'relative @2xl:not-first:before:absolute @2xl:not-first:before:inset-y-0 @2xl:not-first:before:-left-5 @2xl:not-first:before:w-px @2xl:not-first:before:bg-[#3a4452]/15 dark:@2xl:not-first:before:bg-slate-300/10';

const Destacadas: React.FC<{ piezas: ArticuloEnPortada[] }> = ({ piezas }) => (
  <section data-bloque="destacadas" aria-labelledby="parte-destacadas" className={`@container border-t ${FILETE} pt-6`}>
    <h2 id="parte-destacadas" className="sr-only">
      Destacadas
    </h2>
    <ul className="grid grid-cols-1 gap-y-5 @2xl:grid-cols-3 @2xl:gap-x-10">
      {piezas.map((p) => (
        <li key={p.id} className={`${COLUMNA_CON_FILETE} border-b pb-5 last:border-b-0 @2xl:border-b-0 @2xl:pb-0 ${FILETE}`}>
          <a href={enlace(p)} className="group flex flex-row-reverse items-start gap-4 @2xl:flex-col @2xl:items-stretch">
            {hayFoto(p.imageUrl) && (
              <Foto
                p={p}
                sizes="(min-width: 1024px) 300px, 112px"
                className="aspect-[4/3] w-28 shrink-0 @2xl:aspect-[3/2] @2xl:w-full"
              />
            )}
            <span className="min-w-0 flex-1">
              <Data p={p} />
              <h3 className={`mt-1.5 text-[1.1rem] leading-snug @2xl:text-[1.2rem] ${TITULAR}`}>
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

/* ── 3. El registro ───────────────────────────────────────────────────── */

const Fila: React.FC<{ p: ArticuloEnPortada }> = ({ p }) => {
  const donde = dondeDe(p);
  return (
    <a href={enlace(p)} className="group flex items-start gap-4 py-4 sm:gap-5">
      {/* La fecha, en columna fija: es lo que alinea el registro. */}
      <time
        dateTime={p.publishedAt}
        className="flex w-12 shrink-0 flex-col items-center border-r border-[#3a4452]/20 pr-3 text-center sm:w-14 dark:border-slate-300/15"
      >
        <span className="font-serif-title text-[1.6rem] font-bold leading-none tabular-nums">{dia(p.publishedAt)}</span>
        <span className={`mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${TINTA}`}>
          {mesCorto(p.publishedAt)}
        </span>
        <span className="mt-0.5 font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">{horaDe(p.publishedAt)}</span>
      </time>

      <span className="min-w-0 flex-1">
        {donde && (
          <span className={`block font-mono text-[10px] font-bold uppercase tracking-[0.14em] ${TINTA}`}>{donde}</span>
        )}
        <h3 className={`mt-1 text-[1.02rem] leading-snug sm:text-[1.12rem] ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
        {entradillaDe(p) && <p className={`mt-1.5 hidden text-[15px] md:line-clamp-2 ${ENTRADILLA}`}>{entradillaDe(p)}</p>}
      </span>

      {hayFoto(p.imageUrl) && (
        <Foto p={p} sizes="(min-width: 640px) 160px, 96px" className="aspect-[4/3] w-24 shrink-0 sm:w-40" />
      )}
    </a>
  );
};

export const SeccionSucesos: React.FC<Props> = ({ piezas, nombreSeccion, descripcion, hayMas: hayMasAlPrincipio }) => {
  const { piezas: cargadas, hayMas, cargando, mas } = useTandas('sucesos', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(() => [...cargadas].sort(porOrdenEditorial), [cargadas]);
  const { abre, recientes, destacadas, registro } = useMemo(() => repartoDelParte(todas), [todas]);

  /*
    Los meses, del más reciente al más antiguo; dentro, el orden de la
    redacción. Cada fila lleva su número en el registro entero, de corrido por
    encima de los meses: es lo que dice tras cuál va cada anuncio.
  */
  const meses = useMemo(() => {
    let antes = 0;
    return agruparPorPeriodo(registro, (p) => mesDe(p.publishedAt)).map(({ clave, piezas: delMes }) => {
      const desde = antes;
      antes += delMes.length;
      return {
        clave,
        nombre: mesEnLetra(delMes[0].publishedAt),
        filas: delMes.map((p, i) => ({ p, numero: desde + i + 1 })),
      };
    });
  }, [registro]);

  /*
    La publicidad se reparte sobre las filas QUE HAY AL CARGAR: las que trae
    «mostrar más» se añaden debajo sin mover ningún anuncio de su sitio.
  */
  const filasAlCargar = useMemo(() => repartoDelParte(piezas).registro.length, [piezas]);
  const { slots } = useAdSlots();
  const deLasBandas = useMemo(() => mobileOrder(slots), [slots]);
  const centrales = useUnidadesCentrales().length;
  const plan = useMemo(
    () =>
      planDeAnunciosDelParte({
        destacadas: destacadas.length,
        filas: filasAlCargar,
        laterales: deLasBandas.length,
        centrales,
      }),
    [destacadas.length, filasAlCargar, deLasBandas.length, centrales]
  );
  const central = (sitio: string) => {
    const n = plan.centro.get(sitio);
    return n === undefined ? null : <AdCentralUnidad indice={n} />;
  };

  if (!abre) {
    return <p className="py-16 text-center font-serif-title text-2xl">Todavía no hay piezas en esta sección.</p>;
  }

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera: el mismo orden que en las otras secciones con maqueta propia */}
        <header className="border-b border-[#3a4452]/25 pb-5 dark:border-slate-300/20">
          <p className={`flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] ${TINTA}`}>
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            El parte
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">{nombreSeccion}</h1>
          {descripcion && (
            <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-700 dark:text-zinc-400">
              {descripcion}
            </p>
          )}
        </header>

        <section
          data-bloque="apertura"
          aria-label="Apertura"
          className="grid grid-cols-1 gap-y-8 py-7 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:gap-x-10"
        >
          <Apertura p={abre} />
          {recientes.length > 0 && <Recientes piezas={recientes} />}
        </section>
        {central('apertura')}

        {destacadas.length > 0 && <Destacadas piezas={destacadas} />}
        {central('destacadas')}

        {meses.length > 0 && (
          <div data-bloque="registro" className="mt-2">
            {meses.map((mes) => (
              <section key={mes.clave} data-mes={mes.clave} className="pt-8" aria-labelledby={`parte-${mes.clave}`}>
                <h2
                  id={`parte-${mes.clave}`}
                  className="flex items-baseline justify-between gap-3 border-b-2 border-[#3a4452] pb-1.5 dark:border-slate-300"
                >
                  <span className="font-serif-title text-xl font-bold">{mes.nombre}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {mes.filas.length} {mes.filas.length === 1 ? 'noticia' : 'noticias'}
                  </span>
                </h2>

                <ul>
                  {mes.filas.map(({ p, numero }) => {
                    const sitio = `fila:${numero}`;
                    const deBanda = plan.movil.get(sitio);
                    const centro = central(sitio);
                    return (
                      <React.Fragment key={p.id}>
                        <li className={`border-b ${FILETE}`}>
                          <Fila p={p} />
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
          onMas={mas}
          className="border-[#3a4452]/45 text-[#3a4452] hover:bg-[#3a4452] hover:text-white dark:border-slate-300/40 dark:text-slate-300 dark:hover:bg-slate-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
