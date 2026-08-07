import React, { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, RADIO_STATION_INFO } from '../data/newsData';
import type { Article, CategoryId } from '../data/newsData';
import { Clock, Radio, Plus } from 'lucide-react';
import { AdInline } from './AdRail';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { calcularPosiciones, REGLAS_PORTADA } from '../lib/adPlacement';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import type { SeccionPortada } from '../lib/cms/types';
import { BloqueDestacadoPortada } from './BloquesDestacados';
import {
  BLOQUES_DESTACADOS,
  SLUGS_DESTACADOS,
  type ContenidoDestacados,
  type PiezaDestacada,
} from '../lib/destacados';

interface NewsPortalProps {
  articles: Article[];
  /** Secciones del panel, ya ordenadas y filtradas por visibilidad. */
  secciones: SeccionPortada[];
  /** Entradas propias de los bloques destacados, por slug de categoría. */
  destacados: ContenidoDestacados;
  onOpenArticle: (article: Article) => void;
  onOpenRadioStudio: () => void;
  onToggleRadio: () => void;
  isRadioPlaying: boolean;
  selectedCategory: string;
  searchQuery: string;
}

/** Titulares de apoyo que acompañan a la apertura, sin foto. */
const SUPPORT_COUNT = 4;
/** Noticias por tanda al pulsar "ver más". */
const PAGE_SIZE = 12;
/** Piezas que muestra cada bloque de sección al cargar. */
const PER_SECTION = 4;
/** Cuántas añade cada pulsación de "ver más" a cada sección. */
const PER_SECTION_STEP = 4;
/**
 * Mínimo para pintar un bloque. Con una sola noticia el bloque queda
 * descolgado en una parrilla de cuatro columnas y parece un fallo.
 */
const MIN_POR_SECCION = 2;

const CATEGORY_LABELS = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** Bloques de sección corriente entre dos bandas destacadas. */
const SECCIONES_ENTRE_DESTACADOS = 2;
/** Piezas que carga cada banda. Cada diseño usa las que le caben. */
const POR_DESTACADO = 8;

/**
 * ¿Pertenece esta noticia a una de las secciones destacadas?
 *
 * Lo pedido es que ese contenido viva «única y exclusivamente» en su bloque,
 * así que esta prueba se usa para apartarlo de la apertura, de los bloques
 * genéricos y de los breves.
 */
function esDeBloqueDestacado(article: Article): boolean {
  return SLUGS_DESTACADOS.has(article.category) || Boolean(article.isOpinion);
}

/** Noticia ingerida con la misma forma que una entrada propia. */
function articuloAPieza(article: Article): PiezaDestacada {
  return {
    id: article.id,
    href: `/noticia/${article.slug}`,
    titulo: article.title,
    entradilla: article.subtitle,
    imagen: article.imageUrl,
    /*
      La mayoría de piezas de Almanzora las firma la cuenta genérica del medio,
      que la ingesta convierte en el nombre del propio medio. Eso no es una
      firma: en las bandas salía «ACTUALIDAD ALMANZORA» repetido sobre cada
      entrevista, sin aportar nada y cortado por la mitad. Mejor sin autor.
    */
    autor: article.author === article.sourceName ? null : article.author,
    fecha: article.publishedAt,
  };
}

/**
 * Abre el modal salvo que el clic haya salido de un enlace.
 * No usa stopPropagation a propósito: React lo aplica también al evento
 * nativo y eso impide que el enrutador de Astro intercepte la navegación.
 */
function openUnlessLink(onOpen: () => void) {
  return (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('a')) return;
    onOpen();
  };
}

