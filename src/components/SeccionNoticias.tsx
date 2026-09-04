import React, { useMemo } from 'react';
import { Newspaper } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { MostrarMas, usarTandas, POR_TANDA } from './MostrarMas';
import { tintaDe } from '../lib/paletaSeccion';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';

/**
 * Noticias: la hemeroteca y el índice del diario.
 *
 * Esta sección no es un tema, es el CAJÓN: 1.252 de las 1.507 entradas
 * publicadas llevan la categoría «noticias», el 83% del periódico, y además
 * está marcada como general, así que su archivo muestra toda la actualidad y
 * no sólo lo suyo. Diseñarla como las otras seis —un color, un asunto, una
 * maqueta temática— sería mentir sobre lo que es.
 *
 * De ahí las tres decisiones, que no se parecen a las de ninguna otra sección:
 *
 *   · EL FONDO ES NEUTRO. Darle un color propio sería apropiarse del de otra
 *     sección, porque aquí sale todo mezclado. El color lo ponen los
 *     distintivos de cada pieza: cada una lleva el de la parte del diario a la
 *     que pertenece, con la tinta que ya tiene esa sección. Es el único sitio
 *     donde saber de qué sección es una noticia es información y no ruido; en
 *     Agricultura, poner «Agricultura» en cada fila sería repetir la cabecera.
 *
 *   · EL ÍNDICE LLEVA, NO FILTRA, y sus números son los del ARCHIVO ENTERO,
 *     no los de lo que hay cargado. Es la diferencia importante: aquí se
 *     cargan unos cientos de piezas de mil doscientas, así que un filtro en el
 *     navegador enseñaría «Garrucha 154» y luego mostraría las pocas que
 *     hubieran entrado en la ventana. Eso ya pasó una vez en la cabecera y
 *     acabó en «No hay noticias que coincidan». Cada entrada del índice lleva
 *     a su propia página de sección, que tiene el archivo completo.
 *
 *   · EL LISTADO VA CRONOLÓGICO Y SEGUIDO, sin escalones ni destacadas: quien
 *     entra en «Noticias» viene a ver qué hay de nuevo en el diario, en orden.
 *
 * La tipografía, la de siempre.
 */

export interface EntradaDeIndice {
  slug: string;
  nombre: string;
  /** Piezas publicadas en TODA la base, no en lo que se ha cargado aquí. */
  total: number;
}

export interface TemaDePieza {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Sección de cada pieza, por slug. La resuelve la página. */
  temas: Record<string, TemaDePieza>;
  /** Las secciones del diario, con su recuento real. */
  secciones: EntradaDeIndice[];
  /** Los municipios, con su recuento real. */
  pueblos: EntradaDeIndice[];
  nombreSeccion: string;
  descripcion?: string | null;
  /** Si el servidor guardó más piezas para las siguientes tandas. */
  hayMas?: boolean;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });

