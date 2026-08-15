import { listarCategorias } from './categorias';
import { ENLACES_FIJOS, type EntradaDeMenu } from '../../data/newsData';

/**
 * El menú principal, leído de la tabla de categorías.
 *
 * Está aquí y no dentro de la cabecera porque hacen falta dos: la portada monta
 * su cabecera desde `MainApp` y el resto de páginas desde `SiteHeader`.
 * Duplicar el armado habría acabado con la portada enseñando un menú y las
 * secciones otro en cuanto alguien tocara una de las dos copias.
 *
 * Antes salía de una lista escrita en `data/categorias.ts`, y eso dejaba a la
 * pantalla de categorías del panel prometiendo algo que no cumplía: dice que
 * «el orden define la posición en el menú» y que «las ocultas siguen
 * existiendo», y el menú ni miraba esa tabla.
 *
 * Devuelve `null` si la consulta falla, y entonces la cabecera tira de su lista
 * de respaldo: más vale un menú de ayer que una cabecera sin secciones.
 */
export async function armarMenu(): Promise<EntradaDeMenu[] | null> {
  try {
    const categorias = await listarCategorias(true);

    const delMenu = categorias
      .filter((c) => c.visible)
      /* Por `orden`, y a igualdad por nombre, para que dos categorías con el
         mismo número no se intercambien de una visita a otra. */
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map((c) => ({
        id: c.slug,
        label: c.nombre.toUpperCase(),
        href: `/seccion/${c.slug}`,
      }));

    /* La portada delante y las páginas sueltas detrás: la Agenda y el Tiempo
       no son secciones del archivo, son páginas propias del sitio. */
    return [{ id: 'todas', label: 'PORTADA', href: '/' }, ...delMenu, ...ENLACES_FIJOS];
  } catch (error) {
    console.error('[menú] No se pudo leer de la base:', (error as Error).message);
    return null;
  }
}
