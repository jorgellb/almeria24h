import type { Article } from '../../data/newsData';
import { isFrontpageLabel, resolveCategory, resolveCategoryLabel } from '../categories';
import { estimateReadTime, formatDate, formatTimeAgo } from '../format';
import { extractFirstImage, extractParagraphs, stripHtml, truncate } from '../html';
import { fetchJson } from '../http';
import { slugify } from '../slug';

/**
 * Fuente 2: almeriahoy.com — Blogger, NO WordPress.
 *
 * Su `/wp-json` redirige a otro host y devuelve HTML; la API buena es el
 * feed GData en JSON. El blog tiene ~31.000 entradas, de las que aquí sólo
 * se traen las últimas.
 */
const ENDPOINT = 'https://www.almeriahoy.com/feeds/posts/default';
const SOURCE_NAME = 'Almería Hoy';
const FALLBACK_IMAGE = '/img/placeholder-almeria.svg';

interface BloggerText {
  $t: string;
}

interface BloggerEntry {
  id: BloggerText;
  published: BloggerText;
  updated?: BloggerText;
  title: BloggerText;
  content?: BloggerText;
  summary?: BloggerText;
  category?: Array<{ term: string }>;
  link: Array<{ rel: string; href: string; type?: string }>;
  author?: Array<{ name?: BloggerText; gd$image?: { src: string } }>;
  media$thumbnail?: { url: string };
}

interface BloggerFeed {
  feed: {
    entry?: BloggerEntry[];
  };
}

export async function fetchBloggerArticles(maxResults = 30): Promise<Article[]> {
  const url = `${ENDPOINT}?alt=json&max-results=${maxResults}&orderby=published`;
  const feed = await fetchJson<BloggerFeed>(url);

  return (feed.feed.entry ?? [])
    .map(toArticle)
    .filter((article): article is Article => article !== null);
}

function toArticle(entry: BloggerEntry): Article | null {
  const title = stripHtml(entry.title?.$t ?? '');
  if (!title) return null;

  const postId = entry.id.$t.match(/post-(\d+)/)?.[1];
  if (!postId) return null;

  const body = entry.content?.$t ?? entry.summary?.$t ?? '';
  const labels = (entry.category ?? []).map((category) => category.term);
  const permalink = entry.link.find((link) => link.rel === 'alternate')?.href;
  const paragraphs = extractParagraphs(body);
  const publishedAt = new Date(entry.published.$t);
  const category = resolveCategory(labels, 'provincia');

  return {
    id: `ah-${postId}`,
    slug: `${slugify(title)}-ah${postId.slice(-6)}`,
    title,
    subtitle: truncate(paragraphs[0] ?? title, 220),
    category,
    categoryLabel: resolveCategoryLabel(labels, SOURCE_NAME),
    author: resolveAuthor(labels, category, entry.author?.[0]?.name?.$t),
    authorRole: SOURCE_NAME,
    authorAvatar: normalizeAvatar(entry.author?.[0]?.gd$image?.src),
    date: formatDate(publishedAt),
    publishedAt: publishedAt.toISOString(),
    timeAgo: formatTimeAgo(publishedAt),
    readTime: estimateReadTime(paragraphs),
    imageUrl: extractFirstImage(body) ?? upgradeThumbnail(entry.media$thumbnail?.url) ?? FALLBACK_IMAGE,
    imageCaption: title,
    isOpinion: category === 'opinion',
    isFrontpagePick: labels.some(isFrontpageLabel),
    content: paragraphs.length > 0 ? paragraphs : [title],
    tags: labels.filter((label) => !label.startsWith('0')).slice(0, 6),
    sourceName: SOURCE_NAME,
    sourceUrl: permalink,
  };
}

/**
 * Las miniaturas del feed llegan recortadas (`/s72-c/`, `/s72-w240-h320-c/`).
 * Reescribir ese segmento devuelve la imagen a tamaño usable.
 */
function upgradeThumbnail(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return url.replace(/\/s\d+(-[a-z0-9]+)*\//i, '/s1600/');
}

/**
 * Todas las entradas se publican desde la misma cuenta de Blogger ("salome"),
 * así que ese nombre no sirve como firma. En las columnas de opinión el autor
 * real viaja como etiqueta: 0FIRMAS + Firmas + "Juan Torrijos" + "PASEO ABAJO".
 * Se busca la etiqueta que parece nombre de persona y se descarta el resto.
 */
const NON_PERSON_LABELS = new Set([
  'firmas', 'opinion', 'opinión', 'tribuna', 'editorial', 'actualidad', 'columna',
]);

function resolveAuthor(labels: string[], category: string, accountName?: string): string {
  if (category === 'opinion') {
    const columnist = labels.find(looksLikePersonName);
    if (columnist) return columnist;
  }

  const account = accountName?.trim();
  // Sin firma identificable, es preferible atribuirlo al medio que a la cuenta.
  return account && account.toLowerCase() !== 'salome' ? account : SOURCE_NAME;
}

function looksLikePersonName(label: string): boolean {
  const value = label.trim();
  if (!value.includes(' ')) return false;
  if (NON_PERSON_LABELS.has(value.toLowerCase())) return false;
  // "PASEO ABAJO" es el nombre de la columna, no del columnista.
  if (value === value.toUpperCase()) return false;
  return /^[A-ZÁÉÍÓÚÑ]/.test(value);
}

/** El avatar por defecto de Blogger es un icono genérico, no una foto. */
function normalizeAvatar(src: string | undefined): string | undefined {
  if (!src) return undefined;
  if (/blank\.gif|b16-rounded\.gif|avatar_hub/i.test(src)) return undefined;
  return src.startsWith('//') ? `https:${src}` : src;
}
