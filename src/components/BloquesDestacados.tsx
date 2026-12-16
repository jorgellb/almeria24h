import React from 'react';
import { ArrowRight, BookOpen, Quote } from 'lucide-react';
import { sinFirmaEscrita } from '../lib/firma';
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

const sinTildes = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Quita del arranque de la entradilla la firma, cuando el propio texto la
 * repite.
 *
 * Es costumbre en las columnas: el cuerpo empieza con el nombre del autor y un
 * asterisco. Al sacar la entradilla automáticamente, esa firma acababa
 * duplicada justo debajo de la que ya pinta el bloque.
 *
 * Se corta por longitud sólo si el trozo coincide una vez normalizado; si las
 * tildes hacen que no cuadre, se deja como está antes que cortar de más.
 */
/*
  Se exporta porque la sección de Opinión la reutiliza: comparte la maqueta de
  este bloque y arrastraría el mismo defecto —la firma repetida al principio de
  la entradilla— si tuviera su propia copia.
*/
export function sinFirmaDuplicada(entradilla?: string | null, autor?: string | null): string | null {
  if (!entradilla) return entradilla ?? null;
  // La firma escrita con asterisco («ALFONSO GARCÍA*») se quita aunque no
  // coincida con el usuario de WordPress, que en las columnas casi nunca lo hace.
  const limpia = sinFirmaEscrita(entradilla);
  if (!autor) return limpia;

  const texto = limpia.trimStart();
  const firma = autor.trim();
  if (firma.length === 0 || texto.length <= firma.length) return limpia;

  if (sinTildes(texto.slice(0, firma.length)) !== sinTildes(firma)) return limpia;

  return texto.slice(firma.length).replace(/^[\s*·,:;.\-–—]+/, '') || limpia;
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
    <a href={bloque.enlace ?? `/seccion/${bloque.slug}`} className="group block text-center py-6 sm:py-10">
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
    {/* Más margen interior en pantallas grandes: el que servía a 680px de
        ancho se quedaba estrecho al pasar la banda a más de 1000. */}
    <div className="px-4 sm:px-7 lg:px-9 py-7 sm:py-9 lg:py-10">{children}</div>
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
        href={bloque.enlace ?? `/seccion/${bloque.slug}`}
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

      {/*
        Apertura panorámica con el titular sobre la foto, y debajo una fila de
        cuatro. Antes eran dos columnas —foto a la izquierda, sumario a la
        derecha— y a ancho completo la derecha se quedaba 180px corta: la banda
        acababa con un rectángulo azul vacío. Apilado no puede descuadrar, y la
        apertura gana el ancho entero.
      */}
      <a href={principal.href} className="group block relative overflow-hidden rounded-xl aspect-16/9 sm:aspect-21/9 bg-white/10">
        {principal.imagen && (
          <img
            src={principal.imagen}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
          />
        )}
        {/* Velo desde abajo: el titular blanco necesita fondo propio. */}
        <span className="absolute inset-0 bg-linear-to-t from-[#001b3d] via-[#001b3d]/75 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 max-w-3xl">
          <h3 className="font-serif-title text-xl sm:text-3xl font-bold leading-[1.15] drop-shadow-sm group-hover:text-sky-200 transition-colors">
            {principal.titulo}
          </h3>
          {/*
            `sm:line-clamp-2` y no `sm:block ... line-clamp-2`: el recorte ya
            fija el display por su cuenta, y con `block` al lado ganaba éste y
            la entradilla se iba a tres líneas.
          */}
          {principal.entradilla && (
            <p className="hidden sm:line-clamp-2 mt-2.5 font-news-body text-[15px] text-sky-50/80 leading-relaxed">
              {principal.entradilla}
            </p>
          )}
          <p className="mt-2.5 text-[11px] font-mono uppercase tracking-wide text-sky-200/80">
            {fechaCorta(principal.fecha)}
          </p>
        </div>
      </a>

      {resto.length > 0 && (
        <ol className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-7 gap-y-5">
          {resto.slice(0, 4).map((pieza, indice) => (
            <li key={pieza.id}>
              {/*
                Filete superior y numeración correlativa: dan aire de sumario
                institucional, no de parrilla de noticias sueltas.
              */}
              {/*
                Columna en flexible con la fecha empujada abajo: los titulares
                ocupan dos o tres líneas según el caso, y sin esto las cuatro
                fechas quedaban a distinta altura y la fila parecía descuidada.
              */}
              <a
                href={pieza.href}
                className="group flex h-full flex-col border-t-2 border-sky-300/35 pt-3"
              >
                <span className="font-mono text-xs font-bold text-sky-300/70" aria-hidden="true">
                  {String(indice + 2).padStart(2, '0')}
                </span>

                {/*
                  Miniatura con el mismo tratamiento que la apertura: mismo
                  redondeo y mismo acercamiento al pasar por encima. El hueco se
                  pinta aunque falte la foto —una entrada del panel puede no
                  tenerla— para que las cuatro columnas no se descuadren.
                */}
                <span className="mt-2 block overflow-hidden rounded-lg aspect-16/9 bg-white/10">
                  {pieza.imagen && (
                    <img
                      src={pieza.imagen}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-500"
                    />
                  )}
                </span>

                <span className="mt-2.5 font-serif-title text-[15px] font-bold leading-snug line-clamp-3 group-hover:text-sky-200 transition-colors">
                  {pieza.titulo}
                </span>
                <span className="mt-auto pt-2 block text-[11px] font-mono uppercase text-sky-200/60">
                  {fechaCorta(pieza.fecha)}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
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

        {/*
          `items-stretch` y el retrato en posición absoluta: así la foto se
          estira hasta el alto del texto. Con el texto centrado junto a un
          retrato vertical quedaba un agujero de un palmo bajo el párrafo, que
          a 1036px de ancho cantaba mucho.
        */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-9 items-stretch">
          {principal.imagen && (
            /* La foto lleva al mismo sitio que el titular de al lado: para el
               lector de pantalla y el tabulador basta con ése, y éste sería un
               enlace sin nombre. */
            <a
              href={principal.href}
              aria-hidden="true"
              tabIndex={-1}
              className="md:col-span-5 group relative block overflow-hidden rounded-xl bg-zinc-800 aspect-4/5 md:aspect-auto md:min-h-[340px]"
            >
              <img
                src={principal.imagen}
                alt=""
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700"
              />
            </a>
          )}

          {/* El texto se centra respecto a la foto, que ahora sí mide igual. */}
          <div
            className={`flex flex-col justify-center ${
              principal.imagen ? 'md:col-span-7' : 'md:col-span-12'
            }`}
          >
            {principal.autor && (
              <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-500">
                {principal.autor}
                <span className="h-px flex-1 bg-zinc-700" />
              </p>
            )}
            <a href={principal.href} className="group block mt-3">
              <h3 className="font-serif-title text-2xl sm:text-[2.15rem] font-black leading-[1.12] group-hover:text-brand-500 transition-colors">
                {comillasSiHacenFalta(principal.titulo)}
              </h3>
            </a>
            {principal.entradilla && (
              <p className="mt-4 font-news-body text-[15px] text-zinc-400 leading-relaxed line-clamp-4">
                {principal.entradilla}
              </p>
            )}
            <p className="mt-4 text-[11px] font-mono uppercase text-zinc-500">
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
      {piezas.slice(0, 3).map((pieza) => {
        const entradilla = sinFirmaDuplicada(pieza.entradilla, pieza.autor);

        return (
          <li key={pieza.id} className="py-5 first:pt-0 sm:py-0 sm:px-7 sm:first:pl-0 sm:last:pr-0">
            <a href={pieza.href} className="group block">
              <div className="flex items-center gap-3.5">
                <span className="shrink-0 w-14 h-14 rounded-full overflow-hidden bg-amber-900/10 dark:bg-amber-100/10 grid place-items-center ring-1 ring-amber-900/20 dark:ring-amber-100/15">
                  {pieza.imagen ? (
                    <img
                      src={pieza.imagen}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-serif-title text-base font-black text-amber-900/70 dark:text-amber-500/80">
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
                  <span className="block mt-0.5 text-[10px] font-mono uppercase text-zinc-500">
                    {fechaCorta(pieza.fecha)}
                  </span>
                </span>
              </div>

              {/* Filete bajo la firma: separa el autor de su texto, como en papel. */}
              <span className="block mt-4 mb-3 h-px bg-amber-900/20 dark:bg-amber-100/15" />

              {/* Cursiva: la convención tipográfica del artículo de opinión. */}
              <h3 className="font-serif-title text-xl font-bold italic leading-snug group-hover:text-amber-800 dark:group-hover:text-amber-500 transition-colors">
                {pieza.titulo}
              </h3>
              {entradilla && (
                <p className="mt-2.5 font-news-body text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-4">
                  {entradilla}
                </p>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  </Banda>
);

/* ------------------------------------------------------------------ */
/* Fiestas — los cuadernillos: degradado cálido y portadas en fila.    */
/* ------------------------------------------------------------------ */

/*
  Solo los cuadernillos del gestor, en su orden (15-dic). Las portadas son
  verticales (4:5) y se pintan enteras: recortadas en cuadrado perdían la
  cabecera del cuadernillo. En el móvil se pasan de lado; desde tableta, en
  rejilla de tres y, en el ordenador, de cinco.
*/
const Fiestas: React.FC<BloqueProps> = ({ bloque, piezas }) => (
  <Banda className="bg-linear-to-br from-amber-500 via-rose-600 to-brand-700 dark:from-amber-800 dark:via-rose-900 dark:to-[#00224d] text-white">
    <CabeceraBanda
      bloque={bloque}
      colorAntetitulo="text-amber-100"
      colorTitulo="text-white"
      colorSubtitulo="text-white/85"
      colorEnlace="text-white"
      colorLinea="border-white/30"
    />

    <ul className="-mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 flex sm:grid sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-2 sm:pb-0">
      {piezas.map((pieza) => (
        <li key={pieza.id} className="snap-start shrink-0 w-[42%] sm:w-auto">
          <PortadaCuadernillo pieza={pieza} />
        </li>
      ))}
    </ul>
  </Banda>
);

const PortadaCuadernillo: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => (
  <a
    href={pieza.href}
    target={pieza.nuevaPestana ? '_blank' : undefined}
    rel={pieza.nuevaPestana ? 'noopener' : undefined}
    className="group block"
  >
    <span className="relative block aspect-4/5 overflow-hidden rounded-lg bg-black/25 shadow-lg ring-1 ring-white/20">
      {pieza.imagen ? (
        <img
          src={pieza.imagen}
          alt=""
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-white/40">
          <BookOpen className="w-8 h-8" aria-hidden="true" />
        </span>
      )}
    </span>
    <span className="mt-2 block font-serif-title text-[13px] sm:text-sm font-bold leading-snug line-clamp-2 group-hover:underline">
      {pieza.titulo}
    </span>
    {pieza.etiqueta && (
      <span className="mt-0.5 block text-[10px] font-mono uppercase text-white/75">{pieza.etiqueta}</span>
    )}
  </a>
);
