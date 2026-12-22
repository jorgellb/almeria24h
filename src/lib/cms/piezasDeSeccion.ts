import { listarCategorias, obtenerCategoriaPorSlug, slugsConDescendientes } from './categorias';
import { listarEntradas } from './entradas';
import { wordpress } from '../wordpress/cliente';
import { entradasWP } from '../wordpress/noticias';
import { getNews } from '../news';
import { SLUGS_GENERALES } from '../../data/categorias';
import { entradaAArticulo, deduplicar } from './aArticulo';
import type { Article } from '../../data/newsData';
import type { Categoria } from './types';
import type { Entrada } from './types';
import { porOrdenEditorial } from '../ordenEditorial';
import { SLUG_MANCOMUNIDAD } from '../mancomunidad';
import { lugarDeLaEntrada } from '../lugarDeLaPieza';

/**
 * Las piezas de una sección, armadas en un solo sitio.
 *
 * Vivía dentro de la página de sección, y desde que hay un botón de «mostrar
 * más» hacen falta dos consumidores: la propia página, que pinta la primera
 * tanda, y la API que sirve las siguientes. Teniéndolo duplicado, cualquier
 * arreglo en el orden o en la deduplicación habría que hacerlo dos veces y la
 * segunda tanda dejaría de casar con la primera.
 */

export { POR_TANDA } from '../tandas';

export interface PiezasDeSeccion {
  categoria: Categoria | null;
  /** Ya ordenadas de más nueva a más vieja y sin repetidas. */
  piezas: Article[];
  /** Las entradas del gestor, que la página necesita para cruzar categorías. */
  entradas: Entrada[];
}

/**
 * Arma las piezas de una sección hasta un tope.
 *
 * El tope es «cuántas desde el principio», no «cuántas nuevas»: se pide
 * `hasta` y luego se corta. Es aposta. La lista final sale de MEZCLAR las
 * entradas del gestor con lo que devuelve `getNews`, ordenarlas por fecha y
 * quitar repetidas, y sobre una mezcla así un OFFSET de SQL no significa nada
 * —la fila número treinta de la consulta no es la pieza número treinta de la
 * página—. Pidiendo desde el principio y cortando al final, la tanda dos
 * empalma exactamente donde acabó la uno.
 *
 * Sale barato porque las filas van SIN CUERPO: son titular, entradilla,
 * imagen y fecha.
 */
export async function armarPiezas(
  slug: string,
  hasta: number,
  /* La página ya la ha buscado para su cabecera y su SEO; pasándola se ahorra
     repetir la consulta en cada visita. */
  categoriaYa?: Categoria | null,
  desde = 0,
): Promise<PiezasDeSeccion> {
  const categoria =
    categoriaYa !== undefined ? categoriaYa : await obtenerCategoriaPorSlug(slug).catch(() => null);

  /*
    Cada pieza lleva la etiqueta de la sección que se está viendo, salvo las de
    la Mancomunidad: dicen «Mancomunidad» estén donde estén (Jorge, 17-dic).
  */
  const categorias = await listarCategorias().catch(() => []);
  const mancomunidad = categorias.find((c) => c.slug === SLUG_MANCOMUNIDAD);
  const etiquetaDe = (e: Entrada, seccion: { slug: string; nombre: string }) =>
    mancomunidad && e.categorias?.includes(mancomunidad.id) ? mancomunidad : seccion;
  /* Y su lugar, de sus categorías de pueblo: Sucesos lo pone en cada pieza (22-dic). */
  const conLugar = (e: Entrada, articulo: Article): Article => {
    const lugar = lugarDeLaEntrada(e.categorias, categorias);
    return lugar ? { ...articulo, lugar } : articulo;
  };

  // WordPress ya filtra todas las categorías de cada entrada, también las secundarias.
  // Mezclar la portada aquí rompería la continuidad entre tandas.
  if (wordpress) {
    if (!categoria) return { categoria, entradas: [], piezas: [] };
    const entradas = await entradasWP({ categoriaId: categoria.id, limite: hasta, desde, sinCuerpo: true });
    const piezas = deduplicar(entradas.map((e) => conLugar(e, entradaAArticulo(e, etiquetaDe(e, categoria)))));
    return { categoria, entradas, piezas };
  }

  const slugsDeLaSeccion = new Set(
    categoria
      ? await slugsConDescendientes(categoria.slug).catch(() => [categoria.slug])
      : [slug]
  );
  const esGeneral = SLUGS_GENERALES.has(categoria?.slug ?? slug);

  const [entradas, noticias] = await Promise.all([
    categoria
      ? listarEntradas({
          soloPublicadas: true,
          categoriaId: categoria.id,
          limite: hasta,
          /* Un archivo de sección pinta titulares, no artículos. */
          sinCuerpo: true,
        }).catch(() => [])
      : Promise.resolve([]),
    getNews()
      .then(({ articles }) =>
        esGeneral ? articles : articles.filter((a) => slugsDeLaSeccion.has(a.category))
      )
      .catch(() => []),
  ]);

  const nombreSeccion = categoria?.nombre ?? slug;
  const piezas = deduplicar([
    ...entradas.map((e) => conLugar(e, entradaAArticulo(e, etiquetaDe(e, { slug: categoria?.slug ?? slug, nombre: nombreSeccion })))),
    ...noticias,
  ]).sort(porOrdenEditorial);

  return { categoria, piezas, entradas };
}
