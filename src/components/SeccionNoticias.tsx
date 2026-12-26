import React, { useMemo } from 'react';
import { Newspaper } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { MostrarMas, useTandas, POR_TANDA } from './MostrarMas';
import { tintaDe } from '../lib/paletaSeccion';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { agruparPorPeriodo, porOrdenEditorial } from '../lib/ordenEditorial';
import { diaDe } from '../lib/format';
import { propsDeFoto } from '../lib/fotos';

/**
 * Noticias: la hemeroteca y el índice del diario.
 *
 * Esta sección no es un tema, es el CAJÓN: 1.252 de las 1.507 entradas
 * publicadas llevan la categoría «noticias», el 83% del periódico, y además
 * está marcada como general, así que su archivo muestra toda la actualidad y
 * no sólo lo suyo. Diseñarla como las otras seis —un color, un asunto, una
 * maqueta temática— sería mentir sobre lo que es.
 *
 * De ahí las tres decisiones, que no se parecen a las de ninguna otra sección:
 *
 *   · EL FONDO ES NEUTRO. Darle un color propio sería apropiarse del de otra
 *     sección, porque aquí sale todo mezclado. El color lo ponen los
 *     distintivos de cada pieza: cada una lleva el de la parte del diario a la
 *     que pertenece, con la tinta que ya tiene esa sección. Es el único sitio
 *     donde saber de qué sección es una noticia es información y no ruido; en
 *     Agricultura, poner «Agricultura» en cada fila sería repetir la cabecera.
 *
 *   · EL ÍNDICE LLEVA, NO FILTRA, y sus números son los del ARCHIVO ENTERO,
 *     no los de lo que hay cargado. Es la diferencia importante: aquí se
 *     cargan unos cientos de piezas de mil doscientas, así que un filtro en el
 *     navegador enseñaría «Garrucha 154» y luego mostraría las pocas que
 *     hubieran entrado en la ventana. Eso ya pasó una vez en la cabecera y
 *     acabó en «No hay noticias que coincidan». Cada entrada del índice lleva
 *     a su propia página de sección, que tiene el archivo completo.
 *
 *   · EL LISTADO VA CRONOLÓGICO Y SEGUIDO, sin escalones ni destacadas: quien
 *     entra en «Noticias» viene a ver qué hay de nuevo en el diario, en orden.
 *
 * La tipografía, la de siempre.
 */

export interface EntradaDeIndice {
  slug: string;
  nombre: string;
  /** Piezas publicadas en TODA la base, no en lo que se ha cargado aquí. */
  total: number;
}

export interface TemaDePieza {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Sección de cada pieza, por slug. La resuelve la página. */
  temas: Record<string, TemaDePieza>;
  /** Las secciones del diario, con su recuento real. */
  secciones: EntradaDeIndice[];
  /** Los municipios, con su recuento real. */
  pueblos: EntradaDeIndice[];
  nombreSeccion: string;
  descripcion?: string | null;
  /** Si el servidor guardó más piezas para las siguientes tandas. */
  hayMas?: boolean;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

const diaSemana = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { weekday: 'long', timeZone: 'Europe/Madrid' });

/**
 * EL SISTEMA GRÁFICO DE LA HEMEROTECA: cada día es una plana.
 *
 * El archivo iba en una lista de dos columnas donde las treinta filas pesaban
 * exactamente lo mismo —distintivo, titular, entradilla y miniatura cuadrada,
 * repetido—. Leído seguido no parecía un periódico sino un volcado: nada
 * indicaba qué era importante y nada rompía la textura.
 *
 * La variedad NO se reparte con un contador que va alternando maquetas, que es
 * lo que se nota en cuanto se mira dos veces. Sale del contenido: las piezas se
 * agrupan por jornada y la composición de cada plana depende de cuántas trae
 * ese día. Midiendo diez días publicados salen entre una y seis piezas por
 * jornada —dos días de una, tres de dos, uno de tres, tres de cuatro y uno de
 * seis—, así que la página cambia de forma sola y por un motivo verdadero.
 *
 * Y el orden NO se toca. El comentario de arriba defendía el listado seguido
 * porque quien entra en Noticias viene a ver qué hay de nuevo, en orden; eso
 * sigue siendo cierto. Una plana es un tramo consecutivo, nunca una selección:
 * cambia el ritmo, no la secuencia.
 */

