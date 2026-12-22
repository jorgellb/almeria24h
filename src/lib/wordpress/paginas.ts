import { sanitizePagina } from '../cms/sanitize';
import { librosConPdf } from '../flipbook/libros';
import { esPublico, fechaUTC, leerWP, recordar, wordpress } from './cliente';
import { cuadernillosWP } from './cuadernillos';
import { textoWP } from './noticias';

/**
 * Las páginas especiales del gestor (ferias, fiestas, el índice de
 * cuadernillos): solo las hechas con bloques, que son las que Astro sabe pintar.
 * Lo que sigue en Elementor no sale aquí y la dirección cae a la noticia o al 404.
 */

/** Las páginas legales de WordPress y la suya en Astro (`/legal/<destino>/`): se redirigen, no se pintan. */
export const DIRECCIONES_LEGALES = new Map([
  ['aviso-legal', 'aviso-legal'],
  ['politica-de-privacidad', 'politica-privacidad'],
  ['politica-privacidad', 'politica-privacidad'],
  ['politica-de-cookies', 'politica-de-cookies'],
]);

export interface PaginaListada {
  id: number;
  slug: string;
  modificada: string;
}

export interface PaginaWP {
  id: number;
  slug: string;
  titulo: string;
  html: string;
  descripcion: string;
  portada: string | null;
  modificada: string;
  /** Lo escrito en Rank Math; null si está vacío. */
  metaTitulo: string | null;
  metaImagen: string | null;
  noindex: boolean;
}

/*
  Cuánto se sigue sirviendo la última lista o página buena si el gestor falla.
  Antes un fallo dejaba la lista vacía y las ferias y cuadernillos daban 404
  mientras durara (revisión del 20-dic).
*/
const RESPALDO_S = 24 * 3600;

/** Las páginas de bloques del gestor, guardadas 30 s: lo que tarda en verse una recién publicada. Si el gestor falla, la última lista buena. */
export async function listaPaginasWP(): Promise<PaginaListada[]> {
  if (!wordpress) return [];
  try {
    return await recordar('paginas', 30, async () => {
      const { datos } = await leerWP<PaginaListada[]>('almanzora/v1/paginas');
      if (!Array.isArray(datos)) throw new Error('Respuesta inesperada de WordPress en paginas');
      return datos.filter((p) => Number.isInteger(p.id) && typeof p.slug === 'string' && p.slug !== '');
    }, RESPALDO_S);
  } catch (error) {
    console.error('[wordpress] páginas', (error as Error).message);
    return [];
  }
}

/** De slug a id. */
export async function paginasWP(): Promise<Map<string, number>> {
  return new Map((await listaPaginasWP()).map((p) => [p.slug, p.id]));
}

interface PaginaREST {
  id: number;
  slug: string;
  status: string;
  date_gmt: string;
  modified_gmt: string;
  title: { rendered: string };
  excerpt?: { rendered: string; protected?: boolean };
  content: { rendered: string; protected?: boolean };
  almanzora_seo?: { titulo: string | null; descripcion: string | null; imagen: string | null; noindex: boolean };
}

/** La portada del cuadernillo que enlaza a esta página, si lo hay. */
async function portadaDe(slug: string): Promise<string | null> {
  try {
    const cuadernillos = await cuadernillosWP();
    const suyo = cuadernillos.find((c) => c.url.replace(/\/?$/, '/').endsWith('/' + slug + '/'));
    return suyo?.portada ?? null;
  } catch {
    return null; // Sin portada la página sale igual.
  }
}

/** Una página, guardada un minuto (y servible un día si el gestor falla). */
export async function paginaWP(slug: string): Promise<PaginaWP | null> {
  if (!wordpress) return null;
  return recordar('pagina:' + slug, 60, () => leerPagina(slug), RESPALDO_S);
}

async function leerPagina(slug: string): Promise<PaginaWP | null> {
  const { datos } = await leerWP<PaginaREST[]>('wp/v2/pages', {
    slug,
    status: 'publish',
    _fields: 'id,slug,status,date_gmt,modified_gmt,title,excerpt,content,almanzora_seo',
  });
  const pagina = Array.isArray(datos) ? datos.find((p) => p.slug === slug) : undefined;
  if (!pagina || !esPublico(pagina)) return null;
  const titulo = textoWP(pagina.title.rendered);
  const html = librosConPdf(
    sanitizePagina(
      // El vídeo, por el dominio de YouTube sin cookies: es el único que admite el saneado.
      pagina.content.rendered.replace(/https:\/\/www\.youtube\.com\/embed\//g, 'https://www.youtube-nocookie.com/embed/'),
      { fotosReducidas: true },
    ),
    // El libro de la feria pide su PDF por la propia web (ver src/lib/flipbook/libros.ts).
    wordpress,
  );
  const modificada = fechaUTC(pagina.modified_gmt) ?? fechaUTC(pagina.date_gmt) ?? new Date().toISOString();
  return {
    id: pagina.id,
    slug: pagina.slug,
    titulo,
    html,
    descripcion: pagina.almanzora_seo?.descripcion || textoWP(pagina.excerpt?.rendered) || `${titulo}, en Actualidad Almanzora.`,
    portada: await portadaDe(pagina.slug),
    modificada,
    metaTitulo: pagina.almanzora_seo?.titulo || null,
    metaImagen: pagina.almanzora_seo?.imagen || null,
    noindex: pagina.almanzora_seo?.noindex ?? false,
  };
}
