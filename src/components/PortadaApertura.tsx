import React from 'react';
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import { colorValido, definicionDe, pideTextoOscuro, type EstiloPortada } from '../lib/portadaEstilos';
import { propsDeFoto } from '../lib/fotos';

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
  /**
   * Comercial Vera: publicidad FIJA, fuera del reparto de campañas (Jorge,
   * 21-dic, 23:25: «la vamos a poner debajo de las dos noticias que van debajo
   * de la portada, esta publicidad es fija»). En «Contraste» va entre las dos
   * grandes y las cuatro pequeñas; en los demás estilos, detrás de la apertura.
   */
  escaparate?: React.ReactNode;
}

/* ── Piezas compartidas ─────────────────────────────────────────────────── */

/** Antetítulo: sección en tinta de marca y la fecha al lado. */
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
    <time
      dateTime={article.publishedAt}
      className={`font-medium normal-case tracking-normal ${claro ? 'text-white/80' : 'text-zinc-500'}`}
    >
      {article.fechaCorta}
    </time>
  </div>
);

/**
 * La foto de la apertura.
 *
 * `eager` y sin `lazy`: es la imagen más grande de la primera pantalla y es
 * casi siempre el mayor elemento que mide Core Web Vitals. Dejarla perezosa
 * retrasa justo lo que se está midiendo. Y con prioridad alta (20-dic): sin ella
 * bajaba a la vez que las letras y las fotos de más abajo, y en móvil con 4G
 * lenta tardaba 5 s. React la precarga desde la cabecera con la misma prioridad.
 */
