import React, { useEffect, useMemo, useState } from 'react';
// CATEGORIES y RADIO_STATION_INFO ya no se usan aquí: el mapa de etiquetas
// estaba muerto y la caja de radio del lateral se ha retirado.
import { rutaDe, type ArticuloEnPortada } from '../data/newsData';
import { Plus } from 'lucide-react';
import { AdInline } from './AdRail';
import { AdCentralUnidad, useUnidadesCentrales } from './AdCentral';
import { mobileOrder, useAdSlots } from '../lib/adsClient';
import type { SeccionPortada } from '../lib/cms/types';
import { BloqueDestacadoPortada } from './BloquesDestacados';
import { PortadaApertura } from './PortadaApertura';
import { BloqueNoticias } from './BloqueNoticias';
import { BloqueVideos } from './BloqueVideos';
import type { Video } from '../lib/video/youtube';
import { estiloValido } from '../lib/portadaEstilos';
import { TresTarjetas } from './TresTarjetas';
import { CuadernilloPortada, type LibroDePortada } from './CuadernilloPortada';
import { EscaparateComercialVera } from './EscaparateComercialVera';
import { SelloMancomunidad } from './SelloMancomunidad';
import { SLUG_MANCOMUNIDAD } from '../lib/mancomunidad';
import {
  BLOQUES_DESTACADOS,
  SLUGS_BANDAS,
  SLUGS_DESTACADOS,
  type ContenidoDestacados,
  type PiezaDestacada,
} from '../lib/destacados';
import { porOrdenEditorial } from '../lib/ordenEditorial';
import { bloqueConVida, claveDePieza, repartirPorSeccion } from '../lib/bloquesDeSeccion';
import { propsDeFoto } from '../lib/fotos';
import {
  noticiasDelBloque,
  planDeAnunciosDePortada,
  PATRON_NOTICIAS,
  PATRONES_INICIALES,
} from '../lib/portadaNoticias';

interface NewsPortalProps {
  articles: ArticuloEnPortada[];
  /** Secciones del panel, ya ordenadas y filtradas por visibilidad. */
  secciones: SeccionPortada[];
  /**
   * Las últimas piezas de cada bloque de sección, pedidas al gestor con todas
   * sus categorías (lib/cms/bloquesDePortada.ts). Sin ellas, cada bloque busca
   * entre `articles`, como antes.
   */
  porSeccion?: Record<string, ArticuloEnPortada[]>;
  /** Entradas propias de los bloques destacados, por slug de categoría. */
  destacados: ContenidoDestacados;
  /** Slug de la apertura fijada en el panel. Vacío = la más reciente. */
  portadaSlug?: string;
  /**
   * Maqueta del bloque de apertura, elegida en el panel.
   *
   * Sólo se atiende en portada: en el archivo de una sección la apertura es
   * otra cosa —la pieza más reciente de esa categoría— y aplicarle el estilo
   * del director cambiaría treinta y nueve páginas por un ajuste pensado para
   * una. Si llega vacío o con un estilo retirado, manda el clásico.
   */
  portadaEstilo?: string;
  /** Color del panel del estilo «Contraste». Sólo lo usa ese estilo. */
  portadaContrasteColor?: string;
  /** Los shorts del canal para el bloque «En vídeo». Vacío = no se pinta. */
  videos?: Video[];
  /** El cuadernillo que se hojea en la portada. Sin él, no sale. */
  cuadernillo?: LibroDePortada | null;
  selectedCategory: string;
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
 * Y tienen que ser recientes (`DIAS_DE_VIDA`): ver `bloqueConVida`.
 */
const MIN_POR_SECCION = 2;
/** Un bloque sale si tiene `MIN_POR_SECCION` noticias de estos últimos días (el director, 21-dic). */
const DIAS_DE_VIDA = 90;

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

/** Noticia ingerida con la misma forma que una entrada propia. */
/**
 * La cuenta del propio medio, se llame «Actualidad Almanzora» o «Editor
 * Actualidad Almanzora»: no es una firma.
 */
function esCuentaDelMedio(autor?: string | null, medio?: string | null): boolean {
  if (!autor || !medio) return false;
  const limpio = (texto: string) => texto.trim().toLowerCase();
  return limpio(autor.replace(/^\s*editor\s+/i, '')) === limpio(medio);
}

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
    autor: esCuentaDelMedio(article.author, article.sourceName) ? null : article.author,
    fecha: article.publishedAt,
    orden: article.orden,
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

/** Lo fijo de la apertura: el cuadernillo y, justo debajo, Comercial Vera (Jorge, 22-dic). */
const fijosDePortada = (cuadernillo?: LibroDePortada | null) => (
  <>
    {cuadernillo && <CuadernilloPortada {...cuadernillo} />}
    <EscaparateComercialVera />
  </>
);

export const NewsPortal: React.FC<NewsPortalProps> = ({
  articles,
  secciones,
  porSeccion,
  destacados,
  portadaSlug,
  portadaEstilo,
  portadaContrasteColor,
  videos = [],
  cuadernillo,
  selectedCategory,
  modo = 'portada',
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  /*
    La hora de la portada, tomada una vez al montarla: decide qué noticias
    programadas no salen aún y qué bloques de sección siguen vivos. Leerla a
    cada pintado haría que la misma portada cambiase sola entre dos renders.
  */
  const [ahora] = useState(() => Date.now());
  /*
    Aquí había un `mostrarTodas` que destapaba la portada entera de un golpe.
    Lo ha sustituido el contador por patrones que vive dentro de
    BloqueNoticias: es estado de ese bloque y de nadie más, y subirlo hasta
    aquí obligaba a la portada a rerenderizarse entera en cada pulsación.
  */

  /*
    Aquí hubo además un filtro por texto sobre lo que la portada tuviera
    cargado. Se retira porque no estaba conectado: la cabecera dejó de mandar
    lo tecleado hace tiempo, así que la consulta llegaba siempre vacía y este
    camino no se recorría nunca. Quien busca hoy usa la lupa, que va contra el
    archivo entero por /api/buscar.json y encuentra también lo que la portada
    no tiene a mano; devolver a la vez un filtro sobre veinte titulares sería
    dos buscadores distintos y peores.
  */
  const filteredArticles = useMemo(
    () =>
      articles.filter(
        (art) => selectedCategory === 'todas' || art.category === selectedCategory
      ),
    [articles, selectedCategory]
  );

  /*
    Al cambiar de sección se vuelve a la primera tanda: dejar el contador
    arriba haría que una sección con tres piezas apareciera «ya desplegada».

    Aquí también se reiniciaba `mostrarTodas`. Ya no hace falta: el bloque de
    cierre sólo existe en portada —donde `selectedCategory` es siempre
    'todas'— así que este efecto nunca llegaba a afectarle.
  */
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory]);

