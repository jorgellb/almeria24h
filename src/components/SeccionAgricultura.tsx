import React, { useCallback, useMemo, useState } from 'react';
import { anioMesDe } from '../lib/format';
import { Sprout } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { MostrarMas, useReveladas, POR_TANDA } from './MostrarMas';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { calcularPosiciones, REGLAS_CASCADA } from '../lib/adPlacement';
import { agruparPorPeriodo, porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';

/**
 * Agricultura: el archivo de la sección colgado de una acequia.
 *
 * Leídos los sesenta y tres titulares seguidos, esta sección no es «el campo»
 * en general: es EL AGUA. El trasvase Tajo-Segura, el Negratín, la desaladora
 * de la vergüenza, los pozos de Antas, la Mesa del Agua, los regantes de
 * Huércal-Overa. De cada diez piezas, siete hablan de agua.
 *
 * Y hablan de ella contando el tiempo que pasa. Está en los propios titulares:
 * «14 años después de ser inaugurada», «cumple dos años de letargo», «los
 * millones anunciados hace más de 4 años», «5 Hm3 anunciados hace 2 años
 * siguen atascados», «podrán acceder al empleo agrario después de 30 años».
 * Esto no es una sucesión de noticias sueltas: es un pleito largo, y lo que
 * más pesa en cada pieza es cuándo pasó.
 *
 * De ahí la maqueta, que es lo único que no comparte con Opinión y con la
 * Mancomunidad:
 *
 *   · El archivo va en HILO, no en rejilla, colgado de una acequia que baja
 *     por la izquierda con el año marcado en su cauce. La rejilla reparte las
 *     piezas como iguales e intercambiables; el hilo dice que van en orden y
 *     que el orden es la información. Además la acequia es, literalmente, la
 *     infraestructura de la que trata media sección.
 *   · El índice es por MUNICIPIO porque aquí el dato lo sostiene: cuarenta y una de las piezas llevan pueblo —Antas
 *     quince, Cuevas ocho, Huércal-Overa ocho, Pulpí siete— y los pleitos del
 *     agua son municipales, no comarcales.
 *
 * Las fotografías van pequeñas y cuadradas, al lado del titular, como en el
 * bloque de portada. Sesenta y dos de las sesenta y tres la traen, así que
 * ninguna fila queda coja.
 *
 * La tipografía no se toca: los mismos tres papeles de siempre —titulares en
 * la serif, entradillas en la de cuerpo, fechas y rótulos en monoespaciada—.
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

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', timeZone: 'Europe/Madrid' });

/* El año en la hora de Almería, no en la del servidor (UTC). */
const anioDe = (iso: string) => Number(anioMesDe(iso).slice(0, 4));

/** El rótulo verde de la sección. El mismo gesto que el sello azul de la Mancomunidad. */
const Rotulo: React.FC<{ children: React.ReactNode; claro?: boolean }> = ({ children, claro }) => (
  <span
    className={`flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] ${
      claro ? 'text-lime-200/90' : 'text-[#3d5a22] dark:text-lime-400'
    }`}
  >
    <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
    {children}
  </span>
);

/* ── Las piezas de la cascada ───────────────────────────────────────────── */

/**
 * SÓLO DOS FORMAS, y ésa es la decisión.
 *
 * Esto llegó a tener cinco —destacada, media, par, compacta y breve— alternando
 * por un ciclo, y el resultado no fue ritmo sino ruido: con cinco formas
 * turnándose, y encima partiéndose las filas cuando una pieza no traía
 * fotografía, el patrón no se repetía nunca igual y la página se leía como un
 * montaje irregular en vez de como un archivo.
 *
 * La lección es que lo contrario de monótono no es «variado»: es ESTRUCTURADO.
 * Un archivo se lee bien cuando tiene un módulo que se repite y algo que lo
 * interrumpe cada cierto tiempo, no cuando cada fila es una sorpresa.
 *
 * Así que el módulo es el AÑO —que es lo que esta sección está contando— y
 * dentro sólo hay dos cosas: la pieza que abre el año, ancha, y una rejilla de
 * dos columnas con todas las demás iguales. La variación viene del cambio de
 * año, no de mezclar maquetas.
 */

interface PiezaProps {
  p: ArticuloEnPortada;
  pueblos: MunicipioAgro[];
  href: string;
}

const Antetitulo: React.FC<{ p: ArticuloEnPortada; pueblos: MunicipioAgro[] }> = ({
  p,
  pueblos,
}) => (
  <span className="flex flex-wrap items-baseline gap-x-2.5">
    <span className="font-mono text-[10px] uppercase tracking-wide tabular-nums text-zinc-500">
      {fechaCorta(p.publishedAt)}
    </span>
    {pueblos.length > 0 && <Rotulo>{pueblos.map((m) => m.nombre).join(' · ')}</Rotulo>}
  </span>
);

const TITULAR =
  'font-serif-title font-bold leading-snug transition-colors group-hover:text-[#3d5a22] dark:group-hover:text-lime-400';
const FOTO = 'object-cover transition-transform duration-700 group-hover:scale-[1.06]';

/** Abre el año: fotografía ancha y el titular debajo. */
const Destacada: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group block max-w-3xl">
    {hayFoto(p.imageUrl) && (
      <span className="mb-3.5 block overflow-hidden rounded-lg bg-[#3d5a22]/10">
        <img src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 1024px) 792px, (min-width: 640px) 94vw, 88vw')} alt="" loading="lazy" className={`aspect-16/9 w-full ${FOTO}`} />
      </span>
    )}
    <Antetitulo p={p} pueblos={pueblos} />
    <h3 className={`mt-1.5 text-[1.35rem] sm:text-[1.55rem] ${TITULAR}`}>
      {sinPrefijoMancomunidad(p.title)}
    </h3>
    {sinFirmaDuplicada(p.subtitle, p.author) && (
      <p className="mt-2 font-news-body text-[15px] leading-relaxed text-zinc-700 line-clamp-2 dark:text-zinc-400">
        {sinFirmaDuplicada(p.subtitle, p.author)}
      </p>
    )}
  </a>
);

