import type { CategoryId } from '../data/newsData';
import {
  CATEGORIA_POR_DEFECTO,
  PRIORIDAD_CATEGORIAS,
  WORDPRESS_A_SLUG,
  normalizarNombre,
} from '../data/categorias';

/**
 * En qué sección aterriza cada noticia ingerida.
 *
 * Antes había aquí una tabla escrita a mano que traducía etiquetas sueltas
 * —«guardia civil», «psoe», «ud almeria»— a ocho secciones inventadas para
 * esta web. Ahora las categorías del diario reproducen las de Actualidad
 * Almanzora, así que la traducción es directa: el nombre de la categoría en
 * WordPress es el nombre de la sección aquí, y el mapa se construye solo desde
 * el árbol de categorías.
 *
 * Se gana lo que más falta hacía: crear una sección arriba la deja clasificando
 * al momento, sin que nadie tenga que acordarse de añadir sus sinónimos.
 */

/**
 * Etiquetas que no son secciones sino marcas de control editorial. No sirven
 * como antetítulo de una tarjeta.
 */
export const CONTROL_LABELS = new Set([
  '0general', '0portada', '0portada2', '0destacado', '0firmas',
  'actualidad', 'actualidad-cat', 'noticias', 'noticias-cat', 'general',
  'anuario 2021',
]);

/**
 * Almería Hoy marca su portada con etiquetas de control numeradas: se han
 * visto 0PORTADA, 0PORTADA2 y 0PORTADA3, así que se acepta cualquier variante.
 */
export function isFrontpageLabel(label: string): boolean {
  return /^0portada\d*$/.test(label.toLowerCase().trim());
}

/**
 * Etiquetas de Almería Hoy que no existen como categoría en Almanzora.
 *
 * La otra cabecera no comparte taxonomía: usa palabras sueltas por tema. Sin
 * estas equivalencias, todo lo suyo caería en la sección por defecto.
 */
const EQUIVALENCIAS_SUELTAS: Record<string, string> = {
  // Sucesos
  'guardia civil': 'sucesos',
  'policia nacional': 'sucesos',
  'policia local': 'sucesos',
  incendio: 'sucesos',
  incendios: 'sucesos',
  tribunales: 'sucesos',
  juicio: 'sucesos',
  estafa: 'sucesos',
  accidente: 'sucesos',
  accidentes: 'sucesos',
  detenido: 'sucesos',
  emergencias: 'sucesos',
  '112': 'sucesos',

  // Política
  psoe: 'politica',
  pp: 'politica',
  vox: 'politica',
  'junta de andalucia': 'politica',
  diputacion: 'politica',
  'gobierno central': 'politica',
  ayuntamiento: 'politica',
  elecciones: 'politica',

  // Economía y agro
  empleo: 'economia',
  empresas: 'economia',

  // Deportes
  deporte: 'deportes',
  futbol: 'deportes',
  'ud almeria': 'deportes',
  baloncesto: 'deportes',

  // Cultura y ocio
  ocio: 'cultura',
  musica: 'cultura',
  'el argar': 'cultura',
  patrimonio: 'cultura',
  gastronomia: 'cultura',

  // Fiestas
  festejos: 'fiestas',
  fiestas: 'fiestas',
  feria: 'fiestas',

  // Opinión: 0FIRMAS es la etiqueta de control de Almería Hoy
  '0firmas': 'opinion',
  firmas: 'opinion',
  tribuna: 'opinion',
  editorial: 'opinion',

  // Almería capital ya no es sección propia: su actualidad va a Noticias
  almeria: 'noticias',
  'almeria capital': 'noticias',
  'roquetas de mar': 'noticias',
  'el ejido': 'noticias',
};

/** Posición en el orden de desempate. Lo no listado va al final. */
const posicion = (slug: string): number => {
  const i = PRIORIDAD_CATEGORIAS.indexOf(slug);
  return i === -1 ? PRIORIDAD_CATEGORIAS.length : i;
};

/**
 * Elige la sección a partir de las categorías del post.
 *
 * Gana la de mayor prioridad, no la primera que aparezca: en WordPress casi
 * todo lleva «Noticias» encima y más de la mitad lleva además el municipio, así
 * que sin un orden un robo en Vera acabaría archivado como «Noticias» —que no
 * dice nada— o como «Vera» —que dice dónde pero no qué—.
 */
export function resolveCategory(
  labels: string[],
  fallback: CategoryId = CATEGORIA_POR_DEFECTO
): CategoryId {
  const encontradas = new Set<string>();

  for (const label of labels) {
    const normal = normalizarNombre(label);
    const slug = WORDPRESS_A_SLUG.get(normal) ?? EQUIVALENCIAS_SUELTAS[normal];
    if (slug) encontradas.add(slug);
  }

  if (encontradas.size === 0) return fallback;

  return [...encontradas].sort((a, b) => posicion(a) - posicion(b))[0];
}

/**
 * Antetítulo visible de la tarjeta.
 *
 * Prefiere el municipio o el tema concreto sobre el nombre genérico de la
 * sección: «HUÉRCAL OVERA» dice mucho más que «NOTICIAS» encima de un titular.
 */
export function resolveCategoryLabel(labels: string[], fallbackLabel: string): string {
  const util = labels.find((label) => !CONTROL_LABELS.has(normalizarNombre(label)));
  return (util ?? fallbackLabel).toUpperCase();
}
