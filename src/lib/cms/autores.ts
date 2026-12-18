import { coleccion, esPublico, fechaUTC, recordar, wordpress } from '../wordpress/cliente';
import { categoriasWP, textoWP } from '../wordpress/noticias';
import { datosDeColumnasDePortada } from './columnasDeOpinion';
import { indiceDeAutores, type IndiceDeAutores, type Pieza } from '../seo/autores';
import type { DatosColumna } from '../tribuna';

/**
 * Quién firma qué en todo el periódico, para /autor/<slug> (solo servidor).
 *
 * Una lista de TODAS las noticias sin cuerpo (titular, fecha, categorías y
 * firma) y, para las columnas de Opinión, la firma leída del texto que ya usa
 * la sección (lib/cms/columnasDeOpinion.ts). Se recuerda diez minutos y,
 * mientras se vuelve a leer, vale la anterior: una firma nueva tarda como
 * mucho eso en tener página.
 */

interface PostLigero {
  slug: string;
  title: { rendered: string };
  date_gmt: string;
  status: string;
  excerpt?: { protected?: boolean };
  categories: number[];
  authors?: { display_name: string }[];
  almanzora?: { firma?: string | null };
}

const VACIO: IndiceDeAutores = { autores: new Map(), alias: new Map() };

export async function autoresDelPeriodico(): Promise<IndiceDeAutores> {
  if (!wordpress) return VACIO;
  try {
    return await recordar('autores-del-periodico', 600, leerAutores, 86_400);
  } catch (error) {
    console.warn('[autores] No se pudo leer quién firma:', (error as Error).message);
    return VACIO;
  }
}

async function leerAutores(): Promise<IndiceDeAutores> {
  const categorias = await categoriasWP();
  const opinion = categorias.find((c) => c.slug === 'opinion');
  const [columnas, posts] = await Promise.all([
    opinion ? datosDeColumnasDePortada(opinion.id, []) : Promise.resolve<Record<string, DatosColumna>>({}),
    coleccion<PostLigero, PostLigero>(
      'posts',
      {
        status: 'publish',
        _fields: 'slug,title,date_gmt,status,excerpt.protected,categories,authors,almanzora.firma',
      },
      Infinity,
      (p) => (esPublico(p) && p.slug ? p : null),
      600
    ),
  ]);
  const piezas: Pieza[] = posts.map((p) => {
    // Columna, como en la página de la noticia: la que está en Opinión misma, no en una hija.
    const columna = opinion && p.categories.includes(opinion.id) ? columnas[p.slug] : undefined;
    // Como la página de la noticia: en las columnas, la firma leída; si no, la escrita y si no, PublishPress.
    const autores = p.authors?.map((a) => textoWP(a.display_name)).filter(Boolean).join(', ');
    return {
      slug: p.slug,
      titulo: columna?.titulo || textoWP(p.title.rendered),
      publicada: fechaUTC(p.date_gmt) ?? null,
      firma: columna ? columna.firma : textoWP(p.almanzora?.firma ?? '') || autores || null,
      esColumna: Boolean(columna),
      quienEs: columna?.quienEs ?? null,
      retrato: columna?.retrato ?? null,
    };
  });
  return indiceDeAutores(piezas);
}
