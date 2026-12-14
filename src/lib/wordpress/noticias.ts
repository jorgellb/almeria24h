import { decodeHTML } from 'entities';
import { CATEGORIAS, PRIORIDAD_CATEGORIAS, WORDPRESS_A_SLUG, normalizarNombre } from '../../data/categorias';
import { sanitizeBody, toPlainText } from '../cms/sanitize';
import type { Categoria, Entrada } from '../cms/types';
import { coleccion, esPublico, fechaUTC, urlHttp } from './cliente';

interface Termino {
  id: number;
  slug: string;
  name: string;
  parent: number;
  count: number;
}

interface Texto { rendered: string; protected?: boolean }
interface Imagen {
  source_url?: string;
  alt_text?: string;
  caption?: Texto;
  media_details?: { sizes?: Record<string, { source_url?: string }> };
}
interface Post {
  id: number;
  slug: string;
  title: Texto;
  content?: Texto;
  excerpt: Texto;
  status: string;
  date_gmt: string;
  modified_gmt: string;
  categories: number[];
  authors?: { display_name: string }[];
  _embedded?: { 'wp:featuredmedia'?: Imagen[]; author?: { name?: string }[] };
}

export const textoWP = (html?: string) => decodeHTML(toPlainText(html || '')).trim();

export async function categoriasWP() {
  const todas = await coleccion<Termino, Categoria & { slugWP: string }>(
    'categories', { _fields: 'id,name,slug,parent,count' }, Infinity, (t) => {
      const slug = WORDPRESS_A_SLUG.get(normalizarNombre(textoWP(t.name))) ?? t.slug;
      const indice = CATEGORIAS.findIndex((c) => c.slug === slug);
      const definicion = CATEGORIAS[indice];
      return {
        id: t.id, slug, slugWP: t.slug,
        nombre: definicion?.nombre ?? textoWP(t.name),
        padreId: t.parent || null,
        numEntradas: t.count,
        visible: !!definicion?.enMenu,
        orden: indice < 0 ? CATEGORIAS.length : indice,
      };
    }, 60,
  );
  return [...todas].sort((a, b) => a.orden - b.orden);
}

export async function ramaWP(id: number) {
  const categorias = await categoriasWP();
  const ids = new Set([id]);
  for (const padre of ids) {
    for (const c of categorias) if (c.padreId === padre) ids.add(c.id);
  }
  return categorias.filter((c) => ids.has(c.id));
}

interface Consulta {
  categoriaId?: number;
  limite?: number;
  sinCuerpo?: boolean;
  slug?: string;
  buscar?: string;
  desde?: number;
  fijadas?: boolean;
}

export async function entradasWP(opciones: Consulta = {}): Promise<Entrada[]> {
  const categorias = await categoriasWP();
  const prioridad = new Map(categorias.map((c) => {
    const orden = PRIORIDAD_CATEGORIAS.indexOf(c.slug);
    return [c.id, orden < 0 ? PRIORIDAD_CATEGORIAS.length : orden];
  }));
  const campos = 'id,slug,title,excerpt,status,date_gmt,modified_gmt,categories,authors,_links,_embedded';
  const params: Record<string, string | number> = {
    status: 'publish',
    _embed: 'wp:featuredmedia,author',
    _fields: campos + (opciones.sinCuerpo ? '' : ',content'),
  };
  if (opciones.categoriaId) {
    const rama = await ramaWP(opciones.categoriaId);
    if (!rama.length) return [];
    params.categories = rama.map((c) => c.id).join(',');
  }
  if (opciones.slug) params.slug = opciones.slug;
  if (opciones.desde) params.offset = opciones.desde;
  if (opciones.buscar) params.search = opciones.buscar;
  if (opciones.fijadas) params.sticky = 'true';

  return coleccion<Post, Entrada>('posts', params, opciones.limite ?? 100, (p) => {
    if (!esPublico(p) || !p.slug || (opciones.slug && p.slug !== opciones.slug)) return null;
    const imagen = p._embedded?.['wp:featuredmedia']?.[0];
    const tamanos = imagen?.media_details?.sizes;
    const foto = opciones.sinCuerpo ? tamanos?.large?.source_url : imagen?.source_url;
    const autores = p.authors?.map((a) => textoWP(a.display_name)).filter(Boolean).join(', ');
    const cuerpo = p.content?.rendered || '';
    return {
      id: p.id,
      slug: p.slug,
      titulo: textoWP(p.title.rendered),
      entradilla: textoWP(p.excerpt.rendered).replace(/\s*(?:\[…\]|…\s*Leer más)\s*$/i, '') || null,
      // Se admiten los bloques de Gutenberg, audios y vídeos con el filtro del diario.
      cuerpoHtml: cuerpo ? sanitizeBody(cuerpo.replace(
        /https:\/\/www\.youtube\.com\/embed\//g, 'https://www.youtube-nocookie.com/embed/',
      )) : '',
      imagenUrl: urlHttp(foto) ?? urlHttp(imagen?.source_url),
      imagenAlt: textoWP(imagen?.alt_text) || null,
      imagenPie: textoWP(imagen?.caption?.rendered) || null,
      autor: autores || textoWP(p._embedded?.author?.[0]?.name) || null,
      publicadaEn: fechaUTC(p.date_gmt),
      editadaEn: fechaUTC(p.modified_gmt),
      estado: 'publicada',
      relacionadas: [],
      categorias: [...p.categories].sort((a,b) => (prioridad.get(a) ?? 999) - (prioridad.get(b) ?? 999)),
    };
  });
}

// El mapa del sitio necesita todos los enlaces, pero no las imágenes ni el HTML.
export function indiceWP() {
  return coleccion<Post, { slug: string; editadaEn?: string }>('posts', {
    status: 'publish', _fields: 'slug,modified_gmt,date_gmt,status,excerpt.protected',
  }, Infinity, (p) => esPublico(p) && p.slug
    ? { slug: p.slug, editadaEn: fechaUTC(p.modified_gmt) }
    : null, 600);
}
