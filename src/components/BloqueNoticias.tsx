import React, { useState } from 'react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { propsDeFoto } from '../lib/fotos';
import {
  PATRONES_INICIALES,
  PATRONES_POR_PULSACION,
  PATRON_NOTICIAS,
  patronesDeLaPortada,
  type Diseno,
} from '../lib/portadaNoticias';

/**
 * Las noticias de la portada, por fecha, justo debajo de la apertura.
 *
 * Sustituye a «Todas las noticias», que iba al pie (21-dic, el director: «las
 * noticias deben estar agrupadas en un solo bloque»). Qué entra y en qué orden
 * lo decide `noticiasDelBloque` (lib/portadaNoticias.ts); aquí solo se pinta.
 *
 * SIN CABECERA NI RAYAS NEGRAS, Y EN PATRONES (Jorge, 21-dic, 23:25): «quitamos
 * NOTICIAS y su separador negro con ver todo, y empezamos a crear patrones de
 * diseños profesionales diferentes […] muy periodísticos». Cada patrón lleva
 * cinco noticias y su diseño va rotando, como en la portada de un diario: una
 * abridora a lo ancho, tres columnas con filete, dos grandes con breves, y un
 * río de titulares. El título «Noticias» sigue, pero solo para lectores de
 * pantalla y buscadores.
 *
 * Detrás de cada patrón va la unidad central que le toque y, en medio, el
 * anuncio intercalado del móvil; los dos llegan ya decididos por el reparto de
 * la portada (`planDeAnunciosDePortada`), así que pulsar «Mostrar más» no
 * mueve ni repite ninguno.
 *
 * Las medidas van por el ancho del BLOQUE (`@container`), no de la pantalla: con
 * las bandas de publicidad a los lados, a 1.440 px el bloque mide unos 860.
 *
 * Los titulares van ENTEROS (el director: «los titulares no pueden salir
 * cortados»); lo que se recorta, si hace falta, es la entradilla.
 */

const TITULAR = 'font-serif-title font-bold group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors';
const FILETE = 'border-zinc-200 dark:border-zinc-800';

type Sello = 'etiqueta' | 'icono' | 'segun-ancho';

const Foto: React.FC<{ article: ArticuloEnPortada; sizes: string; className: string; sello?: Sello }> = ({
  article,
  sizes,
  className,
  sello = 'etiqueta',
}) => (
  <div className={`relative overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900 ${className}`}>
    <img
      src={article.imageUrl}
      {...propsDeFoto(article.imageUrl, sizes)}
      alt=""
      loading="lazy"
      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
    />
    {/* En la foto pequeña cabe el icono; en la grande, el sello entero. La
        visibilidad va en un envoltorio: el sello trae su propio `display`. */}
    {article.category === SLUG_MANCOMUNIDAD && (
      <>
        {sello !== 'etiqueta' && (
          <span className={`absolute left-1.5 bottom-1.5 ${sello === 'segun-ancho' ? '@xl:hidden' : ''}`}>
            <SelloMancomunidad variante="icono" />
          </span>
        )}
        {sello !== 'icono' && (
          <span className={`absolute left-2 bottom-2 ${sello === 'segun-ancho' ? 'hidden @xl:block' : ''}`}>
            <SelloMancomunidad className="shadow-lg" />
          </span>
        )}
      </>
    )}
  </div>
);

const Antetitulo: React.FC<{ article: ArticuloEnPortada; className?: string }> = ({ article, className = '' }) => (
  <span className={`block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500 ${className}`}>
    {article.categoryLabel}
  </span>
);

const Fecha: React.FC<{ article: ArticuloEnPortada; className?: string }> = ({ article, className = 'mt-1.5' }) => (
  <span className={`block font-mono text-[11px] uppercase text-zinc-500 ${className}`}>{article.fechaCorta}</span>
);

/** La entradilla. `lineas` es la clase entera (`line-clamp-3`): Tailwind solo ve clases escritas. */
const Entradilla: React.FC<{ article: ArticuloEnPortada; lineas: string; className?: string }> = ({
  article,
  lineas,
  className = '',
}) =>
  article.subtitle ? (
    <p className={`mt-2 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-400 ${lineas} ${className}`}>
      {article.subtitle}
    </p>
  ) : null;

