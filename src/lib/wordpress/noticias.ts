import { decodeHTML } from 'entities';
import { CATEGORIAS, PRIORIDAD_CATEGORIAS, WORDPRESS_A_SLUG, normalizarNombre } from '../../data/categorias';
import { sanitizeBody, toPlainText } from '../cms/sanitize';
import { conAltDesdeElPie } from '../seo/alt';
import { audiosConPermiso } from '../audiosConPermiso';
import { audiosDeLaWeb } from '../audiosDeLaWeb';
import type { Categoria, Entrada, Relacionada } from '../cms/types';
import type { Candidata } from '../seo/relacionadas';
import { COPIA_SI_FALLA_S, coleccion, esPublico, fechaUTC, leerWP, recordar, urlHttp, wordpress } from './cliente';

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
  media_details?: { width?: number; height?: number; sizes?: Record<string, { source_url?: string }> };
}
/** Campo `almanzora` del plugin del gestor: ACF y Rank Math con forma fija. */
interface DatosAlmanzora {
  entradilla: string | null;
  firma: string | null;
  /** Quién firma en PublishPress. Falta en un plugin anterior al 26-dic. */
  autores?: string[];
  entrevistado: string | null;
  /** El cargo del recuadro «Entrevista». Falta en un plugin anterior al 17-dic. */
  entrevistadoCargo?: string | null;
  relacionadas: number[];
  seo: { titulo: string | null; descripcion: string | null; noindex: boolean };
  /** El crédito de la foto principal. Falta en un plugin anterior a la fase 3. */
  fotoCredito?: string | null;
  /** Posición en «Entradas → Ordenar» (menu_order). Falta en un plugin anterior al 16-dic. */
  orden?: number;
  /** El ALT revisado de la foto principal en esta noticia (fase 7 del plan SEO). */
  altDestacada?: string | null;
}
export interface Post {
  id: number;
  slug: string;
  title: Texto;
  content?: Texto;
  /** Solo en la vista previa: las listas piden `almanzora_extracto`, que cuesta la mitad. */
  excerpt?: Texto;
  status: string;
  date_gmt: string;
  modified_gmt: string;
  categories: number[];
  /** Los temas del gestor (fase 9 del plan SEO); falta en un plugin anterior. */
  temas?: number[];
  /** Solo en la vista previa: las listas toman los nombres de `almanzora.autores`. */
  authors?: { display_name: string }[];
  almanzora?: DatosAlmanzora;
  /** Las primeras palabras de la noticia, en texto (campo del plugin, 26-dic). */
  almanzora_extracto?: string | null;
  /** La foto principal (campo del plugin, 20-dic). Falta (undefined) en un plugin anterior. */
  almanzora_foto?: FotoWP | null;
  /** La foto incrustada con `_embed`: solo la vista previa y un plugin anterior la traen. */
  _embedded?: { 'wp:featuredmedia'?: Imagen[] };
}

/** La foto principal de una noticia tal como la da el campo `almanzora_foto` del plugin. */
interface FotoWP {
  url: string;
  /** El tamaño «large» de WordPress, si la original es mayor; si no, null. */
  grande: string | null;
  ancho: number | null;
  alto: number | null;
  alt: string | null;
  pie: string | null;
}

/**
 * La foto principal en una sola forma: la del campo del plugin o, con un plugin
 * anterior, la incrustada de siempre (`_embed`).
 */
function fotoDe(p: Post): FotoWP | null {
  if (p.almanzora_foto !== undefined) return p.almanzora_foto;
  const imagen = p._embedded?.['wp:featuredmedia']?.[0];
  if (!imagen?.source_url) return null;
  return {
    url: imagen.source_url,
    grande: imagen.media_details?.sizes?.large?.source_url ?? null,
    ancho: imagen.media_details?.width ?? null,
    alto: imagen.media_details?.height ?? null,
    alt: imagen.alt_text ?? null,
    pie: imagen.caption?.rendered ?? null,
  };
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
        visible: !!definicion?.enMenu && !definicion.fueraDeLaBarra,
        orden: indice < 0 ? CATEGORIAS.length : indice,
      };
    }, 60,
  );
  return [...todas].sort((a, b) => a.orden - b.orden);
}

