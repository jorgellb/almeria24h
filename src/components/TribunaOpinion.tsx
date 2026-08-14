import React, { useMemo } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';

/**
 * La tribuna: el archivo de Opinión con maqueta propia.
 *
 * Aquí la fotografía manda tanto como la firma. La primera versión era casi
 * sólo tipografía —el argumento era que una tribuna se lee, no se mira— y la
 * página quedaba austera y sin gancho. Con 34 de las 43 columnas ilustradas,
 * esconder las fotos era desaprovechar el material que ya existe.
 *
 * Lo que sí se conserva de aquella idea es que la FIRMA no es un pie de página:
 * va sobre la foto, en un medallón que monta sobre el borde de la imagen, que
 * es el recurso de revista de toda la vida. El lector de un diario local sigue
 * a Clemente Flores o a Pérez Tornell, y tiene que verlos.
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
 * para que las firmas de verdad no queden enterradas bajo la cabecera.
 */
const ES_LA_CASA = /^(editor\s+)?actualidad\s+almanzora$/i;
const nombreDeFirma = (autor?: string) =>
  !autor || ES_LA_CASA.test(autor.trim()) ? 'Redacción' : autor.trim();

/**
 * Las que no traen foto no se pintan con el marcador genérico.
 *
 * Nueve de las cuarenta y tres no tienen imagen, y repetir el mismo dibujo de
 * relleno nueve veces en una rejilla parece un error del programa. En su lugar
 * llevan una tarjeta tipográfica: iniciales grandes sobre el crema. Se lee como
 * una decisión, no como un hueco.
 */
const RESPALDO = '/img/placeholder-almeria.svg';
const sinFoto = (url?: string) => !url || url === RESPALDO;

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

const Medallon: React.FC<{ nombre: string; tam?: 'sm' | 'md' | 'lg' }> = ({
  nombre,
  tam = 'md',
}) => {
  const medidas =
    tam === 'lg' ? 'h-20 w-20 text-2xl' : tam === 'sm' ? 'h-10 w-10 text-xs' : 'h-14 w-14 text-base';
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-[#f4ecdd] ring-2 ring-[#f4ecdd] dark:bg-[#231f19] dark:ring-[#231f19] ${medidas}`}
      aria-hidden="true"
    >
      <span className="grid h-full w-full place-items-center rounded-full bg-amber-900/10 dark:bg-amber-100/10">
        <span className="font-serif-title font-black text-amber-900/75 dark:text-amber-500/85">
          {iniciales(nombre)}
        </span>
      </span>
    </span>
  );
};

