import React, { useMemo, useState } from 'react';
import { Sprout } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { MostrarMas, usarReveladas, POR_TANDA } from './MostrarMas';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { calcularPosiciones, REGLAS_CASCADA } from '../lib/adPlacement';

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
 *   · El índice es por MUNICIPIO, como en la Mancomunidad, porque aquí el
 *     dato lo sostiene: cuarenta y una de las piezas llevan pueblo —Antas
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
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });

const anioDe = (iso: string) => new Date(iso).getFullYear();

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

interface PiezaProps {
  p: ArticuloEnPortada;
  pueblos: MunicipioAgro[];
  href: string;
}

const Antetitulo: React.FC<PiezaProps> = ({ p, pueblos }) => (
  <span className="flex flex-wrap items-baseline gap-x-2.5">
    <span className="font-mono text-[10px] uppercase tracking-wide tabular-nums text-zinc-500">
      {fechaCorta(p.publishedAt)}
    </span>
    {pueblos.length > 0 && <Rotulo>{pueblos.map((m) => m.nombre).join(' · ')}</Rotulo>}
  </span>
);

const TITULAR =
  'font-serif-title font-bold leading-snug transition-colors group-hover:text-[#3d5a22] dark:group-hover:text-lime-400';
const ENTRADILLA = 'font-news-body leading-relaxed text-zinc-700 dark:text-zinc-400';
const FOTO = 'object-cover transition-transform duration-700 group-hover:scale-[1.06]';

/** Abre un año: fotografía ancha y el titular debajo, a cuerpo grande. */
const Destacada: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group block">
    <span className="mb-3.5 block max-w-3xl overflow-hidden rounded-lg bg-[#3d5a22]/10">
      <img src={p.imageUrl} alt="" loading="lazy" className={`aspect-16/9 w-full ${FOTO}`} />
    </span>
    <span className="block max-w-3xl">
      <Antetitulo p={p} pueblos={pueblos} href={href} />
      <h3 className={`mt-1.5 text-[1.4rem] sm:text-[1.6rem] ${TITULAR}`}>
        {sinPrefijoMancomunidad(p.title)}
      </h3>
      {sinFirmaDuplicada(p.subtitle, p.author) && (
        <p className={`mt-2 text-[15px] line-clamp-2 ${ENTRADILLA}`}>
          {sinFirmaDuplicada(p.subtitle, p.author)}
        </p>
      )}
    </span>
  </a>
);

/** Fotografía mediana a un lado y el texto al otro. El escalón intermedio. */
const Media: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group flex flex-col gap-4 sm:flex-row sm:items-start">
    <span className="block shrink-0 overflow-hidden rounded-lg bg-[#3d5a22]/10 sm:w-56">
      <img src={p.imageUrl} alt="" loading="lazy" className={`aspect-4/3 w-full ${FOTO}`} />
    </span>
    <span className="min-w-0 flex-1">
      <Antetitulo p={p} pueblos={pueblos} href={href} />
      <h3 className={`mt-1.5 text-lg sm:text-xl ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
      {sinFirmaDuplicada(p.subtitle, p.author) && (
        <p className={`mt-1.5 text-sm line-clamp-2 ${ENTRADILLA}`}>
          {sinFirmaDuplicada(p.subtitle, p.author)}
        </p>
      )}
    </span>
  </a>
);

/** Dos en paralelo, con la foto arriba. Rompe la lectura en vertical. */
const Tarjeta: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group block">
    <span className="mb-2.5 block overflow-hidden rounded-lg bg-[#3d5a22]/10">
      <img src={p.imageUrl} alt="" loading="lazy" className={`aspect-16/10 w-full ${FOTO}`} />
    </span>
    <Antetitulo p={p} pueblos={pueblos} href={href} />
    <h3 className={`mt-1.5 text-base ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
  </a>
);