/**
 * La celda de la rejilla. TODAS iguales, y ahí está la armonía.
 *
 * El titular va recortado a tres líneas y la miniatura tiene medida fija, así
 * que todas las celdas miden casi lo mismo y las filas de la rejilla cierran a
 * la par. Con el titular libre y una entradilla debajo, cada celda salía de un
 * alto y la rejilla se veía dentada.
 *
 * Sin entradilla a propósito: en un archivo de sesenta piezas lo que se busca
 * es reconocer un titular, no leer un resumen. La entradilla se queda para la
 * pieza que abre el año, que es la única que se presenta.
 *
 * Y cuando no hay fotografía no se deja el hueco ni se cambia de forma: el
 * texto ocupa la celda entera. Antes esto partía la fila en dos y era la
 * principal causa de que el patrón no se repitiera nunca igual.
 */
const Compacta: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group flex items-start gap-3.5">
    <span className="min-w-0 flex-1">
      <Antetitulo p={p} pueblos={pueblos} />
      <h3 className={`mt-1.5 text-[17px] line-clamp-3 ${TITULAR}`}>
        {sinPrefijoMancomunidad(p.title)}
      </h3>
    </span>
    {hayFoto(p.imageUrl) && (
      <span className="block shrink-0 overflow-hidden rounded-md bg-[#3d5a22]/10">
        <img src={p.imageUrl} {...propsDeFoto(p.imageUrl, '136px')} alt="" loading="lazy" className={`h-[4.5rem] w-24 ${FOTO}`} />
      </span>
    )}
  </a>
);

/* ── Los tramos ─────────────────────────────────────────────────────────── */

interface Tramo {
  anio: number;
  /** La que abre el año. Falta sólo en el primer tramo. */
  abre: ArticuloEnPortada | null;
  resto: ArticuloEnPortada[];
}