/** La pieza de una fila de tarjetas: en el móvil, fila con la foto al lado; con sitio, tarjeta. */
const Tarjeta: React.FC<{ article: ArticuloEnPortada; entradilla?: boolean }> = ({ article, entradilla }) => (
  <a href={rutaDe(article)} className="group flex gap-3 @xl:block">
    <Foto
      article={article}
      sizes="(min-width: 1024px) 300px, (min-width: 640px) 46vw, 112px"
      className="w-28 shrink-0 self-start aspect-4/3 @xl:w-auto @xl:aspect-16/10"
      sello="segun-ancho"
    />
    <div className="min-w-0 @xl:mt-2.5">
      <Antetitulo article={article} />
      <h3 className={`mt-0.5 text-[16px] @xl:text-[17px] leading-snug ${TITULAR}`}>{article.title}</h3>
      {/* Oculta en el móvil. Se destapa con el recorte y no con `block`: `line-clamp` necesita su propio
          `display`, y un `block` encima lo anula y la entradilla sale entera (21-dic). */}
      {entradilla && <Entradilla article={article} lineas="hidden @2xl:line-clamp-3" className="text-[14px]" />}
      <Fecha article={article} />
    </div>
  </a>
);

/** Titular con la foto pequeña a la derecha: el río de las listas. */
const Fila: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group flex items-start gap-4">
    <div className="min-w-0 flex-1">
      <Antetitulo article={article} />
      <h3 className={`mt-0.5 text-[16px] leading-snug ${TITULAR}`}>{article.title}</h3>
      <Fecha article={article} />
    </div>
    <Foto article={article} sizes="112px" className="w-24 @xl:w-28 shrink-0 aspect-4/3" sello="icono" />
  </a>
);

/** Breve: titular, dos líneas de entradilla y fecha, sin foto. */
const Breve: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    <Antetitulo article={article} />
    <h3 className={`mt-0.5 text-[17px] leading-snug ${TITULAR}`}>{article.title}</h3>
    <Entradilla article={article} lineas="line-clamp-2" className="text-[14px]" />
    <Fecha article={article} />
  </a>
);

/** La grande de un patrón, a lo ancho: foto a un lado y texto al otro. */
const Ancha: React.FC<{ article: ArticuloEnPortada; fotoDerecha?: boolean }> = ({ article, fotoDerecha }) => (
  <a href={rutaDe(article)} className="group grid gap-4 @2xl:grid-cols-12 @2xl:items-center @2xl:gap-7">
    <Foto
      article={article}
      sizes="(min-width: 1024px) 520px, 100vw"
      className={fotoDerecha ? 'aspect-4/3 @2xl:col-span-5 @2xl:order-2' : 'aspect-16/10 @2xl:col-span-7'}
    />
    <div className={fotoDerecha ? '@2xl:col-span-7 @2xl:order-1' : '@2xl:col-span-5'}>
      <Antetitulo article={article} />
      <h3 className={`mt-1 text-2xl @3xl:text-[1.85rem] leading-[1.12] ${TITULAR}`}>{article.title}</h3>
      <Entradilla article={article} lineas={fotoDerecha ? 'line-clamp-4' : 'line-clamp-3'} className="mt-3" />
      <Fecha article={article} className="mt-3" />
    </div>
  </a>
);

/** Grande en vertical: foto arriba, titular, entradilla. */
const Alta: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    <Foto article={article} sizes="(min-width: 1024px) 420px, (min-width: 640px) 48vw, 100vw" className="aspect-16/9" />
    <Antetitulo article={article} className="mt-3" />
    <h3 className={`mt-1 text-xl @3xl:text-2xl leading-[1.15] ${TITULAR}`}>{article.title}</h3>
    <Entradilla article={article} lineas="line-clamp-2" />
    <Fecha article={article} />
  </a>
);

/* ── Los patrones ─────────────────────────────────────────────────────── */

interface PatronProps {
  piezas: ArticuloEnPortada[];
  /** El anuncio intercalado del móvil, que va EN MEDIO del patrón. */
  medio: React.ReactNode;
}

/** Una abridora a lo ancho y cuatro tarjetas en fila. */
const Abridor: React.FC<PatronProps> = ({ piezas: [grande, ...resto], medio }) => (
  <>
    <Ancha article={grande} />
    {medio}
    <ul className={`mt-6 border-t ${FILETE} pt-6 grid grid-cols-1 gap-y-5 @xl:grid-cols-2 @xl:gap-x-6 @xl:gap-y-7 @3xl:grid-cols-4`}>
      {resto.map((a) => (
        <li key={a.id}>
          <Tarjeta article={a} />
        </li>
      ))}
    </ul>
  </>
);

/** El filete vertical entre columnas, a mitad del hueco de 40 px (`gap-x-10`). */
const COLUMNA_CON_FILETE =
  'relative @2xl:not-first:before:absolute @2xl:not-first:before:inset-y-0 @2xl:not-first:before:-left-5 @2xl:not-first:before:w-px @2xl:not-first:before:bg-zinc-200 dark:@2xl:not-first:before:bg-zinc-800';

