import React, { useMemo } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';

/**
 * La tribuna: el archivo de Opinión con maqueta propia.
 *
 * Una sección de opinión no se lee como una de noticias, así que no debe
 * pintarse igual. En una noticia manda el hecho y la foto lo cuenta; en una
 * columna manda QUIÉN firma. Los lectores de un diario local siguen a Clemente
 * Flores o a Pérez Tornell, no «lo último de opinión».
 *
 * De ahí las tres decisiones que la separan del resto del portal:
 *
 *   · La firma va delante del titular, no debajo y en gris.
 *   · Casi no hay fotografía. Una tribuna es tipografía; meter una foto de 300
 *     píxeles en cada columna la convierte en una parrilla de noticias con otro
 *     color. Sólo la abierta lleva imagen, y pequeña.
 *   · Las firmas se listan aparte, con cuántas columnas tiene cada una, para
 *     poder seguir a la tuya.
 *
 * El color no se inventa: es el mismo crema del bloque de Opinión de la
 * portada, para que pulsarlo desde allí no cambie de mundo.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
}

/** Iniciales para el medallón. Dos como mucho: tres ya no se leen. */
function iniciales(nombre: string): string {
  const partes = nombre
    .replace(/\b(de|del|la|las|los|y)\b/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return partes.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

/**
 * La casa firma de varias formas —«Actualidad Almanzora», «Editor Actualidad
 * Almanzora»— y en una tribuna eso no es una firma: es el periódico. Se agrupan
 * bajo un mismo nombre para que las firmas de verdad no queden enterradas.
 */
const ES_LA_CASA = /^(editor\s+)?actualidad\s+almanzora$/i;
const nombreDeFirma = (autor?: string) =>
  !autor || ES_LA_CASA.test(autor.trim()) ? 'Redacción' : autor.trim();

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

const Medallon: React.FC<{ nombre: string; grande?: boolean }> = ({ nombre, grande }) => (
  <span
    className={`grid shrink-0 place-items-center rounded-full bg-amber-900/10 ring-1 ring-amber-900/20 dark:bg-amber-100/10 dark:ring-amber-100/15 ${
      grande ? 'h-16 w-16' : 'h-11 w-11'
    }`}
    aria-hidden="true"
  >
    <span
      className={`font-serif-title font-black text-amber-900/70 dark:text-amber-500/80 ${
        grande ? 'text-xl' : 'text-sm'
      }`}
    >
      {iniciales(nombre)}
    </span>
  </span>
);

export const TribunaOpinion: React.FC<Props> = ({ piezas, nombreSeccion, descripcion }) => {
  const ordenadas = useMemo(
    () => [...piezas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [piezas]
  );

  const [abierta, ...resto] = ordenadas;

  /* Las firmas, por número de columnas. Es el índice de la tribuna. */
  const firmas = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of ordenadas) {
      const f = nombreDeFirma(p.author);
      cuenta.set(f, (cuenta.get(f) ?? 0) + 1);
    }
    return [...cuenta.entries()]
      .filter(([nombre]) => nombre !== 'Redacción')
      .sort((a, b) => b[1] - a[1]);
  }, [ordenadas]);

  if (ordenadas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay columnas publicadas.
      </p>
    );
  }

  return (
    <div className="bg-[#f4ecdd] text-zinc-900 dark:bg-[#1b1813] dark:text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Cabecera */}
        <header className="mb-10 border-b border-amber-900/25 pb-6 dark:border-amber-100/20">
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-amber-800 dark:text-amber-500">
            Tribuna
          </p>
          <h1 className="mt-1 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          <p className="mt-3 max-w-2xl font-serif-title text-lg italic leading-snug text-zinc-700 dark:text-zinc-300">
            {descripcion ??
              'Las firmas de la comarca. Lo que se opina aquí es de quien lo firma, no del periódico.'}
          </p>
        </header>

        {/* La columna que abre */}
        <article className="mb-12">
          <a href={abierta.href ?? `/entrada/${abierta.slug}`} className="group block">
            <div className="flex items-start gap-4">
              <Medallon nombre={nombreDeFirma(abierta.author)} grande />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-amber-800 dark:text-amber-500">
                  {nombreDeFirma(abierta.author)}
                </p>
                <h2 className="mt-1 font-serif-title text-3xl font-black leading-[1.1] group-hover:text-amber-900 dark:group-hover:text-amber-400 sm:text-[2.6rem]">
                  {abierta.title}
                </h2>
                <time
                  dateTime={abierta.publishedAt}
                  className="mt-2 block text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
                >
                  {fechaCorta(abierta.publishedAt)}
                </time>
              </div>
            </div>

            {abierta.subtitle && (
              <p className="mt-5 max-w-3xl font-serif-title text-xl italic leading-relaxed text-zinc-800 dark:text-zinc-200">
                {abierta.subtitle}
              </p>
            )}
          </a>
        </article>

        {/* Las firmas de la tribuna */}
        {firmas.length > 1 && (
          <section className="mb-12 border-y border-amber-900/20 py-5 dark:border-amber-100/15">
            <h2 className="mb-4 text-[11px] font-bold uppercase tracking-[0.25em] text-amber-800 dark:text-amber-500">
              Firmas
            </h2>
            <ul className="flex flex-wrap gap-x-6 gap-y-3">
              {firmas.map(([nombre, n]) => (
                <li key={nombre} className="flex items-center gap-2">
                  <Medallon nombre={nombre} />
                  <span className="leading-tight">
                    <span className="block font-serif-title text-base font-bold">{nombre}</span>
                    <span className="block text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                      {n} {n === 1 ? 'columna' : 'columnas'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* El resto, en dos columnas separadas por filetes */}
        <ol className="grid gap-x-10 sm:grid-cols-2">
          {resto.map((p) => (
            <li
              key={p.id}
              className="border-t border-amber-900/15 py-5 first:border-t-0 sm:first:border-t sm:[&:nth-child(-n+2)]:border-t-0 dark:border-amber-100/10"
            >
              <a href={p.href ?? `/entrada/${p.slug}`} className="group flex items-start gap-3">
                <Medallon nombre={nombreDeFirma(p.author)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-amber-800 dark:text-amber-500">
                    {nombreDeFirma(p.author)}
                  </span>
                  <span className="mt-0.5 block font-serif-title text-xl font-bold leading-tight group-hover:text-amber-900 dark:group-hover:text-amber-400">
                    {p.title}
                  </span>
                  <time
                    dateTime={p.publishedAt}
                    className="mt-1 block text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
                  >
                    {fechaCorta(p.publishedAt)}
                  </time>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
