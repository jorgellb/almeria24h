import React, { useCallback, useMemo, useState } from 'react';
import { Landmark } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { MostrarMas, useReveladas, POR_TANDA } from './MostrarMas';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';

/**
 * La Mancomunidad: el archivo de la sección con maqueta propia.
 *
 * Hereda la identidad que la banda de portada ya le dio —azul institucional,
 * emblema, apertura panorámica con el titular sobre la foto— y la extiende con
 * lo que el contenido pide.
 *
 * Porque leyendo las 27 piezas se ve que esto no es actualidad institucional
 * seca: es patrimonio y territorio. La Edad de Bronce en Antas, Celia Viñas en
 * el Levante, el naufragio del Trenton frente al Pozo del Esparto, los primeros
 * pobladores de Vera. Son crónicas de los pueblos de la comarca.
 *
 * De ahí las dos decisiones propias:
 *
 *   · El MUNICIPIO es el antetítulo de cada pieza. Una mancomunidad es una
 *     asociación de municipios; ordenar su archivo por pueblo no es un adorno,
 *     es su propia lógica. Y se puede pulsar para ver sólo los de ese pueblo,
 *     igual que en Opinión se pulsa una firma.
 *   · Los titulares pierden el «Mancomunidad » con el que empiezan todos. Es un
 *     resto de cómo se etiquetaban en WordPress, y repetir el nombre de la
 *     sección en cada titular DENTRO de la sección es ruido: se lee catorce
 *     veces la misma palabra antes que cualquier información.
 *
 * Las 27 llevan fotografía, así que aquí la imagen sí puede mandar —al revés
 * que en Opinión, donde nueve no la tenían y la maqueta se apoya en la firma.
 */

export interface Municipio {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Municipios de cada pieza, por slug. Los calcula la página de sección. */
  municipios: Record<string, Municipio[]>;
  nombreSeccion: string;
  descripcion?: string | null;
}

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });

/** Antetítulo: emblema y municipio, o el nombre de la sección si no lo tiene. */
const Antetitulo: React.FC<{ municipios: Municipio[]; claro?: boolean }> = ({
  municipios,
  claro,
}) => (
  <span
    className={`flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] ${
      claro ? 'text-sky-200/90' : 'text-[#003c86] dark:text-sky-300'
    }`}
  >
    <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
    {municipios.length > 0 ? municipios.map((m) => m.nombre).join(' · ') : 'Mancomunidad'}
  </span>
);