/**
 * La sección (de primer nivel) a la que lleva /<slug>/: por su slug en esta web si
 * sale en el menú, o por el de WordPress. Solo las del menú porque en la raíz hay
 * noticias con nombres de sección. Las direcciones antiguas (/category/…, /noticia/…,
 * paginación) usan seccionDeCategoria (lib/direccionesAntiguas.ts), sin esa condición.
 */
/** El texto de una noticia tal y como se pinta: saneado, con ALT, audios propios y con permiso. */
function cuerpoDeLaNoticia(cuerpo: string): string {
  const saneado = conAltDesdeElPie(sanitizeBody(cuerpo.replace(
    /https:\/\/www\.youtube\.com\/embed\//g, 'https://www.youtube-nocookie.com/embed/',
  ), { fotosReducidas: true }));
  if (!wordpress) return audiosConPermiso(saneado, []);
  return audiosConPermiso(audiosDeLaWeb(saneado, wordpress), [new URL(wordpress).origin]);
}

export async function seccionPorDireccion(slug: string) {
  return (await categoriasWP()).find((c) => !c.padreId && ((c.visible && c.slug === slug) || c.slugWP === slug));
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
  /** Con `buscar`: primero lo que más se parece (el titular manda), en vez de lo más nuevo. */
  porRelevancia?: boolean;
  desde?: number;
  fijadas?: boolean;
  /** Solo estas noticias, en este orden. */
  ids?: number[];
}

/** Una noticia de la API de WordPress tal como la pinta Astro. */
export function aEntrada(p: Post, prioridad: Map<number, number>, sinCuerpo: boolean): Entrada {
  const imagen = fotoDe(p);
  const foto = (sinCuerpo ? imagen?.grande : imagen?.url) ?? undefined;
  const cuerpo = p.content?.rendered || '';
  const datos = p.almanzora;
  const autores = (p.authors?.map((a) => a.display_name) ?? datos?.autores ?? []).map(textoWP).filter(Boolean).join(', ');
  return {
    id: p.id,
    slug: p.slug,
    titulo: textoWP(p.title.rendered),
    // La entradilla de ACF manda; si no hay, la del extracto sin el «Leer más».
    entradilla: datos?.entradilla
      || textoWP(p.excerpt?.rendered ?? p.almanzora_extracto ?? '').replace(/\s*(?:\[…\]|…\s*Leer más)\s*$/i, '') || null,
    // Se admiten los bloques de Gutenberg, audios y vídeos con el filtro del diario.
    // Los audios de cms se piden con permiso: sin él, el reproductor no los oye (ver audiosConPermiso).
    // Las fotos del texto sin ALT que tienen pie reciben el pie sin el crédito (lib/seo/alt.ts).
    // Y van por su dirección propia, /audio/…: suenan aunque cms no se alcance desde fuera (lib/audiosDeLaWeb.ts).
    cuerpoHtml: cuerpo ? cuerpoDeLaNoticia(cuerpo) : '',
    imagenUrl: urlHttp(foto) ?? urlHttp(imagen?.url),
    imagenAlt: textoWP(imagen?.alt ?? '') || null,
    altDestacada: datos?.altDestacada || null,
    imagenPie: textoWP(imagen?.pie ?? '') || null,
    imagenAncho: imagen?.ancho ?? null,
    imagenAlto: imagen?.alto ?? null,
    imagenCredito: textoWP(datos?.fotoCredito ?? '') || null,
    // La firma escrita en la noticia manda sobre el autor de PublishPress.
    autor: datos?.firma || autores || null,
    entrevistado: datos?.entrevistado || null,
    entrevistadoCargo: datos?.entrevistadoCargo || null,
    metaTitulo: datos?.seo.titulo || null,
    metaDescripcion: datos?.seo.descripcion || null,
    noindex: datos?.seo.noindex ?? false,
    publicadaEn: fechaUTC(p.date_gmt),
    editadaEn: fechaUTC(p.modified_gmt),
    estado: 'publicada',
    relacionadas: [],
    relacionadasIds: datos?.relacionadas ?? [],
    orden: typeof datos?.orden === 'number' ? datos.orden : undefined,
    temas: p.temas ?? [],
    categorias: [...p.categories].sort((a,b) => (prioridad.get(a) ?? 999) - (prioridad.get(b) ?? 999)),
  };
}

