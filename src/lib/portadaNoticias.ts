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

/**
 * EL DISEÑO DEL BLOQUE (Jorge, 21-dic, 23:25): sin la cabecera «NOTICIAS» ni rayas negras, y
 * «patrones de diseños profesionales diferentes […] muy periodísticos», con la publicidad central
 * en orden entre uno y otro. Cada patrón lleva cinco noticias y su diseño va rotando; ver
 * `patronesDeLaPortada` y components/BloqueNoticias.tsx.
 */
export const PATRON_NOTICIAS = 5;
/** Patrones a la vista al abrir la portada: veinte noticias, más las siete de la apertura. */
export const PATRONES_INICIALES = 4;
/** Patrones que destapa cada pulsación de «Mostrar más noticias». */
export const PATRONES_POR_PULSACION = 2;

/**
 * Los diseños, en el orden en que rotan:
 *   - `abridor`   una grande a lo ancho (foto a un lado, texto al otro) y cuatro titulares en fila;
 *   - `columnas`  tres en columnas con foto y entradilla, y dos más en línea;
 *   - `doble`     dos grandes lado a lado y tres titulares debajo;
 *   - `rio`       una con la foto al otro lado y una lista de titulares en dos columnas.
 * `rio` admite cualquier número de piezas: es el del último patrón si se queda corto.
 */
export const DISENOS = ['abridor', 'columnas', 'doble', 'rio'] as const;
export type Diseno = (typeof DISENOS)[number];

/** Las noticias de los `cuantos` primeros patrones, cada una con su diseño. */
export function patronesDeLaPortada<T>(piezas: readonly T[], cuantos: number): Array<{ diseno: Diseno; piezas: T[] }> {
  const salida: Array<{ diseno: Diseno; piezas: T[] }> = [];
  for (let i = 0; i < cuantos && i * PATRON_NOTICIAS < piezas.length; i++) {
    const suyas = piezas.slice(i * PATRON_NOTICIAS, (i + 1) * PATRON_NOTICIAS);
    salida.push({ diseno: suyas.length < PATRON_NOTICIAS ? 'rio' : DISENOS[i % DISENOS.length], piezas: suyas });
  }
  return salida;
}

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
  /** Patrones del bloque de noticias a la vista al cargar. */
  patrones: number;
  /** Los bloques que van detrás del de noticias, en su orden. */
  elementos: ReadonlyArray<'seccion' | 'destacado'>;
  /** Huecos de las bandas con campaña: bajo 1.280 px salen intercalados. */
  laterales: number;
  /** Campañas del carril central. */
  centrales: number;
}

/**
 * Sitio → número de campaña. Los sitios se llaman:
 *   - `apertura`   detrás de la apertura y sus cuatro últimas noticias;
 *   - `medio:N`    en medio del patrón N del bloque de noticias (desde 1);
 *   - `patron:N`   detrás del patrón N;
 *   - `mitad:I`, `fin:I`  dentro del bloque de sección I (desde 0);
 *   - `tras:I`     detrás del bloque I, sea sección o banda.
 * Los mapas conservan el orden de la página.
 *
 * Comercial Vera no está: es fijo, va dentro de la apertura y no forma parte del
 * reparto (Jorge, 21-dic: «esta publicidad es fija, no va en el esquema»).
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
  const { patrones, elementos, laterales, centrales } = entrada;
  const numeros = rango(1, patrones + 1);

  /*
    EL CARRIL CENTRAL, en orden (Jorge, 21-dic): el primero tras las cuatro
    noticias de la apertura, y uno detrás de cada patrón del bloque de
    noticias. Los que quedan, repartidos por las secciones y bandas como
    siempre (repartirCandidatas): espaciados y, si hay sitio, nunca pegados
    al pie detrás del último bloque.
  */
  const enNoticias = ['apertura', ...numeros.map((n) => `patron:${n}`)].slice(0, centrales);
  const quedan = centrales - enNoticias.length;
  let candidatas = rango(0, elementos.length - 1);
  if (candidatas.length < quedan) candidatas = rango(0, elementos.length);
  const enSecciones = repartirCandidatas(candidatas, quedan).map((i) => `tras:${i}`);
  const centro = new Map([...enNoticias, ...enSecciones].map((sitio, numero) => [sitio, numero] as const));
  const centroSobrantes = rango(centro.size, centrales);

  /*
    EL MÓVIL. Los mismos huecos de las bandas de escritorio, intercalados. En
    el bloque de noticias van EN MEDIO de cada patrón, no detrás: detrás ya va
    uno del centro, y dos anuncios seguidos parecen un solo cartel. Después,
    dos por bloque de sección —a mitad y al final, como siempre— y uno tras
    cada banda destacada. En orden de página.
  */
  const sitiosMovil = [
    ...numeros.map((n) => `medio:${n}`),
    ...elementos.flatMap((tipo, i) => (tipo === 'seccion' ? [`mitad:${i}`, `fin:${i}`] : [`tras:${i}`])),
  ];
  const movil = new Map(sitiosMovil.slice(0, laterales).map((sitio, numero) => [sitio, numero] as const));
  const movilSobrantes = rango(movil.size, laterales);

  return { movil, centro, movilSobrantes, centroSobrantes };
}
