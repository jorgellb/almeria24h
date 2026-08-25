import React from 'react';
import { Clock } from 'lucide-react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { definicionDe, type EstiloPortada } from '../lib/portadaEstilos';

/**
 * El bloque de apertura de la portada, en sus siete maquetas.
 *
 * Todas reciben lo mismo —la noticia que abre y hasta seis titulares de
 * apoyo— y todas devuelven un bloque cerrado por el mismo filete inferior, que
 * es lo que separa la apertura del resto del diario. Lo que cambia es cómo se
 * reparte: qué manda, la foto o el titular; cuánto aire hay; y si los apoyos
 * son una columna, una rejilla o una tira.
 *
 * Por qué un componente y no siete: el director cambia de estilo desde el
 * panel y la portada se rearma en el despliegue. Si cada maqueta fuera una
 * página distinta habría que mantener siete portadas en paralelo, y la primera
 * corrección que se hiciera en una se olvidaría en las otras seis. Aquí lo
 * común —el sello de la Mancomunidad, las rutas, el antetítulo, el recorte de
 * apoyos— se escribe una vez.
 *
 * REGLA para añadir un estilo nuevo: entrada en `lib/portadaEstilos.ts`, caso
 * en el `switch` del final y miniatura en el panel. Nada más. Si el estilo
 * usa menos de seis apoyos, decláralo en `apoyos` para que el panel lo avise.
 */

interface Props {
  lead: ArticuloEnPortada;
  /** Siempre llegan seis; cada maqueta se queda con los que le caben. */
  support: ArticuloEnPortada[];
  estilo: EstiloPortada;
}

/* ── Piezas compartidas ─────────────────────────────────────────────────── */

/** Antetítulo: sección en tinta de marca y la antigüedad al lado. */
const Antetitulo: React.FC<{
  article: ArticuloEnPortada;
  /** Sobre foto oscura la tinta de marca no se lee; se pasa a blanco. */
  claro?: boolean;
}> = ({ article, claro }) => (
  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
    <span className={claro ? 'text-white' : 'text-brand-600 dark:text-brand-500'}>
      {article.categoryLabel}
    </span>
    <span className={claro ? 'text-white/40' : 'text-zinc-300 dark:text-zinc-700'}>·</span>
    <span
      className={`flex items-center gap-1 font-medium normal-case tracking-normal ${
        claro ? 'text-white/80' : 'text-zinc-500'
      }`}
    >
      <Clock className="w-3 h-3" />
      {article.timeAgo}
    </span>
  </div>
);

/**
 * La foto de la apertura.
 *
 * `eager` y sin `lazy`: es la imagen más grande de la primera pantalla y es
 * casi siempre el mayor elemento que mide Core Web Vitals. Dejarla perezosa
 * retrasa justo lo que se está midiendo.
 */
const FotoApertura: React.FC<{
  article: ArticuloEnPortada;
  className?: string;
  selloAbajo?: string;
}> = ({ article, className = '', selloAbajo = 'left-3 bottom-3' }) => (
  <div className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-900 ${className}`}>
    <img
      src={article.imageUrl}
      alt=""
      loading="eager"
      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
    />
    {article.category === SLUG_MANCOMUNIDAD && (
      <SelloMancomunidad className={`absolute ${selloAbajo} shadow-lg`} />
    )}
  </div>
);

/** Firma y reclamo al pie de la apertura. */
const PieApertura: React.FC<{ article: ArticuloEnPortada; claro?: boolean }> = ({
  article,
  claro,
}) => (
  <div
    className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
      claro ? 'text-white/70' : 'text-zinc-500'
    }`}
  >
    <span>
      Por{' '}
      <strong className={claro ? 'text-white' : 'text-zinc-900 dark:text-zinc-100'}>
        {article.author}
      </strong>
    </span>
    <span
      className={`font-semibold group-hover:underline ${
        claro ? 'text-white' : 'text-brand-600 dark:text-brand-500'
      }`}
    >
      Ver noticia completa
    </span>
  </div>
);

