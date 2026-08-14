import React, { useMemo } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';

/**
 * La tribuna: el archivo de Opinión con maqueta propia.
 *
 * El objetivo es que parezca la página de opinión de un periódico, no una
 * parrilla de tarjetas. La diferencia está en el vocabulario:
 *
 *   · Nada de esquinas redondeadas, sombras ni acercamientos al pasar. Eso es
 *     lenguaje de aplicación web y es lo que delataba a la versión anterior.
 *     Un diario ordena con FILETES, no con tarjetas flotantes.
 *   · La firma va ENCIMA del titular, en versalitas espaciadas y con su propio
 *     filete corto debajo. Es la convención de la tribuna desde siempre, y pone
 *     el nombre donde el lector lo busca.
 *   · Reglas verticales entre columnas, como las corondeles de una página
 *     impresa.
 *   · Una entradilla destacada en cursiva bajo la columna que abre, que es lo
 *     que invita a entrar.
 *   · Medida de lectura contenida y mucho aire. El lujo en una página de
 *     opinión es el blanco, no el color.
 *
 * El crema y los ámbares son los del bloque de Opinión de la portada, para que
 * pulsar allí y llegar aquí no cambie de mundo.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
}

/**
 * La casa firma de varias formas —«Actualidad Almanzora», «Editor Actualidad
 * Almanzora»— y eso no es una firma: es el periódico. Se agrupa para que las
 * firmas de verdad no queden enterradas bajo la cabecera.
 */
const ES_LA_CASA = /^(editor\s+)?actualidad\s+almanzora$/i;
const nombreDeFirma = (autor?: string) =>
  !autor || ES_LA_CASA.test(autor.trim()) ? 'Redacción' : autor.trim();

/** Las que no traen foto llevan tratamiento tipográfico, no un dibujo de relleno. */
const RESPALDO = '/img/placeholder-almeria.svg';
const sinFoto = (url?: string) => !url || url === RESPALDO;

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

/** Firma en versalitas con su filete: el gesto que marca una tribuna. */
const Firma: React.FC<{ nombre: string; grande?: boolean }> = ({ nombre, grande }) => (
  <span className="block">
    <span
      className={`block font-bold uppercase tracking-[0.2em] text-amber-900 dark:text-amber-500 ${
        grande ? 'text-sm' : 'text-[11px]'
      }`}
    >
      {nombre}
    </span>
    <span
      className={`mt-1.5 block bg-amber-900/40 dark:bg-amber-500/40 ${
        grande ? 'h-[2px] w-10' : 'h-px w-6'
      }`}
    />
  </span>
);

/** Cuando no hay fotografía, la inicial de la firma hace de mancha. */
const SinImagen: React.FC<{ nombre: string; alto: string }> = ({ nombre, alto }) => (
  <span
    className={`grid w-full place-items-center border border-amber-900/15 bg-amber-900/[0.05] dark:border-amber-100/10 dark:bg-amber-100/[0.04] ${alto}`}
  >
    <span className="font-serif-title text-6xl font-black text-amber-900/20 dark:text-amber-500/20">
      {nombre.trim()[0]?.toUpperCase() ?? '·'}
    </span>
  </span>
);