/** La marca de sección, con la tinta de su parte del diario. */
const Marca: React.FC<{ tema: TemaDePieza | null }> = ({ tema }) =>
  tema ? (
    <span className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${tintaDe(tema.slug)}`}>
      {tema.nombre}
    </span>
  ) : null;

/**
 * El cabecillo de la plana: la fecha de la jornada, con su filete grueso.
 *
 * Es lo que convierte el desplazamiento en un paso de ediciones en vez de un
 * muro. Lleva el día de la semana porque es lo que lleva la cabecera de un
 * diario, y porque en un archivo ayuda a situarse más que la cifra sola.
 */
const Cabecillo: React.FC<{ iso: string }> = ({ iso }) => (
  /* `data-corte` lo lee el botón de «mostrar más» para reanudar la lectura en
     la cabecera de una edición y no a mitad de una plana. */
  <p
    data-corte=""
    className="mt-10 flex items-baseline gap-2 border-b-2 border-zinc-900/75 pb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.24em] dark:border-zinc-100/60">
    <span>{diaSemana(iso)}</span>
    <span className="text-zinc-500">{fechaLarga(iso)}</span>
  </p>
);

/**
 * Pieza de apertura de plana: banda apaisada, foto a un lado y texto al otro.
 *
 * Se distingue a propósito de la apertura de la página, que pone la foto
 * ARRIBA y el titular debajo. Repetir aquella forma cada pocas planas la
 * gastaría y le quitaría jerarquía a la de verdad.
 */
const Banda: React.FC<{ p: ArticuloEnPortada; tema: TemaDePieza | null }> = ({ p, tema }) => (
  <article className="py-6">
    {/*
      EL TEXTO VA CENTRADO CONTRA LA FOTO, no alineado arriba.

      Un titular con dos líneas de entradilla nunca va a igualar el alto de
      una fotografía, así que alineándolo arriba quedaba un hueco al pie que
      parecía un fallo de maqueta. Centrado, el blanco se reparte y el bloque
      se lee como una composición, que es lo que hace el papel con un faldón.

      El recorte baja a 16:9 y la imagen pesa un 20% más que el texto: manda
      la fotografía, pero sin dejar la columna de al lado en nada.
    */}
    <a href={enlace(p)} className="group grid items-center gap-7 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      {hayFoto(p.imageUrl) && (
        <span className="block overflow-hidden rounded-lg bg-zinc-900/10 dark:bg-zinc-100/10">
          <img
            src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 1024px) 672px, (min-width: 640px) 51vw, 92vw')}
            alt=""
            loading="lazy"
            className="aspect-[16/9] w-full object-cover object-[center_38%] transition-transform duration-700 group-hover:scale-[1.03]"
          />
        </span>
      )}
      <span className="min-w-0">
        <Marca tema={tema} />
        <h3 className="mt-1.5 font-serif-title text-2xl font-black leading-[1.12] transition-colors group-hover:text-brand-600 lg:text-[28px]">
          {sinPrefijoMancomunidad(p.title)}
        </h3>
        {sinFirmaDuplicada(p.subtitle, p.author) && (
          <p className="mt-2.5 font-news-body text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-400">
            {sinFirmaDuplicada(p.subtitle, p.author)}
          </p>
        )}
      </span>
    </a>
  </article>
);

/** Pieza media: foto encima, titular debajo. La forma de columna de siempre. */
const Media: React.FC<{ p: ArticuloEnPortada; tema: TemaDePieza | null; grande?: boolean }> = ({
  p,
  tema,
  grande = false,
}) => (
  <article className="py-6">
    <a href={enlace(p)} className="group block">
      {hayFoto(p.imageUrl) && (
        <span className="mb-3.5 block overflow-hidden rounded-lg bg-zinc-900/10 dark:bg-zinc-100/10">
          <img
            src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 1024px) 912px, (min-width: 640px) 96vw, 138vw')}
            alt=""
            loading="lazy"
            className={`w-full object-cover object-[center_38%] transition-transform duration-700 group-hover:scale-[1.03] ${
              grande ? 'aspect-[16/9]' : 'aspect-[4/3]'
            }`}
          />
        </span>
      )}
      <Marca tema={tema} />
      <h3
        className={`mt-1.5 font-serif-title font-black leading-[1.15] transition-colors group-hover:text-brand-600 ${
          grande ? 'text-2xl lg:text-[26px]' : 'text-lg'
        }`}
      >
        {sinPrefijoMancomunidad(p.title)}
      </h3>
      {sinFirmaDuplicada(p.subtitle, p.author) && (
        <p className="mt-2 font-news-body text-sm leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
          {sinFirmaDuplicada(p.subtitle, p.author)}
        </p>
      )}
    </a>
  </article>
);

/**
 * Breve: sin fotografía, a propósito.
 *
 * Es lo que crea el contraste. Si todas las piezas llevan imagen, ninguna
 * destaca; quitándola de las cortas, la fotografía vuelve a significar «esto
 * es lo importante de hoy», que es como funciona una plana de papel.
 */
const Breve: React.FC<{ p: ArticuloEnPortada; tema: TemaDePieza | null }> = ({ p, tema }) => (
  <article className="border-t border-zinc-400/25 py-3.5 dark:border-zinc-600/30">
    <a href={enlace(p)} className="group block">
      <Marca tema={tema} />
      <h3 className="mt-1 font-serif-title text-[15px] font-bold leading-snug transition-colors group-hover:text-brand-600">
        {sinPrefijoMancomunidad(p.title)}
      </h3>
    </a>
  </article>
);

/** Un bloque del índice: nombre, recuento y enlace a su archivo completo. */
const Indice: React.FC<{ titulo: string; entradas: EntradaDeIndice[] }> = ({ titulo, entradas }) =>
  entradas.length === 0 ? null : (
    <div>
      <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
        {titulo}
      </p>
      <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
        {entradas.map((e) => (
          <li key={e.slug}>
            <a
              href={`/seccion/${e.slug}`}
              className="flex items-baseline gap-1.5 border-b border-transparent transition-colors hover:border-zinc-400 dark:hover:border-zinc-500"
            >
              <span className={`font-serif-title text-[15px] font-bold ${tintaDe(e.slug)}`}>
                {e.nombre}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">{e.total}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );

export const SeccionNoticias: React.FC<Props> = ({
  piezas,
  temas,
  secciones,
  pueblos,
  nombreSeccion,
  descripcion,
  hayMas: hayMasAlPrincipio,
}) => {
  const {
    piezas: cargadas,
    hayMas,
    cargando,
    fallo,
    mas,
  } = useTandas('noticias', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(
    () => [...cargadas].sort(porOrdenEditorial),
    [cargadas]
  );

  /*
    LAS PLANAS: lo que va detrás de la apertura, agrupado por jornada.

    Es un agrupado, no una selección: las jornadas van de la más reciente a la
    más antigua y, dentro de cada una, en el orden de la redacción (16-dic). De
    ahí sale la variedad de la página, porque un día trae una pieza y otro seis.
  */
  const planas = useMemo(
    () =>
      agruparPorPeriodo(todas.slice(1), (p) => diaDe(p.publishedAt)).map(({ clave, piezas: delDia }) => ({
        clave,
        iso: delDia[0].publishedAt,
        piezas: delDia,
      })),
    [todas]
  );

  /*
    La publicidad va ENTRE planas, no dentro de una.

    Antes se metía cada tantas filas de la lista, y con las planas eso partiría
    una composición por la mitad. Entre ediciones cae donde el papel deja el
    corte, y de paso ninguna rejilla se descuadra.

    ESTE GANCHO VA ANTES DEL `return` DE LISTA VACÍA. Puesto debajo era una
    llamada condicional: con la sección a cero no se ejecutaba, y al llegar la
    primera pieza React se encontraba con más hooks que en el render anterior.
  */
  const posicionesCentrales = useAnunciosDeSeccion(planas.length);

  if (todas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay piezas en esta sección.
      </p>
    );
  }

  const [abre] = todas;

  /* La sección de una pieza: la que resolvió la página y, si no la trae —las
     ingeridas no están en la tabla de entradas—, la que ya venía puesta. */
  const temaDe = (p: ArticuloEnPortada): TemaDePieza | null => {
    const propio = temas[p.slug];
    if (propio) return propio;
    return p.categoryLabel ? { slug: p.category, nombre: p.categoryLabel } : null;
  };

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera */}
        <header className="border-b border-zinc-400/40 pb-5 dark:border-zinc-600/40">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-600 dark:text-zinc-400">
            <Newspaper className="h-4 w-4" aria-hidden="true" />
            Todo el diario
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {descripcion && (
            <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-700 dark:text-zinc-400">
              {descripcion}
            </p>
          )}
        </header>

        {/*
          El cabecillo abre también la apertura.

          Sin esto, la fecha del día salía DOS veces: una en la apertura, al
          pie del titular, y otra cuatro centímetros más abajo como cabecillo
          de su propia plana, que es la misma jornada. Poniéndolo arriba, la
          página entera se lee como ediciones sucesivas desde el primer
          renglón, y la plana de ese día ya no lo repite.
        */}
        <Cabecillo iso={abre.publishedAt} />

        {/*
          La apertura, a toda página.

          La fotografía ocupa el ancho entero y el titular va DEBAJO, no al
          lado: es lo que hace un diario en su portada y lo que permite que la
          imagen se vea de verdad. Encima del texto se leería peor y obligaría
          a oscurecer la foto justo donde suele estar lo que se quiere ver.

          El recorte se ensancha con la pantalla: 16:9 en el móvil, donde la
          columna es estrecha y la foto cabe de sobra, y hasta 2,5:1 en
          sobremesa. No es capricho. La columna mide unos mil píxeles porque a
          la derecha va el faldón, y un 16:9 ahí son quinientos ochenta de
          alto: sumados a la cabecera dejaban el titular POR DEBAJO del primer
          pantallazo. Se probó a 2:1 y seguía cayéndose. A 2,5:1 la fotografía
          manda y el titular se lee sin bajar.

          El ancho se topa en 1.024 px, que es la anchura MEDIANA del archivo
          de fotografías: la mitad de las mil trescientas no llega ahí, y
          estirarlas más sólo las emborrona.

          Y el encuadre se sube al 38% en vez de centrarse. Un recorte de
          2,5:1 sobre una foto casi cuadrada —el 7% del archivo lo es, y las
          apaisadas de 4:3 no andan lejos— tira con más de la mitad del alto,
          y centrado corta las cabezas: se vio en una entrevista de Lubrín,
          donde el retratado aparecía sin coronilla. Subiendo el encuadre
          entran las caras, y en los paisajes sólo se gana un poco de cielo.
        */}
        <article className="border-b border-zinc-400/25 py-8 dark:border-zinc-600/30">
          <a href={enlace(abre)} className="group block">
            {hayFoto(abre.imageUrl) && (
              <span className="mb-5 block w-full max-w-5xl overflow-hidden rounded-xl bg-zinc-900/10 shadow-[0_18px_44px_-28px_rgba(0,0,0,0.55)] ring-1 ring-black/5 dark:bg-zinc-100/10 dark:ring-white/10">
                <img
                  src={abre.imageUrl} {...propsDeFoto(abre.imageUrl, '(min-width: 1024px) 1024px, (min-width: 640px) 96vw, 92vw')}
                  alt=""
                  fetchPriority="high"
                  className="aspect-16/9 w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.02] sm:aspect-[2.2/1] lg:aspect-[2.5/1]"
                />
              </span>
            )}
            {/* El texto se queda en medida de lectura: un titular de 1.200
                píxeles de ancho no se lee, se recorre. */}
            <span className="block max-w-4xl">
              <Marca tema={temaDe(abre)} />
              <h2 className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.12] transition-colors group-hover:text-brand-600 sm:text-[2.2rem] lg:text-[2.5rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-3 font-news-body text-base leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {fechaLarga(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/*
          El índice del diario. Los números son los de la base entera y cada
          uno lleva a su archivo completo; no filtran aquí a propósito.
        */}
        <nav aria-label="Índice del diario" className="grid gap-6 border-b border-zinc-400/25 py-6 lg:grid-cols-[1.3fr_1fr] dark:border-zinc-600/30">
          <Indice titulo="Secciones" entradas={secciones} />
          <Indice titulo="Pueblos" entradas={pueblos} />
        </nav>

        {/*
          LA HEMEROTECA, PLANA A PLANA.

          Cuatro composiciones, y la que toca la decide cuántas piezas trae la
          jornada. No hay contador que vaya alternando maquetas: eso se nota a
          la segunda pasada y además mentiría, porque haría parecer importante
          a la pieza que le tocó el hueco grande.

            una pieza     → banda apaisada, foto a un lado
            dos           → dos columnas a la par
            tres          → una destacada y dos breves al costado
            cuatro o más  → destacada arriba y faldón de breves debajo

          Los breves van SIN fotografía a propósito. Es lo que devuelve
          significado a la imagen: si la lleva todo, no destaca nada.
        */}
        {planas.map((plana, indice) => {
          const [primera, ...siguen] = plana.piezas;
          const tocaAnuncio = posicionesCentrales.includes(indice + 1);

          return (
            <React.Fragment key={plana.clave}>
              {/* El del primer día ya lo puso la apertura. */}
              {plana.clave !== diaDe(abre.publishedAt) && <Cabecillo iso={plana.iso} />}

              {plana.piezas.length === 1 && (
                <Banda p={primera} tema={temaDe(primera)} />
              )}

              {plana.piezas.length === 2 && (
                <div className="grid gap-x-9 sm:grid-cols-2">
                  {plana.piezas.map((p) => (
                    <Media key={p.id} p={p} tema={temaDe(p)} />
                  ))}
                </div>
              )}

              {plana.piezas.length === 3 && (
                <div className="grid gap-x-9 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <Media p={primera} tema={temaDe(primera)} grande />
                  </div>
                  <div className="lg:pt-6">
                    {siguen.map((p) => (
                      <Breve key={p.id} p={p} tema={temaDe(p)} />
                    ))}
                  </div>
                </div>
              )}

              {plana.piezas.length >= 4 && (
                <>
                  <Banda p={primera} tema={temaDe(primera)} />
                  <div className="grid gap-x-9 sm:grid-cols-2 lg:grid-cols-3">
                    {siguen.map((p) => (
                      <Breve key={p.id} p={p} tema={temaDe(p)} />
                    ))}
                  </div>
                </>
              )}

              {tocaAnuncio && (
                <div className="py-7">
                  <AdCentralUnidad indice={posicionesCentrales.indexOf(indice + 1)} />
                </div>
              )}
            </React.Fragment>
          );
        })}

        <MostrarMas
          restantes={0}
          hay={hayMas}
          cargando={cargando}
          fallo={fallo}
          onMas={mas}
          className="border-zinc-400/60 text-zinc-700 hover:border-zinc-700 hover:text-zinc-900 dark:border-zinc-600 dark:text-zinc-300 dark:hover:border-zinc-400 dark:hover:text-zinc-100"
        />
      </div>
    </div>
  );
};