/**
 * Agrupa por año.
 *
 * El primer tramo NO lleva pieza que abra: encima está ya la apertura de la
 * sección a toda página, y dos piezas grandes seguidas se leen como un error de
 * maqueta.
 */
function enTramos(piezas: ArticuloEnPortada[]): Tramo[] {
  // Los años, del más reciente al más antiguo; dentro, el orden de la redacción.
  const tramos: Tramo[] = agruparPorPeriodo(piezas, (p) => String(anioDe(p.publishedAt))).map(
    ({ clave, piezas: delAnio }) => ({ anio: Number(clave), abre: null, resto: delAnio })
  );

  return tramos.map((t, i) =>
    i === 0 || t.resto.length === 0
      ? t
      : { anio: t.anio, abre: t.resto[0], resto: t.resto.slice(1) }
  );
}

export const SeccionAgricultura: React.FC<Props> = ({
  piezas,
  municipios,
  nombreSeccion,
  descripcion,
}) => {
  const [pueblo, setPueblo] = useState<string | null>(null);

  const todas = useMemo(
    () => [...piezas].sort(porOrdenEditorial),
    [piezas]
  );

  const de = useCallback(
    (p: ArticuloEnPortada) => municipios[p.slug] ?? [],
    [municipios]
  );

  /* El índice se calcula sobre TODAS: si saliera de lo filtrado, al elegir un
     pueblo se quedaría con ése solo y no habría manera de volver. */
  const pueblos = useMemo(() => {
    const cuenta = new Map<string, { nombre: string; n: number }>();
    for (const p of todas) {
      for (const m of de(p)) {
        const previo = cuenta.get(m.slug);
        cuenta.set(m.slug, { nombre: m.nombre, n: (previo?.n ?? 0) + 1 });
      }
    }
    return [...cuenta.entries()].sort(
      (a, b) => b[1].n - a[1].n || a[1].nombre.localeCompare(b[1].nombre)
    );
  }, [todas, de]);

  const visibles = useMemo(
    () => (pueblo ? todas.filter((p) => de(p).some((m) => m.slug === pueblo)) : todas),
    [todas, pueblo, de]
  );

  /*
    El botón aquí sólo DESTAPA: la lista ya está entera en el navegador porque
    el índice de arriba cuenta sobre ella, y si sólo tuviera media tanda diría
    «Antas 15» y al pulsar saldrían cuatro.

    Va ANTES del return de lista vacía a propósito: un enganche de React no
    puede quedar detrás de un `return`, o al quedarse la sección sin piezas
    cambiaría el número de enganches entre un pintado y otro y React se rompe.
    Por eso recibe `visibles.slice(1)` en vez de `resto`, que se calcula más
    abajo: es la misma lista, la de después de la pieza que abre.
  */
  const { visibles: aLaVista, restantes, mas, reiniciar } = useReveladas(
    visibles.slice(1),
    POR_TANDA
  );
  /* Al cambiar de filtro se vuelve a la primera tanda. */
  React.useEffect(reiniciar, [pueblo, reiniciar]);

  /* Lo que sigue también son enganches de React: van antes del return de
     lista vacía por lo mismo que `useReveladas`. */
  /*
    El hilo se corta por años y el año se marca en el cauce.

    Arranca en cero para que la PRIMERA fila lleve también su marca. Arrancó
    con el año de la pieza que abre, por no repetirlo, y el resultado fue que
    todo el tramo de 2026 —veintiuna piezas— bajaba sin etiquetar y la primera
    marca que se veía era «2025», a media página: parecía que ahí empezaba el
    archivo. Si el cauce se corta por años, el primer tramo también es un año.
  */
  /* La cascada, agrupada por años. Se recalcula entera en cada pulsación del
     botón en vez de ir añadiendo al final: así el reparto depende SÓLO de la
     lista y de cuántas hay destapadas, y no puede desincronizarse. */
  const tramos = useMemo(() => enTramos(aLaVista), [aLaVista]);

  /*
    Los huecos centrales, los mismos que reparte la portada.

    Hasta ahora este archivo sólo llevaba los raíles laterales, así que en
    escritorio ancho quedaban dos columnas de publicidad y el centro entero sin
    una sola inserción —y en pantallas estrechas, donde los raíles no caben, la
    sección no enseñaba ni un anuncio en sesenta piezas—.

    Se reparten sobre las CELDAS de las rejillas, no sobre los años: hay cuatro
    o cinco años y sesenta piezas, así que contando por años saldrían tres
    anuncios en toda la página y todos en los cortes.

    `maximo` es cuántas campañas centrales hay cargadas: si no hay ninguna, no
    se coloca nada y la cascada baja limpia.
  */
  const unidadesCentrales = useUnidadesCentrales();
  const totalCeldas = tramos.reduce((n, t) => n + t.resto.length, 0);
  const posicionesCentrales = useMemo(
    () =>
      calcularPosiciones(totalCeldas, {
        ...REGLAS_CASCADA,
        maximo: unidadesCentrales.length,
      }),
    [totalCeldas, unidadesCentrales.length]
  );

  if (visibles.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay piezas en esta sección.
      </p>
    );
  }

  const [abre] = visibles;
  const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;
  const nombrePueblo = pueblos.find(([s]) => s === pueblo)?.[1].nombre;

  /* Cuenta las celdas al pintarlas, para saber tras cuál va cada anuncio. */
  let contador = 0;

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera: el mismo orden que en Opinión y la Mancomunidad */}
        <header className="border-b border-[#3d5a22]/25 pb-5 dark:border-lime-200/20">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#3d5a22] dark:text-lime-400">
            <Sprout className="h-4 w-4" aria-hidden="true" />
            Campo y agua
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {pueblo ? (
            <p className="mt-3 font-news-body text-sm text-zinc-700 dark:text-zinc-400">
              Piezas de <span className="font-bold">{nombrePueblo}</span>
            </p>
          ) : (
            descripcion && (
              <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-700 dark:text-zinc-400">
                {descripcion}
              </p>
            )
          )}
        </header>

        {/* La pieza que abre, con su fotografía a toda página y el titular
            debajo. El recorte se ensancha a 2:1 en sobremesa para que la
            imagen mande sin tapar el resto de la sección. */}
        <article className="border-b border-[#3d5a22]/15 py-8 dark:border-lime-200/10">
          <a href={enlace(abre)} className="group block">
            {hayFoto(abre.imageUrl) && (
              <span className="mb-5 block w-full max-w-5xl overflow-hidden rounded-xl bg-[#3d5a22]/10 shadow-[0_18px_44px_-28px_rgba(61,90,34,0.6)] ring-1 ring-[#3d5a22]/10 dark:ring-lime-200/10">
                <img
                  src={abre.imageUrl} {...propsDeFoto(abre.imageUrl, '(min-width: 1024px) 1024px, (min-width: 640px) 96vw, 92vw')}
                  alt=""
                  fetchPriority="high"
                  className="aspect-16/9 w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.02] sm:aspect-[2.2/1] lg:aspect-[2.5/1]"
                />
              </span>
            )}
            <span className="block max-w-4xl">
              <Rotulo>
                {de(abre).length > 0 ? de(abre).map((m) => m.nombre).join(' · ') : 'Comarca'}
              </Rotulo>
              <h2 className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.13] transition-colors group-hover:text-[#3d5a22] dark:group-hover:text-lime-400 sm:text-[2.2rem] lg:text-[2.5rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-3 font-news-body text-base leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {new Date(abre.publishedAt).toLocaleDateString('es-ES', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'Europe/Madrid',
                })}
              </span>
            </span>
          </a>
        </article>

        {/* Índice de municipios */}
        {pueblos.length > 1 && (
          <nav aria-label="Pueblos" className="border-b border-[#3d5a22]/15 py-5 dark:border-lime-200/10">
            <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#3d5a22]/70 dark:text-lime-400/70">
              Pueblos
            </p>
            <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
              {pueblos.map(([slug, { nombre, n }]) => {
                const activo = pueblo === slug;
                return (
                  <li key={slug}>
                    <button
                      type="button"
                      onClick={() => setPueblo(activo ? null : slug)}
                      aria-pressed={activo}
                      className={`flex items-baseline gap-1.5 border-b transition-colors ${
                        activo
                          ? 'border-[#3d5a22] text-[#3d5a22] dark:border-lime-400 dark:text-lime-400'
                          : 'border-transparent hover:border-[#3d5a22]/40 dark:hover:border-lime-400/40'
                      }`}
                    >
                      <span className="font-serif-title text-[15px] font-bold">{nombre}</span>
                      <span className="font-mono text-[10px] tabular-nums text-zinc-500">{n}</span>
                    </button>
                  </li>
                );
              })}
              {pueblo && (
                <li>
                  <button
                    type="button"
                    onClick={() => setPueblo(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 underline underline-offset-4 hover:text-[#3d5a22] dark:hover:text-lime-400"
                  >
                    Ver todas
                  </button>
                </li>
              )}
            </ul>
          </nav>
        )}

        {/*
          El hilo. La acequia baja por la izquierda y cada AÑO cuelga de ella
          por su compuerta.

          El nudo va ahora una vez por año y no una por pieza. Con sesenta
          puntitos bajando por el cauce, el hilo dejaba de leerse como un hilo y
          pasaba a ser una lista con viñetas: lo que se quería marcar —que el
          archivo va en orden y que el orden es la información— quedaba
          enterrado bajo el propio marcado.
        */}
        <ol className="ml-1 border-l-2 border-[#3d5a22]/25 pl-5 sm:pl-8 dark:border-lime-200/20">
          {tramos.map((tramo, indiceTramo) => (
            <li
              key={`${tramo.anio}-${indiceTramo}`}
              className="relative border-b border-[#3d5a22]/12 pt-8 pb-9 last:border-b-0 dark:border-lime-200/8"
            >
              {/* Compuerta: el nudo macizo que parte el cauce por años */}
              <span
                className="absolute -left-[calc(1.25rem+5px)] top-[calc(2rem+3px)] h-2 w-2 rounded-full bg-[#3d5a22] sm:-left-[calc(2rem+5px)] dark:bg-lime-400"
                aria-hidden="true"
              />
              <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] tabular-nums text-[#3d5a22] dark:text-lime-400">
                {tramo.anio}
              </p>

              {tramo.abre && (
                <div className="mt-5">
                  <Destacada p={tramo.abre} pueblos={de(tramo.abre)} href={enlace(tramo.abre)} />
                </div>
              )}

              {/*
                La rejilla del año: dos columnas, todas las celdas iguales.

                `gap-y` generoso y `items-start`: las celdas miden casi lo mismo
                porque el titular va recortado y la miniatura es de medida fija,
                pero una de tres líneas frente a una de dos deja un desnivel que
                sin aire entre filas se ve como un descuadre.
              */}
              {tramo.resto.length > 0 && (
                <div className="mt-6 grid grid-cols-1 items-start gap-x-8 gap-y-6 sm:grid-cols-2">
                  {tramo.resto.map((x) => {
                    const numero = contador++;
                    const tocaAnuncio = posicionesCentrales.includes(numero + 1);

                    return (
                      <React.Fragment key={x.id}>
                        <Compacta p={x} pueblos={de(x)} href={enlace(x)} />

                        {/*
                          El anuncio ocupa las dos columnas y se cuela como una
                          celda más de la rejilla. Sacarlo fuera obligaría a
                          cerrar la rejilla, poner el anuncio y abrir otra, y
                          entonces las columnas de arriba y las de abajo dejarían
                          de alinearse entre sí.
                        */}
                        {tocaAnuncio && (
                          <div className="py-2 sm:col-span-2">
                            <AdCentralUnidad indice={posicionesCentrales.indexOf(numero + 1)} />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ol>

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