const FotoApertura: React.FC<{
  article: ArticuloEnPortada;
  className?: string;
  selloAbajo?: string;
}> = ({ article, className = '', selloAbajo = 'left-3 bottom-3' }) => (
  <div className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-900 ${className}`}>
    <img
      src={article.imageUrl} {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 616px, (min-width: 640px) 95vw, 92vw')}
      alt=""
      loading="eager"
      fetchPriority="high"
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
  /**
   * Sin la firma: sólo el reclamo.
   *
   * En este diario casi todas las piezas las firma la cuenta genérica del
   * medio, así que «Por Editor Actualidad Almanzora» sobre la apertura no dice
   * nada de quién la ha escrito y ocupa una línea entera en la primera
   * pantalla. Donde la maqueta va justa —el cartel, con el texto sobre la
   * foto— esa línea es la primera que sobra.
   */
  soloEnlace?: boolean;
}> = ({ article, claro, junto, soloEnlace }) => (
  <div
    className={`mt-3 flex flex-wrap items-center gap-2 text-[11px] ${
      junto || soloEnlace ? 'justify-start gap-x-4' : 'justify-between'
    } ${claro ? 'text-white/70' : 'text-zinc-500'}`}
  >
    {!soloEnlace && (
      <span>
        Por{' '}
        <strong className={claro ? 'text-white' : 'text-zinc-900 dark:text-zinc-100'}>
          {article.author}
        </strong>
      </span>
    )}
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
  /*
    144 × 112. Se subió dos veces —de 80×64 a 112×84 y de ahí a esto— porque la
    columna de apoyos seguía terminando antes que la apertura y dejaba un hueco
    en blanco debajo. Seis filas a esta altura ya alcanzan a la foto de al lado.
    Es el tope razonable: más ancha, el titular se queda sin sitio y empieza a
    partirse en cinco líneas.
  */
  grande: 'w-36 h-28',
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
      <h3 className="mt-0.5 font-serif-title text-[17px] font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[11px] font-mono uppercase text-zinc-500">
        {article.fechaCorta}
      </span>
    </div>
    <div
      className={`relative ${MINIATURA[talla]} shrink-0 overflow-hidden rounded bg-zinc-100 dark:bg-zinc-900`}
    >
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '200px')}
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

/**
 * Apoyo con la foto arriba y el titular debajo.
 *
 * `grande` añade entradilla y sube el cuerpo del titular. Lo usa el contraste
 * para las dos piezas que van en paralelo bajo el panel: a tamaño normal, dos
 * tarjetas ocupando media portada cada una se veían vacías.
 */
const ApoyoTarjeta: React.FC<{ article: ArticuloEnPortada; grande?: boolean }> = ({
  article,
  grande,
}) => (
  <a href={rutaDe(article)} className="group block">
    <div
      className={`relative overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900 ${
        grande ? 'aspect-16/9' : 'aspect-16/10'
      }`}
    >
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '(min-width: 1024px) 616px, (min-width: 640px) 58vw, 105vw')}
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
    <h3
      className={`mt-0.5 font-serif-title font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors ${
        grande ? 'text-xl sm:text-2xl' : 'text-[16px]'
      }`}
    >
      {article.title}
    </h3>
    {grande && (
      <p className="mt-1.5 font-news-body text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300 line-clamp-2">
        {article.subtitle}
      </p>
    )}
  </a>
);

/** Apoyo sólo texto, para las maquetas donde la foto ya manda arriba. */
const ApoyoTexto: React.FC<{ article: ArticuloEnPortada; numero?: number }> = ({
  article,
  numero,
}) => (
  <a href={rutaDe(article)} className="group flex items-start gap-3.5">
    {/*
      Foto redonda y pequeña, como el retrato de una firma.

      El estilo se llama tipográfico y la lista de abajo iba a pelo, sin una
      sola imagen: seis renglones de texto seguidos bajo una foto enorme se leían
      como el pie de la apertura y no como seis noticias distintas. El círculo
      da un punto de entrada a cada una sin devolver la maqueta a una rejilla de
      tarjetas —redondo y a 48px no compite con nada, sólo ancla el renglón—.
    */}
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-zinc-100 ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
      <img
        src={article.imageUrl} {...propsDeFoto(article.imageUrl, '96px')}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
      />
    </div>

    <div className="min-w-0 flex-1">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-500">
        {/* El número se queda, pero pegado al antetítulo en vez de como cifra
            suelta: con la foto delante, una cifra grande a la izquierda eran
            dos anclas peleándose por el mismo sitio. `aria-hidden` porque
            ordena la vista, no la noticia. */}
        {numero !== undefined && (
          <span aria-hidden className="mr-1.5 font-mono text-zinc-300 dark:text-zinc-700">
            {String(numero).padStart(2, '0')}
          </span>
        )}
        {article.categoryLabel}
      </span>
      <h3 className="mt-0.5 font-serif-title text-[16px] font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
        {article.title}
      </h3>
      <span className="mt-1 block text-[10px] font-mono uppercase text-zinc-500">
        {article.fechaCorta}
      </span>
    </div>
  </a>
);

/**
 * Tira de apoyos que se mueve sola.
 *
 * La usan la cinta y el cartel. Se saca a componente en cuanto son dos: la
 * marquesina tiene cuatro detalles que hay que acertar —el duplicado sin
 * costura, la copia oculta al lector de pantalla, la duración proporcional al
 * número de piezas y el caso de una sola— y con dos copias, el día que se
 * corrija uno se corrige en una sola.
 *
 * Reutiliza `.marquesina` de global.css, la de los anunciantes del carril
 * central, que ya trae resuelto lo caro: la pista lleva el contenido DUPLICADO
 * y se desplaza hasta el -50%, momento en que la segunda copia ocupa el sitio
 * exacto de la primera y el bucle no da tirón. Se para al pasar el ratón —aquí
 * es obligatorio: son titulares, y uno que se escapa mientras lo lees convierte
 * la tira en un estorbo— y con movimiento reducido no se anima, quedando como
 * tira que se arrastra a mano.
 */
const TiraDeApoyos: React.FC<{ piezas: ArticuloEnPortada[]; className?: string }> = ({
  piezas,
  className = '',
}) => (
  <div className={`${className} marquesina ${piezas.length > 1 ? '' : 'marquesina--quieta'}`}>
    <div
      className="marquesina__pista"
      style={{ ['--marquesina-duracion' as string]: `${SEGUNDOS_POR_PIEZA * piezas.length}s` }}
    >
      {[0, 1].map((copia) => (
        /* La copia repetida va `aria-hidden`: con lector de pantalla los
           titulares son seis, no doce. */
        <div className="marquesina__grupo" key={copia} aria-hidden={copia === 1}>
          {piezas.map((a) => (
            <div key={`${copia}-${a.id}`} className="shrink-0 w-56 sm:w-64">
              <ApoyoTarjeta article={a} />
            </div>
          ))}
        </div>
      ))}
    </div>
  </div>
);

/**
 * El remate de la apertura, común a las siete maquetas.
 *
 * Era un filete negro grueso; Jorge lo quitó el 21-dic («quitamos la raya
 * negra separadora»). Ahora detrás va directamente la primera campaña del
 * carril central o, sin ella, el bloque de noticias.
 */
const CIERRE = 'pb-2';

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
          src={lead.imageUrl} {...propsDeFoto(lead.imageUrl, '(min-width: 1024px) 1000px, (min-width: 640px) 120vw, 134vw')}
          alt=""
          loading="eager"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black via-black/55 to-transparent" />
        {lead.category === SLUG_MANCOMUNIDAD && (
          <SelloMancomunidad className="absolute right-4 top-4 shadow-lg" />
        )}

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 md:p-10">
          <Antetitulo article={lead} claro />
          <h2 className="mt-2 max-w-4xl font-serif-title text-3xl sm:text-5xl md:text-6xl font-bold leading-[1.03] text-white drop-shadow-sm">
            {lead.title}
          </h2>
          {/* Una línea, y sólo en pantalla ancha. Sobre la foto, cada renglón
              de entradilla tapa imagen y le quita fuerza al titular, que es
              quien manda en un cartel. */}
          <p className="hidden md:block mt-2.5 max-w-xl font-news-body text-[15px] leading-relaxed text-white/80 line-clamp-1">
            {lead.subtitle}
          </p>
          <PieApertura article={lead} claro soloEnlace />
        </div>
      </div>
    </a>

    {/*
      Los seis apoyos en tira, no en dos filas de tres.

      La rejilla añadía casi trescientos píxeles de alto debajo de un cartel que
      ya ocupa media pantalla, y empujaba el resto del diario fuera de la
      primera vista. En tira caben los seis en una sola banda, y el movimiento
      es además lo que dice que hay más de los tres que se ven.
    */}
    {support.length > 0 && <TiraDeApoyos piezas={support} className="mt-6" />}
  </div>
);

/* ── 2 · Mosaico ────────────────────────────────────────────────────────── */

/**
 * Retícula tipo bento: la apertura grande y las seis alrededor, todas con el
 * titular sobre la foto.
 *
 *     ┌──────────────────┬────────────┐
 *     │                  │     A      │
 *     │     APERTURA     ├────────────┤
 *     │      (7 × 2)     │     B      │
 *     ├──────┬──────┬────┴───┬────────┤
 *     │  C   │  D   │   E    │   F    │
 *     └──────┴──────┴────────┴────────┘
 *
 * Ha pasado por dos versiones antes de ésta. La primera eran cuatro teselas
 * iguales y no jerarquizaba nada: cuatro piezas del mismo peso no le dicen al
 * ojo por dónde entrar. La segunda metió tres tamaños pero se dejaba dos
 * titulares fuera. Ésta reparte los seis en tres alturas —apertura, dos altas
 * y cuatro pequeñas— sin perder ninguno.
 *
 * En móvil la retícula se deshace a dos columnas con la apertura cruzada
 * arriba. Mantener el bento en 380px dejaría las teselas en noventa píxeles de
 * alto con el titular encima, que no se lee.
 *
 * Sobre el acabado: el anillo y el brillo son sutiles a propósito. Un mosaico
 * de fotos de actualidad ya es visualmente denso, y cargarlo de efectos lo
 * convierte en un escaparate de tecnología en vez de en una portada. El
 * anillo se enciende sólo al pasar por encima, que es cuando aporta —dice qué
 * tesela vas a pulsar— en vez de competir con las fotos todo el rato.
 */

const Tesela: React.FC<{
  article: ArticuloEnPortada;
  className?: string;
  titulo?: string;
  /** Sello completo en vez de icono, y titular con más margen. */
  grande?: boolean;
  prioritaria?: boolean;
}> = ({ article, className = '', titulo = 'text-[15px]', grande, prioritaria }) => (
  <a
    href={rutaDe(article)}
    className={`group relative block overflow-hidden rounded-2xl bg-zinc-900 ring-1 ring-white/10 transition-shadow duration-500 hover:ring-2 hover:ring-brand-500/60 ${className}`}
  >
    <img
      src={article.imageUrl} {...propsDeFoto(
        article.imageUrl,
        /* La apertura del mosaico ocupa 7 de 12 columnas y dos filas; las demás,
           5 o 3. En móvil la apertura va a lo ancho y las otras a media pantalla,
           recortadas a 4:3 (de ahí más de 50vw). */
        grande ? '(min-width: 1024px) 800px, 134vw' : '(min-width: 1024px) 420px, 67vw'
      )}
      alt=""
      loading={prioritaria ? 'eager' : 'lazy'}
      fetchPriority={prioritaria ? 'high' : undefined}
      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
    />

    {/*
      Dos capas de oscurecido, y las dos hacen falta. La vertical da fondo al
      texto de abajo; la plana rebaja el conjunto lo justo para que una foto
      muy clara —una fachada encalada, una playa a mediodía— no deje el titular
      flotando sin contraste. Aquí no se puede elegir la imagen, así que la
      maqueta tiene que aguantar cualquiera.
    */}
    <div className="absolute inset-0 bg-linear-to-t from-black via-black/45 to-transparent" />
    <div className="absolute inset-0 bg-black/10 transition-colors duration-500 group-hover:bg-black/25" />

    {article.category === SLUG_MANCOMUNIDAD && (
      <SelloMancomunidad
        variante={grande ? undefined : 'icono'}
        className="absolute right-3 top-3 shadow-lg"
      />
    )}

    <div className={`absolute inset-x-0 bottom-0 ${grande ? 'p-5 sm:p-6' : 'p-4'}`}>
      {/* Un filete corto de marca sobre el antetítulo. Es lo único «de más»
          que lleva la tesela, y sirve para anclar el texto a la foto: sin él,
          el bloque de letra blanca flota sin apoyarse en nada. */}
      <span className="mb-2 block h-0.5 w-8 rounded-full bg-brand-500" />
      <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-white/85">
        {article.categoryLabel}
      </span>
      <h3
        /* `font-bold` y no `font-black`: sobre foto, el peso máximo empasta
           las letras entre sí y el titular se lee como una mancha. La negrita
           simple aguanta igual el contraste y respira. */
        className={`mt-1 font-serif-title font-bold leading-[1.12] text-white ${titulo}`}
      >
        {article.title}
      </h3>
      <span className="mt-1.5 block font-mono text-[10px] uppercase tracking-wide text-white/60">
        {article.fechaCorta}
      </span>
    </div>
  </a>
);

const Mosaico: React.FC<Props> = ({ lead, support }) => {
  /* Las dos altas de la derecha y las cuatro de abajo. Se reparten aquí y no
     dentro del JSX para que la retícula se lea de un vistazo. */
  const altas = support.slice(0, 2);
  const bajas = support.slice(2, 6);

  return (
    <div className={CIERRE}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.85fr)]">
        <Tesela
          article={lead}
          prioritaria
          grande
          titulo="text-2xl sm:text-3xl md:text-4xl"
          className="col-span-2 aspect-4/3 lg:col-span-7 lg:row-span-2 lg:aspect-auto lg:min-h-[420px]"
        />

        {altas.map((a) => (
          <Tesela
            key={a.id}
            article={a}
            titulo="text-[17px] sm:text-lg"
            className="aspect-4/3 lg:col-span-5 lg:row-span-1 lg:aspect-auto"
          />
        ))}

        {bajas.map((a) => (
          <Tesela
            key={a.id}
            article={a}
            className="aspect-4/3 lg:col-span-3 lg:row-span-1 lg:aspect-auto lg:min-h-[180px]"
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
          src={lead.imageUrl} {...propsDeFoto(lead.imageUrl, '(min-width: 1024px) 1000px, (min-width: 640px) 120vw, 134vw')}
          alt=""
          loading="eager"
          fetchPriority="high"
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
          {/*
            `font-semibold`. A cuerpo 72 el peso sobra: cuanto mayor es el
            cuerpo, menos grosor hace falta para que la letra pese en la página.
            Con negrita fuerte, los contraataques se cierran y el titular se lee
            como una mancha negra en vez de como texto. Es la regla de siempre
            de la tipografía de titulares, y en este estilo —donde la letra ES
            el diseño— se nota más que en ningún otro.

            Y sin pie: ni firma ni «ver noticia completa». La foto entera es el
            enlace, y en un estilo que se llama tipográfico lo que tiene que
            quedar sobre la imagen es el titular y nada más.
          */}
          <h2 className="mt-3 max-w-5xl font-serif-title text-4xl sm:text-6xl md:text-7xl font-semibold leading-[1.0] tracking-tight text-white">
            {lead.title}
          </h2>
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
        {/* Dos líneas. Esta maqueta vive del aire que deja alrededor, y una
            entradilla larga junto a una foto grande la convierte en un bloque
            de texto más. Sin firma ni «ver noticia completa»: la pieza entera
            es el enlace, y aquí cada línea de más se come el aire. */}
        <p className="mt-4 font-news-body text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-2">
          {lead.subtitle}
        </p>
      </div>
    </a>

    {/*
      Seis a dos columnas: tres filas. El filete vertical va en las impares,
      que en una rejilla de dos columnas son siempre las de la izquierda, así
      que separa las columnas sin quedar colgando al final de una fila
      incompleta. `gap-y` sube un poco respecto a antes: con tres filas, el
      aire entre ellas es lo que evita que se lean como un bloque macizo.
    */}
    {support.length > 0 && (
      <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-7">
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
      {/*
        La tarjeta, más recogida que antes.

        Estrechada al centro y no casi a todo el ancho, con menos sombra y sin
        borde marcado: antes era un rectángulo blanco enorme cruzado sobre la
        foto que parecía otro bloque encima, no un rótulo. Ahora ocupa lo justo
        para llevar el titular, deja ver más imagen a los lados y se apoya en la
        foto con una sombra suave en vez de recortarse contra ella.
      */}
      <div className="relative z-10 -mt-10 sm:-mt-14 md:-mt-16 mx-4 sm:mx-12 md:mx-24 lg:mx-32 rounded-2xl bg-white/95 backdrop-blur-sm dark:bg-zinc-900/95 px-5 py-5 sm:px-8 sm:py-7 shadow-lg shadow-zinc-900/8 ring-1 ring-zinc-900/5 dark:ring-white/10 dark:shadow-black/30">
        <Antetitulo article={lead} />
        {/*
          Sólo el titular. Fuera la entradilla, la firma y el «ver noticia
          completa»: la tarjeta entera es el enlace, así que ese reclamo no
          añadía una vía nueva, sólo una línea más. Y sin los tres, la tarjeta
          encoge y deja ver bastante más de la foto que lleva detrás, que es de
          lo que va este estilo.
        */}
        <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-[2.75rem] font-semibold leading-[1.08] tracking-tight group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
          {lead.title}
        </h2>
      </div>
    </a>

    {support.length > 0 && <TiraDeApoyos piezas={support} className="mt-7" />}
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
const Contraste: React.FC<Props> = ({ lead, support, contrasteColor, escaparate }) => {
  const fondo = colorValido(contrasteColor);

  /* Las dos primeras van grandes; las otras cuatro, como estaban. */
  const destacadas = support.slice(0, 2);
  const resto = support.slice(2);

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
        className={`@container group block overflow-hidden rounded-2xl ${tinta}`}
        style={{ backgroundColor: fondo }}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
          {/* El texto cede una columna: de 7 a 5 en pantalla grande. Un panel
              de color con la mitad de texto y la mitad de foto se leía como
              dos bloques pegados; dándole el ancho a la imagen, el color pasa a
              ser el fondo sobre el que descansa la foto, que es de lo que va
              este estilo. */}
          {/* EL TITULAR SE MIDE POR EL PANEL, NO POR LA PANTALLA. Con las
              columnas de publicidad al lado (las dos desde 1.280 px), el panel
              mide unos 880-900 px en pantallas grandes; con 48 px fijos y el margen
              ancho, al titular le quedaban 300 y entraba una palabra por línea
              (18-dic). Ahora crece con el panel, de 36 a 48 px, y el margen
              ancho sólo va con panel de 1.024 o más. En móvil, igual que antes. */}
          <div className="md:col-span-5 order-2 md:order-1 p-6 sm:p-8 @5xl:p-10 flex flex-col justify-center">
            <Antetitulo article={lead} claro={!oscuro} />
            <h2 className="mt-3 font-serif-title text-3xl sm:text-4xl md:text-[length:clamp(2.25rem,4.1cqi,3rem)] font-bold leading-[1.05]">
              {lead.title}
            </h2>
            {/* Dos líneas, y sin firma ni reclamo: el panel entero es el
                enlace, y lo que tiene que quedar aquí es el titular. */}
            <p className={`mt-3.5 font-news-body text-[16px] leading-relaxed line-clamp-2 ${tintaSuave}`}>
              {lead.subtitle}
            </p>
          </div>

          <div className="md:col-span-7 order-1 md:order-2 relative min-h-[260px] md:min-h-[420px]">
            {/* Sin animación al pasar el ratón, a diferencia del resto de
                estilos. Este panel ya llama la atención por sí solo —es una
                mancha de color que corta la página— y encima de eso una foto
                que se mueve era demasiado ruido en el sitio donde el lector
                está intentando leer el titular del día. */}
            <img
              src={lead.imageUrl} {...propsDeFoto(lead.imageUrl, '(min-width: 1024px) 968px, (min-width: 640px) 170vw, 112vw')}
              alt=""
              loading="eager"
              fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/*
              LA FUSIÓN. Tres capas, y cada una arregla algo distinto.

              El degradado sale del color ELEGIDO y no de un negro fijo: con un
              panel azul y una veladura negra, la unión se veía como una banda
              sucia entre los dos. Va en línea porque el color no se sabe hasta
              que se pinta y Tailwind no puede generar una clase por color.

              Es ancho —un tercio del bloque— y con parada intermedia al 55%.
              Con la franja estrecha de antes, la foto se cortaba de golpe
              contra el color y se veía el filo; repartido en tres paradas, la
              imagen se apaga hacia el panel sin que haya una línea donde acabe
              una cosa y empiece la otra.

              Y en móvil hay otro por arriba, no por el lado: ahí la foto va
              ENCIMA del texto, así que el filo que hay que disolver es el
              horizontal. Con sólo el lateral, en móvil se veía el corte recto.
            */}
            <div
              className="hidden md:block absolute inset-y-0 left-0 w-1/3"
              style={{
                backgroundImage: `linear-gradient(to right, ${fondo} 0%, ${fondo}cc 55%, transparent 100%)`,
              }}
            />
            <div
              className="md:hidden absolute inset-x-0 bottom-0 h-24"
              style={{
                backgroundImage: `linear-gradient(to top, ${fondo} 0%, ${fondo}cc 55%, transparent 100%)`,
              }}
            />
            {lead.category === SLUG_MANCOMUNIDAD && (
              <SelloMancomunidad className="absolute right-3 bottom-3 shadow-lg" />
            )}
          </div>
        </div>
      </a>

      {/*
        Dos grandes en paralelo y las otras cuatro debajo, en su tamaño de
        siempre.

        Tras el panel oscuro hacía falta un escalón intermedio: pasar de una
        mancha de color a cuatro tarjetas pequeñas dejaba un salto de jerarquía
        que hacía parecer que la portada se acababa ahí. Con dos piezas grandes
        en medio, la vista baja por tres alturas en vez de dos.
      */}
      {destacadas.length > 0 && (
        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-x-7 gap-y-7">
          {destacadas.map((a) => (
            <ApoyoTarjeta key={a.id} article={a} grande />
          ))}
        </div>
      )}

      {/* Comercial Vera, entre las dos grandes y las cuatro pequeñas (Jorge, 21-dic). */}
      {escaparate}

      {resto.length > 0 && (
        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6">
          {resto.map((a) => (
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
  escaparate,
}) => {
  const Maqueta = MAQUETAS[estilo] ?? Clasico;
  const cuantos = definicionDe(estilo).apoyos;
  /* Solo «Contraste» tiene hueco entre sus apoyos; los demás estilos lo llevan detrás. */
  const dentro = Maqueta === Contraste;
  return (
    <>
      <Maqueta
        lead={lead}
        support={support.slice(0, cuantos)}
        estilo={estilo}
        contrasteColor={contrasteColor}
        escaparate={dentro ? escaparate : undefined}
      />
      {!dentro && escaparate}
    </>
  );
};