/** La fila de siempre: texto a la izquierda y miniatura a la derecha. */
const Compacta: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group flex items-start gap-4">
    <span className="min-w-0 flex-1">
      <Antetitulo p={p} pueblos={pueblos} href={href} />
      <h3 className={`mt-1.5 text-lg sm:text-xl ${TITULAR}`}>{sinPrefijoMancomunidad(p.title)}</h3>
      {sinFirmaDuplicada(p.subtitle, p.author) && (
        <p className={`mt-1.5 text-sm line-clamp-2 ${ENTRADILLA}`}>
          {sinFirmaDuplicada(p.subtitle, p.author)}
        </p>
      )}
    </span>
    <span className="block shrink-0 overflow-hidden rounded-md bg-[#3d5a22]/10">
      <img src={p.imageUrl} alt="" loading="lazy" className={`h-16 w-16 sm:h-24 sm:w-32 ${FOTO}`} />
    </span>
  </a>
);

/**
 * Sólo titular, sin fotografía.
 *
 * Es donde caen las piezas que no traen imagen —en vez de dejar un hueco gris
 * del tamaño de un titular— y de paso da respiro: en una cascada de sesenta
 * piezas, una fila que pesa cero cada pocas es lo que evita que el archivo se
 * lea como un muro.
 */
const Breve: React.FC<PiezaProps> = ({ p, pueblos, href }) => (
  <a href={href} className="group block">
    <Antetitulo p={p} pueblos={pueblos} href={href} />
    <h3 className={`mt-1 text-base sm:text-[17px] ${TITULAR}`}>
      {sinPrefijoMancomunidad(p.title)}
    </h3>
  </a>
);

/* ── El ritmo de la cascada ─────────────────────────────────────────────── */

/**
 * Las cinco formas en que se puede pintar una pieza del archivo.
 *
 * El hilo estaba bien —la acequia con el año marcado en el cauce es lo que
 * distingue a esta sección— pero después de la apertura eran treinta filas
 * IDÉNTICAS. Un archivo así se hojea y se abandona: no hay ningún punto donde
 * el ojo se pare, porque todas las piezas se presentan con el mismo peso.
 */
type Forma = 'destacada' | 'media' | 'par' | 'compacta' | 'breve';

interface Fila {
  forma: Forma;
  piezas: ArticuloEnPortada[];
}

/**
 * El ciclo que se repite dentro de cada año.
 *
 * Va como datos y no como maqueta: reafinar el archivo es editar este array, y
 * no hay que tocar ningún JSX. Suma siete piezas por vuelta, y no importa que
 * un año no llegue a completarla: las filas que se quedan sin piezas se caen.
 */
const RITMO: Array<{ forma: Forma; cuantas: number }> = [
  { forma: 'compacta', cuantas: 2 },
  { forma: 'media', cuantas: 1 },
  { forma: 'par', cuantas: 2 },
  { forma: 'compacta', cuantas: 2 },
];

/**
 * Agrupa por año y reparte las formas dentro de cada tramo.
 *
 * EL AÑO ES LA UNIDAD, y ésa es la idea de todo esto. Esta sección no es una
 * sucesión de noticias sueltas: es un pleito largo —el agua— que se cuenta
 * midiendo el tiempo que pasa, y los propios titulares lo dicen («14 años
 * después de ser inaugurada», «cumple dos años de letargo»). Si el año es lo
 * que da sentido al archivo, el año tiene que ser lo que ordena la maqueta.
 *
 * Por eso cada tramo ABRE CON UNA PIEZA GRANDE: el cambio de año deja de ser
 * una etiqueta pequeña en el cauce y pasa a ser un acontecimiento visual.
 *
 * Salvo en el primer tramo, que sigue el ciclo desde el principio: encima ya
 * está la apertura de la sección a toda página, y dos piezas grandes seguidas
 * se leerían como un error de maqueta.
 *
 * Y una pieza sin fotografía nunca va en una forma que la pida: quedaría un
 * hueco gris del tamaño de un titular. Cae a `breve`, que además da respiro.
 */
