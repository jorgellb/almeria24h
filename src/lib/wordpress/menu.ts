import { CATEGORIAS } from '../../data/categorias';
import type { EntradaDeMenu } from '../../data/newsData';
import type { Categoria } from '../cms/types';
import { envSecreto } from '../env';
import { leerWP, recordar } from './cliente';

/** Un elemento de GET almanzora/v1/menu (plugin del gestor, inc/menu.php). */
export type ElementoMenuWP = {
  titulo: string;
  tipo: 'page' | 'category' | 'custom';
  objetoId: number;
  slug: string | null;
  url: string;
};

/**
 * El menú principal tal como se ordenó en Apariencia › Menús del gestor.
 * Sin el plugin habilitado (WORDPRESS_PORTAL) no se consulta. Pasado el minuto
 * se sirve el último menú bueno mientras se pide el nuevo (hasta una hora), así
 * que la cabecera no espera al gestor. Si nunca hubo uno bueno, el error sale
 * hacia arriba y la cabecera usa el menú de categorías.
 */
export async function menuWP(): Promise<ElementoMenuWP[]> {
  if (envSecreto('WORDPRESS_PORTAL') !== '1') return [];
  return recordar('menu', 60, async () => {
    const { datos } = await leerWP<{ elementos?: ElementoMenuWP[] }>('almanzora/v1/menu');
    if (!Array.isArray(datos?.elementos)) throw new Error('Respuesta inesperada de almanzora/v1/menu');
    return datos.elementos;
  }, 3600);
}

const SECCIONES = new Set(CATEGORIAS.map((c) => c.slug));

/**
 * Las entradas del menú que son secciones del diario, en el orden del gestor.
 * Una categoría se reconoce por su id (su slug de WordPress no es el de Astro);
 * una página, por su slug. Los enlaces libres y lo que no es sección se omiten.
 */
export function seccionesDelMenu(
  elementos: ElementoMenuWP[],
  categorias: Array<Categoria & { slugWP: string }>,
): EntradaDeMenu[] {
  const porId = new Map(categorias.map((c) => [c.id, c.slug]));
  const vistas = new Set<string>();
  const secciones: EntradaDeMenu[] = [];
  for (const e of elementos) {
    const slug = e.tipo === 'category' ? porId.get(e.objetoId) : e.tipo === 'page' ? e.slug : null;
    if (!slug || !SECCIONES.has(slug) || vistas.has(slug)) continue;
    vistas.add(slug);
    secciones.push({ id: slug, label: e.titulo.toUpperCase(), href: `/seccion/${slug}` });
  }
  return secciones;
}
