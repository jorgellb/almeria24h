import { repartirCandidatas } from './adPlacement.ts';

/**
 * El bloque único de noticias de la portada y el sitio de cada anuncio.
 *
 * POR QUÉ EXISTE (21-dic-2026). El director: «las noticias deben estar
 * agrupadas en un solo bloque». La portada enseñaba siete arriba y el resto en
 * «Todas las noticias», al pie, con Agricultura, Turismo, Cultura y las bandas
 * en medio; y lo que caía en un bloque de sección no salía en ninguno de los
 * dos trozos. Ahora, tras la apertura y su apoyo, va un bloque con todo lo
 * publicado por fecha, y después las secciones y las bandas.
 *
 * Y LA PUBLICIDAD (Jorge, el mismo día: «la publicidad es importante que se
 * despliegue correctamente»). Los anuncios intercalados del móvil se gastaban
 * según se iba pintando: uno tras la apertura, dos por bloque de sección y el
 * resto en «Todas las noticias». Con menos bloques en portada, alguna campaña
 * pagada no habría salido. Ahora el sitio de cada una se decide aquí, de
 * antemano, y lo que no cabe sale igualmente al final.
 */

/** Noticias de cada tramo del bloque: dos filas de tres en escritorio. */
export const TRAMO_NOTICIAS = 6;
/** Tramos a la vista al abrir la portada: con la apertura y su apoyo, 25 noticias. */
export const TRAMOS_INICIALES = 3;
/** Tramos que destapa cada pulsación de «Mostrar más noticias». */
export const TRAMOS_POR_PULSACION = 2;
/** Tras qué tramo va Comercial Vera: cerca de donde estaba, bajo la primera pantalla. */
export const TRAMO_DEL_ESCAPARATE = 1;

interface Noticia {
  id: string;
  category: string;
  isOpinion?: boolean;
  publishedAt: string;
}

/** Lo que tiene sitio propio fuera del bloque: las columnas y las entrevistas. */
const FUERA_DEL_BLOQUE = new Set(['opinion', 'entrevistas']);

function instante(noticia: Noticia): number {
  const valor = Date.parse(noticia.publishedAt);
  return Number.isNaN(valor) ? Number.NEGATIVE_INFINITY : valor;
}

/**
 * Lo que va en el bloque de noticias, de más reciente a más antigua.
 *
 * Por FECHA Y HORA, no por «Entradas → Ordenar»: el orden a mano sirve para
 * elegir la apertura y su apoyo, que siguen como estaban, pero el director
 * pide que cada noticia esté «en el lugar que le corresponde por fecha». Con
 * el orden a mano, una entrada del 4-nov con número 5 se colaba arriba.
 *
 * Entra la Mancomunidad, con su sello. Una noticia puede salir aquí y además
 * en su sección o en su banda («con independencia de que aparezcan publicadas
 * tanto en un lado como en el otro»).
 *
 * @param apartadas las que ya salen arriba: la apertura y su apoyo.
 */
export function noticiasDelBloque<T extends Noticia>(
  noticias: readonly T[],
  apartadas: ReadonlySet<string>,
  ahora: number
): T[] {
  return noticias
    .filter((n) => !apartadas.has(n.id))
    .filter((n) => !n.isOpinion && !FUERA_DEL_BLOQUE.has(n.category))
    // Una noticia programada para mañana no puede aparecer hoy.
    .filter((n) => !(instante(n) > ahora))
    .sort((a, b) => instante(b) - instante(a));
}

/* ── La publicidad ────────────────────────────────────────────────────── */

export interface EntradaPlan {
  /** Tramos del bloque de noticias a la vista al cargar. */
  tramos: number;
  /** Tras qué tramo va Comercial Vera (1 = el primero); null si no sale. */
  tramoDelEscaparate: number | null;
  /** Los bloques que van detrás del de noticias, en su orden. */
  elementos: ReadonlyArray<'seccion' | 'destacado'>;
  /** Huecos de las bandas con campaña: bajo 1.280 px salen intercalados. */
  laterales: number;
  /** Campañas del carril central. */
  centrales: number;
}

/**
 * Sitio → número de campaña. Los sitios se llaman:
 *   - `apertura`   detrás de la apertura y su apoyo;
 *   - `tramo:N`    detrás del tramo N del bloque de noticias (desde 1);
 *   - `mitad:I`, `fin:I`  dentro del bloque de sección I (desde 0);
 *   - `tras:I`     detrás del bloque I, sea sección o banda.
 * Los mapas conservan el orden de la página.
 */
export interface PlanDeAnuncios {
  /** Huecos de las bandas (su número en el orden de móvil), solo bajo 1.280 px. */
  movil: Map<string, number>;
  /** Unidades del carril central, a cualquier ancho. */
  centro: Map<string, number>;
  /** Los que no tienen sitio: van al final, para que ninguno se quede sin salir. */
  movilSobrantes: number[];
  centroSobrantes: number[];
}

function rango(desde: number, hasta: number): number[] {
  return Array.from({ length: Math.max(0, hasta - desde) }, (_, i) => desde + i);
}

export function planDeAnunciosDePortada(entrada: EntradaPlan): PlanDeAnuncios {
  const { tramos, tramoDelEscaparate, elementos, laterales, centrales } = entrada;
  const tramosLibres = rango(1, tramos + 1).filter((t) => t !== tramoDelEscaparate);

  /*
    EL MÓVIL. Los mismos huecos de las bandas de escritorio, intercalados: uno
    tras la apertura, uno tras cada tramo de noticias (menos el de Comercial
    Vera, que ya es publicidad), dos por bloque de sección —a mitad y al
    final, como siempre— y uno tras cada banda destacada. En orden de página.
  */
  const sitiosMovil = [
    'apertura',
    ...tramosLibres.map((t) => `tramo:${t}`),
    ...elementos.flatMap((tipo, i) => (tipo === 'seccion' ? [`mitad:${i}`, `fin:${i}`] : [`tras:${i}`])),
  ];
  const movil = new Map(sitiosMovil.slice(0, laterales).map((sitio, numero) => [sitio, numero] as const));
  const movilSobrantes = rango(movil.size, laterales);

  /*
    EL CARRIL CENTRAL. Los tramos de noticias y los bloques de detrás cuentan
    como una sola lista, y el reparto es el de siempre (repartirCandidatas):
    el primero en el primer sitio libre y los demás espaciados. Nunca detrás
    de Comercial Vera, y detrás del último bloque solo si no hay más sitio.
  */
  const sitioTras = (bloque: number) => (bloque <= tramos ? `tramo:${bloque}` : `tras:${bloque - tramos - 1}`);
  const total = tramos + elementos.length;
  const escaparate = tramoDelEscaparate ?? -1;
  let candidatas = rango(1, total).filter((b) => b !== escaparate);
  if (candidatas.length < centrales) candidatas = rango(1, total + 1).filter((b) => b !== escaparate);
  const elegidas = repartirCandidatas(candidatas, centrales);
  const centro = new Map(elegidas.map((bloque, numero) => [sitioTras(bloque), numero] as const));
  const centroSobrantes = rango(centro.size, centrales);

  return { movil, centro, movilSobrantes, centroSobrantes };
}
