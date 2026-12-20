/**
 * Direcciones de la web original (WordPress) que la web nueva no sirve.
 *
 * El día del cambio, www.actualidadalmanzora.es pasa a ser esta web, y todo lo
 * que hoy responde allí y aquí no existiría daría 404: las fotos que enlazan
 * otras webs y Google Imágenes, la entrada de la redacción por /wp-admin, los
 * mapas del sitio dados de alta en Search Console, la paginación indexada, el
 * feed de la serie del podcast… Aquí se decide adónde va cada una. La lista
 * salió de comparar el mapa del sitio de la original con esta web (17-dic).
 *
 * Lo que sigue existiendo en el gestor (fotos, escritorio, API) se manda allí
 * con la misma ruta. Lo que ya no tiene equivalente va a lo más parecido, y si
 * no hay nada, a la portada, como ya hacía la original con las fechas y AMP.
 *
 * Solo se copian a la dirección de destino trozos de ruta con forma de slug:
 * nunca puede salir de aquí una redirección a otra web.
 */

export interface ConsultasAntiguas {
  /** Sección de esta web para una categoría de WordPress (por su slug), o null. */
  seccionDe(slug: string): Promise<string | null>;
  /** Dirección en esta web (/<slug>/ o /podcast/<slug>/) de la noticia o el episodio con ese número de WordPress, o null. */
  direccionDeId(id: number): Promise<string | null>;
}

/** Lo que hace falta de una categoría de WordPress para saber a qué sección lleva. */
export interface CategoriaDeSeccion {
  slug: string;
  slugWP: string;
  padreId?: number | null;
}

/**
 * La sección (de primer nivel) de un nombre de categoría que llega en una dirección
 * antigua (/category/<x>/, /noticia/<x>/, /<x>/page/N/): por su slug en esta web, por
 * el de WordPress o por este sin el «-cat» que se le añadió después (las direcciones
 * de 2021-2025 dicen /noticia/politica/ y /category/entrevista/). No hace falta que
 * salga en el menú: aquí no hay una noticia con el mismo nombre que tapar, como en
 * /<slug>/. Las subcategorías (los municipios) no: tienen su propia ruta (20-dic).
 */
export function seccionDeCategoria(categorias: readonly CategoriaDeSeccion[], slug: string): string | null {
  const buscado = slug.toLowerCase();
  const categoria = categorias.find((c) => !c.padreId && (c.slug === buscado || c.slugWP === buscado || c.slugWP === `${buscado}-cat`));
  return categoria ? categoria.slug : null;
}

export interface Redireccion {
  destino: string;
  estado: 301 | 302 | 308;
}

const SLUG = '[a-z0-9_%-]+';
const esSlug = (texto: string | null | undefined): texto is string => !!texto && new RegExp(`^${SLUG}$`, 'i').test(texto);
/** Las noticias llevan barra final; los episodios (/podcast/<slug>), con o sin ella. */
const DE_NOTICIA_O_EPISODIO = new RegExp(`^/(?:podcast/${SLUG}/?|${SLUG}/)$`, 'i');

const MAPA_DE_RANK_MATH = /^\/(?:sitemap_index|(?:post|page|podcast|category|series|author|post_tag|local|attachment)-sitemap\d*)\.xml$/;
/** Los del propio WordPress, que Google y otros siguen pidiendo (Cloudflare, 20-dic). */
const MAPA_DE_WORDPRESS = /^\/wp-sitemap(?:-[a-z0-9-]+)?\.xml$/;
/** /rss a secas, sin el /feed/ de WordPress. */
const RSS_SUELTO = /^\/rss\/?$/;
const FEED_DE_SERIE = new RegExp(`^/podcasts/(${SLUG})/feed/?$`, 'i');
const FEED = /^(?:\/.*)?\/feed(?:\/(?:atom|rss2?|rdf))?\/?$/;
const PAGINADA = /^(.*?)\/page\/\d+\/?$/;
const SIN_EQUIVALENTE = /^\/(?:author|e|search)(?:\/.*)?$/;
/**
 * /author/<slug>/ de WordPress → la página de esa firma (si no la tiene, da 404 allí: plan SEO T11).
 * /noticias/<slug>/ era la base de los autores en actualidadalmanzora.com (20-dic).
 */