export const TribunaOpinion: React.FC<Props> = ({ piezas, nombreSeccion, descripcion }) => {
  const ordenadas = useMemo(
    () => [...piezas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [piezas]
  );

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

  const [abierta, ...resto] = ordenadas;
  const enlaceDe = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

  return (
    <div className="bg-[#f4ecdd] text-zinc-900 dark:bg-[#1b1813] dark:text-zinc-100">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Cabecera */}
        <header className="mb-10 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-amber-800 dark:text-amber-500">
            Tribuna
          </p>
          <h1 className="mt-2 font-serif-title text-5xl font-black leading-none sm:text-6xl">
            {nombreSeccion}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl font-serif-title text-lg italic leading-snug text-zinc-700 dark:text-zinc-300">
            {descripcion ??
              'Las firmas de la comarca. Lo que se opina aquí es de quien lo firma, no del periódico.'}
          </p>
          <span className="mx-auto mt-6 block h-px w-24 bg-amber-900/30 dark:bg-amber-100/25" />
        </header>

        {/* La columna que abre: foto grande a un lado */}
        <article className="mb-14">
          <a href={enlaceDe(abierta)} className="group grid gap-6 md:grid-cols-2 md:gap-10">
            <span className="relative block overflow-hidden rounded-2xl bg-amber-900/5 shadow-sm ring-1 ring-amber-900/10 dark:ring-amber-100/10">
              {sinFoto(abierta.imageUrl) ? (
                <span className="grid aspect-[4/3] w-full place-items-center bg-amber-900/[0.07] dark:bg-amber-100/[0.06]">
                  <span className="font-serif-title text-7xl font-black text-amber-900/25 dark:text-amber-500/25">
                    {iniciales(nombreDeFirma(abierta.author))}
                  </span>
                </span>
              ) : (
                <img
                  src={abierta.imageUrl}
                  alt=""
                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              )}
            </span>

            <span className="flex flex-col justify-center">
              <span className="flex items-center gap-3">
                <Medallon nombre={nombreDeFirma(abierta.author)} tam="lg" />
                <span>
                  <span className="block text-sm font-bold uppercase tracking-[0.18em] text-amber-800 dark:text-amber-500">
                    {nombreDeFirma(abierta.author)}
                  </span>
                  <time
                    dateTime={abierta.publishedAt}
                    className="block text-xs uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
                  >
                    {fechaCorta(abierta.publishedAt)}
                  </time>
                </span>
              </span>

              <h2 className="mt-4 font-serif-title text-3xl font-black leading-[1.08] transition-colors group-hover:text-amber-900 dark:group-hover:text-amber-400 sm:text-[2.5rem]">
                {abierta.title}
              </h2>

              {abierta.subtitle && (
                <p className="mt-3 font-serif-title text-lg italic leading-relaxed text-zinc-700 dark:text-zinc-300 line-clamp-4">
                  {abierta.subtitle}
                </p>
              )}
            </span>
          </a>
        </article>

        {/* Índice de firmas */}
        {firmas.length > 1 && (
          <section className="mb-12 border-y border-amber-900/20 py-5 dark:border-amber-100/15">
            <h2 className="mb-4 text-center text-[11px] font-bold uppercase tracking-[0.3em] text-amber-800 dark:text-amber-500">
              Firmas de la tribuna
            </h2>
            <ul className="flex flex-wrap justify-center gap-x-7 gap-y-4">
              {firmas.map(([nombre, n]) => (
                <li key={nombre} className="flex items-center gap-2">
                  <Medallon nombre={nombre} tam="sm" />
                  <span className="leading-tight">
                    <span className="block font-serif-title text-sm font-bold">{nombre}</span>
                    <span className="block text-[10px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                      {n} {n === 1 ? 'columna' : 'columnas'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* La rejilla: tarjeta con foto y el medallón montado sobre ella */}
        <ol className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {resto.map((p) => (
            <li key={p.id}>
              <a href={enlaceDe(p)} className="group block">
                <span className="block overflow-hidden rounded-2xl bg-amber-900/5 shadow-sm ring-1 ring-amber-900/10 dark:ring-amber-100/10">
                  {sinFoto(p.imageUrl) ? (
                    <span className="grid aspect-[4/3] w-full place-items-center bg-amber-900/[0.07] dark:bg-amber-100/[0.06]">
                      <span className="font-serif-title text-6xl font-black text-amber-900/25 dark:text-amber-500/25">
                        {iniciales(nombreDeFirma(p.author))}
                      </span>
                    </span>
                  ) : (
                    <img
                      src={p.imageUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                    />
                  )}
                </span>

                {/*
                  El medallón monta sobre el borde inferior de la foto. Es el
                  recurso de revista de siempre y hace dos cosas a la vez: cose
                  la imagen con el texto y pone la firma donde se ve primero.
                */}
                <span className="-mt-7 flex items-end gap-3 px-3">
                  <Medallon nombre={nombreDeFirma(p.author)} />
                  <span className="pb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-500">
                    {nombreDeFirma(p.author)}
                  </span>
                </span>

                <span className="mt-3 block px-1">
                  <span className="block font-serif-title text-xl font-bold leading-snug transition-colors group-hover:text-amber-900 dark:group-hover:text-amber-400">
                    {p.title}
                  </span>
                  <time
                    dateTime={p.publishedAt}
                    className="mt-1.5 block text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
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
