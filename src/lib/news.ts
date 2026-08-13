import type { Article } from '../data/newsData';
import { listarEntradas } from './cms/entradas';
import { listarCategorias } from './cms/categorias';
import { entradaAArticulo, deduplicar } from './cms/aArticulo';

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
    articles: markFrontPage(sortByDate(deduplicar(articles))),
    // Ya no hay fuentes externas que puedan caerse.
    failedSources: [],
    generatedAt: new Date().toISOString(),
  };
}

function sortByDate(articles: Article[]): Article[] {
  return [...articles].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );
}

/**
 * Marca la apertura y las piezas del teletipo.
 *
 * Antes respetaba `isFrontpagePick`, que traía Almería Hoy en una etiqueta suya
 * (0PORTADA2) y caducaba a las 24 h. Esa fuente ya no existe y nadie asigna ese
 * campo, así que la condición no se cumplía nunca y siempre caía en la rama de
 * abajo. La apertura se fija desde el panel —`portadaSlug` en los ajustes—, que
 * es donde tiene que decidirse.
 */
function markFrontPage(articles: Article[]): Article[] {
  const lead = articles.find((article) => !article.isOpinion) ?? articles[0];

  return articles.map((article, index) => ({
    ...article,
    isLead: article.id === lead?.id,
    // Las cinco más recientes alimentan el teletipo de última hora.
    isBreaking: index < 5,
  }));
}
