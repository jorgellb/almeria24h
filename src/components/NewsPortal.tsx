import React, { useEffect, useMemo, useState } from 'react';
// CATEGORIES y RADIO_STATION_INFO ya no se usan aquí: el mapa de etiquetas
// estaba muerto y la caja de radio del lateral se ha retirado.
import type { ArticuloEnPortada } from '../data/newsData';
import { Clock, Plus } from 'lucide-react';
import { AdInline } from './AdRail';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { calcularPosiciones, REGLAS_PORTADA } from '../lib/adPlacement';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import type { SeccionPortada } from '../lib/cms/types';
import { BloqueDestacadoPortada } from './BloquesDestacados';
import { TresTarjetas } from './TresTarjetas';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import {
  BLOQUES_DESTACADOS,
  SLUGS_DESTACADOS,
  type ContenidoDestacados,
  type PiezaDestacada,
} from '../lib/destacados';

interface NewsPortalProps {
  articles: ArticuloEnPortada[];
  /** Secciones del panel, ya ordenadas y filtradas por visibilidad. */
  secciones: SeccionPortada[];
  /** Entradas propias de los bloques destacados, por slug de categoría. */
  destacados: ContenidoDestacados;
  /** Slug de la apertura fijada en el panel. Vacío = la más reciente. */
  portadaSlug?: string;
  selectedCategory: string;
  searchQuery: string;
  /**
   * `portada` monta el diario entero —apertura, bloques de sección y bandas
   * destacadas—. `seccion` monta el archivo de una categoría, que es la misma
   * maqueta que ya salía en la portada al pulsar una sección: apertura,
   * columna de apoyo y rejilla.
   *
   * Existe porque el archivo de sección era otra página, con otra maqueta, y
   * pulsar SUCESOS desde la portada y desde una noticia daba dos cosas
   * distintas. Compartiendo componente no pueden volver a separarse.
   */
  modo?: 'portada' | 'seccion';
}

/**
 * Titulares de apoyo que acompañan a la apertura.
 * Seis y no cuatro: al retirar el lateral, el hueco se aprovecha metiendo más
 * portada en la primera pantalla, que es lo que hace un diario denso. Inflar
 * la apertura con ese ancho sólo conseguía que ocupara un scroll entero ella
 * sola y que todo lo demás bajara.
 */
const SUPPORT_COUNT = 6;
/** Noticias por tanda al pulsar "ver más" con una sección filtrada. */
const PAGE_SIZE = 12;
/** Piezas que muestra cada bloque de sección. */
const PER_SECTION = 4;
/**
 * Mínimo para pintar un bloque. Con una sola noticia el bloque queda
 * descolgado en una parrilla de cuatro columnas y parece un fallo.
 */
const MIN_POR_SECCION = 2;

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
function esDeBloqueDestacado(article: ArticuloEnPortada): boolean {
  return SLUGS_DESTACADOS.has(article.category) || Boolean(article.isOpinion);
}

/**
 * Dirección de una pieza.
 *
 * Casi siempre es su ficha de noticia. Las entradas escritas en el panel, que
 * en los archivos de sección se mezclan con las ingeridas, traen la suya.
 */
function rutaDe(article: ArticuloEnPortada): string {
  return article.href ?? `/noticia/${article.slug}`;
}