function enTramos(
  piezas: ArticuloEnPortada[],
  conFoto: (p: ArticuloEnPortada) => boolean
): Array<{ anio: number; filas: Fila[] }> {
  const tramos: Array<{ anio: number; filas: Fila[] }> = [];

  for (const p of piezas) {
    const anio = anioDe(p.publishedAt);
    if (tramos.length === 0 || tramos[tramos.length - 1].anio !== anio) {
      tramos.push({ anio, filas: [] });
    }
    /* Se acumulan primero y se reparten después: la forma de una pieza depende
       de su posición dentro del año, que no se sabe hasta tenerlo entero. */
    const tramo = tramos[tramos.length - 1];
    (tramo as { pendientes?: ArticuloEnPortada[] }).pendientes ??= [];
    (tramo as { pendientes?: ArticuloEnPortada[] }).pendientes!.push(p);
  }

  return tramos.map((tramo, indiceTramo) => {
    const cola = [...((tramo as { pendientes?: ArticuloEnPortada[] }).pendientes ?? [])];
    const filas: Fila[] = [];

    const tomar = (cuantas: number, forma: Forma) => {
      const trozo = cola.splice(0, cuantas);
      if (trozo.length === 0) return;
      /* Sin foto no hay forma con foto. Se parte la fila en las que la tienen
         y las que no, en vez de descartar la pieza o dejar el hueco. */
      const conImagen = trozo.filter(conFoto);
      const sinImagen = trozo.filter((x) => !conFoto(x));
      if (conImagen.length > 0) filas.push({ forma, piezas: conImagen });
      if (sinImagen.length > 0) filas.push({ forma: 'breve', piezas: sinImagen });
    };

    if (indiceTramo > 0 && cola.length > 0) tomar(1, 'destacada');

    let paso = 0;
    while (cola.length > 0) {
      const { forma, cuantas } = RITMO[paso % RITMO.length];
      tomar(cuantas, forma);
      paso += 1;
    }

    return { anio: tramo.anio, filas };
  });
}

