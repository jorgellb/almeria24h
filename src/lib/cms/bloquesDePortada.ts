import { listarCategorias } from './categorias';
import { listarEntradas } from './entradas';
import { entradaAArticulo } from './aArticulo';
import { paraLaPortada, type ArticuloEnPortada } from '../../data/newsData';
import { SLUGS_DESTACADOS } from '../destacados';
import { SLUGS_GENERALES } from '../../data/categorias';
import { deUnaSolaSeccion } from '../bloquesDeSeccion';

/**
 * Las últimas piezas de cada bloque de sección de la portada (solo servidor).
 *
 * La portada buscaba las noticias de cada bloque entre las 120 últimas, y solo
 * las que tenían la sección como primera categoría: Cultura salía con 2
 * (Jorge, 16-dic). Aquí cada sección pide las suyas al gestor, que filtra por
 * todas las categorías de cada entrada. El reparto entre bloques —sin repetir
 * y sin lo que ya sale arriba— lo hace `repartirPorSeccion` en la portada.
 *
 * Se apartan las que están en una categoría con banda propia (Mancomunidad,
 * Entrevistas, Opinión): lo pedido es que eso viva solo en su banda.
 *
 * Y las que están en más de una de estas secciones (el director, 21-dic): una noticia va en
 * una sola. La de Lucía con Cultura y Sucesos no entra en ninguno de los dos bloques; sigue
 * en «Noticias», por fecha. Ver `deUnaSolaSeccion`.
 *
 * Las secciones generales («Noticias», el cajón donde está casi todo) no
 * piden nada: sus últimas piezas son las últimas de la web, y un bloque con
 * ellas repetiría la portada. Siguen como antes, con las de la portada que no
 * encajan en otra sección.
 *
 * Si el gestor falla, devuelve lo que tenga; un bloque sin piezas propias
 * vuelve a buscar entre las de la portada, como antes.
 */
export async function piezasDeBloquesDePortada(
  slugs: readonly string[],
  porBloque: number
): Promise<Record<string, ArticuloEnPortada[]>> {
  try {
    const categorias = await listarCategorias(false);
    const porSlug = new Map(categorias.map((c) => [c.slug, c]));
    const conBanda = new Set(categorias.filter((c) => SLUGS_DESTACADOS.has(c.slug)).map((c) => c.id));
    const deSeccion = new Set(
      slugs.filter((slug) => !SLUGS_GENERALES.has(slug)).flatMap((slug) => {
        const categoria = porSlug.get(slug);
        return categoria ? [categoria.id] : [];
      })
    );

    const pares = await Promise.all(
      slugs.map(async (slug) => {
        const categoria = porSlug.get(slug);
        if (!categoria || SLUGS_GENERALES.has(slug)) return [slug, []] as const;
        try {
          const entradas = await listarEntradas({
            soloPublicadas: true,
            categoriaId: categoria.id,
            sinCuerpo: true,
            limite: porBloque,
          });
          const piezas = entradas
            .filter((e) => !(e.categorias ?? []).some((id) => conBanda.has(id)))
            .filter((e) => deUnaSolaSeccion(e.categorias ?? [], deSeccion))
            .map((e) => paraLaPortada(entradaAArticulo(e, { slug: categoria.slug, nombre: categoria.nombre })));
          return [slug, piezas] as const;
        } catch (error) {
          console.warn('[portada] Sin piezas propias para la sección', slug, (error as Error).message);
          return [slug, []] as const;
        }
      })
    );

    return Object.fromEntries(pares);
  } catch (error) {
    console.warn('[portada] No se pudieron leer las categorías de los bloques:', (error as Error).message);
    return {};
  }
}
