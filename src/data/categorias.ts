/**
 * Árbol de categorías del diario. Única fuente de verdad.
 *
 * De aquí salen tres cosas que antes vivían separadas y se desincronizaban:
 * la siembra de la base, el menú de secciones y el mapeo de la ingesta. Al
 * tenerlas repartidas, renombrar una categoría en un sitio dejaba las otras
 * dos apuntando a un slug que ya no existía, y las noticias caían en secciones
 * fantasma sin que nada avisara.
 *
 * La lista reproduce la taxonomía de Actualidad Almanzora en WordPress, que es
 * de donde llegan las noticias: así cada pieza aterriza en la misma sección que
 * tiene en su origen, sin traducciones a medias.
 */

export interface DefinicionCategoria {
  slug: string;
  nombre: string;
  /**
   * Nombres tal cual aparecen en WordPress. Se comparan sin tildes ni
   * mayúsculas. Casi siempre coincide con `nombre`, pero algunos difieren
   * —«Entrevista» en singular, «Actualidad-cat»— y otros llegan en mayúsculas.
   */
  enWordpress?: string[];
  /** Slug del padre. Sólo lo usan los municipios, que cuelgan de Pueblos. */
  padre?: string;
  /** Sale en el menú de secciones y en los bloques de portada. */
  enMenu?: boolean;
  /**
   * Sección con su bloque en la portada y en el desplegable de la redacción,
   * pero sin entrada en la barra: Jorge quitó «Actividades» del menú principal
   * del gestor el 22-dic, y la lista de respaldo tiene que decir lo mismo.
   */
  fueraDeLaBarra?: boolean;
  /**
   * Cajón general: su archivo muestra toda la actualidad, no sólo lo que se le
   * asigna.
   *
   * Hace falta por cómo etiqueta WordPress: allí casi todo lleva «Noticias»
   * encima además de su tema, y como en el desempate gana el tema, a esta
   * sección no llegaría nunca nada. Sin esto, la primera entrada del menú era
   * una página vacía.
   */
  general?: boolean;
}

/**
 * Orden de desempate cuando una noticia llega con varias categorías.
 *
 * Importa mucho: en WordPress casi todo lleva «Noticias» encima, y más de la
 * mitad lleva además el municipio. Sin un orden, un robo en Vera podía acabar
 * archivado como «Noticias» —que no dice nada— o como «Vera» —que dice dónde
 * pero no qué—. Manda el tema; el municipio sólo si no hay tema; y las
 * genéricas, las últimas.
 */
export const PRIORIDAD_CATEGORIAS = [
  // Secciones con banda propia en portada. La Mancomunidad, delante de todo:
  // sus noticias dicen siempre «Mancomunidad» (Jorge, 17-dic; lib/mancomunidad.ts)
  'mancomunidad', 'opinion', 'entrevistas', 'fiestas',
  // Temáticas
  'sucesos', 'deportes', 'politica', 'economia', 'agricultura', 'turismo',
  'salud', 'educacion', 'cultura', 'sociedad', 'abastecimiento', 'consorcio',
  'marau', 'variante-mojacar', 'accidentes-trenes', 'actividades', 'breves',
  // Municipios
  'antas', 'arboleas', 'bedar', 'carboneras', 'cuevas-del-almanzora',
  'garrucha', 'huercal-overa', 'los-gallardos', 'lubrin', 'mojacar',
  'pulpi', 'turre', 'vera', 'zurgena',
  // Genéricas: sólo si no encaja en nada más
  'pueblos', 'comarca', 'actualidad', 'noticias',
];

/** Sección a la que van las noticias que no encajan en ninguna otra. */
export const CATEGORIA_POR_DEFECTO = 'noticias';