/** Titular de apoyo con miniatura al lado: el patrón denso del clásico. */
const ApoyoCompacto: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group flex gap-3">
    <div className="flex-1 min-w-0">
      <span className="block text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
        {article.categoryLabel}
      </span>
      <h3 className="mt-0.5 font-serif-title text-[17px] font-bold leading-snug line-clamp-4 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[11px] font-mono uppercase text-zinc-500">
        {article.timeAgo}
      </span>
    </div>
    <div className="relative w-20 h-16 shrink-0 overflow-hidden rounded bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
      {article.category === SLUG_MANCOMUNIDAD && (
        <SelloMancomunidad variante="icono" className="absolute left-1 bottom-1 shadow" />
      )}
    </div>
  </a>
);

/** Apoyo con la foto arriba y el titular debajo. */
const ApoyoTarjeta: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    <div className="relative overflow-hidden rounded-lg aspect-16/10 bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
      {article.category === SLUG_MANCOMUNIDAD && (
        <SelloMancomunidad className="absolute left-2 bottom-2 shadow-lg" />
      )}
    </div>
    <span className="mt-2 block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
      {article.categoryLabel}
    </span>
    <h3 className="mt-0.5 font-serif-title text-[16px] font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
  </a>
);

/** Apoyo sólo texto, para las maquetas donde la foto ya manda arriba. */
const ApoyoTexto: React.FC<{ article: ArticuloEnPortada; numero?: number }> = ({
  article,
  numero,
}) => (
  <a href={rutaDe(article)} className="group flex gap-3">
    {numero !== undefined && (
      /* El número es decorativo: ordena la vista, no jerarquiza la noticia.
         `aria-hidden` para que el lector de pantalla no cante «uno» antes de
         cada titular, que es ruido y no información. */
      <span
        aria-hidden
        className="shrink-0 font-serif-title text-2xl font-black leading-none text-zinc-200 dark:text-zinc-800 tabular-nums"
      >
        {numero}
      </span>
    )}
    <div className="min-w-0">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
        {article.categoryLabel}
      </span>
      <h3 className="mt-0.5 font-serif-title text-[16px] font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[10px] font-mono uppercase text-zinc-500">
        {article.timeAgo}
      </span>
    </div>
  </a>
);

/** El filete grueso que cierra la apertura, común a las siete maquetas. */
const CIERRE = 'pb-6 border-b-2 border-zinc-900 dark:border-zinc-100';

/* ── 0 · Clásico ────────────────────────────────────────────────────────── */

/**
 * El de toda la vida, intacto.
 *
 * A mitades, y no dando más ancho a la apertura: con 8 de 12 columnas la foto
 * crecía hasta 390px de alto y el bloque se comía la primera pantalla entero.
 * A mitades caben seis titulares al lado, que es mejor portada.
 *
 * Los apoyos van en UNA columna, no en dos. Repartidos en dos quedaban unos
 * 144px de texto por titular —dieciocho caracteres por línea— y todos salían
 * cortados a media palabra.
 */
