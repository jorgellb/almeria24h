import type { APIRoute } from 'astro';
import { noEncontrado, pasarDeCms } from '../../lib/pasarDeCms';
import { subidaDe } from '../../lib/subidas';
import { wordpress } from '../../lib/wordpress/cliente';

export const prerender = false;

/**
 * Un audio del texto de una noticia, servido por la propia web: `/audio/<año>/<mes>/<fichero>`
 * trae `wp-content/uploads/<año>/<mes>/<fichero>` de cms (lib/pasarDeCms.ts).
 *
 * Iban directos a cms. Con el bloqueo de LaLiga a las IP de Cloudflare (20-dic), la
 * web se sirve sin Cloudflare y abre, pero cms sigue detrás de él: sus audios no
 * sonaban. Por aquí suenan mientras la web abra, sin abrir cms a nadie. Los del
 * podcast no pasan por aquí: los cuenta el gestor al descargarlos (/podcast-download).
 *
 * Solo audios de la biblioteca (año, mes y un nombre sin carpetas): ni otros
 * ficheros de cms ni de otro sitio. Lo demás, 404 sin preguntar a cms.
 */
export const GET: APIRoute = async ({ params, request }) => {
  const subida = subidaDe(params.ruta, 'audio');
  if (!subida || !wordpress) return noEncontrado();
  return pasarDeCms(`${wordpress}/${subida}`, request, {
    etiqueta: '[audio]',
    esDelTipo: (tipo) => tipo.startsWith('audio/') || tipo === 'application/ogg',
    noDisponible: 'El audio no está disponible ahora',
  });
};
