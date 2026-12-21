import React, { useState } from 'react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { propsDeFoto } from '../lib/fotos';
import { TRAMO_NOTICIAS, TRAMOS_INICIALES, TRAMOS_POR_PULSACION } from '../lib/portadaNoticias';

/**
 * «Noticias»: todo lo publicado, por fecha, justo debajo de la apertura.
 *
 * Sustituye a «Todas las noticias», que iba al pie, detrás de las secciones y
 * las bandas (21-dic, el director: «las noticias deben estar agrupadas en un
 * solo bloque»). Qué entra y en qué orden lo decide `noticiasDelBloque`
 * (lib/portadaNoticias.ts); aquí solo se pinta.
 *
 * Va por tramos de seis —dos filas de tres en escritorio— porque detrás de
 * cada tramo puede ir publicidad, y el tramo es el corte natural: el anuncio
 * cae donde la vista ya para, sin partir una fila. Qué va en cada corte lo
 * decide la portada (`trasTramo`), que reparte la publicidad de toda la página.
 *
 * Los titulares van ENTEROS (el director: «los titulares no pueden salir
 * cortados»). Las filas de una rejilla quedan desiguales; es el precio.
 */

/** La pieza: en móvil, fila con la foto pequeña al lado; desde 640 px, tarjeta. */
const Pieza: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group flex gap-3 sm:block">
    <div className="relative w-28 shrink-0 self-start overflow-hidden rounded-lg aspect-4/3 sm:w-auto sm:aspect-16/10 bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl}
        {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 408px, (min-width: 640px) 46vw, 112px')}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
      {/* En la foto pequeña del móvil cabe el icono; en la tarjeta, el sello entero.
          La visibilidad va en un envoltorio: el sello trae su propio `display`. */}
      {article.category === SLUG_MANCOMUNIDAD && (
        <>
          <span className="absolute left-1.5 bottom-1.5 sm:hidden">
            <SelloMancomunidad variante="icono" />
          </span>
          <span className="absolute left-2 bottom-2 hidden sm:block">
            <SelloMancomunidad className="shadow-lg" />
          </span>
        </>
      )}
    </div>
    <div className="min-w-0 sm:mt-2.5">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
        {article.categoryLabel}
      </span>
      <h3 className="mt-0.5 font-serif-title text-[16px] sm:text-[17px] font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[11px] font-mono uppercase text-zinc-500">{article.fechaCorta}</span>
    </div>
  </a>
);

interface Props {
  /** Lo que va en el bloque, ya ordenado (`noticiasDelBloque`). */
  piezas: ArticuloEnPortada[];
  /**
   * Lo que va detrás de cada tramo (`trasTramo[0]` tras el primero): Comercial
   * Vera o los anuncios que le toquen. Llega ya decidido por el reparto de la
   * portada, sin contadores: pulsar «Mostrar más» no mueve ni repite ninguno.
   */
  trasTramo: React.ReactNode[];
}

export const BloqueNoticias: React.FC<Props> = ({ piezas, trasTramo }) => {
  const [tramosVisibles, setTramosVisibles] = useState(TRAMOS_INICIALES);
  if (piezas.length === 0) return null;

  const visibles = piezas.slice(0, tramosVisibles * TRAMO_NOTICIAS);
  const tramos: ArticuloEnPortada[][] = [];
  for (let i = 0; i < visibles.length; i += TRAMO_NOTICIAS) tramos.push(visibles.slice(i, i + TRAMO_NOTICIAS));
  const quedan = piezas.length - visibles.length;

  return (
    <section aria-labelledby="bloque-noticias" className="mt-8" data-bloque-noticias>
      <div className="flex items-baseline justify-between gap-3 border-b border-zinc-900 dark:border-zinc-100 pb-1.5 mb-5">
        <h2 id="bloque-noticias" className="font-serif-title text-lg md:text-xl font-black uppercase tracking-tight">
          <a href="/seccion/noticias" className="hover:text-brand-600 dark:hover:text-brand-500 transition-colors">
            Noticias
          </a>
        </h2>
        <a
          href="/seccion/noticias"
          className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-zinc-500 hover:text-brand-600 transition-colors"
        >
          Ver todo
        </a>
      </div>

      {tramos.map((tramo, i) => (
        <React.Fragment key={tramo[0].id}>
          <ul className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 sm:gap-y-8 ${i > 0 ? 'mt-5 sm:mt-8' : ''}`}>
            {tramo.map((article) => (
              <li key={article.id}>
                <Pieza article={article} />
              </li>
            ))}
          </ul>
          {trasTramo[i]}
        </React.Fragment>
      ))}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        {quedan > 0 && (
          <button
            type="button"
            onClick={() => setTramosVisibles((v) => v + TRAMOS_POR_PULSACION)}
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
