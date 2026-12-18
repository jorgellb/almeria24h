import React, { useMemo, useState } from 'react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { propsDeFoto } from '../lib/fotos';

/**
 * «Todas las noticias»: el cierre de la portada.
 *
 * Este bloque es la RED DE SEGURIDAD del diario. Recoge todo lo publicado que
 * no ha encontrado hueco arriba —ni en la apertura, ni en los bloques de
 * sección, ni en las bandas destacadas— y lo ordena por fecha. Es lo único que
 * garantiza que una noticia publicada se pueda alcanzar desde la portada; si
 * este bloque se rompe, hay piezas que no existen para el lector.
 *
 * Antes se desplegaba entero de un golpe: un botón y setenta tarjetas iguales
 * cayendo de una vez, en una parrilla de cuatro columnas que no cambiaba
 * nunca. Dos problemas, y ninguno es de gusto:
 *
 *   · Setenta tarjetas de golpe son setenta imágenes que el navegador se pone
 *     a pedir a la vez. En un móvil con datos, la portada se atasca justo en
 *     el momento en que el lector ha demostrado interés pulsando el botón.
 *   · Cuatro columnas idénticas repetidas dieciocho filas no se leen: se
 *     hojean y se abandonan. No hay ningún punto donde el ojo se pare, porque
 *     todas las piezas se presentan con exactamente el mismo peso.
 *
 * Ahora va por TRAMOS, y cada tramo tiene su propio RITMO.
 *
 * Un tramo son doce piezas repartidas en filas de formas distintas: una pieza
 * ancha que abre, una fila de tarjetas, una fila de titulares a pelo sin foto,
 * otra de tarjetas. El siguiente tramo usa un ritmo diferente, y se van
 * alternando. Así el bloque cambia de forma según se baja, que es exactamente
 * lo que hace una página de periódico: mezclar piezas grandes, medianas y
 * breves para que la vista tenga dónde agarrarse.
 *
 * Los ritmos están descritos como datos, no como maqueta (ver `RITMOS`).
 * Cambiar el orden de las filas o cuántas piezas lleva cada una es editar un
 * array; no hay que tocar ningún JSX para reafinar el bloque.
 */

/* ── El ritmo ───────────────────────────────────────────────────────────── */

/** Las cuatro formas en que se puede pintar una pieza. */
type Forma = 'ancha' | 'anchaInvertida' | 'media' | 'tarjeta' | 'texto';

interface Fila {
  forma: Forma;
  cuantas: number;
}

/**
 * Los ritmos, que se van turnando tramo a tramo.
 *
 * Los dos suman doce, y esa igualdad IMPORTA: el botón destapa de doce en doce
 * y cada tramo se pinta con un ritmo entero, así que si un ritmo sumara otra
 * cosa las filas se partirían entre dos pulsaciones y el bloque aparecería
 * cortado por la mitad. Lo comprueba `TRAMO` justo debajo.
 *
 * El primero abre con foto grande y el segundo abre con titulares a pelo. Esa
 * es la diferencia que hace que dos tramos seguidos no se parezcan: si los dos
 * empezaran igual, alternarlos no se notaría por más que cambiara el interior.
 */
const RITMOS: Fila[][] = [
  [
    { forma: 'ancha', cuantas: 1 },
    { forma: 'tarjeta', cuantas: 4 },
    { forma: 'texto', cuantas: 3 },
    { forma: 'tarjeta', cuantas: 4 },
  ],
  [
    { forma: 'texto', cuantas: 3 },
    { forma: 'media', cuantas: 2 },
    { forma: 'tarjeta', cuantas: 4 },
    { forma: 'anchaInvertida', cuantas: 1 },
    { forma: 'tarjeta', cuantas: 2 },
  ],
];

/**
 * Piezas por tramo: lo que suma un ritmo.
 *
 * Se calcula del primero en vez de escribir «12», para que no haya dos
 * verdades. Y se comprueba que todos suman lo mismo: un ritmo que no cuadre es
 * un fallo de programación, no algo que deba salir a producción partiendo
 * filas por la mitad.
 */
const TRAMO = RITMOS[0].reduce((n, f) => n + f.cuantas, 0);

if (import.meta.env.DEV) {
  RITMOS.forEach((ritmo, i) => {
    const suma = ritmo.reduce((n, f) => n + f.cuantas, 0);
    if (suma !== TRAMO) {
      console.error(
        `[TodasLasNoticias] El ritmo ${i} suma ${suma} piezas y el tramo es de ${TRAMO}. ` +
          `Las filas se partirán entre dos pulsaciones del botón.`
      );
    }
  });
}