export const CATEGORIAS: DefinicionCategoria[] = [
  // --- Las ocho secciones del menú (en la barra, siete: Actividades no desde el 22-dic) ---
  { slug: 'noticias', nombre: 'Noticias', enMenu: true, general: true },
  { slug: 'agricultura', nombre: 'Agricultura', enMenu: true },
  { slug: 'turismo', nombre: 'Turismo', enMenu: true },
  { slug: 'sucesos', nombre: 'Sucesos', enMenu: true },
  { slug: 'cultura', nombre: 'Cultura', enMenu: true },
  { slug: 'mancomunidad', nombre: 'Mancomunidad', enMenu: true },
  { slug: 'actividades', nombre: 'Actividades', enMenu: true, fueraDeLaBarra: true },
  { slug: 'opinion', nombre: 'Opinión', enMenu: true },

  // --- El resto: creadas para recibir la importación, fuera del menú ---
  { slug: 'abastecimiento', nombre: 'Abastecimiento', enWordpress: ['ABASTECIMIENTO'] },
  {
    slug: 'accidentes-trenes',
    nombre: 'Accidentes de trenes y responsabilidades',
  },
  { slug: 'actualidad', nombre: 'Actualidad', enWordpress: ['Actualidad-cat'] },
  { slug: 'breves', nombre: 'Breves' },
  { slug: 'comarca', nombre: 'Comarca' },
  { slug: 'consorcio', nombre: 'Consorcio', enWordpress: ['CONSORCIO'] },
  { slug: 'deportes', nombre: 'Deportes' },
  { slug: 'economia', nombre: 'Economía' },
  { slug: 'educacion', nombre: 'Educación' },
  { slug: 'entrevistas', nombre: 'Entrevistas', enWordpress: ['Entrevista'] },
  { slug: 'marau', nombre: 'Marau' },
  { slug: 'politica', nombre: 'Política' },
  { slug: 'salud', nombre: 'Salud' },
  { slug: 'sociedad', nombre: 'Sociedad' },
  {
    slug: 'variante-mojacar',
    nombre: 'Variante de Mojácar Colas y atascos',
  },

  /*
    No está en la lista de secciones, pero se conserva: tiene banda propia en
    portada —el mosaico de reportajes fotográficos— y en WordPress existe
    FESTEJOS, que puede alimentarla.
  */
  { slug: 'fiestas', nombre: 'Fiestas & Celebraciones', enWordpress: ['FESTEJOS'] },

  // --- Pueblos y sus municipios ---
  { slug: 'pueblos', nombre: 'Pueblos' },
  { slug: 'antas', nombre: 'Antas', padre: 'pueblos' },
  { slug: 'arboleas', nombre: 'Arboleas', padre: 'pueblos' },
  { slug: 'bedar', nombre: 'Bédar', padre: 'pueblos' },
  { slug: 'carboneras', nombre: 'Carboneras', padre: 'pueblos' },
  { slug: 'cuevas-del-almanzora', nombre: 'Cuevas del Almanzora', padre: 'pueblos' },
  { slug: 'garrucha', nombre: 'Garrucha', padre: 'pueblos' },
  { slug: 'huercal-overa', nombre: 'Huércal-Overa', padre: 'pueblos' },
  { slug: 'los-gallardos', nombre: 'Los Gallardos', padre: 'pueblos' },
  { slug: 'lubrin', nombre: 'Lubrín', padre: 'pueblos' },
  { slug: 'mojacar', nombre: 'Mojácar', padre: 'pueblos' },
  { slug: 'pulpi', nombre: 'Pulpí', padre: 'pueblos' },
  { slug: 'turre', nombre: 'Turre', padre: 'pueblos' },
  { slug: 'vera', nombre: 'Vera', padre: 'pueblos' },
  { slug: 'zurgena', nombre: 'Zurgena', padre: 'pueblos' },
];

/** Sin tildes, minúsculas y sin espacios de sobra, para comparar nombres. */
export function normalizarNombre(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Nombre de WordPress -> slug propio.
 *
 * Se construye una vez a partir del árbol, así que añadir una categoría arriba
 * la deja mapeada sin tocar nada más.
 */
export const WORDPRESS_A_SLUG: Map<string, string> = new Map(
  CATEGORIAS.flatMap((c) => [
    [normalizarNombre(c.nombre), c.slug] as const,
    ...(c.enWordpress ?? []).map((n) => [normalizarNombre(n), c.slug] as const),
  ])
);

/** Las que salen en el menú de secciones, en el orden en que están arriba. */
export const CATEGORIAS_MENU = CATEGORIAS.filter((c) => c.enMenu && !c.fueraDeLaBarra);

export const SLUGS_MUNICIPIO = new Set(
  CATEGORIAS.filter((c) => c.padre === 'pueblos').map((c) => c.slug)
);

/**
 * Los catorce pueblos, por orden alfabético, para el pie y el menú del móvil
 * (20-dic): sus secciones no las enlazaba nada fijo y Google no enseñaba
 * ninguna para «noticias de Vera».
 */
export const PUEBLOS: { slug: string; nombre: string }[] = CATEGORIAS.filter((c) => c.padre === 'pueblos')
  .map(({ slug, nombre }) => ({ slug, nombre }))
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

/** Secciones cuyo archivo muestra toda la actualidad. */
export const SLUGS_GENERALES = new Set(
  CATEGORIAS.filter((c) => c.general).map((c) => c.slug)
);
