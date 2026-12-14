import { listarCategorias } from './categorias';
import { ENLACES_FIJOS, type EntradaDeMenu } from '../../data/newsData';
import { wordpress } from '../wordpress/cliente';
import { categoriasWP } from '../wordpress/noticias';
import { menuWP, seccionesDelMenu } from '../wordpress/menu';

/** Con WordPress, el menú que se ordena en el gestor. `null` si no hay o falla. */
async function menuDelGestor(): Promise<EntradaDeMenu[] | null> {
  try {
    const elementos = await menuWP();
    if (!elementos.length) return null;
    const secciones = seccionesDelMenu(elementos, await categoriasWP());
    return secciones.length ? [...secciones, ...ENLACES_FIJOS] : null;
  } catch (error) {
    console.error('[menú] No se pudo leer el menú del gestor:', (error as Error).message);
    return null;
  }
}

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
  if (wordpress) {
    const delGestor = await menuDelGestor();
    if (delGestor) return delGestor;
  }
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
    /*
      SIN «PORTADA» EN EL MENÚ.

      El logotipo de la cabecera ya lleva a portada y eso lo entiende todo el
      mundo, así que la entrada era un sitio gastado. Y gastaba el que hacía
      falta: el menú se desborda por la derecha y «Tiempo» quedaba fuera de
      pantalla en un portátil corriente. Quitando una entrada que no informa,
      entra una que sí.

      Las migas de pan de cada sección siguen empezando por «PORTADA», que es
      donde esa palabra sí hace falta: ahí indica el camino de vuelta.
    */
    return [...delMenu, ...ENLACES_FIJOS];
  } catch (error) {
    console.error('[menú] No se pudo leer de la base:', (error as Error).message);
    return null;
  }
}
