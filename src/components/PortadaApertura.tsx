import React from 'react';
import { Clock } from 'lucide-react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { colorValido, definicionDe, pideTextoOscuro, type EstiloPortada } from '../lib/portadaEstilos';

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
  /** Color del panel del estilo «Contraste». Los demás lo ignoran. */
  contrasteColor?: string;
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
/**
 * Firma y reclamo al pie de la apertura.
 *
 * `junto` los pega uno al lado del otro en vez de mandarlos a los extremos.
 * Hace falta donde el contenedor es MUCHO más ancho que el texto que lleva
 * encima: en el cartel, el pie ocupa el ancho entero de la foto mientras el
 * titular está acotado, así que con los extremos separados el «Ver noticia
 * completa» acababa solo en la esquina inferior derecha, a mil doscientos
 * píxeles de la firma y sin nada alrededor. Parecía un trozo suelto de otra
 * página, no el pie de la apertura.
 */
const PieApertura: React.FC<{
  article: ArticuloEnPortada;
  claro?: boolean;
  junto?: boolean;
}> = ({ article, claro, junto }) => (
  <div
    className={`mt-3 flex flex-wrap items-center gap-2 text-[11px] ${
      junto ? 'justify-start gap-x-4' : 'justify-between'
    } ${claro ? 'text-white/70' : 'text-zinc-500'}`}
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

/**
 * Titular de apoyo con miniatura al lado: el patrón denso del clásico.
 *
 * La miniatura viene en tres tallas porque los dos estilos que usan esta pieza
 * tienen problemas distintos, y no es un capricho de tamaños:
 *
 *   · El CLÁSICO reparte a mitades y la columna de apoyos acababa más corta
 *     que la apertura, dejando un hueco en blanco debajo que no pintaba nada.
 *     Con la miniatura más alta, las seis filas crecen lo justo para que las
 *     dos columnas terminen a la par.
 *   · La REVISTA sólo lleva cuatro apoyos y mucho aire alrededor: ahí la
 *     miniatura pequeña se veía mezquina al lado de la foto grande.
 *
 * La talla va como propiedad y no con clases sueltas en cada sitio para que el
 * tamaño de la foto y el del hueco no puedan separarse: son la misma decisión.
 */
type TallaApoyo = 'normal' | 'media' | 'grande';

const MINIATURA: Record<TallaApoyo, string> = {
  normal: 'w-20 h-16',
  media: 'w-24 h-[4.75rem]',
  grande: 'w-28 h-[5.25rem]',
};

const ApoyoCompacto: React.FC<{ article: ArticuloEnPortada; talla?: TallaApoyo }> = ({
  article,
  talla = 'normal',
}) => (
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
    <div
      className={`relative ${MINIATURA[talla]} shrink-0 overflow-hidden rounded bg-zinc-100 dark:bg-zinc-900`}
    >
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

/**
 * Lo que tarda la cinta en pasar UNA pieza, en segundos.
 *
 * La duración total se multiplica por cuántas hay para que la velocidad no
 * dependa del número de titulares: con un tiempo fijo para toda la vuelta, seis
 * piezas irían al doble de rápido que tres y unos días se leería y otros no.
 *
 * Siete segundos por pieza es ritmo de lectura, no de escaparate: hay que poder
 * leer un titular entero antes de que se vaya.
 */
const SEGUNDOS_POR_PIEZA = 7;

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
      <div className="md:col-span-6 mt-6 md:mt-0 md:pl-7 md:border-l border-zinc-200 dark:border-zinc-800 flex flex-col">
        {/*
          Las seis filas reparten el alto disponible en vez de amontonarse
          arriba: `justify-between` sobre el alto completo de la columna. Con
          las filas pegadas y una miniatura pequeña, la columna terminaba antes
          que la apertura de al lado y quedaba un hueco en blanco debajo que
          hacía parecer que faltaba algo. Ahora las dos columnas cierran a la
          misma altura, que es lo que se espera de una portada a mitades.
        */}
        <ul className="flex flex-1 flex-col justify-between divide-y divide-zinc-200 dark:divide-zinc-800 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
          {support.map((a) => (
            <li key={a.id} className="py-3 first:md:pt-0 last:pb-0">
              <ApoyoCompacto article={a} talla="grande" />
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
    <a href={rutaDe(lead)} className="group block">
      {/*
        TODO va dentro de la misma caja redondeada, y ésa es la que recorta.

        Antes el redondeo y el `overflow-hidden` estaban en el <a> y la caja con
        proporción era otra distinta, dentro. Con `max-h` recortando la altura,
        las dos dejaban de medir lo mismo y la foto asomaba por la esquina, sin
        redondear y dejando ver el fondo de la página por debajo.

        La causa de fondo era el `h-full` de la imagen: un alto en porcentaje se
        resuelve contra la altura que pide `aspect-ratio`, NO contra la que deja
        `max-height`. Con 1248px de ancho, el 16/9 pide 702 de alto y el tope
        deja 680: la imagen salía 22px más alta que su caja y se derramaba.

        Con `absolute inset-0` la foto se ata a los cuatro lados de la caja ya
        recortada, así que mide exactamente lo que mide la caja pase lo que pase
        con la proporción. Es lo mismo que hace el mosaico, que por eso no
        tenía este problema.

        16/9 y no 21/9: el panorámico dejaba una franja tan baja que el titular
        a cuerpo 60 se comía la foto entera y no quedaba imagen que mirar, que
        es justo lo contrario de lo que un cartel debe hacer. El tope en alto
        sigue puesto para que una foto vertical no empuje el resto del diario
        fuera de la primera pantalla.
      */}
      <div className="relative overflow-hidden rounded-xl bg-zinc-900 aspect-4/3 sm:aspect-16/9 max-h-[680px]">
        {/* Sin animación al pasar el ratón: el cartel es una foto a pantalla
            casi completa, y moverla entera al rozarla con el ratón desplaza
            también el titular que lleva encima. */}
        <img
          src={lead.imageUrl}
          alt=""
          loading="eager"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/55 to-transparent" />
        {lead.category === SLUG_MANCOMUNIDAD && (
          <SelloMancomunidad className="absolute right-4 top-4 shadow-lg" />
        )}

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 md:p-10">
          <Antetitulo article={lead} claro />
          <h2 className="mt-2 max-w-4xl font-serif-title text-3xl sm:text-5xl md:text-6xl font-black leading-[1.03] text-white drop-shadow-sm">
            {lead.title}
          </h2>
          <p className="hidden sm:block mt-3 max-w-2xl font-news-body text-[17px] leading-relaxed text-white/85">
            {lead.subtitle}
          </p>
          {/* Acotado al ancho del titular y con las dos piezas juntas: así el
              pie queda debajo del texto y no repartido por el borde de la foto. */}
          <div className="max-w-4xl">
            <PieApertura article={lead} claro junto />
          </div>
        </div>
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
 * Mosaico editorial: seis columnas y teselas de tres tamaños distintos.
 *
 * Antes eran cuatro teselas iguales alrededor de la apertura, y esa igualdad
 * era el problema: una rejilla regular no jerarquiza nada. Las cuatro piezas
 * pesaban lo mismo, así que el ojo no encontraba por dónde entrar y el bloque
 * parecía una galería de fotos, no la portada de un diario.
 *
 * Sólo titulares, sin entradillas: el mosaico entra por la imagen, y dos
 * párrafos sobre dos fotos convertían la rejilla en un muro de texto sobre
 * fondo oscuro. Lo que se lee de un vistazo es el titular.
 *
 * Ahora hay tres pesos —la apertura, una pieza ancha y tres pequeñas— sobre
 * una rejilla de seis columnas:
 *
 *     ┌─────────────┬───────────────┐
 *     │             │    ANCHA      │
 *     │  APERTURA   ├─────┬────┬────┤
 *     │             │  ·  │ ·  │ ·  │
 *     └─────────────┴─────┴────┴────┘
 *
 * En móvil la rejilla se deshace: la apertura arriba y las cuatro debajo a dos
 * columnas. Mantener el mosaico en 380px dejaba las teselas en 90px de alto
 * con el titular encima, que no se lee. Es una maqueta de escritorio, y en
 * móvil se comporta como una lista de tarjetas, que es lo honesto.
 */

/** Tesela: foto, degradado y titular encima. El tamaño lo pone quien la usa. */
const Tesela: React.FC<{
  article: ArticuloEnPortada;
  className?: string;
  /** Cuerpo del titular. Las pequeñas no aguantan el mismo que la ancha. */
  titulo?: string;
  /**
   * Tesela grande: sello completo en vez de icono, y el titular sin recortar.
   *
   * Las teselas no llevan entradilla —se quitaron a propósito: el mosaico
   * entra por la imagen, y dos párrafos sobre dos fotos convertían la rejilla
   * en un muro de texto sobre fondo oscuro—, así que lo único que distingue a
   * las grandes es cuánto titular aguantan y cómo va el sello.
   */
  grande?: boolean;
  prioritaria?: boolean;
}> = ({ article, className = '', titulo = 'text-[15px]', grande, prioritaria }) => (
  <a
    href={rutaDe(article)}
    className={`group relative block overflow-hidden rounded-xl bg-zinc-900 ${className}`}
  >
    <img
      src={article.imageUrl}
      alt=""
      loading={prioritaria ? 'eager' : 'lazy'}
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
    />
    {/*
      Dos capas y no una. La vertical da fondo al texto de abajo; la plana
      oscurece el conjunto lo justo para que una foto muy clara no deje el
      titular flotando sin contraste. Juntas aguantan cualquier foto, que es lo
      que un mosaico necesita: aquí no se puede elegir la imagen.
    */}
    <div className="absolute inset-0 bg-linear-to-t from-black via-black/45 to-transparent" />
    <div className="absolute inset-0 bg-black/10 transition-colors duration-500 group-hover:bg-black/25" />

    {article.category === SLUG_MANCOMUNIDAD && (
      <SelloMancomunidad
        variante={grande ? undefined : 'icono'}
        className="absolute right-3 top-3 shadow-lg"
      />
    )}

    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-white/85">
        {article.categoryLabel}
      </span>
      <h3
        className={`mt-1 font-serif-title font-black leading-[1.12] text-white ${titulo} ${
          grande ? 'line-clamp-4' : 'line-clamp-3'
        }`}
      >
        {article.title}
      </h3>
      <span className="mt-1.5 block text-[10px] font-mono uppercase text-white/60">
        {article.timeAgo}
      </span>
    </div>
  </a>
);

const Mosaico: React.FC<Props> = ({ lead, support }) => {
  /* La ancha y las tres pequeñas. Se reparten aquí y no dentro del JSX para
     que la maqueta se lea de un vistazo. */
  const [ancha, ...pequenas] = support;

  return (
    <div className={CIERRE}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6 lg:grid-rows-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Tesela
          article={lead}
          prioritaria
          grande
          titulo="text-2xl sm:text-3xl md:text-4xl"
          className="col-span-2 aspect-4/3 lg:col-span-3 lg:row-span-2 lg:aspect-auto lg:min-h-[440px]"
        />

        {ancha && (
          <Tesela
            article={ancha}
            grande
            titulo="text-lg sm:text-xl"
            className="col-span-2 aspect-16/9 lg:col-span-3 lg:row-span-1 lg:aspect-auto"
          />
        )}

        {pequenas.map((a) => (
          <Tesela
            key={a.id}
            article={a}
            className="aspect-4/3 lg:col-span-1 lg:row-span-1 lg:aspect-auto"
          />
        ))}
      </div>
    </div>
  );
};

/* ── 3 · Tipográfico ────────────────────────────────────────────────────── */

/**
 * Titular enorme DENTRO de una foto grande, y apoyos numerados debajo.
 *
 * Este estilo ha ido a parar justo al contrario de donde empezó, y con razón.
 * Empezó con la foto de medio lado y el texto mandando; la foto salía pequeña
 * y sin papel. Luego se bajó la foto a banda panorámica y el texto de encima
 * la empujaba fuera de la primera pantalla. Ahora el texto va dentro de la
 * imagen y la imagen ocupa todo lo que puede.
 *
 * Diferencia con el CARTEL, que también lleva el titular sobre la foto: lo que
 * cambia no es dónde va el texto sino qué viene después. El cartel remata con
 * tres tarjetas con foto; éste, con seis titulares numerados y sin imagen. Uno
 * es una portada de revista y el otro un sumario de diario, y en la página se
 * notan como dos cosas distintas aunque la apertura se parezca.
 *
 * El titular va a cuerpo mayor que en el cartel y la entradilla no se pinta:
 * lo tipográfico de este estilo es la letra grande y la lista numerada, no la
 * cantidad de texto.
 */
const Tipografico: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a href={rutaDe(lead)} className="group block">
      {/*
        Foto a todo el ancho y con altura de sobra: 3/2 en escritorio, que es
        más alto que el 16/9 del cartel, y tope en 760px para que una vertical
        no empuje el resto del diario fuera de la pantalla.

        `absolute inset-0` en la imagen y no `h-full`: con `aspect-ratio` y
        `max-height` juntos, un alto en porcentaje se resuelve contra la altura
        que pide la proporción y no contra la que deja el tope, y la foto se
        derrama por la esquina redondeada. Le pasaba al cartel.
      */}
      <div className="relative overflow-hidden rounded-xl bg-zinc-900 aspect-4/3 sm:aspect-16/9 md:aspect-3/2 max-h-[760px]">
        <img
          src={lead.imageUrl}
          alt=""
          loading="eager"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* Más opaco abajo que en el cartel: aquí el titular es más grande y
            ocupa más alto, así que necesita fondo en más superficie. */}
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/65 to-transparent" />
        {lead.category === SLUG_MANCOMUNIDAD && (
          <SelloMancomunidad className="absolute right-4 top-4 shadow-lg" />
        )}

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 md:p-12">
          <Antetitulo article={lead} claro />
          <h2 className="mt-3 max-w-5xl font-serif-title text-4xl sm:text-6xl md:text-7xl font-black leading-[1.0] tracking-tight text-white">
            {lead.title}
          </h2>
          <div className="max-w-5xl">
            <PieApertura article={lead} claro junto />
          </div>
        </div>
      </div>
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
            <ApoyoCompacto article={a} talla="media" />
          </div>
        ))}
      </div>
    )}
  </div>
);

