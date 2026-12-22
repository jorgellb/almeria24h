import type { LibroDePortada } from '../../components/CuadernilloPortada';
import { pdfDelLibro } from '../flipbook/libros';
import { paginaWP } from '../wordpress/paginas';

/**
 * El cuadernillo que se hojea en la portada. Va escrito aquí, como Comercial
 * Vera: para poner otro se cambian estos datos y la tapa (que también está en
 * flipbook.css, `.cuadernillo-portada .aalfb-load`).
 */
const SLUG = 'especial-navidad-2026';
const CUADERNILLO = {
  titulo: 'Especial Navidad 2026',
  pagina: `/${SLUG}/`,
  tapa: '/img/cuadernillo-navidad-2026/portada.webp',
};

/**
 * El PDF sale de la página del gestor: si se sube uno nuevo, la portada lo
 * enseña sin tocar nada, y si la página se retira, el cuadernillo se va con ella.
 */
export async function cuadernilloDePortada(): Promise<LibroDePortada | null> {
  try {
    const pagina = await paginaWP(SLUG);
    return pagina && { ...CUADERNILLO, pdf: pdfDelLibro(pagina.html) };
  } catch (error) {
    console.error('[portada] cuadernillo', error);
    return { ...CUADERNILLO, pdf: null };
  }
}