export const SeccionMancomunidad: React.FC<Props> = ({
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
    return [...cuenta.entries()].sort((a, b) => b[1].n - a[1].n || a[1].nombre.localeCompare(b[1].nombre));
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

  const posicionesCentrales = useAnunciosDeSeccion(aLaVista.length);

  /* Los tramos en que se parte el archivo: uno por cada anuncio que toca, y el
     resto al final. Cada uno se pinta como una rejilla independiente. */
  const tramos = useMemo(() => {
    const grupos: { piezas: typeof aLaVista; anuncio: number | null }[] = [];
    let actual: typeof aLaVista = [];

    aLaVista.forEach((p, i) => {
      actual.push(p);
      if (posicionesCentrales.includes(i + 1)) {
        grupos.push({ piezas: actual, anuncio: posicionesCentrales.indexOf(i + 1) });
        actual = [];
      }
    });

    if (actual.length > 0) grupos.push({ piezas: actual, anuncio: null });
    return grupos;
  }, [aLaVista, posicionesCentrales]);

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

  return (
    <div className="text-white">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera institucional */}
        <header className="border-b border-white/25 pb-5">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-sky-300">
            <Landmark className="h-4 w-4" aria-hidden="true" />
            Municipios del Levante
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {pueblo ? (
            <p className="mt-3 font-news-body text-sm text-sky-100/80">
              Piezas de <span className="font-bold">{nombrePueblo}</span>
            </p>
          ) : (
            descripcion && (
              <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-sky-100/80">
                {descripcion}
              </p>
            )
          )}
        </header>

        {/* Apertura panorámica, con el titular sobre la foto */}
        <article className="py-8">
          <a
            href={enlace(abre)}
            className="group relative block aspect-16/9 overflow-hidden rounded-xl bg-white/10 sm:aspect-21/9"
          >
            {abre.imageUrl && (
              <img
                src={abre.imageUrl} {...propsDeFoto(abre.imageUrl, '(min-width: 1024px) 1248px, (min-width: 640px) 96vw, 92vw')}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
            )}
            {/* Velo desde abajo: el titular blanco necesita fondo propio. */}
            <span className="absolute inset-0 bg-linear-to-t from-[#001b3d] via-[#001b3d]/75 to-transparent" />

            <span className="absolute inset-x-0 bottom-0 max-w-3xl p-5 sm:p-7">
              <Antetitulo municipios={de(abre)} claro />
              <h2 className="mt-2 font-serif-title text-xl font-bold leading-[1.15] drop-shadow-sm transition-colors group-hover:text-sky-200 sm:text-3xl">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              <span className="mt-2.5 block font-mono text-[11px] uppercase tracking-wide text-sky-200/80">
                {fechaCorta(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/* Índice de municipios */}
        {pueblos.length > 1 && (
          <nav className="border-y border-white/20 py-5">
            <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-sky-300/70">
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
                          ? 'border-sky-300 text-sky-200'
                          : 'border-transparent text-white hover:border-white/50'
                      }`}
                    >
                      <span className="font-serif-title text-[15px] font-bold">{nombre}</span>
                      <span className="font-mono text-[10px] tabular-nums text-sky-200/70">{n}</span>
                    </button>
                  </li>
                );
              })}
              {pueblo && (
                <li>
                  <button
                    type="button"
                    onClick={() => setPueblo(null)}
                    className="font-mono text-[10px] uppercase tracking-[0.18em] text-sky-200/70 underline underline-offset-4 hover:text-sky-200"
                  >
                    Ver todas
                  </button>
                </li>
              )}
            </ul>
          </nav>
        )}

        {/*
          El archivo. Relleno uniforme y margen negativo en la lista: nada de
          excepciones por índice, que fue lo que descuadró la rejilla de Opinión.
        */}
        {/*
          LA LISTA SE PARTE EN TRAMOS, y cada tramo es su propia rejilla.

          Los bordes de estas celdas se dibujan con reglas por posición
          —`nth-child(2n)`, `nth-child(3n+1)`…—, así que meter un anuncio como
          una celda más correría todas las cuentas y descuadraría el archivo de
          ahí para abajo. Es lo que avisa el comentario de arriba que ya pasó
          una vez en Opinión.

          Cerrando la rejilla y abriendo otra, el contador vuelve a empezar y
          cada tramo cuadra por su cuenta. El anuncio va entre las dos, que es
          además donde no parte ninguna fila.
        */}
        {tramos.map((tramo, iTramo) => (
        <React.Fragment key={iTramo}>
        <ul className="grid grid-cols-1 sm:-mx-4 sm:grid-cols-2 lg:grid-cols-3">
          {tramo.piezas.map((p) => {
            const entradilla = sinFirmaDuplicada(p.subtitle, p.author);
            return (
              <li
                key={p.id}
                className="border-white/15 px-0 py-7 [&:not(:first-child)]:border-t sm:px-4 sm:[&:nth-child(-n+2)]:border-t-0 sm:[&:nth-child(2n)]:border-l lg:[&:nth-child(-n+3)]:border-t-0 lg:[&:nth-child(3n)]:border-l lg:[&:nth-child(3n+1)]:border-l-0 lg:[&:nth-child(3n+2)]:border-l"
              >
                <a href={enlace(p)} className="group block">
                  <span className="block overflow-hidden rounded-lg bg-white/10">
                    <img
                      src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 1024px) 816px, (min-width: 640px) 95vw, 190vw')}
                      alt=""
                      loading="lazy"
                      className="aspect-3/2 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  </span>

                  <span className="mt-3.5 block">
                    <Antetitulo municipios={de(p)} claro />
                  </span>

                  <h3 className="mt-2 font-serif-title text-xl font-bold leading-snug transition-colors group-hover:text-sky-200">
                    {sinPrefijoMancomunidad(p.title)}
                  </h3>

                  {entradilla && (
                    <p className="mt-2.5 font-news-body text-sm leading-relaxed text-sky-50/70 line-clamp-3">
                      {entradilla}
                    </p>
                  )}

                  <span className="mt-2.5 block font-mono text-[10px] uppercase tracking-wide text-sky-200/70">
                    {fechaCorta(p.publishedAt)}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>

        {tramo.anuncio !== null && (
          <div className="py-7">
            <AdCentralUnidad indice={tramo.anuncio} />
          </div>
        )}
        </React.Fragment>
        ))}

        <MostrarMas
          restantes={restantes}
          conCifra
          onMas={mas}
          className="border-white/45 text-white hover:bg-white hover:text-[#003c86]"
        />
      </div>
    </div>
  );
};