export const TribunaOpinion: React.FC<Props> = ({ piezas, nombreSeccion, descripcion }) => {
  const ordenadas = useMemo(
    () => [...piezas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [piezas]
  );

  const firmas = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of ordenadas) cuenta.set(nombreDeFirma(p.author), (cuenta.get(nombreDeFirma(p.author)) ?? 0) + 1);
    return [...cuenta.entries()]
      .filter(([n]) => n !== 'Redacción')
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [ordenadas]);

  if (ordenadas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay columnas publicadas.
      </p>
    );
  }

  const [abre, ...resto] = ordenadas;
  const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

  return (
    <div className="bg-[#f4ecdd] text-zinc-900 dark:bg-[#1b1813] dark:text-zinc-100">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
        {/* Rótulo de la sección: filete doble, como una cabecera impresa */}
        <header className="mb-12">
          <div className="border-b-[3px] border-amber-900/70 pb-2 dark:border-amber-500/60">
            <h1 className="font-serif-title text-[2.75rem] font-black uppercase leading-none tracking-tight sm:text-6xl">
              {nombreSeccion}
            </h1>
          </div>
          <div className="mt-[3px] border-b border-amber-900/40 dark:border-amber-500/30" />
          {descripcion && (
            <p className="mt-4 max-w-2xl font-serif-title text-lg italic leading-snug text-zinc-700 dark:text-zinc-300">
              {descripcion}
            </p>
          )}
        </header>

        {/* La columna que abre */}
        <article className="mb-14 grid gap-8 lg:grid-cols-12 lg:gap-12">
          <a href={enlace(abre)} className="group contents">
            <span className="lg:col-span-7">
              {sinFoto(abre.imageUrl) ? (
                <SinImagen nombre={nombreDeFirma(abre.author)} alto="aspect-[16/10]" />
              ) : (
                <img
                  src={abre.imageUrl}
                  alt=""
                  className="aspect-[16/10] w-full border border-amber-900/10 object-cover dark:border-amber-100/10"
                />
              )}
            </span>

            <span className="flex flex-col justify-center lg:col-span-5">
              <Firma nombre={nombreDeFirma(abre.author)} grande />
              <h2 className="mt-4 font-serif-title text-[2rem] font-black leading-[1.06] transition-colors group-hover:text-amber-900 dark:group-hover:text-amber-400 sm:text-[2.5rem]">
                {abre.title}
              </h2>
              {abre.subtitle && (
                <p className="mt-4 border-l-2 border-amber-900/30 pl-4 font-serif-title text-lg italic leading-relaxed text-zinc-700 dark:border-amber-500/30 dark:text-zinc-300 line-clamp-4">
                  {abre.subtitle}
                </p>
              )}
              <time
                dateTime={abre.publishedAt}
                className="mt-5 block text-[11px] uppercase tracking-[0.18em] text-zinc-500"
              >
                {fecha(abre.publishedAt)}
              </time>
            </span>
          </a>
        </article>

        {/* Índice de firmas: una línea de nombres, como el sumario de un diario */}
        {firmas.length > 1 && (
          <nav className="mb-14 border-y border-amber-900/25 py-4 dark:border-amber-100/15">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.3em] text-amber-900/60 dark:text-amber-500/60">
              Firmas
            </p>
            <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
              {firmas.map(([nombre, n]) => (
                <li key={nombre} className="flex items-baseline gap-1.5">
                  <span className="font-serif-title text-[15px] font-bold">{nombre}</span>
                  <span className="text-[11px] tabular-nums text-zinc-500">{n}</span>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/*
          El resto, en columnas separadas por corondeles. `divide-x` sólo a
          partir de sm: en el móvil no hay columnas que separar y la línea
          quedaría suelta.
        */}
        <ol className="grid gap-y-10 sm:grid-cols-2 sm:gap-x-8 sm:divide-x sm:divide-amber-900/15 lg:grid-cols-3 dark:sm:divide-amber-100/10">
          {resto.map((p, i) => (
            <li
              key={p.id}
              className={`sm:px-8 ${i % 2 === 0 ? 'sm:pl-0' : 'sm:pr-0'} lg:[&:nth-child(3n+1)]:pl-0 lg:[&:nth-child(3n)]:pr-0`}
            >
              <a href={enlace(p)} className="group block">
                {sinFoto(p.imageUrl) ? (
                  <SinImagen nombre={nombreDeFirma(p.author)} alto="aspect-[3/2]" />
                ) : (
                  <img
                    src={p.imageUrl}
                    alt=""
                    loading="lazy"
                    className="aspect-[3/2] w-full border border-amber-900/10 object-cover dark:border-amber-100/10"
                  />
                )}

                <span className="mt-4 block">
                  <Firma nombre={nombreDeFirma(p.author)} />
                </span>

                <h3 className="mt-3 font-serif-title text-[1.375rem] font-bold leading-[1.15] transition-colors group-hover:text-amber-900 dark:group-hover:text-amber-400">
                  {p.title}
                </h3>

                <time
                  dateTime={p.publishedAt}
                  className="mt-2.5 block text-[10px] uppercase tracking-[0.18em] text-zinc-500"
                >
                  {fecha(p.publishedAt)}
                </time>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
