import { CATEGORIAS_MENU } from './categorias.ts';

/**
 * Slug de sección.
 *
 * Es `string` y no una unión cerrada a propósito: las secciones son treinta y
 * nueve y se administran desde el panel, así que enumerarlas aquí obligaría a
 * tocar código cada vez que la redacción crea una. El árbol vive en
 * data/categorias.ts.
 */
export type CategoryId = string;

export interface Article {
  /** `aa-<id>` para Actualidad Almanzora, `ah-<id>` para Almería Hoy. */
  id: string;
  /** Ruta de la ficha: /noticia/<slug>. Estable entre builds. */
  slug: string;
  /**
   * Ruta propia, cuando no vive en /noticia/<slug>.
   *
   * Lo usan las entradas escritas en el panel, que están en /entrada/<slug> y
   * se mezclan con las noticias ingeridas en los archivos de sección. Sin esto
   * sus tarjetas enlazarían a una ficha de noticia que no existe.
   */
  href?: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  /** Antetítulo rojo: municipio o tema concreto, no la sección genérica. */
  categoryLabel: string;
  /**
   * Dónde pasó: el pueblo de sus categorías en el gestor —«Vera», «Vera y
   * Garrucha» o «Varios municipios»—. Sin pueblo, o de la Mancomunidad, no va
   * (lib/lugarDeLaPieza.ts). Solo en las piezas de los archivos de sección.
   */
  lugar?: string;
  author: string;
  authorRole: string;
  /** Fecha ya formateada en español para pintar directamente. */
  date: string;
  /** ISO 8601, para ordenar y para <time datetime>. */
  publishedAt: string;
  /** Posición en «Entradas → Ordenar» del gestor: manda sobre la fecha (lib/ordenEditorial.ts). */
  orden?: number;
  /** «17 dic 2026», para tarjetas y listados (lib/format.ts). Nunca «Hace 7 h». */
  fechaCorta: string;
  readTime: string;
  imageUrl: string;
  imageCaption: string;
  isBreaking?: boolean;
  isLead?: boolean;
  isOpinion?: boolean;
  /** Marcado con la etiqueta 0PORTADA2 en Almería Hoy. */
  content: string[];
  tags: string[];
  /** Medio de origen y enlace al original (para el rel=canonical). */
  sourceName: string;
  sourceUrl?: string;
}

/**
 * Lo único que la portada necesita de una noticia.
 *
 * La portada es una isla de React, y Astro serializa en el HTML todas las props
 * que se le pasan. Pasándole la noticia entera, el cuerpo completo de las
 * setenta y seis piezas viajaba dentro de la página —422 KB de los 495 que
 * pesaba— para no pintarse en ninguna parte: en portada sólo se ven titulares.
 *
 * El tipo se declara aparte y no como comentario para que no vuelva a pasar:
 * quien añada un campo pesado a `Article` tendrá que decidir aquí, a la vista,
 * si de verdad hace falta en la portada.
 */
export type ArticuloEnPortada = Pick<
  Article,
  | 'id'
  | 'slug'
  | 'href'
  | 'title'
  | 'subtitle'
  | 'category'
  | 'categoryLabel'
  | 'author'
  | 'publishedAt'
  // Sin él, la portada vuelve a ordenar por fecha (lib/ordenEditorial.ts).
  | 'orden'
  | 'fechaCorta'
  | 'imageUrl'
  | 'tags'
  | 'sourceName'
  | 'isOpinion'
  // El dónde de cada suceso (components/SeccionSucesos.tsx): unas letras por pieza.
  | 'lugar'
>;

export function paraLaPortada(a: Article): ArticuloEnPortada {
  return {
    id: a.id,
    slug: a.slug,
    href: a.href,
    title: a.title,
    subtitle: a.subtitle,
    category: a.category,
    categoryLabel: a.categoryLabel,
    author: a.author,
    publishedAt: a.publishedAt,
    orden: a.orden,
    fechaCorta: a.fechaCorta,
    imageUrl: a.imageUrl,
    // Las etiquetas se quedan: el buscador de la portada filtra por ellas.
    tags: a.tags,
    sourceName: a.sourceName,
    isOpinion: a.isOpinion,
    lugar: a.lugar,
  };
}

