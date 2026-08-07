import type { CategoryId } from '../data/newsData';

/**
 * Mapeo de las etiquetas reales de cada fuente a las secciones del portal.
 * Construido a partir del recuento de etiquetas de los últimos 100-150 posts
 * de cada medio, no a ojo. Las claves se comparan en minúsculas y sin tildes.
 */
const LABEL_TO_CATEGORY: Record<string, CategoryId> = {
  // --- Sucesos (la sección con más volumen en ambas fuentes) ---
  sucesos: 'sucesos',
  'guardia civil': 'sucesos',
  'policia nacional': 'sucesos',
  'policia local': 'sucesos',
  incendio: 'sucesos',
  incendios: 'sucesos',
  tribunales: 'sucesos',
  juicio: 'sucesos',
  estafa: 'sucesos',
  muerte: 'sucesos',
  accidente: 'sucesos',
  accidentes: 'sucesos',
  detenido: 'sucesos',
  emergencias: 'sucesos',
  '112': 'sucesos',

  // --- Política ---
  politica: 'politica',
  psoe: 'politica',
  pp: 'politica',
  vox: 'politica',
  'junta de andalucia': 'politica',
  diputacion: 'politica',
  'gobierno central': 'politica',
  ayuntamiento: 'politica',
  elecciones: 'politica',

  // --- Economía y agro ---
  economia: 'economia',
  agricultura: 'economia',
  abastecimiento: 'economia',
  empleo: 'economia',
  empresas: 'economia',

  // --- Deportes ---
  deportes: 'deportes',
  deporte: 'deportes',
  futbol: 'deportes',
  'ud almeria': 'deportes',
  baloncesto: 'deportes',

  // --- Cultura y ocio ---
  cultura: 'cultura',
  turismo: 'cultura',
  ocio: 'cultura',
  actividades: 'cultura',
  festejos: 'cultura',
  fiestas: 'cultura',
  feria: 'cultura',
  musica: 'cultura',
  'el argar': 'cultura',
  patrimonio: 'cultura',
  gastronomia: 'cultura',

  // --- Opinión (0FIRMAS es la etiqueta de control de Almería Hoy) ---
  opinion: 'opinion',
  '0firmas': 'opinion',
  firmas: 'opinion',
  tribuna: 'opinion',
  editorial: 'opinion',

  /*
    --- Secciones con banda propia en portada ---
    Actualidad Almanzora ya las tiene como categorías reales de WordPress, en
    singular: "Entrevista" y "Mancomunidad". Se aceptan las dos formas por si
    en algún momento se renombran.
  */
  entrevista: 'entrevistas',
  entrevistas: 'entrevistas',
  mancomunidad: 'mancomunidad',

  // --- Almería capital y área metropolitana ---
  almeria: 'almeria-capital',
  'almeria capital': 'almeria-capital',
  'roquetas de mar': 'almeria-capital',
  'el ejido': 'almeria-capital',
  aguadulce: 'almeria-capital',
  'centro comercial torrecardenas': 'almeria-capital',
  torrecardenas: 'almeria-capital',
};

/** Etiquetas de control editorial que no son secciones reales. */
export const CONTROL_LABELS = new Set([
  '0general', '0portada', '0portada2', '0firmas', '0destacado', 'actualidad',
  'noticias', 'actualidad-cat', 'breves', 'general',
]);

/**
 * Almería Hoy marca su portada con etiquetas de control numeradas: se han
 * visto 0PORTADA, 0PORTADA2 y 0PORTADA3, así que se acepta cualquier variante.
 */
export function isFrontpageLabel(label: string): boolean {
  return /^0portada\d*$/.test(label.toLowerCase().trim());
}

function normalize(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Elige la sección a partir de las etiquetas del post.
 * Gana la primera coincidencia siguiendo el orden de prioridad de PRIORITY,
 * para que "Sucesos + Antas" no acabe archivado como provincia.
 */
/*
  Entrevistas y Mancomunidad van justo detrás de Opinión, y por delante de las
  secciones temáticas, porque en Almanzora se solapan a menudo y mandan ellas:
  la entrevista al arqueólogo de El Argar viene con "Entrevista + Mancomunidad"
  y es una entrevista; el reportaje de los orígenes de Vera viene con "Cultura +
  Mancomunidad" y es de la Mancomunidad. Sin este orden, las dos acabarían
  archivadas en la sección genérica y sus bandas saldrían vacías.
*/
const PRIORITY: CategoryId[] = [
  'opinion', 'entrevistas', 'mancomunidad', 'fiestas',
  'sucesos', 'deportes', 'politica', 'economia', 'cultura', 'almeria-capital',
];

export function resolveCategory(labels: string[], fallback: CategoryId = 'provincia'): CategoryId {
  const matched = new Set<CategoryId>();

  for (const label of labels) {
    const category = LABEL_TO_CATEGORY[normalize(label)];
    if (category) matched.add(category);
  }

  for (const category of PRIORITY) {
    if (matched.has(category)) return category;
  }

  return fallback;
}

/**
 * Etiqueta visible de la sección (el "antetítulo" rojo de la tarjeta).
 * Prefiere el municipio o tema concreto sobre el nombre genérico de sección.
 */
export function resolveCategoryLabel(labels: string[], fallbackLabel: string): string {
  const meaningful = labels.find((label) => !CONTROL_LABELS.has(normalize(label)));
  return (meaningful ?? fallbackLabel).toUpperCase();
}