/**
 * Las piezas de una categoría entre las que se eligen las relacionadas de
 * respaldo (lib/seo/relacionadas.ts): titular, fecha, categorías y foto, sin
 * cuerpo, extracto ni el campo del plugin.
 *
 * Una lista POR CATEGORÍA y no una consulta por noticia, guardada un cuarto de
 * hora: con una consulta por noticia, el rastreo de Google llenaría la caché de
 * claves de un solo uso y echaría de ella la portada y las secciones. Las
 * relacionadas de una noticia vieja no necesitan estar al minuto.
 */
export async function candidatasDeCategoriaWP(categoriaId: number): Promise<Candidata[]> {
  return coleccion<Post, Candidata>(
    'posts',
    {
      status: 'publish',
      categories: categoriaId,
      // La foto llega en un campo del plugin: con `_embed`, cada página tardaba un segundo (revisión del 20-dic).
      _fields: 'id,slug,title,status,date_gmt,categories,almanzora_foto',
    },
    /* Las 200 últimas de la sección: dos lecturas a WordPress cuando caduca, no cuatro. */
    200,
    (p) => {
      if (!esPublico(p) || !p.slug) return null;
      const imagen = fotoDe(p);
      return {
        id: p.id,
        slug: p.slug,
        titulo: textoWP(p.title.rendered),
        fecha: fechaUTC(p.date_gmt) ?? null,
        categorias: p.categories ?? [],
        imagen: urlHttp(imagen?.grande ?? undefined) ?? urlHttp(imagen?.url) ?? null,
      };
    },
    900,
  );
}

/**
 * Cuántas noticias publicadas tiene una sección, con sus subsecciones, para
 * numerar las páginas de su archivo. Es la cabecera X-WP-Total de WordPress:
 * pidiendo una sola fila por página, el total de páginas ES el de noticias.
 */
export async function totalDeCategoriaWP(categoriaId: number): Promise<number> {
  const rama = await ramaWP(categoriaId);
  if (!rama.length) return 0;
  const categories = rama.map((c) => c.id).join(',');
  return recordar(
    JSON.stringify(['total', categories]),
    300,
    async () => (await leerWP<unknown[]>('wp/v2/posts', { status: 'publish', categories, per_page: 1, _fields: 'id' })).paginas,
    600,
    COPIA_SI_FALLA_S,
  );
}

/** Orden en que se listan las categorías de una noticia: la más importante primero. */
async function prioridadDeCategorias(): Promise<Map<number, number>> {
  const categorias = await categoriasWP();
  return new Map(categorias.map((c) => {
    const orden = PRIORIDAD_CATEGORIAS.indexOf(c.slug);
    return [c.id, orden < 0 ? PRIORIDAD_CATEGORIAS.length : orden];
  }));
}

/**
 * La dirección como la guarda WordPress. Un emoji o un «m²» van en minúsculas y con sus %xx
 * («%f0%9f%8c%8a-ola»), pero Astro los entrega ya leídos: sin esto, esas noticias daban 404.
 */
export function slugDeWordPress(slug: string): string {
  // eslint-disable-next-line no-control-regex -- «fuera de ASCII» es justo lo que se busca
  return /[^\x00-\x7f]/.test(slug) ? encodeURIComponent(slug).toLowerCase() : slug;
}

