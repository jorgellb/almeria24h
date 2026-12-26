import { coleccion, esPublico, fechaUTC, wordpress } from './cliente';
import { textoWP } from './noticias';
import type { PiezaDeTema } from '../seo/temas';

/**
 * Los temas del gestor (fase 9 del plan SEO, inc/temas.php del plugin) para
 * /tema/<slug>, el mapa del sitio y el pie de las noticias. Solo cuentan los
 * que tienen presentación escrita por la redacción: los demás no tienen página.
 */

interface TerminoTema {
  id: number;
  slug: string;
  name: string;
  description: string;
  count: number;
}

export interface Tema {
  id: number;
  slug: string;
  nombre: string;
  /** La presentación tal y como la escribió la redacción (texto con saltos de línea). */
  descripcion: string;
}

interface PostDeTema {
  slug: string;
  title: { rendered: string };
  date_gmt: string;
  status: string;
  content?: { protected?: boolean };
}

/**
 * Los temas con página. Se recuerdan diez minutos. Si el gestor falla y no hay copia, el fallo
 * sube: la página de un tema contesta 503 y no «no existe» (26-dic).
 */
export async function temasConPagina(): Promise<Tema[]> {
  if (!wordpress) return [];
  return coleccion<TerminoTema, Tema>(
    'temas',
    { _fields: 'id,slug,name,description,count', hide_empty: 'true' },
    100,
    (t) => (t.description?.trim() ? { id: t.id, slug: t.slug, nombre: textoWP(t.name), descripcion: t.description } : null),
    600
  );
}

/** Para quien puede seguir sin ellos (el mapa del sitio, el pie de una noticia): si falla, ninguno. */
export async function temasSiSePuede(): Promise<Tema[]> {
  try {
    return await temasConPagina();
  } catch (error) {
    console.warn('[temas] No se pudieron leer los temas:', (error as Error).message);
    return [];
  }
}

/** Las noticias publicadas de un tema, sin cuerpo. Diez minutos en caché. */
export function noticiasDeTema(id: number): Promise<PiezaDeTema[]> {
  return coleccion<PostDeTema, PiezaDeTema>(
    'posts',
    { status: 'publish', temas: id, _fields: 'slug,title,date_gmt,status,content.protected' },
    Infinity,
    (p) => (esPublico(p) && p.slug ? { slug: p.slug, titulo: textoWP(p.title.rendered), publicada: fechaUTC(p.date_gmt) ?? null } : null),
    600
  );
}
