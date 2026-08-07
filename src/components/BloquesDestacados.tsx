import React from 'react';
import { ArrowRight, Camera, Quote } from 'lucide-react';
import {
  fechaCorta,
  iniciales,
  type BloqueDestacado,
  type PiezaDestacada,
} from '../lib/destacados';

/**
 * Los cuatro bloques con peso editorial propio de la portada.
 *
 * Cada uno lleva su fondo y su maquetación a propósito: el encargo es que se
 * note que son secciones distintas e importantes, y repetir la parrilla de
 * cuatro miniaturas con otro color de título no consigue eso.
 *
 * Las piezas enlazan a su página en vez de abrir el modal: son contenido
 * propio y su ficha es la que tiene que posicionar en Google.
 */

interface BloqueProps {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

/**
 * Entrecomilla el titular de una entrevista, salvo que ya venga entrecomillado.
 *
 * Muchos titulares de entrevista se publican ya con la cita dentro —«"Estamos
 * muy satisfechos…"»— y añadir otro par de comillas encima daba un doble
 * comillado feo.
 */
function comillasSiHacenFalta(titulo: string): string {
  return /^["“«'']/.test(titulo.trim()) ? titulo : `«${titulo}»`;
}

export const BloqueDestacadoPortada: React.FC<BloqueProps> = ({ bloque, piezas }) => {
  if (piezas.length === 0) {
    /*
      Sin contenido hay dos salidas: no pintar nada —una banda de color con un
      hueco dentro llama la atención sobre lo que falta— o pintar sólo el
      rótulo, que anuncia la sección sin fingir que ya tiene material.
    */
    return bloque.mostrarVacio ? <SoloRotulo bloque={bloque} /> : null;
  }

  switch (bloque.variante) {
    case 'mancomunidad':
      return <Mancomunidad bloque={bloque} piezas={piezas} />;
    case 'entrevistas':
      return <Entrevistas bloque={bloque} piezas={piezas} />;
    case 'opinion':
      return <Opinion bloque={bloque} piezas={piezas} />;
    case 'fiestas':
      return <Fiestas bloque={bloque} piezas={piezas} />;
    default:
      return null;
  }
};

/**
 * Banda de sólo rótulo, para una sección anunciada pero todavía sin contenido.
 *
 * Azul liso y tipografía grande: nada de tarjetas vacías ni de «próximamente»,
 * que envejecen mal. Enlaza a su archivo, así que el día que haya material se
 * llega desde aquí.
 */
const SoloRotulo: React.FC<{ bloque: BloqueDestacado }> = ({ bloque }) => (
  <Banda className="bg-brand-600 dark:bg-brand-700 text-white">
    <a href={`/seccion/${bloque.slug}`} className="group block text-center py-6 sm:py-10">
      {bloque.antetitulo && (
        <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-white/70">
          {bloque.antetitulo}
        </p>
      )}
      <h2 className="mt-2 font-serif-title text-3xl sm:text-5xl font-black leading-[1.05] group-hover:text-white/85 transition-colors">
        {bloque.titulo}
      </h2>
      {bloque.subtitulo && (
        <p className="mt-3 text-sm sm:text-base font-medium tracking-wide text-white/75">
          {bloque.subtitulo}
        </p>
      )}
    </a>
  </Banda>
);

/**
 * Envoltura común.
 *
 * En móvil sale de los márgenes de la columna (-mx-4) para tocar los bordes de
 * la pantalla: una banda de color con franjas blancas a los lados no se lee
 * como una sección, se lee como una tarjeta suelta.
 */
const Banda: React.FC<{
  className: string;
  children: React.ReactNode;
}> = ({ className, children }) => (
  <section className={`-mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden ${className}`}>
    <div className="px-4 sm:px-7 py-7 sm:py-9">{children}</div>
  </section>
);

/** Cabecera de banda: antetítulo, título, subtítulo y enlace al archivo. */
const CabeceraBanda: React.FC<{
  bloque: BloqueDestacado;
  /** Clases de color, que cambian con el fondo de cada banda. */
  colorAntetitulo: string;
  colorTitulo: string;
  colorSubtitulo: string;
  colorEnlace: string;
  colorLinea: string;
}> = ({ bloque, colorAntetitulo, colorTitulo, colorSubtitulo, colorEnlace, colorLinea }) => (
  <header className={`mb-6 pb-4 border-b ${colorLinea}`}>
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        {bloque.antetitulo && (
          <p className={`text-[11px] font-bold uppercase tracking-[0.3em] ${colorAntetitulo}`}>
            {bloque.antetitulo}
          </p>
        )}
        <h2
          className={`mt-1 font-serif-title text-2xl sm:text-[2.1rem] font-black leading-[1.05] ${colorTitulo}`}
        >
          {bloque.titulo}
        </h2>
        {bloque.subtitulo && (
          <p className={`mt-1.5 text-sm font-medium ${colorSubtitulo}`}>{bloque.subtitulo}</p>
        )}
      </div>

      <a
        href={`/seccion/${bloque.slug}`}
        className={`shrink-0 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest transition-opacity hover:opacity-70 ${colorEnlace}`}
      >
        Ver todo <ArrowRight className="w-3.5 h-3.5" />
      </a>
    </div>
  </header>
);

/* ------------------------------------------------------------------ */
/* Mancomunidad — institucional: azul corporativo y jerarquía sobria.  */
/* ------------------------------------------------------------------ */

const Mancomunidad: React.FC<BloqueProps> = ({ bloque, piezas }) => {
  const [principal, ...resto] = piezas;

  return (
    <Banda className="bg-[#003c86] dark:bg-[#00224d] text-white">
      <CabeceraBanda
        bloque={bloque}
        colorAntetitulo="text-sky-300"
        colorTitulo="text-white"
        colorSubtitulo="text-sky-100/80"
        colorEnlace="text-sky-200"
        colorLinea="border-white/25"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        <a href={principal.href} className="lg:col-span-7 group block">
          {principal.imagen && (
            <div className="overflow-hidden rounded-lg aspect-16/9 bg-white/10 mb-4">
              <img
                src={principal.imagen}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              />
            </div>
          )}
          <h3 className="font-serif-title text-xl sm:text-2xl font-bold leading-snug group-hover:text-sky-200 transition-colors">
            {principal.titulo}
          </h3>
          {principal.entradilla && (
            <p className="mt-2 font-news-body text-[15px] text-sky-50/75 leading-relaxed line-clamp-3">
              {principal.entradilla}
            </p>
          )}
          <p className="mt-3 text-[11px] font-mono uppercase tracking-wide text-sky-200/70">
            {fechaCorta(principal.fecha)}
          </p>
        </a>

        {resto.length > 0 && (
          <ol className="lg:col-span-5 lg:border-l lg:border-white/20 lg:pl-8 divide-y divide-white/15">
            {resto.slice(0, 4).map((pieza, indice) => (
              <li key={pieza.id} className="py-3.5 first:pt-0 last:pb-0">
                <a href={pieza.href} className="group flex gap-3.5">
                  {/*
                    Numeración correlativa: refuerza que es un sumario
                    institucional y no una parrilla de noticias sueltas.
                  */}
                  <span
                    className="shrink-0 font-mono text-sm font-bold text-sky-300/60 pt-0.5"
                    aria-hidden="true"
                  >
                    {String(indice + 2).padStart(2, '0')}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-serif-title text-[15px] font-bold leading-snug group-hover:text-sky-200 transition-colors">
                      {pieza.titulo}
                    </span>
                    <span className="mt-1 block text-[11px] font-mono uppercase text-sky-200/60">
                      {fechaCorta(pieza.fecha)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Banda>
  );
};

/* ------------------------------------------------------------------ */
/* Entrevistas — revista: negro, retrato vertical y titular como cita. */
/* ------------------------------------------------------------------ */

const Entrevistas: React.FC<BloqueProps> = ({ bloque, piezas }) => {
  const [principal, ...resto] = piezas;

  return (
    <Banda className="bg-zinc-900 dark:bg-black text-white relative">
      {/*
        Comilla decorativa enorme y recortada por el borde. Es lo que hace que
        el bloque se lea como una entrevista antes incluso de leer el título.
      */}
      <Quote
        className="pointer-events-none absolute -top-6 right-2 w-40 h-40 text-white/[0.04] rotate-180"
        aria-hidden="true"
      />

      <div className="relative">
        <CabeceraBanda
          bloque={bloque}
          colorAntetitulo="text-brand-500"
          colorTitulo="text-white"
          colorSubtitulo="text-zinc-400"
          colorEnlace="text-zinc-400"
          colorLinea="border-zinc-700"
        />

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center">
          {principal.imagen && (
            <a href={principal.href} className="md:col-span-4 group block">
              {/* Retrato vertical: la proporción del género. */}
              <div className="overflow-hidden rounded-lg aspect-4/5 bg-zinc-800">
                <img
                  src={principal.imagen}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500"
                />
              </div>
            </a>
          )}

          <div className={principal.imagen ? 'md:col-span-8' : 'md:col-span-12'}>
            {principal.autor && (
              <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-500">
                {principal.autor}
                <span className="h-px flex-1 bg-zinc-700" />
              </p>
            )}
            <a href={principal.href} className="group block mt-3">
              <h3 className="font-serif-title text-2xl sm:text-[2rem] font-black leading-[1.15] group-hover:text-brand-500 transition-colors">
                {comillasSiHacenFalta(principal.titulo)}
              </h3>
            </a>
            {principal.entradilla && (
              <p className="mt-3 font-news-body text-[15px] text-zinc-400 leading-relaxed line-clamp-3">
                {principal.entradilla}
              </p>
            )}
            <p className="mt-3 text-[11px] font-mono uppercase text-zinc-500">
              {fechaCorta(principal.fecha)}
            </p>
          </div>
        </div>

        {resto.length > 0 && (
          <ul className="mt-8 pt-6 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-5">
            {resto.slice(0, 3).map((pieza) => (
              <li key={pieza.id}>
                <a href={pieza.href} className="group flex items-center gap-3">
                  <span className="shrink-0 w-12 h-12 rounded-full overflow-hidden bg-zinc-800 grid place-items-center">
                    {pieza.imagen ? (
                      <img
                        src={pieza.imagen}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500"
                      />
                    ) : (
                      <span className="text-[11px] font-bold text-zinc-500">
                        {iniciales(pieza.autor)}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    {pieza.autor && (
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-brand-500 truncate">
                        {pieza.autor}
                      </span>
                    )}
                    {/*
                      Sin `block`: `line-clamp` necesita fijar el display él
                      mismo, y con `block` al lado gana el segundo que salga en
                      la hoja de estilos, así que el recorte no se aplicaba y
                      los titulares largos ocupaban cinco líneas.
                    */}
                    <span className="font-serif-title text-sm font-bold leading-snug line-clamp-2 group-hover:text-brand-500 transition-colors">
                      {pieza.titulo}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Banda>
  );
};

/* ------------------------------------------------------------------ */
/* Opinión — papel: crema, columnas con filete y titulares en cursiva. */
/* ------------------------------------------------------------------ */

const Opinion: React.FC<BloqueProps> = ({ bloque, piezas }) => (
  <Banda className="bg-[#f4ecdd] dark:bg-[#1b1813] text-zinc-900 dark:text-zinc-100 ring-1 ring-inset ring-amber-900/10 dark:ring-amber-100/10">
    <CabeceraBanda
      bloque={bloque}
      colorAntetitulo="text-amber-800 dark:text-amber-500"
      colorTitulo="text-zinc-900 dark:text-zinc-50"
      colorSubtitulo="text-zinc-600 dark:text-zinc-400"
      colorEnlace="text-amber-800 dark:text-amber-500"
      colorLinea="border-amber-900/25 dark:border-amber-100/20"
    />

    {/*
      Columnas separadas por filete vertical, como la página de opinión de un
      diario en papel. En móvil el filete pasa a ser horizontal.
    */}
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-amber-900/15 dark:divide-amber-100/10">
      {piezas.slice(0, 3).map((pieza) => (
        <li key={pieza.id} className="py-5 first:pt-0 sm:py-0 sm:px-6 sm:first:pl-0 sm:last:pr-0">
          <a href={pieza.href} className="group block">
            <div className="flex items-center gap-3">
              <span className="shrink-0 w-11 h-11 rounded-full overflow-hidden bg-amber-900/10 dark:bg-amber-100/10 grid place-items-center ring-1 ring-amber-900/15 dark:ring-amber-100/15">
                {pieza.imagen ? (
                  <img src={pieza.imagen} alt="" loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <span className="font-serif-title text-sm font-black text-amber-900/70 dark:text-amber-500/80">
                    {iniciales(pieza.autor)}
                  </span>
                )}
              </span>
              <span className="min-w-0">
                {/*
                  Sin recorte: una firma cortada a mitad («J. A. Sáez C…») se
                  lee como un fallo. Cabe en dos líneas y se acabó.
                */}
                <span className="text-[11px] font-bold uppercase tracking-[0.15em] leading-tight text-amber-900 dark:text-amber-500 line-clamp-2">
                  {pieza.autor ?? 'Redacción'}
                </span>
                <span className="block text-[10px] font-mono uppercase text-zinc-500">
                  {fechaCorta(pieza.fecha)}
                </span>
              </span>
            </div>

            {/* Cursiva: la convención tipográfica del artículo de opinión. */}
            <h3 className="mt-3 font-serif-title text-lg font-bold italic leading-snug group-hover:text-amber-800 dark:group-hover:text-amber-500 transition-colors">
              {pieza.titulo}
            </h3>
            {pieza.entradilla && (
              <p className="mt-2 font-news-body text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                {pieza.entradilla}
              </p>
            )}
          </a>
        </li>
      ))}
    </ul>
  </Banda>
);

/* ------------------------------------------------------------------ */
/* Fiestas — reportaje gráfico: degradado cálido y mosaico de fotos.   */
/* ------------------------------------------------------------------ */

const Fiestas: React.FC<BloqueProps> = ({ bloque, piezas }) => {
  const [principal, ...resto] = piezas;

  // El azul oscuro del degradado va literal: la paleta de marca llega al 700.
  return (
    <Banda className="bg-linear-to-br from-amber-500 via-rose-600 to-brand-700 dark:from-amber-800 dark:via-rose-900 dark:to-[#00224d] text-white">
      <CabeceraBanda
        bloque={bloque}
        colorAntetitulo="text-amber-100"
        colorTitulo="text-white"
        colorSubtitulo="text-white/85"
        colorEnlace="text-white"
        colorLinea="border-white/30"
      />

      {/*
        Mosaico asimétrico: la pieza principal ocupa cuatro celdas y el resto
        la rodean. Es lo que distingue un reportaje gráfico de una lista de
        noticias con foto.
      */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <FotoFiesta pieza={principal} destacada />
        {resto.slice(0, 4).map((pieza) => (
          <FotoFiesta key={pieza.id} pieza={pieza} />
        ))}
      </div>
    </Banda>
  );
};

const FotoFiesta: React.FC<{ pieza: PiezaDestacada; destacada?: boolean }> = ({
  pieza,
  destacada = false,
}) => (
  <a
    href={pieza.href}
    className={`group relative block overflow-hidden rounded-xl bg-black/25 ${
      destacada ? 'col-span-2 row-span-2 aspect-square lg:aspect-auto' : 'aspect-square'
    }`}
  >
    {pieza.imagen ? (
      <img
        src={pieza.imagen}
        alt=""
        loading="lazy"
        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      />
    ) : (
      <span className="absolute inset-0 grid place-items-center text-white/40">
        <Camera className="w-8 h-8" aria-hidden="true" />
      </span>
    )}

    {/*
      Velo oscuro sólo en la mitad inferior: sin él el titular blanco se pierde
      sobre las zonas claras de una foto de fiesta, que suelen ser muchas.
    */}
    <span className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-black/85 via-black/45 to-transparent" />

    <span className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
      <span
        className={`font-serif-title font-bold leading-snug drop-shadow-sm ${
          destacada ? 'text-lg sm:text-2xl line-clamp-3' : 'text-[13px] line-clamp-2'
        }`}
      >
        {pieza.titulo}
      </span>
      <span className="mt-1 block text-[10px] font-mono uppercase text-white/70">
        {fechaCorta(pieza.fecha)}
      </span>
    </span>
  </a>
);