/**
 * Dirección de una pieza.
 *
 * Casi siempre es su ficha de noticia. Las entradas escritas en el panel traen
 * la suya en `href`, porque viven en /entrada/<slug> y no en /noticia/<slug>.
 *
 * Vive aquí, junto al tipo, y no en el componente que la usaba: desde que la
 * apertura tiene siete maquetas, la necesitan tres módulos distintos, y la
 * alternativa era copiarla o que unos importaran de otros en círculo.
 */
export function rutaDe(a: Pick<ArticuloEnPortada, 'href' | 'slug'>): string {
  return a.href ?? `/noticia/${a.slug}`;
}

export interface CategoryDefinition {
  id: CategoryId | 'todas';
  label: string;
  /**
   * Dirección propia, para las entradas del menú que no son una sección de
   * noticias. La Agenda es la primera: no filtra titulares, lleva a su
   * página. Con esto el menú puede crecer sin inventarse categorías vacías.
   */
  href?: string;
}

/**
 * Secciones del menú.
 *
 * Se derivan del árbol de categorías en vez de escribirse aquí: son treinta y
 * nueve y sólo ocho van al menú, así que mantener dos listas a mano acababa
 * con una apuntando a secciones que la otra ya había renombrado.
 */
export interface EntradaDeMenu {
  id: string;
  label: string;
  href: string;
}

/**
 * Páginas del sitio que van en el menú y NO son categorías.
 *
 * La Agenda y el Tiempo no viven en el archivo: son páginas propias. Por eso
 * no salen de la tabla de categorías y se añaden al final, que es donde han
 * estado siempre.
 */
export const ENLACES_FIJOS: EntradaDeMenu[] = [
  { id: 'agenda', label: 'AGENDA', href: '/agenda' },
  { id: 'tiempo', label: 'TIEMPO', href: '/tiempo' },
  /*
    Se llama INFORMATIVOS y no «Podcast» a propósito. Un vecino de la comarca
    busca el informativo de ayer, no un podcast; la palabra que usa la gente es
    la que tiene que estar en el menú. La dirección sí es /podcast, que es la
    que entienden las plataformas y los buscadores.
  */
  { id: 'informativos', label: 'INFORMATIVOS', href: '/podcast' },
];

/**
 * El menú DE RESPALDO.
 *
 * El de verdad lo arma `SiteHeader.astro` leyendo la tabla de categorías, para
 * que el orden y las ocultas del panel signifiquen algo. Esta lista sólo se
 * usa si esa consulta falla: más vale un menú de ayer que una cabecera sin
 * secciones.
 */
export const CATEGORIES: CategoryDefinition[] = [
  /* Sin «Portada»: el logotipo ya lleva ahí y el menú necesita ese hueco para
     que «Tiempo» quepa en pantalla. Igual que el menú de verdad. */
  ...CATEGORIAS_MENU.map((c) => ({ id: c.slug, label: c.nombre.toUpperCase() })),
  ...ENLACES_FIJOS.map((e) => ({ id: e.id as CategoryId, label: e.label, href: e.href })),
];

/**
 * Datos de la emisora. La URL del stream vive en lib/radioStream.ts porque
 * depende del protocolo de la página y se resuelve en el navegador.
 */
export const RADIO_STATION_INFO = {
  name: 'Radio Actualidad',
  frequency: '105.6 FM',
  currentShow: 'Emisión continua · Levante almeriense',
  presenter: 'Redacción de Actualidad Almanzora',
  bitrate: '128 kbps',
};

/**
 * Ruta de la página de contacto. Sustituye al teléfono y al WhatsApp, que se
 * retiran hasta tener números definitivos.
 */
export const CONTACT_PATH = '/contacto';
