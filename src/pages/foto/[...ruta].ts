import type { APIRoute } from 'astro';
import { envSecreto } from '../../lib/env';
import { origenDeFoto, pedidoDeFoto } from '../../lib/fotos';
import { crearReductor } from '../../lib/fotosServidor';

export const prerender = false;

/**
 * Una foto del gestor reducida y en WebP: `/foto/<ancho>/<año>/<mes>/<fichero>`;
 * o de otra web de la lista cerrada de lib/fotos.ts (la agenda):
 * `/foto/turismo/<ancho>/<año>/<mes>/<fichero>`. Ver lib/fotos.ts, que explica
 * el porqué.
 *
 * Solo anchos de la lista y solo fotos de las subidas de esas webs; lo demás,
 * 404 sin preguntar a nadie. Si su web no la da o no se puede convertir, se
 * redirige a la original: la foto se ve igual, solo que sin reducir.
 *
 * Las copias van a disco (FOTOS_DIR; fuera de la imagen, en el temporal del
 * sistema) con un tope (FOTOS_TOPE_MB, 300 por defecto). En el servidor, la
 * imagen apunta FOTOS_DIR a un volumen propio y sobreviven a los despliegues;
 * si se pierden, se rehacen al pedirlas.
 */
const reductor = crearReductor({
  dir: envSecreto('FOTOS_DIR') || undefined,
  topeMB: Number(envSecreto('FOTOS_TOPE_MB')) || undefined,
});

export const GET: APIRoute = async ({ url }) => {
  // `pathname` va con sus %XX tal cual: así se pide a cms, sin descodificar dos veces.
  const pedido = pedidoDeFoto(url.pathname);
  if (!pedido) {
    return new Response('No encontrado', { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });
  }

  const foto = await reductor.foto(pedido.ancho, pedido.ruta, pedido.fuente);
  if (!foto) {
    return new Response(null, {
      status: 302,
      // Sin guardar: la próxima vez puede que sí salga reducida.
      headers: { Location: origenDeFoto(pedido.ruta, pedido.fuente), 'Cache-Control': 'no-store' },
    });
  }

  // Uint8Array propio: el Buffer de sharp no encaja con el tipo del cuerpo de Response.
  return new Response(new Uint8Array(foto), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(foto.byteLength),
      /*
        Un día y no un año: si se borra una foto en el gestor, el servidor deja
        de darla en cuanto lo comprueba (fotosServidor.ts, VIGENCIA), pero lo
        que ya guardó un navegador no se puede recoger. Un día es lo más que
        sigue a la vista; las visitas de siempre la tienen igual en caché.
      */
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
