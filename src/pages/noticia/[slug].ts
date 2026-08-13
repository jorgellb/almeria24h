import type { APIRoute } from 'astro';
import { obtenerEntradaPorSlug } from '../../lib/cms/entradas';
import { rutaDeEntrada } from '../../lib/cms/aArticulo';

export const prerender = false;

/**
 * Lo que fue la ficha de una noticia ingerida, ahora una redirección.
 *
 * Aquí vivían las piezas que llegaban de Actualidad Almanzora y Almería Hoy.
 * Al volcar el archivo al gestor, cada una pasó a existir también en
 * /entrada/<slug> con el MISMO slug, así que el diario sirvió durante unas
 * horas cada noticia en dos direcciones: contenido duplicado, compitiendo
 * consigo mismo en los buscadores.
 *
 * No basta con borrar la ruta, por dos motivos que obligan a redirigir:
 *
 *   · Google tiene indexadas las /noticia/<slug> de meses. Un 404 tira ese
 *     posicionamiento; un 301 lo traslada a la dirección nueva.
 *   · Las relacionadas elegidas a mano desde el panel se guardaron con
 *     `tipo: 'noticia'` y se pintan como /noticia/<slug>. Sin esto, el bloque
 *     del pie de cada entrada llevaría a ninguna parte.
 *
 * 301 y no 302: el traslado es definitivo y así lo entienden los buscadores.
 */
export const GET: APIRoute = async ({ params, redirect }) => {
  const slug = String(params.slug ?? '');

  /*
    Se comprueba que la entrada exista antes de mandar a nadie allí. Redirigir
    a ciegas convertiría un 404 honesto en un 301 hacia otro 404, que es peor:
    engaña al buscador y esconde el problema.
  */
  const entrada = await obtenerEntradaPorSlug(slug).catch(() => null);
  if (!entrada || entrada.estado !== 'publicada') {
    return new Response('No encontrada', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return redirect(rutaDeEntrada(slug), 301);
};