/* ── 5 · Cinta ──────────────────────────────────────────────────────────── */

/**
 * Foto panorámica con el titular en una tarjeta que sube sobre ella, y los
 * apoyos en una tira que se mueve sola.
 *
 * La apertura estuvo repartida en dos columnas bajo la foto —titular a la
 * izquierda, entradilla a la derecha tras un filete— y no funcionaba: eran
 * tres piezas sueltas, foto arriba y dos bloques de texto debajo mirando cada
 * uno para su lado, sin nada que dijera que las tres son la misma noticia.
 *
 * La tarjeta las cose. Al montar sobre el borde inferior de la foto, imagen y
 * texto pasan a ser un solo objeto: se lee como una pieza, no como una foto
 * seguida de un pie. Es además lo que le da nombre al estilo —una cinta de
 * película con su rótulo— y lo distingue del cartel, donde el texto va DENTRO
 * de la foto y depende de que el degradado lo salve.
 *
 * Aquí el texto va sobre fondo sólido, así que se lee igual de bien con
 * cualquier foto. Es la diferencia práctica entre los dos estilos: el cartel
 * necesita una imagen que aguante texto encima; la cinta, no.
 */
const Cinta: React.FC<Props> = ({ lead, support }) => (
  <div className={CIERRE}>
    <a href={rutaDe(lead)} className="group block">
      {/* Más alta que antes (16/9 en vez de panorámico) porque la tarjeta le
          come los últimos 80px al montarse encima: con la banda a 21/9, de la
          foto sólo quedaba a la vista una franja estrecha por arriba. */}
      <FotoApertura article={lead} className="rounded-xl aspect-4/3 sm:aspect-16/9 max-h-[620px]" />

      {/*
        La tarjeta sube sobre la foto con margen negativo, y se estrecha por
        los lados para que la imagen asome por debajo y a ambos lados: si
        ocupara todo el ancho parecería un pie pegado, no una tarjeta encima.

        Fondo sólido y no translúcido —el borde y la sombra la despegan— porque
        translúcida volvería a depender de lo que haya en esa zona de la foto,
        que es justo el problema que esta maqueta evita.
      */}
      <div className="relative z-10 -mt-10 sm:-mt-14 md:-mt-20 mx-3 sm:mx-8 md:mx-14 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 md:p-8 shadow-xl shadow-zinc-900/10 dark:shadow-black/40">
        <Antetitulo article={lead} />
        <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
          {lead.title}
        </h2>
        <p className="mt-3 max-w-3xl font-news-body text-[16px] sm:text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-3">
          {lead.subtitle}
        </p>
        <PieApertura article={lead} />
      </div>
    </a>

    {support.length > 0 && (
      /*
        La tira se mueve sola, como la marquesina de anunciantes del carril
        central: se reutiliza esa misma pieza (`.marquesina`, en global.css) en
        vez de escribir otra. Ya trae resuelto lo que cuesta:

          · El bucle sin costura. La lista va DUPLICADA y la pista se desplaza
            hasta el -50%, momento en que la segunda copia ocupa exactamente el
            sitio de la primera. Sin el duplicado, al reiniciarse pega un salto.
          · Se para al pasar el ratón. Es imprescindible aquí y no en los
            anuncios: esto son titulares, y un titular que se escapa mientras
            lo lees o vas a pulsarlo es una tira que estorba en vez de ayudar.
          · Con movimiento reducido no se anima: queda como tira que se arrastra
            a mano, que es como estaba antes y sigue llegando a las seis piezas.

        La copia repetida va `aria-hidden`: para quien navega con lector de
        pantalla los titulares son seis, no doce.
      */
      <div
        className={`mt-7 ${support.length > 1 ? 'marquesina' : 'marquesina marquesina--quieta'}`}
      >
        <div
          className="marquesina__pista"
          style={{ ['--marquesina-duracion' as string]: `${SEGUNDOS_POR_PIEZA * support.length}s` }}
        >
          {[0, 1].map((copia) => (
            <div className="marquesina__grupo" key={copia} aria-hidden={copia === 1}>
              {support.map((a) => (
                <div key={`${copia}-${a.id}`} className="shrink-0 w-56 sm:w-64">
                  <ApoyoTarjeta article={a} />
                </div>
              ))}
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
const Contraste: React.FC<Props> = ({ lead, support, contrasteColor }) => {
  const fondo = colorValido(contrasteColor);

  /*
    La tinta la decide el color, no el gusto.

    El panel era negro y el texto blanco escrito a mano. Desde que el color lo
    elige el director, ese blanco fijo es una bomba de relojería: basta con un
    beige o un amarillo para que el titular del día quede ilegible en portada,
    y desde el panel —donde la miniatura es un dibujo— no se vería venir. Con
    la luminancia calculada, elija lo que elija, el titular se lee.
  */
  const oscuro = pideTextoOscuro(fondo);
  const tinta = oscuro ? 'text-zinc-950' : 'text-white';
  const tintaSuave = oscuro ? 'text-zinc-950/70' : 'text-white/75';

  return (
    <div className={CIERRE}>
      <a
        href={rutaDe(lead)}
        className={`group block overflow-hidden rounded-2xl ${tinta}`}
        style={{ backgroundColor: fondo }}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
          <div className="md:col-span-6 lg:col-span-7 order-2 md:order-1 p-6 sm:p-8 md:p-10 flex flex-col justify-center">
            <Antetitulo article={lead} claro={!oscuro} />
            <h2 className="mt-3 font-serif-title text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05]">
              {lead.title}
            </h2>
            <p className={`mt-4 font-news-body text-[17px] leading-relaxed ${tintaSuave}`}>
              {lead.subtitle}
            </p>
            <PieApertura article={lead} claro={!oscuro} />
          </div>

          <div className="md:col-span-6 lg:col-span-5 order-1 md:order-2 relative min-h-[240px] md:min-h-[380px]">
            {/* Sin animación al pasar el ratón, a diferencia del resto de
                estilos. Este panel ya llama la atención por sí solo —es una
                mancha de color que corta la página— y encima de eso una foto
                que se mueve era demasiado ruido en el sitio donde el lector
                está intentando leer el titular del día. */}
            <img
              src={lead.imageUrl}
              alt=""
              loading="eager"
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/*
              Funde la foto con el panel por su borde izquierdo, y el degradado
              sale del color ELEGIDO, no de un negro fijo: con un panel azul y
              una veladura negra, la unión se veía como una banda sucia entre
              los dos. Se escribe en línea porque el color no se sabe hasta que
              se pinta y Tailwind no puede generar una clase por color.
            */}
            <div
              className="hidden md:block absolute inset-y-0 left-0 w-24"
              style={{ backgroundImage: `linear-gradient(to right, ${fondo}, transparent)` }}
            />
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
};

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
export const PortadaApertura: React.FC<Props> = ({
  lead,
  support,
  estilo,
  contrasteColor,
}) => {
  const Maqueta = MAQUETAS[estilo] ?? Clasico;
  const cuantos = definicionDe(estilo).apoyos;
  return (
    <Maqueta
      lead={lead}
      support={support.slice(0, cuantos)}
      estilo={estilo}
      contrasteColor={contrasteColor}
    />
  );
};