const AUTOR = new RegExp(`^/(?:author|noticias)/(${SLUG})/?$`, 'i');
const POR_FECHA = /^\/\d{4}(?:\/\d{2}(?:\/\d{2})?)?\/?$/;
const AMP = new RegExp(`^/(${SLUG})/amp/?$`, 'i');
const PUEBLO = new RegExp(`^/pueblo/(${SLUG})/?$`);
const CATEGORIA = new RegExp(`^/category/(?:${SLUG}/)*(${SLUG})/?$`, 'i');
/**
 * /noticia/<x>/ era la base de las categorías en actualidadalmanzora.com (20-dic). Pero
 * /noticia/<slug> es también una ruta de esta web (src/pages/noticia/[slug].ts): solo se
 * redirige si <x> es una sección; si no, se deja pasar.
 */
const CATEGORIA_CON_BASE_NOTICIA = new RegExp(`^/noticia/(${SLUG})/?$`, 'i');
/** Un municipio en WordPress era una subcategoría: /category/pueblos-cat/<pueblo>/. */
const CATEGORIA_DE_PUEBLO = new RegExp(`^/(?:category|noticia)/pueblos-cat/(${SLUG})/?$`, 'i');
/** La página de una serie del podcast (/podcasts/actualidad-almanzora-2/): aquí hay un solo archivo. */
const SERIE_DEL_PODCAST = new RegExp(`^/podcasts(?:/${SLUG})?/?$`, 'i');

const portada: Redireccion = { destino: '/', estado: 301 };
/** Páginas del original que en esta web son una sección propia (Jorge, 17-dic: la de
    los trenes ya está en Astro como serie, en /seccion/accidentes-trenes). */
const PAGINAS_QUE_SON_SECCION = new Map([['accidentes-de-trenes-y-responsabilidades', 'accidentes-trenes']]);
/** Páginas sueltas de la web de siempre con otra dirección aquí. */
const PAGINAS_CON_OTRA_DIRECCION = new Map([['personalizar-cookies', '/legal/politica-de-cookies/']]);