/* ── Las formas ─────────────────────────────────────────────────────────── */

/** Sello de la Mancomunidad, que va sobre la foto en todas las formas. */
const Sello: React.FC<{ article: ArticuloEnPortada; className: string; icono?: boolean }> = ({
  article,
  className,
  icono,
}) =>
  article.category === SLUG_MANCOMUNIDAD ? (
    <SelloMancomunidad variante={icono ? 'icono' : undefined} className={`absolute ${className}`} />
  ) : null;

const Antetitulo: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
    {article.categoryLabel}
  </span>
);

/**
 * La pieza ancha que abre un tramo: foto a un lado y texto al otro.
 *
 * Es la única forma del bloque que enseña entradilla. Ése es su trabajo: dar
 * un punto de descanso donde el ojo pueda leer algo más que un titular antes
 * de seguir bajando.
 */
const Ancha: React.FC<{ article: ArticuloEnPortada; invertida?: boolean }> = ({
  article,
  invertida,
}) => (
  <a
    href={rutaDe(article)}
    className="group grid grid-cols-1 sm:grid-cols-12 sm:gap-6 items-center"
  >
    <div
      className={`relative overflow-hidden rounded-lg aspect-16/9 sm:aspect-4/3 bg-zinc-100 dark:bg-zinc-900 sm:col-span-5 ${
        invertida ? 'sm:order-2' : ''
      }`}
    >
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 608px, (min-width: 640px) 46vw, 92vw')}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
      />
      <Sello article={article} className="left-2 bottom-2 shadow-lg" />
    </div>

    <div className={`mt-3 sm:mt-0 sm:col-span-7 ${invertida ? 'sm:order-1' : ''}`}>
      <Antetitulo article={article} />
      <h3 className="mt-1 font-serif-title text-xl sm:text-2xl font-black leading-[1.12] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <p className="mt-2 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300 line-clamp-2">
        {article.subtitle}
      </p>
      <span className="mt-2 block text-[10px] font-mono uppercase text-zinc-500">
        {article.fechaCorta}
      </span>
    </div>
  </a>
);

/** Pieza mediana: foto ancha arriba y titular grande debajo. */
const Media: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    <div className="relative overflow-hidden rounded-lg aspect-16/9 bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 608px, (min-width: 640px) 46vw, 92vw')}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
      />
      <Sello article={article} className="left-2 bottom-2 shadow-lg" />
    </div>
    <div className="mt-2.5">
      <Antetitulo article={article} />
      <h3 className="mt-1 font-serif-title text-lg font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[10px] font-mono uppercase text-zinc-500">
        {article.fechaCorta}
      </span>
    </div>
  </a>
);

/** Tarjeta corriente: la unidad de base del bloque. */
const Tarjeta: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    <div className="relative overflow-hidden rounded-lg aspect-16/10 bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 616px, (min-width: 640px) 58vw, 105vw')}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
      <Sello article={article} className="left-2 bottom-2 shadow-lg" />
    </div>
    <h3 className="mt-2 font-serif-title text-[16px] font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
    <div className="mt-1 flex items-center gap-2 text-[10px] font-mono uppercase text-zinc-500">
      <span>{article.fechaCorta}</span>
      <span>·</span>
      <span className="group-hover:text-brand-600 group-hover:underline">Leer</span>
    </div>
  </a>
);

/**
 * Titular a pelo, sin foto, bajo un filete grueso.
 *
 * Es la fila que hace que el bloque parezca un periódico. Sin ninguna imagen
 * que la sostenga, la tipografía tiene que aguantar sola, y por eso el titular
 * va más grande aquí que en una tarjeta con foto.
 *
 * Además pesa cero: en un tramo de doce, tres piezas sin imagen son tres
 * peticiones menos cada vez que se pulsa el botón.
 */
const Texto: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a
    href={rutaDe(article)}
    className="group block border-t-2 border-zinc-900 dark:border-zinc-100 pt-2.5"
  >
    <Antetitulo article={article} />
    <h3 className="mt-1 font-serif-title text-lg sm:text-xl font-bold leading-snug line-clamp-4 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
    <span className="mt-1.5 block text-[10px] font-mono uppercase text-zinc-500">
      {article.fechaCorta}
    </span>
  </a>
);

/** La rejilla que le toca a cada forma. */
const REJILLAS: Record<Forma, string> = {
  ancha: '',
  anchaInvertida: '',
  media: 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-7',
  tarjeta: 'grid grid-cols-2 lg:grid-cols-4 gap-x-5 sm:gap-x-6 gap-y-7',
  texto: 'grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5',
};