/** Noticia ingerida con la misma forma que una entrada propia. */
function articuloAPieza(article: ArticuloEnPortada): PiezaDestacada {
  return {
    id: article.id,
    href: rutaDe(article),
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

/*
  Toda pieza de portada es un enlace a su noticia completa.

  Antes abrían una ventana emergente con una previsualización. Se ha quitado:
  el lector pulsaba un titular y recibía media noticia dentro de un recuadro,
  sin dirección propia que compartir, sin poder volver atrás y sin nada de lo
  que sí tiene la noticia entera —tamaño de letra, escucha, relacionadas,
  publicidad—. Con un enlace de verdad funcionan el botón de atrás, «abrir en
  otra pestaña» y el buscador.
*/

export const NewsPortal: React.FC<NewsPortalProps> = ({
  articles,
  secciones,
  destacados,
  portadaSlug,
  selectedCategory,
  searchQuery,
  modo = 'portada',
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  /*
    En portada, «ver más» despliega de una vez todo lo que queda por enseñar,
    en orden de fecha. Antes iba sumando cuatro piezas a cada bloque de
    sección, y con eso una noticia de hace tres días podía no aparecer nunca
    si su sección tenía poco movimiento: quedaba enterrada sin manera de
    llegar a ella desde la portada.
  */
  const [mostrarTodas, setMostrarTodas] = useState(false);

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
    setMostrarTodas(false);
  }, [selectedCategory, searchQuery]);

  const isFrontPage = modo === 'portada' && selectedCategory === 'todas' && !searchQuery.trim();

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

  /*
    Apertura fijada desde el panel.

    Se busca sobre `articles` y no sobre `bodyArticles` a propósito: así se
    puede abrir con una pieza de Mancomunidad, Entrevistas u Opinión, que están
    apartadas del flujo normal por tener banda propia. Si la elegida ya no está
    entre las noticias ingeridas —caducó, o la borraron en el origen— se cae en
    silencio a la automática, que es preferible a una portada sin apertura.
  */
  const fijada = useMemo(
    () =>
      isFrontPage && portadaSlug
        ? articles.find((a) => a.slug === portadaSlug)
        : undefined,
    [articles, portadaSlug, isFrontPage]
  );

  const lead = fijada ?? bodyArticles[0];

  /*
    Lo demás se calcula quitando la apertura, en vez de cortando por el primer
    elemento. Con una apertura fijada, la que habría abierto por fecha sigue
    siendo la más reciente y tiene que aparecer en los titulares de apoyo.
  */
  const sinApertura = useMemo(
    () => bodyArticles.filter((a) => a.id !== lead?.id),
    [bodyArticles, lead]
  );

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
        // La apertura no se repite en su banda: si abre la portada, abre y ya.
        .filter((a) => a.id !== lead?.id)
        .map(articuloAPieza);

      /*
        Se deduplica por enlace. `propias` e `ingeridas` eran conjuntos ajenos
        —una del panel, otra de la ingesta— y no podían pisarse; desde que el
        diario publica sólo lo suyo salen las dos del gestor y la misma pieza
        aparecía dos veces en su banda.
      */
      const vistas = new Set<string>();
      const piezas = [...propias, ...ingeridas]
        .filter((p) => {
          if (!p.href || vistas.has(p.href)) return false;
          vistas.add(p.href);
          return true;
        })
        .sort((a, b) => Date.parse(b.fecha ?? '') - Date.parse(a.fecha ?? ''))
        .slice(0, POR_DESTACADO);

      return { bloque, piezas };
    }).filter(
      // Las marcadas con `mostrarVacio` se quedan aunque no tengan nada: se
      // pintan como rótulo para anunciar la sección.
      (banda) => banda.piezas.length > 0 || banda.bloque.mostrarVacio
    );
  }, [articles, destacados, isFrontPage, lead]);

  /*
    Lo que ya luce en una banda destacada se cae de la rejilla.

    Antes no hacía falta: la rejilla venía de la ingesta y las bandas del panel.
    Ahora ambas leen el gestor, y una entrevista salía dos veces en la misma
    portada —una en su banda y otra entre los titulares—. Manda la banda: si algo
    se ha destacado, ése es su sitio.
  */
  const enBandas = useMemo(
    () => new Set(bandasDestacadas.flatMap((b) => b.piezas.map((p) => p.href))),
    [bandasDestacadas]
  );
  const paraLaRejilla = useMemo(
    () => sinApertura.filter((a) => !enBandas.has(a.href ?? `/noticia/${a.slug}`)),
    [sinApertura, enBandas]
  );

  const support = paraLaRejilla.slice(0, SUPPORT_COUNT);
  const rest = paraLaRejilla.slice(SUPPORT_COUNT);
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
            (a) =>
              a.category === seccion.slug &&
              !esDeBloqueDestacado(a) &&
              !yaVistas.has(a.id) &&
              /*
                Y tampoco lo que ya luce en una banda.

                `esDeBloqueDestacado` mira la categoría de la pieza, que es una
                sola, pero una entrada puede estar en varias: la de Mancomunidad
                que además es de Antas entra en la banda por una y en el bloque
                de sección por la otra. Comprobando el enlace se cierra ese hueco.
              */
              !enBandas.has(a.href ?? `/noticia/${a.slug}`)
          )
          .slice(0, PER_SECTION),
      }))
      /*
        Un bloque con una sola noticia queda descolgado en una parrilla de
        cuatro columnas, así que se exige un mínimo para pintarlo.
      */
      .filter((seccion) => seccion.items.length >= MIN_POR_SECCION);
  }, [articles, secciones, isFrontPage, lead, support, enBandas]);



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

  /**
   * Todo lo que queda por enseñar en portada, de más reciente a más antigua.
   *
   * Se descuenta lo que ya sale arriba —apertura, apoyo, bloques de sección y
   * bandas destacadas— para no repetir nada, y se descartan las piezas con
   * fecha futura: una noticia programada para mañana no puede aparecer hoy.
   *
   * El orden se fuerza aquí aunque la ingesta ya venga ordenada: esta lista es
   * lo único que garantiza que una noticia se pueda alcanzar desde la portada,
   * y no debe depender de que otro módulo mantenga su orden.
   */
  const restantes = useMemo(() => {
    if (!isFrontPage) return [];

    const yaVistas = new Set<string>();
    if (lead) yaVistas.add(lead.id);
    support.forEach((a) => yaVistas.add(a.id));
    sections.forEach((s) => s.items.forEach((a) => yaVistas.add(a.id)));
    bandasDestacadas.forEach((b) => b.piezas.forEach((p) => yaVistas.add(p.id)));

    const ahora = Date.now();

    return articles
      .filter((a) => !yaVistas.has(a.id))
      .filter((a) => !esDeBloqueDestacado(a))
      .filter((a) => {
        const fecha = Date.parse(a.publishedAt);
        return Number.isNaN(fecha) || fecha <= ahora;
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }, [articles, isFrontPage, lead, support, sections, bandasDestacadas]);

  /*
    Queda material por mostrar si sobra alguna noticia sin colocar, o —al
    filtrar— si la parrilla no ha llegado al final.
  */
  const hasMore = isFrontPage ? restantes.length > 0 : rest.length > visibleCount;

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

      {/*
        Apertura + columna de apoyo, ya a todo el ancho.

        Se reparte a mitades. Dar más ancho a la apertura era lo primero que
        salía, pero con 8 de 12 columnas la foto crecía hasta 390px de alto y
        el bloque se comía la primera pantalla entero. A mitades caben seis
        titulares más al lado, que es mejor portada.
      */}
      <div className="grid grid-cols-1 md:grid-cols-12 md:gap-7 pb-6 border-b-2 border-zinc-900 dark:border-zinc-100">
        {lead && (
          <a href={rutaDe(lead)} className="md:col-span-6 group block">
            <Eyebrow label={lead.categoryLabel} timeAgo={lead.timeAgo} />

            <h2 className="mt-2 font-serif-title text-3xl sm:text-4xl md:text-[2.6rem] font-black leading-[1.1] group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
              {lead.title}
            </h2>

            <div className="relative mt-3 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900 aspect-16/9">
              <img
                src={lead.imageUrl}
                alt=""
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
              />
              {lead.category === SLUG_MANCOMUNIDAD && (
                <SelloMancomunidad className="absolute left-3 bottom-3 shadow-lg" />
              )}
            </div>

            {/* En móvil la entradilla se oculta: se come media pantalla. */}
            <p className="hidden sm:block mt-3 font-news-body text-[17px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {lead.subtitle}
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
              <span>
                Por <strong className="text-zinc-900 dark:text-zinc-100">{lead.author}</strong>
              </span>
              {/*
                Ya no es un enlace dentro de otro —el HTML no lo admite y el
                navegador rompía la tarjeta—, sino el rótulo de la propia
                tarjeta, que entera es el enlace.
              */}
              <span className="font-semibold text-brand-600 dark:text-brand-500 group-hover:underline">
                Ver noticia completa
              </span>
            </div>
          </a>
        )}

        {support.length > 0 && (
          <div className="md:col-span-6 mt-6 md:mt-0 md:pl-7 md:border-l border-zinc-200 dark:border-zinc-800">
            {/*
              Una sola columna, no dos. Repartidos en dos columnas quedaban
              unos 144px de texto por titular —dieciocho caracteres por
              línea— y todos salían cortados a media palabra. En una columna
              hay 400px y se leen enteros; seis piezas alcanzan justo el alto
              de la apertura.
            */}
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t md:border-t-0 border-zinc-200 dark:border-zinc-800">
              {support.map((article) => (
                <li key={article.id} className="py-3 first:md:pt-0">
                  <CompactItem article={article} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Primer anuncio en móvil: justo tras la apertura. */}
      <AdInline slot={nextAd()} />

      {/*
        LA FILA DE TRES: la serie de investigación, el archivo sonoro y la
        emisora en directo.

        Va justo entre la apertura y los bloques de sección porque ése es el
        punto donde el lector ya ha visto qué ha pasado hoy y todavía no ha
        entrado en la lista larga: es el sitio donde se puede enseñar lo que
        este medio es además de una sucesión de titulares.

        Sólo en la portada. En una sección filtrada sería ruido.
      */}
      {isFrontPage && <TresTarjetas />}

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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
                    {elemento.seccion.items.slice(0, PER_SECTION).map((article, index) => (
                      <React.Fragment key={article.id}>
                        <ThumbCard article={article} />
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
        // Cuatro por fila y no tres: con el lateral fuera hay ancho de sobra.
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
          {visibleRest.map((article, index) => (
            <React.Fragment key={article.id}>
              <ThumbCard article={article} />
              {index % 4 === 3 && <AdInline slot={nextAd()} />}
            </React.Fragment>
          ))}
        </div>
      )}

      {/*
        Todo lo que quedaba, en orden de fecha. Se despliega de una vez: es la
        red de seguridad que garantiza que ninguna noticia publicada quede
        inalcanzable desde la portada.
      */}
      {isFrontPage && mostrarTodas && restantes.length > 0 && (
        <section className="mt-9">
          <SectionTitle title="Todas las noticias" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
            {restantes.map((article, index) => (
              <React.Fragment key={article.id}>
                <ThumbCard article={article} />
                {index % 4 === 3 && <AdInline slot={nextAd()} />}
              </React.Fragment>
            ))}
          </div>
        </section>
      )}

      {hasMore && !(isFrontPage && mostrarTodas) && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() =>
              isFrontPage
                ? setMostrarTodas(true)
                : setVisibleCount((prev) => prev + PAGE_SIZE)
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-sm font-bold uppercase tracking-wide hover:bg-zinc-900 hover:text-white hover:border-zinc-900 dark:hover:bg-white dark:hover:text-zinc-900 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Ver más noticias
            <span className="font-mono text-xs text-zinc-400">
              ({isFrontPage ? restantes.length : rest.length - visibleCount})
            </span>
          </button>
        </div>
      )}

      {/*
        Aquí vivía el lateral pegajoso, con una caja de radio y los breves. Se
        retira entero: la radio ya está en la cabecera y en la barra fija de
        abajo, así que la caja era la tercera aparición del mismo botón en la
        misma pantalla, y los breves repetían titulares que ya salen en sus
        secciones. Sin él, el cuerpo gana un tercio de ancho y las bandas
        destacadas pasan a ocupar la página entera.
      */}
    </main>
  );
};

/** Titular con miniatura al lado: el patrón denso de las apps de diario. */
const CompactItem: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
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

/** Pieza de bloque de sección: foto pequeña arriba y titular. Sin entradilla. */
const ThumbCard: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    {/* El sello va sobre la foto: se ve antes que el titular, que es de lo que
        se trata —reconocer la pieza de un vistazo—. */}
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
    {/* Recortado a 3 líneas para que las filas de la sección casen. */}
    <h3 className="mt-2 font-serif-title text-[17px] font-bold leading-snug line-clamp-3 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono uppercase text-zinc-500">
      <span>{article.timeAgo}</span>
      <span>·</span>
      <span className="group-hover:text-brand-600 group-hover:underline">Leer</span>
    </div>
  </a>
);

const Eyebrow: React.FC<{ label: string; timeAgo: string }> = ({ label, timeAgo }) => (
  <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">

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