/** Tres columnas con filete entre ellas, y dos titulares en línea debajo. */
const Columnas: React.FC<PatronProps> = ({ piezas, medio }) => (
  <>
    {/* El filete va dibujado EN MEDIO del hueco, no como borde con margen: con
        `divide-x` y margen a los lados, la columna central perdía 20 px y su foto
        salía más baja que las otras dos (21-dic). */}
    <ul className="grid grid-cols-1 gap-y-5 @2xl:grid-cols-3 @2xl:gap-x-10 @2xl:gap-y-0">
      {piezas.slice(0, 3).map((a) => (
        <li key={a.id} className={COLUMNA_CON_FILETE}>
          <Tarjeta article={a} entradilla />
        </li>
      ))}
    </ul>
    {medio}
    <ul className={`mt-6 border-t ${FILETE} pt-6 grid grid-cols-1 gap-y-5 @2xl:grid-cols-2 @2xl:gap-x-8`}>
      {piezas.slice(3).map((a) => (
        <li key={a.id}>
          <Fila article={a} />
        </li>
      ))}
    </ul>
  </>
);

/** Dos grandes lado a lado y tres breves con filete debajo. */
const Doble: React.FC<PatronProps> = ({ piezas, medio }) => (
  <>
    <ul className="grid grid-cols-1 gap-y-7 @xl:grid-cols-2 @xl:gap-x-7">
      {piezas.slice(0, 2).map((a) => (
        <li key={a.id}>
          <Alta article={a} />
        </li>
      ))}
    </ul>
    {medio}
    <ul
      className={`mt-6 border-t ${FILETE} pt-5 grid grid-cols-1 divide-y ${FILETE} @2xl:grid-cols-3 @2xl:gap-x-10 @2xl:divide-y-0`}
    >
      {piezas.slice(2).map((a) => (
        <li key={a.id} className={`py-4 first:pt-0 last:pb-0 @2xl:py-0 ${FILETE} ${COLUMNA_CON_FILETE}`}>
          <Breve article={a} />
        </li>
      ))}
    </ul>
  </>
);

/** Una grande con la foto a la derecha y un río de titulares en dos columnas. */
const Rio: React.FC<PatronProps> = ({ piezas: [grande, ...resto], medio }) => (
  <>
    <Ancha article={grande} fotoDerecha />
    {medio}
    {resto.length > 0 && (
      <ul className="mt-6 grid grid-cols-1 @2xl:grid-cols-2 @2xl:gap-x-8">
        {resto.map((a) => (
          <li key={a.id} className={`border-t ${FILETE} py-4`}>
            <Fila article={a} />
          </li>
        ))}
      </ul>
    )}
  </>
);

const PATRONES: Record<Diseno, React.FC<PatronProps>> = {
  abridor: Abridor,
  columnas: Columnas,
  doble: Doble,
  rio: Rio,
};

interface Props {
  /** Lo que va en el bloque, ya ordenado (`noticiasDelBloque`). */
  piezas: ArticuloEnPortada[];
  /** El intercalado del móvil que va en medio de cada patrón (`medio[0]`, el primero). */
  medio: React.ReactNode[];
  /** La unidad central que va detrás de cada patrón (`trasPatron[0]`, tras el primero). */
  trasPatron: React.ReactNode[];
}

export const BloqueNoticias: React.FC<Props> = ({ piezas, medio, trasPatron }) => {
  const [patronesVisibles, setPatronesVisibles] = useState(PATRONES_INICIALES);
  if (piezas.length === 0) return null;

  const patrones = patronesDeLaPortada(piezas, patronesVisibles);
  const quedan = Math.max(0, piezas.length - patronesVisibles * PATRON_NOTICIAS);

  return (
    <section aria-labelledby="bloque-noticias" className="@container mt-8" data-bloque-noticias>
      <h2 id="bloque-noticias" className="sr-only">Noticias</h2>

      {patrones.map(({ diseno, piezas: suyas }, i) => {
        const Patron = PATRONES[diseno];
        return (
          <React.Fragment key={suyas[0].id}>
            <div data-diseno={diseno} className={i > 0 ? `mt-8 border-t ${FILETE} pt-8` : ''}>
              <Patron piezas={suyas} medio={medio[i]} />
            </div>
            {trasPatron[i]}
          </React.Fragment>
        );
      })}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        {quedan > 0 && (
          <button
            type="button"
            onClick={() => setPatronesVisibles((v) => v + PATRONES_POR_PULSACION)}
            className="inline-flex items-center gap-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-6 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] hover:bg-zinc-900 hover:text-white hover:border-zinc-900 dark:hover:bg-white dark:hover:text-zinc-900 transition-colors"
          >
            Mostrar más noticias
            <span className="font-normal tabular-nums opacity-80">{quedan}</span>
          </button>
        )}
        {/* La portada carga las 120 últimas; el archivo, todas. */}
        <a
          href="/seccion/noticias"
          className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500 underline-offset-4 hover:text-brand-600 hover:underline"
        >
          Archivo de noticias
        </a>
      </div>
    </section>
  );
};