  const isFrontPage = modo === 'portada' && selectedCategory === 'todas';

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
      // Los cuadernillos van tal cual, en el orden del gestor: no son noticias.
      if (bloque.origen) return { bloque, piezas: propias };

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
          if (!p.href || p.href === lead?.href || vistas.has(p.href)) return false;
          vistas.add(p.href);
          return true;
        })
        .sort(porOrdenEditorial)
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
    // Las destacadas tienen su propia banda: aquí sólo van las corrientes.
    const corrientes = secciones.filter((seccion) => !SLUGS_BANDAS.has(seccion.slug));

    /*
      Cada bloque con sus piezas propias (o, sin ellas, las de la portada con
      su categoría), sin repetir entre bloques y sin lo que ya sale arriba.
      Ver lib/bloquesDeSeccion.ts: antes Cultura salía con dos.
    */
    const reparto = repartirPorSeccion(
      corrientes.map((seccion) => seccion.slug),
      porSeccion,
      articles,
      (a) =>
        esDeBloqueDestacado(a) ||
        yaVistas.has(a.id) ||
        /*
          Y tampoco lo que ya luce en una banda.

          `esDeBloqueDestacado` mira la categoría de la pieza, que es una
          sola, pero una entrada puede estar en varias: la de Mancomunidad
          que además es de Antas entra en la banda por una y en el bloque
          de sección por la otra. Comprobando el enlace se cierra ese hueco.
        */
        enBandas.has(claveDePieza(a)),
      PER_SECTION
    );

    return corrientes
      .map((seccion) => ({
        id: seccion.slug,
        label: seccion.nombre.toUpperCase(),
        href: `/seccion/${seccion.slug}`,
        items: reparto[seccion.slug] ?? [],
      }))
      /*
        Un bloque con una sola noticia queda descolgado en una parrilla de
        cuatro columnas, así que se exige un mínimo para pintarlo, y de los
        últimos tres meses: Actividades salía con fichas de marzo de 2025.
      */
      .filter((seccion) => bloqueConVida(seccion.items, ahora, MIN_POR_SECCION, DIAS_DE_VIDA));
  }, [articles, secciones, porSeccion, isFrontPage, lead, support, enBandas, ahora]);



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
    el ancho. En portada los coloca el reparto de abajo; en una sección
    filtrada van en orden, uno tras la apertura y otro tras cada fila.
  */
  const { slots: adSlots } = useAdSlots();
  const mobileAds = useMemo(() => mobileOrder(adSlots), [adSlots]);

  /*
    El reparto de TODA la publicidad de la portada, decidido de antemano
    (lib/portadaNoticias.ts): cada campaña tiene su sitio y la que no cabe sale
    igualmente al final. Antes los intercalados se gastaban según se pintaba,
    con un contador, y con menos bloques en portada alguno no salía.
  */
  /**
   * El bloque de noticias: lo publicado por fecha, menos lo que ya sale arriba
   * (lib/portadaNoticias.ts explica qué entra).
   */
  const noticias = useMemo(() => {
    if (!isFrontPage) return [];
    const arriba = new Set([lead?.id, ...support.map((a) => a.id)].filter((id): id is string => Boolean(id)));
    return noticiasDelBloque(articles, arriba, ahora);
  }, [articles, isFrontPage, lead, support, ahora]);

  /*
    Patrones del bloque a la vista al cargar. Con pocas noticias puede haber
    menos de cuatro, o ninguno: el reparto tiene que saberlo, o pondría
    anuncios detrás de patrones que no se pintan.
  */
  const patronesALaVista = Math.min(PATRONES_INICIALES, Math.ceil(noticias.length / PATRON_NOTICIAS));

  const unidadesCentrales = useUnidadesCentrales();
  const plan = useMemo(
    () =>
      planDeAnunciosDePortada({
        patrones: patronesALaVista,
        elementos: elementos.map((e) => e.tipo),
        laterales: mobileAds.length,
        centrales: unidadesCentrales.length,
      }),
    [patronesALaVista, elementos, mobileAds.length, unidadesCentrales.length]
  );
  /** Lo que va en un sitio: el intercalado del móvil y la unidad central, si les toca. */
  const anunciosEn = (sitio: string) => {
    const movil = plan.movil.get(sitio);
    const centro = plan.centro.get(sitio);
    return (
      <>
        {movil !== undefined && <AdInline slot={mobileAds[movil]} />}
        {centro !== undefined && <AdCentralUnidad indice={centro} />}
      </>
    );
  };


  /** Lo que va en medio y detrás de cada patrón del bloque de noticias, del primero al último. */
  const enMedio = Array.from({ length: patronesALaVista }, (_, i) => anunciosEn(`medio:${i + 1}`));
  const trasPatron = Array.from({ length: patronesALaVista }, (_, i) => anunciosEn(`patron:${i + 1}`));

  /* Sólo lo usa la parrilla filtrada: en portada, el botón y su cuenta son
     asunto del bloque de noticias, que sabe cuántas lleva destapadas. */
  const hasMore = rest.length > visibleCount;

  if (filteredArticles.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <p className="font-serif-title text-2xl font-bold">No hay noticias que coincidan</p>
        <p className="mt-2 text-sm text-zinc-500">Prueba con otra sección.</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-5 md:py-6">
      {/*
        LA APERTURA, en la maqueta que diga el panel.

        Aquí vivían las cien líneas de la apertura clásica escritas a mano. Se
        han mudado a PortadaApertura.tsx, que las guarda como estilo «clasico»
        junto a las otras seis. El clásico se pinta exactamente igual que
        antes: la mudanza no cambió ni una clase.
      */}
      {lead && (
        <PortadaApertura
          lead={lead}
          support={support}
          /* El estilo es cosa de la portada. En el archivo de una sección se
             fuerza el clásico, que es la maqueta que esa página espera. */
          estilo={estiloValido(isFrontPage ? portadaEstilo : undefined)}
          contrasteColor={portadaContrasteColor}
          /* El cuadernillo y Comercial Vera, fijos y fuera del reparto (Jorge, 21 y 22-dic): debajo de
             las dos noticias grandes de la apertura y antes de las cuatro. Solo
             en portada; el archivo de una sección no lo lleva. */
          escaparate={isFrontPage ? fijosDePortada(cuadernillo) : undefined}
        />
      )}

      {isFrontPage ? (
        <>
          {/* Sin apertura no hay hueco dentro: el cuadernillo y Comercial Vera van igualmente arriba. */}
          {!lead && fijosDePortada(cuadernillo)}

          {/* La primera campaña del carril central, tras las cuatro noticias de la apertura (Jorge, 21-dic). */}
          {anunciosEn('apertura')}

          {/*
            LAS NOTICIAS, en un solo bloque y por fecha, pegadas a la apertura
            (21-dic, el director: «las noticias deben estar agrupadas en un
            solo bloque»). Antes iban al pie, como «Todas las noticias», con
            todas las secciones y bandas en medio.

            Sin cabecera ni rayas negras y en patrones que van cambiando de
            diseño, con una campaña central detrás de cada uno (Jorge, 21-dic).
          */}
          <BloqueNoticias piezas={noticias} medio={enMedio} trasPatron={trasPatron} />

          {/*
            LA FILA DE TRES: la serie de investigación, el archivo sonoro y la
            emisora en directo. Detrás de las noticias y delante de las
            secciones: el sitio donde se enseña lo que este medio es además de
            una sucesión de titulares.
          */}
          <TresTarjetas />

          {/* Los bloques de sección y las bandas destacadas, intercalados. */}
          <div className="mt-8 space-y-9">
            {elementos.map((elemento, indice) => (
              <React.Fragment key={elemento.clave}>
                {elemento.tipo === 'seccion' ? (
                  <section>
                    <SectionTitle title={elemento.seccion.label} href={elemento.seccion.href} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
                      {elemento.seccion.items.slice(0, PER_SECTION).map((article, index) => (
                        <React.Fragment key={article.id}>
                          <ThumbCard article={article} />
                          {/*
                            A mitad de sección. En escritorio va oculto, así
                            que no ocupa celda y no descuadra la parrilla.
                          */}
                          {index === 1 && anunciosEn(`mitad:${indice}`)}
                        </React.Fragment>
                      ))}
                    </div>
                    {anunciosEn(`fin:${indice}`)}
                  </section>
                ) : (
                  <BloqueDestacadoPortada bloque={elemento.banda.bloque} piezas={elemento.banda.piezas} />
                )}

                {/*
                  «En vídeo» va enganchado DETRÁS DE FIESTAS, no en una posición
                  fija de la lista. Fiestas es hoy el último destacado, pero el
                  orden de las bandas depende de cuántas secciones haya ese día;
                  atándolo al bloque en vez de a un índice, el vídeo lo sigue
                  aunque mañana se mueva o se añada otra banda por delante.
                */}
                {elemento.tipo === 'destacado' &&
                  elemento.banda.bloque.slug === 'fiestas' &&
                  videos.length > 0 && <BloqueVideos videos={videos} />}

                {/* Detrás de cada bloque: lo que le toque del reparto. */}
                {anunciosEn(`tras:${indice}`)}
              </React.Fragment>
            ))}
          </div>

          {/*
            Las campañas sin sitio, que solo pasa con una portada muy corta:
            mejor al final que sin salir. Lo pagado se ve.
          */}
          {plan.movilSobrantes.map((numero) => (
            <AdInline key={`m-${numero}`} slot={mobileAds[numero]} />
          ))}
          {plan.centroSobrantes.map((numero) => (
            <AdCentralUnidad key={`c-${numero}`} indice={numero} />
          ))}
        </>
      ) : (
        <>
          {/* Primer anuncio en móvil: justo tras la apertura. */}
          <AdInline slot={mobileAds[0]} />

          {/* Cuatro por fila y no tres: con el lateral fuera hay ancho de sobra.
              Un intercalado tras cada fila de cuatro, en orden: el 2.º, el 3.º… */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
            {visibleRest.map((article, index) => (
              <React.Fragment key={article.id}>
                <ThumbCard article={article} />
                {index % 4 === 3 && <AdInline slot={mobileAds[1 + Math.floor(index / 4)]} />}
              </React.Fragment>
            ))}
          </div>
        </>
      )}

      {/*
        El botón de la parrilla filtrada, que es otro caso: ahí no hay patrones,
        sino una rejilla simple que va creciendo de doce en doce. En portada no
        se pinta porque el bloque de noticias trae el suyo.
      */}
      {!isFrontPage && hasMore && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-sm font-bold uppercase tracking-wide hover:bg-zinc-900 hover:text-white hover:border-zinc-900 dark:hover:bg-white dark:hover:text-zinc-900 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Ver más noticias
            <span className="font-mono text-xs text-zinc-400">
              ({rest.length - visibleCount})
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
    </div>
  );
};

/** Pieza de bloque de sección: foto pequeña arriba y titular. Sin entradilla. */
const ThumbCard: React.FC<{ article: ArticuloEnPortada }> = ({ article }) => (
  <a href={rutaDe(article)} className="group block">
    {/* El sello va sobre la foto: se ve antes que el titular, que es de lo que
        se trata —reconocer la pieza de un vistazo—. */}
    <div className="relative overflow-hidden rounded-lg aspect-16/10 bg-zinc-100 dark:bg-zinc-900">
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
    {/* Entero, aunque las filas no casen: «los titulares no pueden salir cortados» (el director, 21-dic). */}
    <h3 className="mt-2 font-serif-title text-[17px] font-bold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors">
      {article.title}
    </h3>
    <div className="mt-1 flex items-center gap-2 text-[11px] font-mono uppercase text-zinc-500">
      <span>{article.fechaCorta}</span>
      <span>·</span>
      <span className="group-hover:text-brand-600 group-hover:underline">Leer</span>
    </div>
  </a>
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
