import type { Article } from '../data/newsData';
import { listarEntradas } from './cms/entradas';
import { listarCategorias } from './cms/categorias';
import { entradaAArticulo } from './cms/aArticulo';

export interface NewsBundle {
  articles: Article[];
  /** Fuentes que fallaron en este build, para dejar rastro en el log. */
  failedSources: string[];
  generatedAt: string;
}

/**
 * Se memoiza porque en un build de Astro esto lo piden varias páginas
 * (portada, fichas, sitemap, RSS) y sólo debe haber una ronda de red.
 */
let cached: Promise<NewsBundle> | null = null;

export function getNews(): Promise<NewsBundle> {
  cached ??= loadNews();
  return cached;
}

/**
 * Cuántas piezas alimentan la portada y los archivos de sección.
 *
 * Antes eran las 30 últimas de cada medio porque eso era lo que daba la
 * ingesta. Ahora el archivo entero vive en el gestor, así que el número lo
 * decidimos nosotros: 120 llena de sobra la portada y sus bandas sin traerse
 * mil quinientas filas en cada render.
 */
const PIEZAS_EN_PORTADA = 120;

async function loadNews(): Promise<NewsBundle> {
  /*
    El diario ya no ingiere de nadie: lo que publica sale de su propio gestor.
    Actualidad Almanzora se volcó entero aquí y Almería Hoy quedó fuera, así que
    esto pasó de ser un agregador de dos cabeceras a leer la casa.

    Se mantiene la forma `Article` y la memoización porque las consumen la
    portada, las secciones, el RSS, el sitemap, el buscador del asistente y el
    panel. Cambiar el origen sin cambiar la forma deja intactos esos seis.
  */
  const [entradas, categorias] = await Promise.all([
    listarEntradas({ soloPublicadas: true, limite: PIEZAS_EN_PORTADA }),
    listarCategorias().catch(() => []),
  ]);

  /*
    La sección de cada pieza se resuelve con la primera categoría que tenga.
    Una entrada puede estar en varias —«Sucesos» y «Garrucha»—, y para el
    antetítulo de la tarjeta hace falta una sola.
  */
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const articles = entradas.map((entrada) => {
    const primera = entrada.categorias?.[0];
    const categoria = primera != null ? porId.get(primera) : undefined;
    return entradaAArticulo(
      entrada,
      categoria ? { slug: categoria.slug, nombre: categoria.nombre } : undefined
    );
  });

  console.log(`[news] ${articles.length} piezas del gestor`);

  return {
    articles: markFrontPage(sortByDate(dedupe(articles))),
    // Ya no hay fuentes externas que puedan caerse.
    failedSources: [],
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Quita duplicados por id y por título normalizado: los dos medios publican
 * a menudo la misma nota. Se queda con la primera aparición, pero hereda del
 * descartado la marca de portada, que sólo trae Almería Hoy.
 */
function dedupe(articles: Article[]): Article[] {
  const seenIds = new Set<string>();
  const positionByTitle = new Map<string, number>();
  const unique: Article[] = [];

  for (const article of articles) {
    if (seenIds.has(article.id)) continue;
    seenIds.add(article.id);

    const titleKey = article.title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');

    const existing = positionByTitle.get(titleKey);
    if (existing !== undefined) {
      unique[existing].isFrontpagePick ||= article.isFrontpagePick;
      continue;
    }

    positionByTitle.set(titleKey, unique.length);
    unique.push({ ...article });
  }

  return unique;
}

function sortByDate(articles: Article[]): Article[] {
  return [...articles].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );
}

const FRONTPAGE_PICK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Elige la apertura respetando el criterio editorial de Almería Hoy
 * (etiqueta 0PORTADA2), pero sólo si su elección es de las últimas 24 h;
 * si está caducada manda la noticia más reciente.
 */
function markFrontPage(articles: Article[]): Article[] {
  const now = Date.now();
  const isFresh = (article: Article) =>
    now - Date.parse(article.publishedAt) < FRONTPAGE_PICK_MAX_AGE_MS;

  const lead =
    articles.find((article) => article.isFrontpagePick && !article.isOpinion && isFresh(article)) ??
    articles.find((article) => !article.isOpinion) ??
    articles[0];

  return articles.map((article, index) => ({
    ...article,
    isLead: article.id === lead?.id,
    isBreaking: index < 5,
  }));
}