export async function entradasWP(opciones: Consulta = {}): Promise<Entrada[]> {
  const slug = opciones.slug ? slugDeWordPress(opciones.slug) : undefined;
  const prioridad = await prioridadDeCategorias();
  // La foto, en su campo del plugin y no con `_embed`: WordPress hacía una petición interna
  // por noticia y cada página de 100 tardaba un segundo (revisión del 20-dic).
  // Los usuarios no se leen: la API del gestor no los da a quien no tiene sesión.
  // El arranque y la firma, también en campos del plugin: con `excerpt` y `authors` cada
  // página de 100 costaba 680 ms, y así, 390 (medido en producción el 26-dic).
  const campos = 'id,slug,title,status,date_gmt,modified_gmt,categories,temas,almanzora,almanzora_foto,almanzora_extracto';
  const params: Record<string, string | number> = {
    status: 'publish',
    // `content.protected` dice si lleva contraseña sin calcular el texto.
    _fields: campos + (opciones.sinCuerpo ? ',content.protected' : ',content'),
  };
  if (opciones.categoriaId) {
    const rama = await ramaWP(opciones.categoriaId);
    if (!rama.length) return [];
    params.categories = rama.map((c) => c.id).join(',');
  }
  if (opciones.ids) {
    if (!opciones.ids.length) return [];
    params.include = opciones.ids.join(',');
    params.orderby = 'include';
  }
  if (slug) params.slug = slug;
  if (opciones.desde) params.offset = opciones.desde;
  if (opciones.buscar) params.search = opciones.buscar;
  if (opciones.buscar && opciones.porRelevancia) params.orderby = 'relevance';
  if (opciones.fijadas) params.sticky = 'true';

  return coleccion<Post, Entrada>('posts', params, opciones.limite ?? opciones.ids?.length ?? 100, (p) => {
    if (!esPublico(p) || !p.slug || (slug && p.slug !== slug)) return null;
    return aEntrada(p, prioridad, !!opciones.sinCuerpo);
  });
}

/**
 * Un borrador para la vista previa, con el enlace firmado que dio el gestor.
 * Sin caché y sin exigir que esté publicado: la firma es el permiso, y la
 * comprueba WordPress. Cualquier fallo es `null` (la página da 404).
 */
export async function vistaPreviaWP(q: URLSearchParams): Promise<Entrada | null> {
  const id = q.get('id') ?? '';
  const u = q.get('u') ?? '';
  const exp = q.get('exp') ?? '';
  const firma = q.get('firma') ?? '';
  if (![id, u, exp].every((v) => /^\d{1,12}$/.test(v)) || !/^[a-f0-9]{64}$/.test(firma)) return null;
  try {
    const [{ datos }, prioridad] = await Promise.all([
      leerWP<Post>('almanzora/v1/vista-previa/' + id, { u, exp, firma }),
      prioridadDeCategorias(),
    ]);
    return datos?.id ? aEntrada(datos, prioridad, false) : null;
  } catch (error) {
    console.warn('[vista previa]', (error as Error).message);
    return null;
  }
}

/** Las relacionadas elegidas en el gestor: solo las publicadas y en el orden elegido. */
export async function relacionadasWP(ids: number[]): Promise<Relacionada[]> {
  const validos = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 12);
  const entradas = await entradasWP({ ids: validos, sinCuerpo: true });
  const porId = new Map(entradas.map((e) => [e.id, e]));
  return validos.flatMap((id) => {
    const e = porId.get(id);
    return e ? [{ tipo: 'entrada' as const, slug: e.slug, titulo: e.titulo, imagen: e.imagenUrl ?? null, fecha: e.publicadaEn ?? null }] : [];
  });
}

// El mapa del sitio necesita todos los enlaces, pero no las imágenes ni el HTML.
export function indiceWP() {
  return coleccion<Post, { slug: string; editadaEn?: string }>('posts', {
    status: 'publish', _fields: 'slug,modified_gmt,date_gmt,status,content.protected',
  }, Infinity, (p) => esPublico(p) && p.slug
    ? { slug: p.slug, editadaEn: fechaUTC(p.modified_gmt) }
    : null, 600);
}

/**
 * Las noticias de los últimos días, para el mapa de Google News. Se piden tres días
 * para tener margen —WordPress filtra `after` por su hora local— y el corte exacto
 * de 48 horas lo hace src/lib/mapaNoticias.ts. La fecha va redondeada al día para
 * que la consulta sea la misma todo el día y la recuerde la caché.
 */
export function recientesWP() {
  const desde = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10) + 'T00:00:00';
  return coleccion<Post, { slug: string; titulo: string; publicada: string; noindex: boolean }>('posts', {
    status: 'publish', after: desde, orderby: 'date', order: 'desc',
    _fields: 'slug,title,date_gmt,status,content.protected,almanzora.seo',
  }, 1000, (p) => {
    const publicada = fechaUTC(p.date_gmt);
    return esPublico(p) && p.slug && publicada
      ? { slug: p.slug, titulo: textoWP(p.title?.rendered), publicada, noindex: p.almanzora?.seo?.noindex ?? false }
      : null;
  }, 300);
}