/** Adónde redirigir `url`, o null si es una dirección de esta web (o no se sabe). */
export async function redireccionAntigua(url: URL, gestor: string, consultas: ConsultasAntiguas): Promise<Redireccion | null> {
  const ruta = url.pathname;
  const alGestor = (estado: Redireccion['estado']): Redireccion => ({ destino: gestor + ruta + url.search, estado });

  if (ruta.startsWith('/wp-content/uploads/')) return alGestor(301);
  // 302 y no 301: es una puerta de entrada, no una dirección que haya que recordar.
  if (ruta === '/wp-admin' || ruta.startsWith('/wp-admin/') || ruta === '/wp-login.php') return alGestor(302);
  // 308 conserva el método: quien envíe datos a la API los sigue enviando.
  if (ruta === '/wp-json' || ruta.startsWith('/wp-json/')) return alGestor(308);

  if (MAPA_DE_RANK_MATH.test(ruta) || MAPA_DE_WORDPRESS.test(ruta)) return { destino: '/sitemap.xml', estado: 301 };
  if (RSS_SUELTO.test(ruta)) return { destino: '/rss.xml', estado: 301 };
  // El icono del iPhone con el nombre antiguo: el navegador lo pide aunque la página diga cuál es.
  if (ruta === '/apple-touch-icon-precomposed.png') return { destino: '/apple-touch-icon.png', estado: 301 };

  const serie = FEED_DE_SERIE.exec(ruta);
  if (serie) return { destino: `/feed/podcast/${serie[1]}/`, estado: 301 };
  // Los del podcast (/feed/podcast…) los sirve esta web; el resto, al general.
  if (FEED.test(ruta) && !ruta.startsWith('/feed/podcast')) return { destino: '/rss.xml', estado: 301 };
  if (SERIE_DEL_PODCAST.test(ruta)) return { destino: '/podcast', estado: 301 };

  const paginada = PAGINADA.exec(ruta);
  if (paginada) return destinoDeLoPaginado(paginada[1], consultas);

  const autor = AUTOR.exec(ruta);
  if (autor) return { destino: `/autor/${autor[1].toLowerCase()}`, estado: 301 };
  if (SIN_EQUIVALENTE.test(ruta) || POR_FECHA.test(ruta)) return portada;

  const amp = AMP.exec(ruta);
  if (amp) return { destino: `/${amp[1]}/`, estado: 301 };

  // Antes que la categoría general: «vera» no es una sección de primer nivel y acababa en la portada.
  const categoriaDePueblo = CATEGORIA_DE_PUEBLO.exec(ruta);
  if (categoriaDePueblo) return alPueblo(categoriaDePueblo[1].toLowerCase());

  const categoria = CATEGORIA.exec(ruta);
  if (categoria) return deSeccion(await consultas.seccionDe(categoria[1])) ?? portada;

  const conBaseNoticia = CATEGORIA_CON_BASE_NOTICIA.exec(ruta);
  if (conBaseNoticia) return deSeccion(await consultas.seccionDe(conBaseNoticia[1]));

  // El archivo de un municipio en la web de siempre (la taxonomía «pueblo»): a su sección.
  const pueblo = PUEBLO.exec(ruta);
  if (pueblo) return alPueblo(pueblo[1]);

  const pagina = /^\/([^/]+)\/?$/.exec(ruta);
  const seccionDePagina = pagina && PAGINAS_QUE_SON_SECCION.get(pagina[1]);
  if (seccionDePagina) return { destino: `/seccion/${seccionDePagina}`, estado: 301 };
  const otraDireccion = pagina && PAGINAS_CON_OTRA_DIRECCION.get(pagina[1]);
  if (otraDireccion) return { destino: otraDireccion, estado: 301 };

  // El enlace corto de WordPress, «/?p=<número>», que se comparte tal cual.
  const id = url.searchParams.get('p');
  if (ruta === '/' && id && /^\d+$/.test(id)) {
    const destino = await consultas.direccionDeId(Number(id));
    if (destino && DE_NOTICIA_O_EPISODIO.test(destino)) return { destino, estado: 301 };
  }
  return null;
}

/** Sin paginación aquí: se va a lo que estaba paginado. */
async function destinoDeLoPaginado(base: string, consultas: ConsultasAntiguas): Promise<Redireccion | null> {
  const autor = AUTOR.exec(base + '/');
  if (autor) return { destino: `/autor/${autor[1].toLowerCase()}`, estado: 301 };
  if (base === '' || SIN_EQUIVALENTE.test(base)) return portada;
  const categoriaDePueblo = CATEGORIA_DE_PUEBLO.exec(base);
  if (categoriaDePueblo) return alPueblo(categoriaDePueblo[1].toLowerCase());
  const categoria = CATEGORIA.exec(base) ?? CATEGORIA_CON_BASE_NOTICIA.exec(base);
  if (categoria) return deSeccion(await consultas.seccionDe(categoria[1])) ?? portada;
  const trozos = base.split('/').slice(1);
  if (trozos.length === 1 && esSlug(trozos[0])) {
    return deSeccion(await consultas.seccionDe(trozos[0])) ?? { destino: `/${trozos[0]}/`, estado: 301 };
  }
  // Los municipios: /pueblos-cat/<pueblo>/ ya lleva a su sección, y /pueblo/<pueblo>/ es su archivo antiguo.
  if (trozos.length === 2 && (trozos[0] === 'pueblos-cat' || trozos[0] === 'pueblo') && esSlug(trozos[1])) {
    return alPueblo(trozos[1]);
  }
  return null;
}

/** /pueblos-cat/<pueblo>/ sabe a qué sección va cada municipio (src/pages/pueblos-cat/[slug].ts). */
function alPueblo(slug: string): Redireccion {
  return { destino: `/pueblos-cat/${slug}/`, estado: 301 };
}

function deSeccion(seccion: string | null): Redireccion | null {
  return esSlug(seccion) ? { destino: `/seccion/${seccion}`, estado: 301 } : null;
}
