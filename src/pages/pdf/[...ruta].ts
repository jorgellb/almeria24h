import type { APIRoute } from 'astro';
import { subidaDePdf } from '../../lib/flipbook/libros';
import { noEncontrado, pasarDeCms } from '../../lib/pasarDeCms';
import { wordpress } from '../../lib/wordpress/cliente';

export const prerender = false;

/**
 * El PDF de un libro de feria, servido por la propia web: `/pdf/<año>/<mes>/<fichero>.pdf`
 * trae `wp-content/uploads/<año>/<mes>/<fichero>.pdf` de cms (lib/pasarDeCms.ts).
 *
 * Es para el visor del libro (src/lib/flipbook/visor.ts). El navegador no
 * puede pedirlo a cms directamente: la política de contenido solo deja conectar
 * con la propia web y cms no da permiso a otros dominios (CORS).
 *
 * Solo PDF de la biblioteca (año, mes y un nombre sin carpetas): ni otros
 * ficheros de cms ni de otro sitio. Lo demás, 404 sin preguntar a cms.
 */
export const GET: APIRoute = async ({ params, request }) => {
  const subida = subidaDePdf(params.ruta);
  if (!subida || !wordpress) return noEncontrado();
  return pasarDeCms(`${wordpress}/${subida}`, request, {
    etiqueta: '[pdf]',
    esDelTipo: (tipo) => tipo === 'application/pdf',
    noDisponible: 'El PDF no está disponible ahora',
  });
};
