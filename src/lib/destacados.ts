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
}

export const BLOQUES_DESTACADOS: BloqueDestacado[] = [
  {
    slug: 'mancomunidad',
    variante: 'mancomunidad',
    nombreCategoria: 'Mancomunidad',
    antetitulo: 'Levante Almeriense',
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
    // Todavía no hay reportajes, pero la sección se anuncia igual.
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
export const SLUGS_DESTACADOS = new Set(BLOQUES_DESTACADOS.map((b) => b.slug));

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
  /** ISO 8601. Se formatea en el cliente para que no dependa del build. */
  fecha?: string | null;
}

/** Contenido de cada bloque, indexado por slug de categoría. */
export type ContenidoDestacados = Record<string, PiezaDestacada[]>;

/**
 * Fecha en formato corto y humano.
 *
 * Se calcula al pintar y no en el build: la portada es estática, así que una
 * fecha ya formateada envejecería con ella y diría «hace 2 horas» tres días
 * después del despliegue.
 */
export function fechaCorta(iso?: string | null): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';

  const minutos = Math.floor((Date.now() - fecha.getTime()) / 60000);
  if (minutos < 60) return `Hace ${Math.max(1, minutos)} min`;
  if (minutos < 24 * 60) return `Hace ${Math.floor(minutos / 60)} h`;
  if (minutos < 48 * 60) return 'Ayer';

  return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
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
