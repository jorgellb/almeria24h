import type { Article, CategoryId } from '../../data/newsData';
import type { Entrada } from './types';
import { formatDate, formatTimeAgo, estimateReadTime } from '../format';
import { toPlainText } from './sanitize';

/**
 * Convierte una entrada del gestor en la forma que entiende el portal.
 *
 * `Article` nació para las noticias ingeridas y es lo que saben pintar la
 * portada, los archivos de sección, el RSS y el buscador. Las entradas propias
 * se traducen a esa forma en vez de duplicar cada componente.
 *
 * Estaba escrito cuatro veces —en la página de sección, en el buscador del
 * asistente, en los destacados de portada y en la ficha de entrada— con cuatro
 * conjuntos de campos ligeramente distintos. Al pasar el archivo de Actualidad
 * Almanzora al gestor, esas cuatro copias pasaban a alimentar toda la web, así
 * que cualquier diferencia entre ellas se notaría en una página y no en otra.
 */

/** Ruta pública de una entrada. Viven en /entrada/, no en /noticia/. */
export function rutaDeEntrada(slug: string): string {
  return `/entrada/${slug}`;
}

export function entradaAArticulo(
  entrada: Entrada,
  seccion?: { slug: string; nombre: string }
): Article {
  const fecha = entrada.publicadaEn ? new Date(entrada.publicadaEn) : new Date();
  const texto = toPlainText(entrada.cuerpoHtml ?? '');

  return {
    id: `entrada-${entrada.slug}`,
    slug: entrada.slug,
    /*
      `href` es lo que evita que su tarjeta enlace a una ficha de noticia que no
      existe. El tipo lo contempla desde que las entradas del panel empezaron a
      mezclarse con las ingeridas en los archivos de sección.
    */
    href: rutaDeEntrada(entrada.slug),
    title: entrada.titulo,
    subtitle: entrada.entradilla ?? '',
    category: (seccion?.slug ?? 'noticias') as CategoryId,
    categoryLabel: seccion?.nombre ?? 'Noticias',
    author: entrada.autor ?? 'Almería 24h',
    authorRole: '',
    date: formatDate(fecha),
    publishedAt: fecha.toISOString(),
    timeAgo: formatTimeAgo(fecha),
    // Espera párrafos, no una cadena: en un array de uno cuenta igual.
    readTime: estimateReadTime([texto]),
    imageUrl: entrada.imagenUrl ?? '',
    imageCaption: entrada.imagenPie ?? '',
    content: [],
    tags: [],
    sourceName: 'Almería 24h',
    sourceUrl: undefined,
  };
}
