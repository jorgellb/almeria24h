import type { Article } from '../data/newsData';
import { fetchBloggerArticles } from './sources/blogger';
import { fetchWordPressArticles, fetchWordPressDestacados } from './sources/wordpress';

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

async function loadNews(): Promise<NewsBundle> {
  /*
    Tres peticiones y no dos: además de lo último de cada medio se piden las
    secciones con banda propia en portada. Publican con cuentagotas —una
    entrevista al mes, la Mancomunidad a rachas— así que casi nunca entran en
    los 30 posts recientes y sus bandas salían vacías. Los repetidos los quita
    `dedupe`, que compara por identificador.
  */
  const results = await Promise.allSettled([
    fetchWordPressArticles(30),
    fetchBloggerArticles(30),
    fetchWordPressDestacados(8),
  ]);

  const sourceNames = ['Actualidad Almanzora', 'Almería Hoy', 'Almanzora (secciones destacadas)'];
  const collected: Article[] = [];
  const failedSources: string[] = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      console.log(`[news] ${sourceNames[index]}: ${result.value.length} noticias`);
      collected.push(...result.value);
    } else {
      failedSources.push(sourceNames[index]);
      console.error(`[news] ${sourceNames[index]} falló:`, result.reason?.message ?? result.reason);
    }
  });

  // Si caen las dos fuentes preferimos romper el build: Vercel mantiene el
  // despliegue anterior con noticias reales en vez de publicar una web vacía.
  if (collected.length === 0) {
    throw new Error(
      '[news] Ninguna fuente devolvió noticias. Se aborta el build para conservar el despliegue anterior.'
    );
  }

  return {
    articles: markFrontPage(sortByDate(dedupe(collected))),
    failedSources,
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