/** Un bloque del índice: nombre, recuento y enlace a su archivo completo. */
const Indice: React.FC<{ titulo: string; entradas: EntradaDeIndice[] }> = ({ titulo, entradas }) =>
  entradas.length === 0 ? null : (
    <div>
      <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
        {titulo}
      </p>
      <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
        {entradas.map((e) => (
          <li key={e.slug}>
            <a
              href={`/seccion/${e.slug}`}
              className="flex items-baseline gap-1.5 border-b border-transparent transition-colors hover:border-zinc-400 dark:hover:border-zinc-500"
            >
              <span className={`font-serif-title text-[15px] font-bold ${tintaDe(e.slug)}`}>
                {e.nombre}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">{e.total}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );

export const SeccionNoticias: React.FC<Props> = ({
  piezas,
  temas,
  secciones,
  pueblos,
  nombreSeccion,
  descripcion,
  hayMas: hayMasAlPrincipio,
}) => {
  const {
    piezas: cargadas,
    hayMas,
    cargando,
    mas,
  } = usarTandas('noticias', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(
    () => [...cargadas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [cargadas]
  );

  if (todas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay piezas en esta sección.
      </p>
    );
  }

  const [abre, ...resto] = todas;

  /* La hemeroteca es la única lista larga de esta sección, así que es donde
     va la publicidad central. Sin ella, Noticias —el 83% del periódico— no
     enseñaba ni un banner del carril central a ninguna anchura. */
  const posicionesCentrales = useAnunciosDeSeccion(resto.length);

  /* La sección de una pieza: la que resolvió la página y, si no la trae —las
     ingeridas no están en la tabla de entradas—, la que ya venía puesta. */
  const temaDe = (p: ArticuloEnPortada): TemaDePieza | null => {
    const propio = temas[p.slug];
    if (propio) return propio;
    return p.categoryLabel ? { slug: p.category, nombre: p.categoryLabel } : null;
  };

  const Distintivo: React.FC<{ pieza: ArticuloEnPortada }> = ({ pieza }) => {
    const tema = temaDe(pieza);
    if (!tema) return null;
    return (
      <span
        className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${tintaDe(tema.slug)}`}
      >
        {tema.nombre}
      </span>
    );
  };

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera */}
        <header className="border-b border-zinc-400/40 pb-5 dark:border-zinc-600/40">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-600 dark:text-zinc-400">
            <Newspaper className="h-4 w-4" aria-hidden="true" />
            Todo el diario
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {descripcion && (
            <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-700 dark:text-zinc-400">
              {descripcion}
            </p>
          )}
        </header>

        {/*
          La apertura, a toda página.

          La fotografía ocupa el ancho entero y el titular va DEBAJO, no al
          lado: es lo que hace un diario en su portada y lo que permite que la
          imagen se vea de verdad. Encima del texto se leería peor y obligaría
          a oscurecer la foto justo donde suele estar lo que se quiere ver.

          El recorte se ensancha con la pantalla: 16:9 en el móvil, donde la
          columna es estrecha y la foto cabe de sobra, y hasta 2,5:1 en
          sobremesa. No es capricho. La columna mide unos mil píxeles porque a
          la derecha va el faldón, y un 16:9 ahí son quinientos ochenta de
          alto: sumados a la cabecera dejaban el titular POR DEBAJO del primer
          pantallazo. Se probó a 2:1 y seguía cayéndose. A 2,5:1 la fotografía
          manda y el titular se lee sin bajar.

          El ancho se topa en 1.024 px, que es la anchura MEDIANA del archivo
          de fotografías: la mitad de las mil trescientas no llega ahí, y
          estirarlas más sólo las emborrona.

          Y el encuadre se sube al 38% en vez de centrarse. Un recorte de
          2,5:1 sobre una foto casi cuadrada —el 7% del archivo lo es, y las
          apaisadas de 4:3 no andan lejos— tira con más de la mitad del alto,
          y centrado corta las cabezas: se vio en una entrevista de Lubrín,
          donde el retratado aparecía sin coronilla. Subiendo el encuadre
          entran las caras, y en los paisajes sólo se gana un poco de cielo.
        */}
        <article className="border-b border-zinc-400/25 py-8 dark:border-zinc-600/30">
          <a href={enlace(abre)} className="group block">
            {hayFoto(abre.imageUrl) && (
              <span className="mb-5 block w-full max-w-5xl overflow-hidden rounded-xl bg-zinc-900/10 shadow-[0_18px_44px_-28px_rgba(0,0,0,0.55)] ring-1 ring-black/5 dark:bg-zinc-100/10 dark:ring-white/10">
                <img
                  src={abre.imageUrl}
                  alt=""
                  fetchPriority="high"
                  className="aspect-16/9 w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.02] sm:aspect-[2.2/1] lg:aspect-[2.5/1]"
                />
              </span>
            )}
            {/* El texto se queda en medida de lectura: un titular de 1.200
                píxeles de ancho no se lee, se recorre. */}
            <span className="block max-w-4xl">
              <Distintivo pieza={abre} />
              <h2 className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.12] transition-colors group-hover:text-brand-600 sm:text-[2.2rem] lg:text-[2.5rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-3 font-news-body text-base leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {fechaLarga(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/*
          El índice del diario. Los números son los de la base entera y cada
          uno lleva a su archivo completo; no filtran aquí a propósito.
        */}
        <nav className="grid gap-6 border-b border-zinc-400/25 py-6 lg:grid-cols-[1.3fr_1fr] dark:border-zinc-600/30">
          <Indice titulo="Secciones" entradas={secciones} />
          <Indice titulo="Pueblos" entradas={pueblos} />
        </nav>

        {/* La hemeroteca: seguida y en orden */}
        <ul className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-9">
          {resto.map((p, indice) => {
            const entradilla = sinFirmaDuplicada(p.subtitle, p.author);
            const tocaAnuncio = posicionesCentrales.includes(indice + 1);
            return (
              <React.Fragment key={p.id}>
              <li className="border-b border-zinc-400/20 dark:border-zinc-600/25">
                <a href={enlace(p)} className="group flex items-start gap-4 py-4">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2.5">
                      <Distintivo pieza={p} />
                      <span className="font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                        {fechaCorta(p.publishedAt)}
                      </span>
                    </span>
                    <h3 className="mt-1.5 font-serif-title text-base font-bold leading-snug transition-colors group-hover:text-brand-600">
                      {sinPrefijoMancomunidad(p.title)}
                    </h3>
                    {entradilla && (
                      <p className="mt-1.5 font-news-body text-sm leading-relaxed text-zinc-700 line-clamp-2 dark:text-zinc-400">
                        {entradilla}
                      </p>
                    )}
                  </span>

                  {hayFoto(p.imageUrl) && (
                    <span className="block shrink-0 overflow-hidden rounded-md bg-zinc-900/10 dark:bg-zinc-100/10">
                      <img
                        src={p.imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-16 w-16 object-cover transition-transform duration-700 group-hover:scale-[1.06] sm:h-20 sm:w-28"
                      />
                    </span>
                  )}
                </a>
              </li>

              {/* Cruza las dos columnas: media fila dejaría la rejilla
                  descuadrada de ahí para abajo. */}
              {tocaAnuncio && (
                <li className="py-2 lg:col-span-2">
                  <AdCentralUnidad indice={posicionesCentrales.indexOf(indice + 1)} />
                </li>
              )}
              </React.Fragment>
            );
          })}
        </ul>

        <MostrarMas
          restantes={0}
          hay={hayMas}
          cargando={cargando}
          onMas={mas}
          className="border-zinc-400/60 text-zinc-700 hover:border-zinc-700 hover:text-zinc-900 dark:border-zinc-600 dark:text-zinc-300 dark:hover:border-zinc-400 dark:hover:text-zinc-100"
        />
      </div>
    </div>
  );
};
