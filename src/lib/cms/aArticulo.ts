import type { Article, CategoryId } from '../../data/newsData';
import type { Entrada } from './types';
import { wordpress } from '../wordpress/cliente';
import { esFichaDeMunicipio } from '../seo/mapa';
import { formatDate, fechaDeEntrada, estimateReadTime } from '../format';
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

/**
 * Imagen de respaldo para las entradas que no tienen ninguna.
 *
 * No es cosmética. Sin ella, `imageUrl` salía como cadena vacía y las tarjetas
 * pintaban `<img src="">`, que el navegador interpreta como «vuelve a pedir
 * esta misma página»: una descarga entera de más por cada hueco. Son 46
 * entradas del archivo sin foto, así que en la portada y en los archivos de
 * sección se notaba.
 *
 * La usaba la ingesta y se quedó sin dueño al retirarla.
 */
const IMAGEN_DE_RESPALDO = '/img/placeholder-almeria.svg';

/** En WordPress conservamos los enlaces publicados a lo largo de los años. */
export function rutaDeEntrada(slug: string): string {
  /* Las fichas de municipio (/mojacar/…) llevan a la sección del municipio:
     su propia dirección redirige ahí (lib/seo/redirecciones.ts), y así sus
     tarjetas de Actividades no pasan por la redirección. */
  if (wordpress) return esFichaDeMunicipio(slug) ? `/seccion/${slug}` : '/' + slug + '/';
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
    isOpinion: seccion?.slug === 'opinion',
    author: entrada.autor ?? 'Actualidad Almanzora',
    authorRole: '',
    date: formatDate(fecha),
    publishedAt: fecha.toISOString(),
    orden: entrada.orden,
    fechaCorta: fechaDeEntrada(fecha),
    // Espera párrafos, no una cadena: en un array de uno cuenta igual.
    readTime: estimateReadTime([texto]),
    imageUrl: entrada.imagenUrl || IMAGEN_DE_RESPALDO,
    imageCaption: entrada.imagenPie ?? '',
    content: [],
    tags: [],
    sourceName: 'Actualidad Almanzora',
    sourceUrl: undefined,
  };
}

/**
 * Quita repetidas conservando la primera aparición.
 *
 * Hace falta al juntar dos listas que salen del mismo sitio por caminos
 * distintos: los archivos de sección piden por un lado las entradas de esa
 * categoría y por otro las piezas recientes del diario, y desde que ambas
 * consultas leen del gestor la mayoría aparecía dos veces en la misma página.
 *
 * Se compara por `id`, que para una entrada es `entrada-<slug>` y por tanto
 * estable venga por donde venga —siempre que las dos usen `entradaAArticulo`,
 * que es la razón de que el conversor esté aquí y no copiado en cada página.
 */
export function deduplicar(articulos: Article[]): Article[] {
  const vistos = new Set<string>();
  return articulos.filter((a) => {
    const clave = a.id || a.href || a.slug;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}
