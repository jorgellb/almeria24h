import type { Article } from '../../data/newsData';
import { resolveCategory, resolveCategoryLabel } from '../categories';
import { estimateReadTime, formatDate, formatTimeAgo } from '../format';
import { extractFirstImage, extractParagraphs, stripHtml, truncate } from '../html';
import { fetchJson } from '../http';
import { slugify } from '../slug';

/**
 * Fuente 1: actualidadalmanzora.es — WordPress REST API.
 *
 * Ojo con el host: el dominio sin `www.` responde 301, así que se pide
 * directamente a www para no gastar un salto en cada build.
 */
const ENDPOINT = 'https://www.actualidadalmanzora.es/wp-json/wp/v2/posts';
const SOURCE_NAME = 'Actualidad Almanzora';
const FALLBACK_IMAGE = '/img/placeholder-almeria.svg';

interface WPTerm {
  name: string;
  taxonomy: string;
}

interface WPPost {
  id: number;
  date_gmt: string;
  link: string;
  slug: string;
  title: { rendered: string };
  excerpt: { rendered: string };
  content: { rendered: string };
  _embedded?: {
    'wp:featuredmedia'?: Array<{ source_url?: string; alt_text?: string }>;
    author?: Array<{ name?: string; description?: string; avatar_urls?: Record<string, string> }>;
    'wp:term'?: WPTerm[][];
  };
}

export async function fetchWordPressArticles(perPage = 30): Promise<Article[]> {
  const url = `${ENDPOINT}?per_page=${perPage}&_embed=1&orderby=date&order=desc`;
  const posts = await fetchJson<WPPost[]>(url);

  return posts.map(toArticle).filter((article): article is Article => article !== null);
}

/**
 * Categorías de WordPress que alimentan las bandas destacadas de portada.
 * Los slugs llevan sufijo `-cat` en este WordPress; los nombres visibles son
 * «Entrevista», «Mancomunidad» y «Opinión».
 */
const CATEGORIAS_DESTACADAS = ['entrevista-cat', 'mancomunidad-cat', 'opinion-cat'];

const CATEGORIAS_ENDPOINT = 'https://www.actualidadalmanzora.es/wp-json/wp/v2/categories';

interface WPCategory {
  id: number;
  slug: string;
  name: string;
}

/**
 * Trae las últimas piezas de las secciones con banda propia.
 *
 * Hace falta porque la ingesta normal se queda en los 30 posts más recientes, y
 * estas secciones publican con cuentagotas: una entrevista al mes, y la
 * Mancomunidad a rachas. Con la ingesta corriente sus bandas salían vacías
 * aunque el medio tuviera decenas de piezas publicadas.
 *
 * Se resuelven los identificadores por slug en vez de fijarlos en código: si
 * alguien recrea una categoría en WordPress, el identificador cambia y el
 * slug no.
 */
export async function fetchWordPressDestacados(porCategoria = 8): Promise<Article[]> {
  const categorias = await fetchJson<WPCategory[]>(
    `${CATEGORIAS_ENDPOINT}?slug=${CATEGORIAS_DESTACADAS.join(',')}&per_page=100`
  );

  if (categorias.length === 0) return [];

  const porCategoriaResultados = await Promise.all(
    categorias.map(async (categoria) => {
      const url = `${ENDPOINT}?categories=${categoria.id}&per_page=${porCategoria}&_embed=1&orderby=date&order=desc`;
      const posts = await fetchJson<WPPost[]>(url);
      return posts.map(toArticle).filter((a): a is Article => a !== null);
    })
  );

  return porCategoriaResultados.flat();
}

function toArticle(post: WPPost): Article | null {
  const { title, badge } = parseTitle(post.title.rendered);
  if (!title) return null;

  const embedded = post._embedded ?? {};
  const labels = (embedded['wp:term'] ?? [])
    .flat()
    .filter((term) => term?.taxonomy === 'category' || term?.taxonomy === 'post_tag')
    .map((term) => term.name);

  const author = embedded.author?.[0];
  const featured = embedded['wp:featuredmedia']?.[0]?.source_url;
  const excerpt = stripHtml(post.excerpt.rendered);
  const paragraphs = extractParagraphs(post.content.rendered);
  const publishedAt = new Date(`${post.date_gmt}Z`);

  const category = resolveCategory(labels, 'provincia');

  return {
    id: `aa-${post.id}`,
    slug: `${post.slug || slugify(title)}-aa${post.id}`,
    title,
    subtitle: truncate(excerpt || paragraphs[0] || title, 220),
    category,
    categoryLabel: badge ?? resolveCategoryLabel(labels, 'Almanzora'),
    author: normalizeAuthor(author?.name),
    authorRole: SOURCE_NAME,
    authorAvatar: author?.avatar_urls?.['96'],
    date: formatDate(publishedAt),
    publishedAt: publishedAt.toISOString(),
    timeAgo: formatTimeAgo(publishedAt),
    readTime: estimateReadTime(paragraphs),
    imageUrl: featured || extractFirstImage(post.content.rendered) || FALLBACK_IMAGE,
    imageCaption: embedded['wp:featuredmedia']?.[0]?.alt_text || title,
    isOpinion: category === 'opinion',
    content: paragraphs.length > 0 ? paragraphs : [excerpt || title],
    tags: labels.slice(0, 6),
    sourceName: SOURCE_NAME,
    sourceUrl: post.link,
  };
}

/**
 * La mayoría de entradas las firma la cuenta genérica "Editor Actualidad
 * Almanzora", que en pantalla quedaba como "Por Editor Actualidad Almanzora
 * (Actualidad Almanzora)". Si no hay una firma real, se atribuye al medio.
 */
function normalizeAuthor(name: string | undefined): string {
  const value = name?.trim();
  if (!value) return SOURCE_NAME;
  return /^(editor|admin|administrador|redacc)/i.test(value) ? SOURCE_NAME : value;
}

/**
 * Algunas secciones maquetan el titular como
 *   <span class="…-title-wrap">
 *     <span class="…-badge-titulo">Mancomunidad</span>
 *     <span class="…-title-text">Titular de verdad</span>
 *   </span>
 * Si se limpia el HTML sin más, el badge se pega al titular y rompe tanto la
 * portada como la detección de noticias duplicadas contra Almería Hoy.
 */
function parseTitle(rendered: string): { title: string; badge?: string } {
  const titleText = rendered.match(/<span[^>]*class="[^"]*title-text[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
  const badgeText = rendered.match(/<span[^>]*class="[^"]*badge[^"]*"[^>]*>([\s\S]*?)<\/span>/i);

  if (titleText) {
    const badge = badgeText ? stripHtml(badgeText[1]).toUpperCase() : undefined;
    return { title: stripHtml(titleText[1]), badge: badge || undefined };
  }

  return { title: stripHtml(rendered) };
}