const FilaPintada: React.FC<{ forma: Forma; piezas: ArticuloEnPortada[] }> = ({
  forma,
  piezas,
}) => {
  if (piezas.length === 0) return null;

  const contenido = piezas.map((a) => {
    switch (forma) {
      case 'ancha':
        return <Ancha key={a.id} article={a} />;
      case 'anchaInvertida':
        return <Ancha key={a.id} article={a} invertida />;
      case 'media':
        return <Media key={a.id} article={a} />;
      case 'texto':
        return <Texto key={a.id} article={a} />;
      default:
        return <Tarjeta key={a.id} article={a} />;
    }
  });

  const rejilla = REJILLAS[forma];
  return rejilla ? <div className={rejilla}>{contenido}</div> : <>{contenido}</>;
};

/* ── El bloque ──────────────────────────────────────────────────────────── */

interface Props {
  /** Todo lo que queda por enseñar, ya ordenado de más reciente a más antiguo. */
  piezas: ArticuloEnPortada[];
  /**
   * Reparte el siguiente hueco de publicidad de móvil.
   *
   * Llega de fuera y no se pide aquí porque el reparto es de la portada
   * entera: los huecos se van gastando por orden desde la apertura, y este
   * bloque toma los que queden. Pidiéndolos por su cuenta repetiría los
   * primeros, que ya salieron arriba.
   */
  siguienteAnuncio: () => React.ReactNode;
}

export const TodasLasNoticias: React.FC<Props> = ({ piezas, siguienteAnuncio }) => {
  const [visibles, setVisibles] = useState(TRAMO);

  /**
   * Las piezas ya destapadas, repartidas en tramos y cada tramo en sus filas.
   *
   * Se recalcula entero en cada pulsación en lugar de ir añadiendo al final.
   * Es intencionado: así el reparto depende SÓLO de la lista y de cuántas hay
   * visibles, y no puede desincronizarse. Son doce piezas más por pulsación
   * sobre una lista de decenas; el coste no se nota.
   */
  const tramos = useMemo(() => {
    const mostradas = piezas.slice(0, visibles);
    const salida: { ritmo: number; filas: { forma: Forma; piezas: ArticuloEnPortada[] }[] }[] = [];

    for (let inicio = 0; inicio < mostradas.length; inicio += TRAMO) {
      const delTramo = mostradas.slice(inicio, inicio + TRAMO);
      const ritmo = RITMOS[(inicio / TRAMO) % RITMOS.length];

      let cursor = 0;
      const filas = ritmo
        .map((fila) => {
          const trozo = delTramo.slice(cursor, cursor + fila.cuantas);
          cursor += fila.cuantas;
          return { forma: fila.forma, piezas: trozo };
        })
        /* El último tramo casi nunca viene completo: se tiran las filas que se
           quedan sin piezas para no dejar rejillas vacías al final. */
        .filter((fila) => fila.piezas.length > 0);

      salida.push({ ritmo: (inicio / TRAMO) % RITMOS.length, filas });
    }

    return salida;
  }, [piezas, visibles]);

  if (piezas.length === 0) return null;

  const quedan = Math.max(0, piezas.length - visibles);

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-3 border-b border-zinc-900 dark:border-zinc-100 pb-1.5 mb-6">
        <h2 className="font-serif-title text-lg md:text-xl font-black uppercase tracking-tight">
          Todas las noticias
        </h2>
        {/* La cifra sí se puede prometer: la lista está entera en la página,
            así que es un recuento de verdad y no una estimación. */}
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-zinc-500 tabular-nums">
          {piezas.length} piezas
        </span>
      </div>

      <div className="space-y-8">
        {tramos.map((tramo, i) => (
          <React.Fragment key={i}>
            <div className="space-y-8">
              {tramo.filas.map((fila, j) => (
                <FilaPintada key={j} forma={fila.forma} piezas={fila.piezas} />
              ))}
            </div>
            {/* Un hueco de publicidad al cerrar cada tramo. Es el corte
                natural del bloque, así que el anuncio cae donde la vista ya
                estaba parando en vez de partir una fila por la mitad. */}
            {siguienteAnuncio()}
          </React.Fragment>
        ))}
      </div>

      {quedan > 0 && (
        <div className="flex justify-center pt-9">
          <button
            type="button"
            onClick={() => setVisibles((v) => v + TRAMO)}
            className="inline-flex items-center gap-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-6 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] hover:bg-zinc-900 hover:text-white hover:border-zinc-900 dark:hover:bg-white dark:hover:text-zinc-900 transition-colors"
          >
            Mostrar más noticias
            <span className="font-normal tabular-nums opacity-60">{quedan}</span>
          </button>
        </div>
      )}
    </section>
  );
};