const Clasico: React.FC<Props> = ({ lead, support }) => (
  <div className={`grid grid-cols-1 md:grid-cols-12 md:gap-7 ${CIERRE}`}>
    <a href={rutaDe(lead)} className="md:col-span-6 group block">
      <Antetitulo article={lead} />
      <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-[2.6rem] font-black leading-[1.1] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {lead.title}
      </h2>
      <FotoApertura article={lead} className="mt-3 rounded-lg aspect-16/9" />
      {/* En móvil la entradilla se oculta: se come media pantalla. */}
      <p className="hidden sm:block mt-3 font-news-body text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
        {lead.subtitle}
      </p>
      <PieApertura article={lead} />
    </a>

    {support.length > 0 && (
      <div className="md:col-span-6 mt-6 md:mt-0 md:pl-7 md:border-l border-zinc-200 dark:border-zinc-800">
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
          {support.map((a) => (
            <li key={a.id} className="py-3 first:md:pt-0">
              <ApoyoCompacto article={a} />
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
);

/* ── 1 · Cartel ─────────────────────────────────────────────────────────── */

/**
 * Foto a sangre con el titular encima.
 *
 * El degradado no es decoración: sin él, un titular blanco sobre una foto
 * clara —una playa, una fachada encalada, que aquí son la mitad de las fotos—
 * queda ilegible. Va de negro sólido abajo a transparente arriba, y cubre dos
 * tercios del alto para que el texto tenga fondo pase lo que pase con la foto.
 *
 * Alto acotado con `max-h`: una foto vertical, sin tope, empujaba el resto de
 * la portada fuera de la primera pantalla y la apertura se quedaba sola.
 */
const Cartel: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a href={rutaDe(lead)} className="group block relative overflow-hidden rounded-xl">
      <div className="relative aspect-4/3 sm:aspect-21/9 max-h-[560px] bg-zinc-900">
        <img
          src={lead.imageUrl}
          alt=""
          loading="eager"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/55 to-transparent" />
        {lead.category === SLUG_MANCOMUNIDAD && (
          <SelloMancomunidad className="absolute right-4 top-4 shadow-lg" />
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 md:p-10">
        <Antetitulo article={lead} claro />
        <h2 className="mt-2 max-w-4xl font-serif-title text-3xl sm:text-5xl md:text-6xl font-black leading-[1.03] text-white drop-shadow-sm">
          {lead.title}
        </h2>
        <p className="hidden sm:block mt-3 max-w-2xl font-news-body text-[17px] leading-relaxed text-white/85">
          {lead.subtitle}
        </p>
        <PieApertura article={lead} claro />
      </div>
    </a>

    {support.length > 0 && (
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-6">
        {support.map((a) => (
          <ApoyoTarjeta key={a.id} article={a} />
        ))}
      </div>
    )}
  </div>
);

/* ── 2 · Mosaico ────────────────────────────────────────────────────────── */

/**
 * Rejilla asimétrica de seis celdas: la apertura ocupa cuatro y cada apoyo una.
 *
 * En móvil la rejilla se deshace y las teselas pasan a dos columnas. Mantener
 * el mosaico en 380px de ancho dejaba cada tesela en 90px de alto con el
 * titular encima, que no se lee: el mosaico es una maqueta de escritorio y en
 * móvil se comporta como una lista de tarjetas, que es lo honesto.
 */
const Mosaico: React.FC<Props> = ({ lead, support }) => (
  <div className={`grid grid-cols-2 lg:grid-cols-4 gap-3 ${CIERRE}`}>
    <a
      href={rutaDe(lead)}
      className="group col-span-2 lg:col-span-2 lg:row-span-2 relative block overflow-hidden rounded-xl bg-zinc-900"
    >
      <div className="aspect-4/3 lg:aspect-auto lg:h-full lg:min-h-[420px]">
        <img
          src={lead.imageUrl}
          alt=""
          loading="eager"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
        />
      </div>
      <div className="absolute inset-0 bg-linear-to-t from-black via-black/50 to-transparent" />
      {lead.category === SLUG_MANCOMUNIDAD && (
        <SelloMancomunidad className="absolute right-3 top-3 shadow-lg" />
      )}
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        <Antetitulo article={lead} claro />
        <h2 className="mt-2 font-serif-title text-2xl sm:text-3xl md:text-4xl font-black leading-[1.08] text-white">
          {lead.title}
        </h2>
        <p className="hidden sm:block mt-2 font-news-body text-[15px] leading-relaxed text-white/85 line-clamp-2">
          {lead.subtitle}
        </p>
      </div>
    </a>

    {support.map((a) => (
      <a
        key={a.id}
        href={rutaDe(a)}
        className="group relative block overflow-hidden rounded-xl bg-zinc-900 aspect-4/3 lg:aspect-auto lg:min-h-[204px]"
      >
        <img
          src={a.imageUrl}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/40 to-transparent" />
        {a.category === SLUG_MANCOMUNIDAD && (
          <SelloMancomunidad variante="icono" className="absolute right-2 top-2 shadow" />
        )}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-white/80">
            {a.categoryLabel}
          </span>
          <h3 className="mt-0.5 font-serif-title text-[15px] sm:text-base font-bold leading-snug text-white line-clamp-3">
            {a.title}
          </h3>
        </div>
      </a>
    ))}
  </div>
);

/* ── 3 · Tipográfico ────────────────────────────────────────────────────── */

/**
 * Manda el titular. La foto baja y se hace pequeña.
 *
 * Es el único estilo que funciona cuando la foto del día es mala o no la hay,
 * y por eso existe: en un diario comarcal eso pasa a menudo, y las otras seis
 * maquetas dan por hecho que arriba va una imagen que aguanta el tamaño.
 *
 * La entradilla se ve también en móvil, al revés que en el clásico: aquí es
 * parte del bloque de texto que sostiene la apertura, no un añadido bajo la
 * foto.
 */
const Tipografico: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a href={rutaDe(lead)} className="group block">
      <Antetitulo article={lead} />
      <h2 className="mt-3 max-w-5xl font-serif-title text-4xl sm:text-5xl md:text-[4rem] font-black leading-[1.02] tracking-tight group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {lead.title}
      </h2>

      <div className="mt-5 grid grid-cols-1 sm:grid-cols-12 sm:gap-6 items-start">
        <p className="sm:col-span-7 font-news-body text-lg sm:text-xl text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {lead.subtitle}
        </p>
        <FotoApertura
          article={lead}
          className="sm:col-span-5 mt-4 sm:mt-0 rounded-lg aspect-16/10"
          selloAbajo="left-2 bottom-2"
        />
      </div>

      <PieApertura article={lead} />
    </a>

    {support.length > 0 && (
      <div className="mt-7 pt-5 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-5">
        {support.map((a, i) => (
          <ApoyoTexto key={a.id} article={a} numero={i + 1} />
        ))}
      </div>
    )}
  </div>
);

/* ── 4 · Revista ────────────────────────────────────────────────────────── */

/**
 * Foto a un lado, texto centrado al otro, con aire.
 *
 * Es el menos denso de los siete a propósito: cabe una noticia y cuatro
 * titulares donde el clásico mete siete. Su sitio es un día de tema propio
 * —un reportaje, una entrevista larga— donde interesa que la apertura respire
 * en vez de competir con seis titulares al lado.
 *
 * El texto va centrado verticalmente contra la foto (`items-center`), que es
 * lo que le da el aire de revista y no de periódico.
 */
const Revista: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a
      href={rutaDe(lead)}
      className="group grid grid-cols-1 md:grid-cols-12 md:gap-10 items-center"
    >
      <FotoApertura
        article={lead}
        className="md:col-span-7 rounded-xl aspect-4/3 md:aspect-3/2"
      />
      <div className="md:col-span-5 mt-5 md:mt-0">
        <Antetitulo article={lead} />
        <h2 className="mt-3 font-serif-title text-3xl sm:text-4xl md:text-[2.9rem] font-black leading-[1.06] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
          {lead.title}
        </h2>
        <p className="mt-4 font-news-body text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {lead.subtitle}
        </p>
        <PieApertura article={lead} />
      </div>
    </a>

    {support.length > 0 && (
      <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-5">
        {support.map((a) => (
          <div
            key={a.id}
            className="sm:odd:pr-10 sm:odd:border-r border-zinc-200 dark:border-zinc-800"
          >
            <ApoyoCompacto article={a} />
          </div>
        ))}
      </div>
    )}
  </div>
);

/* ── 5 · Cinta ──────────────────────────────────────────────────────────── */

/**
 * Apertura ancha, y los apoyos en una tira que se arrastra en horizontal.
 *
 * La tira sale de los márgenes a propósito (`-mx-4 px-4`): que la última
 * tarjeta se vea cortada por el borde es lo que le dice al lector que aquello
 * se desliza. Recortada limpia dentro del ancho parece una fila que acaba ahí
 * y nadie la arrastra.
 *
 * `snap-x` para que pare en cada tarjeta en vez de quedarse a medias, y
 * `scrollbar-none` no se usa: la barra es la segunda pista de que hay más a la
 * derecha, y en escritorio es la única.
 */
const Cinta: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a href={rutaDe(lead)} className="group block">
      <FotoApertura article={lead} className="rounded-xl aspect-16/9 sm:aspect-21/9" />
      <div className="mt-4 grid grid-cols-1 md:grid-cols-12 md:gap-7">
        <div className="md:col-span-8">
          <Antetitulo article={lead} />
          <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
            {lead.title}
          </h2>
        </div>
        <div className="md:col-span-4 mt-3 md:mt-0 md:border-l md:pl-7 border-zinc-200 dark:border-zinc-800">
          <p className="font-news-body text-[16px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {lead.subtitle}
          </p>
          <PieApertura article={lead} />
        </div>
      </div>
    </a>

    {support.length > 0 && (
      <div className="mt-6 -mx-4 px-4 overflow-x-auto snap-x snap-mandatory">
        <div className="flex gap-5 pb-2">
          {support.map((a) => (
            <div key={a.id} className="snap-start shrink-0 w-56 sm:w-64">
              <ApoyoTarjeta article={a} />
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
);

/* ── 6 · Contraste ──────────────────────────────────────────────────────── */

/**
 * La apertura dentro de un panel oscuro que corta la página.
 *
 * El panel es oscuro SIEMPRE, también en tema claro: de eso va el estilo. Por
 * eso los colores van escritos a mano —`bg-zinc-950`, `text-white`— y no con
 * las variables del tema, que en claro lo dejarían gris pálido y sin el corte.
 *
 * La foto sangra por la derecha hasta el borde del panel, sin margen: es lo
 * que hace que el bloque parezca un cartel dentro de la página en vez de una
 * tarjeta más con fondo oscuro.
 */
const Contraste: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a
      href={rutaDe(lead)}
      className="group block overflow-hidden rounded-2xl bg-zinc-950 text-white"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
        <div className="md:col-span-6 lg:col-span-7 order-2 md:order-1 p-6 sm:p-8 md:p-10 flex flex-col justify-center">
          <Antetitulo article={lead} claro />
          <h2 className="mt-3 font-serif-title text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05]">
            {lead.title}
          </h2>
          <p className="mt-4 font-news-body text-[17px] leading-relaxed text-white/75">
            {lead.subtitle}
          </p>
          <PieApertura article={lead} claro />
        </div>

        <div className="md:col-span-6 lg:col-span-5 order-1 md:order-2 relative min-h-[240px] md:min-h-[380px]">
          <img
            src={lead.imageUrl}
            alt=""
            loading="eager"
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-700"
          />
          {/* Sólo en escritorio: funde la foto con el panel por su borde
              izquierdo. En móvil la foto va arriba y el degradado lateral
              cortaría por donde no toca. */}
          <div className="hidden md:block absolute inset-y-0 left-0 w-24 bg-linear-to-r from-zinc-950 to-transparent" />
          {lead.category === SLUG_MANCOMUNIDAD && (
            <SelloMancomunidad className="absolute right-3 bottom-3 shadow-lg" />
          )}
        </div>
      </div>
    </a>

    {support.length > 0 && (
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6">
        {support.map((a) => (
          <ApoyoTarjeta key={a.id} article={a} />
        ))}
      </div>
    )}
  </div>
);

/* ── Reparto ────────────────────────────────────────────────────────────── */

const MAQUETAS: Record<EstiloPortada, React.FC<Props>> = {
  clasico: Clasico,
  cartel: Cartel,
  mosaico: Mosaico,
  tipografico: Tipografico,
  revista: Revista,
  cinta: Cinta,
  contraste: Contraste,
};

/**
 * La apertura, en el estilo que diga el panel.
 *
 * Los apoyos se recortan aquí y no en cada maqueta: la portada siempre calcula
 * seis, y cada estilo declara en el catálogo cuántos aprovecha. Recortando en
 * un solo sitio, el número que el panel le promete al director —«usa 3 de 6»—
 * es el mismo que se pinta, y no puede desviarse al tocar una maqueta.
 */
export const PortadaApertura: React.FC<Props> = ({ lead, support, estilo }) => {
  const Maqueta = MAQUETAS[estilo] ?? Clasico;
  const cuantos = definicionDe(estilo).apoyos;
  return <Maqueta lead={lead} support={support.slice(0, cuantos)} estilo={estilo} />;
};