export const SeccionAgricultura: React.FC<Props> = ({
  piezas,
  municipios,
  nombreSeccion,
  descripcion,
}) => {
  const [pueblo, setPueblo] = useState<string | null>(null);

  const todas = useMemo(
    () => [...piezas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [piezas]
  );

  const de = (p: ArticuloEnPortada) => municipios[p.slug] ?? [];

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
  }, [todas, municipios]);

  const visibles = useMemo(
    () => (pueblo ? todas.filter((p) => de(p).some((m) => m.slug === pueblo)) : todas),
    [todas, pueblo, municipios]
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
  const { visibles: aLaVista, restantes, mas, reiniciar } = usarReveladas(
    visibles.slice(1),
    POR_TANDA
  );
  /* Al cambiar de filtro se vuelve a la primera tanda. */
  React.useEffect(reiniciar, [pueblo, reiniciar]);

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

  /*
    El hilo se corta por años y el año se marca en el cauce.

    Arranca en cero para que la PRIMERA fila lleve también su marca. Arrancó
    con el año de la pieza que abre, por no repetirlo, y el resultado fue que
    todo el tramo de 2026 —veintiuna piezas— bajaba sin etiquetar y la primera
    marca que se veía era «2025», a media página: parecía que ahí empezaba el
    archivo. Si el cauce se corta por años, el primer tramo también es un año.
  */
  /*
    La cascada, repartida en tramos de año con su ritmo dentro.

    Se recalcula entera en cada pulsación del botón en lugar de ir añadiendo al
    final: así el reparto depende SÓLO de la lista y de cuántas hay destapadas,
    y no puede desincronizarse. Son treinta piezas más por pulsación sobre una
    lista de sesenta; el coste no se nota.
  */
  const tramos = useMemo(() => enTramos(aLaVista, (x) => hayFoto(x.imageUrl)), [aLaVista]);

  /*
    Los huecos centrales, los mismos que reparte la portada.

    Hasta ahora este archivo sólo llevaba los raíles laterales, así que en
    escritorio ancho quedaban dos columnas de publicidad y el centro entero sin
    una sola inserción —y en pantallas estrechas, donde los raíles no caben, la
    sección no enseñaba ni un anuncio en sesenta piezas—.

    `maximo` es cuántas campañas centrales hay cargadas: si no hay ninguna, no
    se coloca nada y la cascada baja limpia.
  */
  const unidadesCentrales = useUnidadesCentrales();
  const totalFilas = tramos.reduce((n, t) => n + t.filas.length, 0);
  const posicionesCentrales = useMemo(
    () =>
      calcularPosiciones(totalFilas, {
        ...REGLAS_CASCADA,
        maximo: unidadesCentrales.length,
      }),
    [totalFilas, unidadesCentrales.length]
  );

  /* Cuenta las filas al pintarlas, para saber tras cuál va cada anuncio. */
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
                  src={abre.imageUrl}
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
                })}
              </span>
            </span>
          </a>
        </article>

        {/* Índice de municipios */}
        {pueblos.length > 1 && (
          <nav className="border-b border-[#3d5a22]/15 py-5 dark:border-lime-200/10">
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
          El hilo. La acequia es el borde izquierdo de la lista y cada pieza
          cuelga de ella por su nudo; el año va marcado en el cauce.

          Dentro del cauce, el archivo ya no baja en filas idénticas: cada año
          abre con una pieza grande y luego alterna formas. El año es la unidad
          porque el año es lo que esta sección está contando.
        */}
        <ol className="ml-1 border-l-2 border-[#3d5a22]/25 pt-2 pl-5 sm:pl-8 dark:border-lime-200/20">
          {tramos.map((tramo, indiceTramo) => (
            <React.Fragment key={`${tramo.anio}-${indiceTramo}`}>
              <li className="relative pt-7 pb-1">
                {/* Compuerta: el nudo macizo que parte el cauce por años */}
                <span
                  className="absolute -left-[calc(1.25rem+5px)] top-[calc(1.75rem+2px)] h-2 w-2 rounded-full bg-[#3d5a22] sm:-left-[calc(2rem+5px)] dark:bg-lime-400"
                  aria-hidden="true"
                />
                <span className="font-mono text-xs font-bold uppercase tracking-[0.22em] tabular-nums text-[#3d5a22] dark:text-lime-400">
                  {tramo.anio}
                </span>
              </li>

              {tramo.filas.map((fila, indiceFila) => {
                const numero = contador++;
                const tocaAnuncio = posicionesCentrales.includes(numero + 1);

                return (
                  <React.Fragment key={`${indiceTramo}-${indiceFila}`}>
                    <li className="relative border-b border-[#3d5a22]/12 py-5 last:border-b-0 dark:border-lime-200/8">
                      {/* Nudo de la pieza: hueco, para que la compuerta del año mande */}
                      <span
                        className="absolute -left-[calc(1.25rem+4px)] top-[1.9rem] h-1.5 w-1.5 rounded-full bg-[#eaf0dc] ring-2 ring-[#3d5a22]/40 sm:-left-[calc(2rem+4px)] dark:bg-[#151b0f] dark:ring-lime-200/30"
                        aria-hidden="true"
                      />

                      {fila.forma === 'par' ? (
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-7">
                          {fila.piezas.map((x) => (
                            <Tarjeta key={x.id} p={x} pueblos={de(x)} href={enlace(x)} />
                          ))}
                        </div>
                      ) : fila.forma === 'breve' ? (
                        <div className="space-y-3.5">
                          {fila.piezas.map((x) => (
                            <Breve key={x.id} p={x} pueblos={de(x)} href={enlace(x)} />
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-6">
                          {fila.piezas.map((x) => {
                            const comunes = { p: x, pueblos: de(x), href: enlace(x) };
                            if (fila.forma === 'destacada') return <Destacada key={x.id} {...comunes} />;
                            if (fila.forma === 'media') return <Media key={x.id} {...comunes} />;
                            return <Compacta key={x.id} {...comunes} />;
                          })}
                        </div>
                      )}
                    </li>

                    {/*
                      La publicidad central va DENTRO del cauce, como un tramo
                      más. Sacarla fuera obligaría a cortar la acequia y volver
                      a empezarla debajo, y el hilo partido en cinco trozos deja
                      de leerse como un hilo.
                    */}
                    {tocaAnuncio && (
                      <li className="py-6">
                        <AdCentralUnidad indice={posicionesCentrales.indexOf(numero + 1)} />
                      </li>
                    )}
                  </React.Fragment>
                );
              })}
            </React.Fragment>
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
