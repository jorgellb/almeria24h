import { CATEGORIES } from '../../data/newsData';
import { listarCategorias } from './categorias';
import { ensureCmsSchema } from './schema';
import type { SeccionPortada } from './types';

export type { SeccionPortada };

/**
 * Secciones que se pintan en la portada.
 *
 * Salen de la tabla de categorías, así que el orden y la visibilidad se
 * deciden desde el panel. Hasta ahora esos dos campos existían pero no
 * servían para nada en la portada: las secciones se agrupaban solas y se
 * ordenaban por cuántas noticias tenía cada una, de modo que el orden
 * cambiaba cada día según lo que hubieran publicado las fuentes.
 *
 * Se leen en el servidor y no en el navegador a propósito: la estructura de la
 * portada debe estar en el HTML que ve Google, y además así no baila el
 * orden de los bloques al hidratar.
 */


/** Respaldo: las ocho secciones históricas, por si la base no responde. */
const RESPALDO: SeccionPortada[] = CATEGORIES.filter((c) => c.id !== 'todas').map((c) => ({
  slug: c.id,
  nombre: c.label,
}));

export async function seccionesDePortada(): Promise<SeccionPortada[]> {
  try {
    await ensureCmsSchema();
    const categorias = await listarCategorias(true);

    if (categorias.length === 0) return RESPALDO;

    return categorias.map((c) => ({ slug: c.slug, nombre: c.nombre }));
  } catch (error) {
    /*
      Que la base falle no puede tumbar el build: la portada se construye
      igual con las secciones de siempre y las noticias siguen publicándose.
    */
    console.warn(
      '[portada] No se pudieron leer las categorías, se usan las de respaldo:',
      (error as Error).message
    );
    return RESPALDO;
  }
}
