/**
 * Bloques destacados de la portada.
 *
 * Son cuatro secciones con peso editorial propio —Mancomunidad, Entrevistas,
 * Opinión y Fiestas— que no se pintan como el resto: cada una tiene su fondo y
 * su maquetación. Por eso van declaradas aquí y no salen sin más de la tabla de
 * categorías: el diseño de cada una es específico y no se puede describir con
 * un registro genérico en la base de datos.
 *
 * Lo que SÍ vive en la base es la categoría en sí, con su SEO y su archivo en
 * /seccion. Este fichero sólo dice «estas cuatro se pintan aparte y así».
 *
 * Fiestas no lleva noticias: enseña los cuadernillos del gestor (Cuadernillos),
 * que es lo que pidió la redacción el 15-dic. Sus noticias salen en la portada
 * como las demás.
 *
 * Es seguro para el navegador: no toca la base de datos.
 */

export type VarianteDestacado = 'mancomunidad' | 'entrevistas' | 'opinion' | 'fiestas';

export interface BloqueDestacado {
  /** Slug de la categoría en la base de datos. */
  slug: string;
  variante: VarianteDestacado;
  /**
   * Nombre de la categoría en el panel y en su archivo /seccion. Va aparte del
   * título del bloque porque en portada cabe una cabecera larga y en un menú
   * o una miga de pan, no.
   */
  nombreCategoria: string;
  /** Línea pequeña sobre el título. */
  antetitulo?: string;
  titulo: string;
  /** Línea de apoyo bajo el título. */
  subtitulo?: string;
  /**
   * Pintar la banda aunque no haya nada que enseñar, sólo con su rótulo.
   *
   * Por defecto una sección vacía no se pinta: una banda de color con un hueco
   * dentro llama la atención sobre lo que falta. Se activa cuando interesa que
   * la sección esté anunciada en portada antes de tener contenido.
   */
  mostrarVacio?: boolean;
  /**
   * De dónde salen las piezas. Por defecto, las noticias de la categoría `slug`;
   * «cuadernillos», los cuadernillos del gestor en su orden.
   */
  origen?: 'cuadernillos';
  /** Adónde lleva «Ver todo». Por defecto, el archivo /seccion/{slug}. */
  enlace?: string;
}

export const BLOQUES_DESTACADOS: BloqueDestacado[] = [
  {
    slug: 'mancomunidad',
    variante: 'mancomunidad',
    nombreCategoria: 'Mancomunidad',
    titulo: 'Mancomunidad de Municipios',
  },
  {
    slug: 'entrevistas',
    variante: 'entrevistas',
    nombreCategoria: 'Entrevistas',
    antetitulo: 'A fondo',
    titulo: 'Entrevistas',
  },
  {
    slug: 'opinion',
    variante: 'opinion',
    nombreCategoria: 'Opinión',
    antetitulo: 'Tribuna',
    titulo: 'Opinión',
  },
  {
    slug: 'fiestas',
    variante: 'fiestas',
    nombreCategoria: 'Fiestas & Celebraciones',
    antetitulo: 'Levante Almeriense',
    titulo: 'Fiestas & Celebraciones',
    subtitulo: 'Reportajes fotográficos',
    origen: 'cuadernillos',
    // La página del gestor que lista todos los cuadernillos.
    enlace: '/fiestas-celebraciones-levante-almeriense/',
    // Sin cuadernillos, la sección se anuncia igual.
    mostrarVacio: true,
  },
];

/**
 * Slugs que NO deben aparecer en el flujo normal de la portada.
 *
 * El encargo es explícito: una entrada de estas categorías se aloja «única y
 * exclusivamente» en su bloque. Sin esta lista, la portada las pintaría además
 * en la apertura, en los bloques genéricos de sección y en los breves, que es
 * justo lo contrario de lo que se pide.
 */
export const SLUGS_DESTACADOS = new Set(BLOQUES_DESTACADOS.filter((b) => !b.origen).map((b) => b.slug));

/**
 * Slugs con banda propia en portada, salgan de noticias o no. Ninguno se repite
 * como bloque corriente de sección: «Fiestas & Celebraciones» ya tiene la suya.
 */
export const SLUGS_BANDAS = new Set(BLOQUES_DESTACADOS.map((b) => b.slug));

/**
 * Pieza de un bloque, ya sea una entrada propia o una noticia ingerida.
 * Las dos fuentes se normalizan a esta forma para poder ordenarlas juntas.
 */
export interface PiezaDestacada {
  id: string;
  href: string;
  titulo: string;
  entradilla?: string | null;
  imagen?: string | null;
  autor?: string | null;
  /**
   * Quién habla en una entrevista o quién firma una columna, y qué es. Solo si
   * se sabe de verdad —el recuadro «Entrevista» del gestor, la firma escrita en
   * la columna—: el autor de WordPress es quien la subió.
   */
  quien?: { nombre: string; cargo: string | null } | null;
  /** ISO 8601. Se formatea en el cliente para que no dependa del build. */
  fecha?: string | null;
  /** Posición en «Entradas → Ordenar» del gestor (lib/ordenEditorial.ts). */
  orden?: number;
  /** Línea corta bajo el título en lugar de la fecha (el tipo de cuadernillo). */
  etiqueta?: string | null;
  /** Ancho entre alto de la foto. La banda de la Mancomunidad la cuelga entera. */
  proporcion?: number | null;
  /** Abrir en otra pestaña, si el gestor lo pide. */
  nuevaPestana?: boolean;
}

/** Contenido de cada bloque, indexado por slug de categoría. */
export type ContenidoDestacados = Record<string, PiezaDestacada[]>;

/**
 * «17 de diciembre»: la fecha de una pieza en las bandas de la portada.
 *
 * Antes, lo de las últimas 48 horas salía como «Hace 3 h» o «Ayer». Ahora
 * siempre es la fecha (Jorge, 18-dic).
 */
export function fechaCorta(iso?: string | null): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';

  // En la hora de Almería: el servidor va en UTC y el navegador en la del
  // lector, y si no coinciden React rehace la página al hidratar.
  return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
}

/** Iniciales del autor, para las firmas sin foto. */
export function iniciales(nombre?: string | null): string {
  if (!nombre) return '·';
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('es') ?? '')
    .join('');
}