export const NewsPortal: React.FC<NewsPortalProps> = ({
  articles,
  secciones,
  destacados,
  onOpenArticle,
  onOpenRadioStudio,
  onToggleRadio,
  isRadioPlaying,
  selectedCategory,
  searchQuery
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [porSeccion, setPorSeccion] = useState(PER_SECTION);

  const filteredArticles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return articles.filter((art) => {
      const matchesCategory = selectedCategory === 'todas' || art.category === selectedCategory;
      const matchesSearch =
        !query ||
        art.title.toLowerCase().includes(query) ||
        art.subtitle.toLowerCase().includes(query) ||
        art.tags.some((t) => t.toLowerCase().includes(query));
      return matchesCategory && matchesSearch;
    });
  }, [articles, selectedCategory, searchQuery]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setPorSeccion(PER_SECTION);
  }, [selectedCategory, searchQuery]);

  const isFrontPage = selectedCategory === 'todas' && !searchQuery.trim();

  /*
    En portada, el contenido de las secciones destacadas se aparta del flujo
    normal: cada pieza vive sólo en su banda. Antes esto valía únicamente para
    la opinión —una columna salía a la vez en el apoyo de la apertura y en el
    lateral—; ahora vale igual para Mancomunidad, Entrevistas y Fiestas.
    Al filtrar por una de esas secciones sí debe verse en el cuerpo.
  */
  const bodyArticles = useMemo(
    () => (isFrontPage ? filteredArticles.filter((a) => !esDeBloqueDestacado(a)) : filteredArticles),
    [filteredArticles, isFrontPage]
  );

  const lead = bodyArticles[0];
  const support = bodyArticles.slice(1, 1 + SUPPORT_COUNT);
  const rest = bodyArticles.slice(1 + SUPPORT_COUNT);
  const visibleRest = rest.slice(0, visibleCount);

  /*
    Un bloque por cada categoría configurada en el panel, en su orden.

    Antes se agrupaba lo que sobraba y se ordenaba por cantidad, así que el
    orden de la portada cambiaba cada día según lo que hubieran publicado las
    fuentes. Ahora cada sección va a buscar SUS noticias más recientes, y las
    que ya están arriba (apertura y apoyo) no se repiten.
  */
  const sections = useMemo(() => {
    if (!isFrontPage) return [];

    const yaVistas = new Set([lead?.id, ...support.map((a) => a.id)].filter(Boolean));

    return secciones
      // Las destacadas tienen su propia banda: aquí sólo van las corrientes.
      .filter((seccion) => !SLUGS_DESTACADOS.has(seccion.slug))
      .map((seccion) => ({
        id: seccion.slug,
        label: seccion.nombre.toUpperCase(),
        href: `/seccion/${seccion.slug}`,
        items: articles
          .filter(
            (a) => a.category === seccion.slug && !esDeBloqueDestacado(a) && !yaVistas.has(a.id)
          )
          .slice(0, porSeccion),
      }))
      /*
        Un bloque con una sola noticia queda descolgado en una parrilla de
        cuatro columnas, así que se exige un mínimo para pintarlo.
      */
      .filter((seccion) => seccion.items.length >= MIN_POR_SECCION);
  }, [articles, secciones, isFrontPage, lead, support, porSeccion]);

  /*
    Contenido de las bandas destacadas. Cada una reúne las entradas escritas en
    el panel y las noticias ingeridas que caen en esa categoría, ordenadas por
    fecha. Sin lo segundo, la banda de Opinión saldría vacía pese a haber
    columnas publicadas en Almanzora y Almería Hoy.
  */
  const bandasDestacadas = useMemo(() => {
    if (!isFrontPage) return [];

    return BLOQUES_DESTACADOS.map((bloque) => {
      const propias = destacados[bloque.slug] ?? [];

      const ingeridas = articles
        .filter((a) =>
          /*
            Las columnas llegan marcadas con `isOpinion` y no siempre con la
            categoría puesta, así que para Opinión vale cualquiera de las dos.
          */
          bloque.slug === 'opinion'
            ? a.isOpinion || a.category === 'opinion'
            : a.category === bloque.slug
        )
        .map(articuloAPieza);

      const piezas = [...propias, ...ingeridas]
        .sort((a, b) => Date.parse(b.fecha ?? '') - Date.parse(a.fecha ?? ''))
        .slice(0, POR_DESTACADO);

      return { bloque, piezas };
    }).filter(
      // Las marcadas con `mostrarVacio` se quedan aunque no tengan nada: se
      // pintan como rótulo para anunciar la sección.
      (banda) => banda.piezas.length > 0 || banda.bloque.mostrarVacio
    );
  }, [articles, destacados, isFrontPage]);

  /*
    Bloques corrientes y bandas destacadas en una sola lista, intercaladas.

    Agruparlas todas al final las dejaría fuera de lo que ve la mayoría, y
    ponerlas todas arriba empujaría las noticias del día tres pantallas abajo.
    Repartidas, la portada alterna ritmo y ninguna de las dos cosas estorba a
    la otra. Las que no encajen en el reparto se añaden al final, para que
    ninguna banda se pierda si hay pocas secciones corrientes.
  */
  const elementos = useMemo(() => {
    const salida: Array<
      | { tipo: 'seccion'; clave: string; seccion: (typeof sections)[number] }
      | { tipo: 'destacado'; clave: string; banda: (typeof bandasDestacadas)[number] }
    > = [];

    let siguiente = 0;

    sections.forEach((seccion, indice) => {
      salida.push({ tipo: 'seccion', clave: `s-${seccion.id}`, seccion });

      const toca = (indice + 1) % SECCIONES_ENTRE_DESTACADOS === 0;
      if (toca && siguiente < bandasDestacadas.length) {
        const banda = bandasDestacadas[siguiente++];
        salida.push({ tipo: 'destacado', clave: `d-${banda.bloque.slug}`, banda });
      }
    });

    while (siguiente < bandasDestacadas.length) {
      const banda = bandasDestacadas[siguiente++];
      salida.push({ tipo: 'destacado', clave: `d-${banda.bloque.slug}`, banda });
    }

    return salida;
  }, [sections, bandasDestacadas]);

  /*
    Los anuncios de móvil son los MISMOS huecos que los raíles de escritorio,
    no un inventario aparte: la creatividad se sube una vez y se coloca según
    el ancho. `nextAd` los va repartiendo por orden a lo largo del render.
  */
  const { slots: adSlots } = useAdSlots();
  const mobileAds = useMemo(() => mobileOrder(adSlots), [adSlots]);

  /*
    El carril central se reparte ENTRE bloques de sección. Se decide de
    antemano en qué huecos cae, para que no queden ni amontonados arriba ni
    pegados al pie.
  */
  const unidadesCentrales = useUnidadesCentrales();
  let mobileAdIndex = 0;
  const posicionesCentrales = useMemo(
    () =>
      // Se reparte sobre la lista COMPLETA, bandas incluidas: contando sólo las
      // secciones corrientes, los anuncios se apelotonarían en la mitad alta.
      calcularPosiciones(elementos.length, {
        ...REGLAS_PORTADA,
        maximo: unidadesCentrales.length,
      }),
    [elementos.length, unidadesCentrales.length]
  );

  const nextAd = () => mobileAds[mobileAdIndex++];

  const briefs = useMemo(() => {
    const shown = new Set<string>();
    if (lead) shown.add(lead.id);
    support.forEach((a) => shown.add(a.id));
    // Lo que ya sale en un bloque de sección no se repite aquí.
    (isFrontPage ? sections.flatMap((s) => s.items) : visibleRest).forEach((a) =>
      shown.add(a.id)
    );
    return articles
      .filter((a) => !shown.has(a.id) && !esDeBloqueDestacado(a))
      .slice(0, 6);
  }, [articles, sections, visibleRest, support, lead, isFrontPage]);

  /*
    Queda material por mostrar si alguna sección tiene más noticias de las que
    está pintando, o —al filtrar— si la parrilla no ha llegado al final.
  */
  const hasMore = isFrontPage
    ? secciones
        .filter((seccion) => !SLUGS_DESTACADOS.has(seccion.slug))
        .some(
          (seccion) =>
            articles.filter((a) => a.category === seccion.slug && !esDeBloqueDestacado(a))
              .length > porSeccion
        )
    : rest.length > visibleCount;

  if (filteredArticles.length === 0) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-20 text-center">
        <p className="font-serif-title text-2xl font-bold">No hay noticias que coincidan</p>
        <p className="mt-2 text-sm text-zinc-500">
          {searchQuery ? `Sin resultados para “${searchQuery}”.` : 'Prueba con otra sección.'}
        </p>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 py-5 md:py-6">
      {searchQuery && (
        <p className="mb-5 text-sm text-zinc-600 dark:text-zinc-400">
          <strong className="text-zinc-900 dark:text-zinc-100">{filteredArticles.length}</strong>{' '}
          {filteredArticles.length === 1 ? 'noticia' : 'noticias'} para “{searchQuery}”
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-8">

          {/*
            Apertura + columna de apoyo. Antes la foto de la apertura ocupaba
            las 8 columnas (460px de alto, un cuarto de la pantalla) y dejaba
            un único titular visible. Ahora comparte fila con 4 titulares más.
          */}
          <div className="grid grid-cols-1 md:grid-cols-5 md:gap-6 pb-6 border-b-2 border-zinc-900 dark:border-zinc-100">
            {lead && (
              <article
                className="md:col-span-3 group cursor-pointer"
                onClick={openUnlessLink(() => onOpenArticle(lead))}
              >
                <Eyebrow label={lead.categoryLabel} timeAgo={lead.timeAgo} />

                <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-[2.6rem] font-black leading-[1.1] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
                  {lead.title}
                </h2>

                <div className="mt-3 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900 aspect-16/9">
                  <img
                    src={lead.imageUrl}
                    alt=""
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>

                {/* En móvil la entradilla se oculta: se come media pantalla. */}
                <p className="hidden sm:block mt-3 font-news-body text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {lead.subtitle}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span>
                    Por <strong className="text-zinc-900 dark:text-zinc-100">{lead.author}</strong>
                  </span>
                  <a
                    href={`/noticia/${lead.slug}`}
                    className="font-semibold text-brand-600 dark:text-brand-500 hover:underline"
                  >
                    Ver noticia completa
                  </a>
                </div>
              </article>
            )}

            {support.length > 0 && (
              <div className="md:col-span-2 mt-6 md:mt-0 md:pl-6 md:border-l border-zinc-200 dark:border-zinc-800">
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
                  {support.map((article) => (
                    <li key={article.id} className="py-3 first:md:pt-0">
                      <CompactItem article={article} onOpen={onOpenArticle} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Primer anuncio en móvil: justo tras la apertura. */}
          <AdInline slot={nextAd()} />

          {/* Bloques por sección (portada) o parrilla simple (filtrado) */}
          {isFrontPage ? (
            <div className="mt-8 space-y-9">
              {elementos.map((elemento, indice) => (
                <React.Fragment key={elemento.clave}>
                  {elemento.tipo === 'seccion' ? (
                    <section>
                      <SectionTitle
                        title={elemento.seccion.label}
                        href={elemento.seccion.href}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-6">
                        {elemento.seccion.items.slice(0, PER_SECTION).map((article, index) => (
                          <React.Fragment key={article.id}>
                            <ThumbCard article={article} onOpen={onOpenArticle} />
                            {/*
                              A mitad de sección. En escritorio va oculto, así
                              que no ocupa celda y no descuadra la parrilla.
                            */}
                            {index === 1 && <AdInline slot={nextAd()} />}
                          </React.Fragment>
                        ))}
                      </div>
                      <AdInline slot={nextAd()} />
                    </section>
                  ) : (
                    <BloqueDestacadoPortada
                      bloque={elemento.banda.bloque}
                      piezas={elemento.banda.piezas}
                    />
                  )}

                  {/* Publicidad central entre bloques, en las posiciones
                      que decide la lógica de reparto. */}
                  {posicionesCentrales.includes(indice + 1) && (
                    <AdCentralUnidad indice={posicionesCentrales.indexOf(indice + 1)} />
                  )}
                </React.Fragment>
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-6">
              {visibleRest.map((article, index) => (
                <React.Fragment key={article.id}>
                  <ThumbCard article={article} onOpen={onOpenArticle} />
                  {index % 4 === 3 && <AdInline slot={nextAd()} />}
                </React.Fragment>
              ))}
            </div>
          )}

          {hasMore && (
            <div className="mt-8 flex justify-center">
              <button
                onClick={() =>
                  isFrontPage
                    ? setPorSeccion((prev) => prev + PER_SECTION_STEP)
                    : setVisibleCount((prev) => prev + PAGE_SIZE)
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-sm font-bold uppercase tracking-wide hover:bg-zinc-900 hover:text-white hover:border-zinc-900 dark:hover:bg-white dark:hover:text-zinc-900 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Ver más noticias
                {!isFrontPage && (
                  <span className="font-mono text-xs text-zinc-400">
                    ({rest.length - visibleCount})
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Lateral pegajoso para que no quede hueco al bajar */}
        <aside className="lg:col-span-4 mt-10 lg:mt-0 space-y-7 lg:sticky lg:top-16 lg:self-start">

          <div className="rounded-xl bg-zinc-950 dark:bg-zinc-900 text-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-brand-500">
                <Radio className="w-3.5 h-3.5" /> En directo
              </span>
              <span className="text-[11px] font-mono text-zinc-500">105.6 FM</span>
            </div>
            <div>
              <h2 className="font-serif-title text-xl font-black">Radio Actualidad</h2>
              <p className="text-[11px] text-zinc-400">{RADIO_STATION_INFO.currentShow}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleRadio}
                className={`flex-1 px-3 py-2 rounded-lg text-[11px] font-extrabold uppercase tracking-wide transition-colors ${
                  isRadioPlaying
                    ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                    : 'bg-brand-600 text-white hover:bg-brand-700'
                }`}
              >
                {isRadioPlaying ? 'Pausar' : 'Escuchar ahora'}
              </button>
              <button
                onClick={onOpenRadioStudio}
                className="px-3 py-2 rounded-lg text-[11px] font-bold border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors"
              >
                La emisora
              </button>
            </div>
          </div>

          {/*
            Aquí había un «Tribuna» con las tres últimas columnas. Se retira
            porque Opinión ya tiene su propia banda en el cuerpo: mantener las
            dos enseñaba las mismas firmas dos veces en la misma pantalla, que
            es justo lo contrario de «única y exclusivamente en su bloque».
          */}

          {briefs.length > 0 && (
            <section>
              <SectionTitle title="Breves" />
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {briefs.map((art) => (
                  <li key={art.id} className="py-2.5 first:pt-0">
                    <button
                      onClick={() => onOpenArticle(art)}
                      className="text-left group w-full flex gap-2"
                    >
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-brand-600 shrink-0" />
                      <span>
                        <span className="block font-serif-title text-[15px] font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
                          {art.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-mono uppercase text-zinc-500">
                          {art.timeAgo}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
};

/** Titular con miniatura al lado: el patrón denso de las apps de diario. */
const CompactItem: React.FC<{ article: Article; onOpen: (a: Article) => void }> = ({
  article,
  onOpen,
}) => (
  <div className="group cursor-pointer flex gap-3" onClick={openUnlessLink(() => onOpen(article))}>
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
    <div className="w-20 h-16 shrink-0 overflow-hidden rounded bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    </div>
  </div>
);

/** Pieza de bloque de sección: foto pequeña arriba y titular. Sin entradilla. */
const ThumbCard: React.FC<{ article: Article; onOpen: (a: Article) => void }> = ({
  article,
  onOpen,
}) => (
  <article className="group cursor-pointer" onClick={openUnlessLink(() => onOpen(article))}>
    <div className="overflow-hidden rounded-lg aspect-16/10 bg-zinc-100 dark:bg-zinc-900">
      <img
        src={article.imageUrl}
        alt=""
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
    </div>
    {/* Recortado a 3 líneas para que las filas de la sección casen. */}
    <h3 className="mt-2 font-serif-title text-[17px] font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono uppercase text-zinc-500">
      <span>{article.timeAgo}</span>
      <span>·</span>
      <a href={`/noticia/${article.slug}`} className="hover:text-brand-600 hover:underline">
        Leer
      </a>
    </div>
  </article>
);

const Eyebrow: React.FC<{ label: string; timeAgo: string }> = ({ label, timeAgo }) => (
  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
    <span className="text-brand-600 dark:text-brand-500">{label}</span>
    <span className="text-zinc-300 dark:text-zinc-700">·</span>
    <span className="flex items-center gap-1 font-medium text-zinc-500 normal-case tracking-normal">
      <Clock className="w-3 h-3" />
      {timeAgo}
    </span>
  </div>
);

const SectionTitle: React.FC<{ title: string; note?: string; href?: string }> = ({
  title,
  note,
  href,
}) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-zinc-900 dark:border-zinc-100 pb-1.5 mb-4">
    <h2 className="font-serif-title text-lg md:text-xl font-black uppercase tracking-tight">
      {href ? (
        <a href={href} className="hover:text-brand-600 dark:hover:text-brand-500 transition-colors">
          {title}
        </a>
      ) : (
        title
      )}
    </h2>
    {/* Acceso al archivo completo de la sección. */}
    {href && !note && (
      <a
        href={href}
        className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-zinc-500 hover:text-brand-600 transition-colors"
      >
        Ver todo
      </a>
    )}
    {note && (
      <span className="text-[11px] font-bold uppercase tracking-widest text-brand-600 dark:text-brand-500">
        {note}
      </span>
    )}
  </div>
);
