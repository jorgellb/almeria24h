import type { APIRoute } from 'astro';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { ficheroDe } from '../../../lib/podcast';
import { obtenerEpisodio } from '../../../lib/cms/episodios';
import { wordpress } from '../../../lib/wordpress/cliente';

export const prerender = false;

/**
 * Los informativos, en la MISMA dirección en la que llevan años.
 *
 * `/podcast-download/<id>/<slug>.mp3` es la forma que publica el feed y la que
 * tienen guardada Spotify, Apple y quien se haya suscrito. Cuando el WordPress
 * se apague y el portal ocupe el dominio, esta ruta es la que evita que se
 * caiga el archivo entero de golpe.
 *
 * SE ADMITE CUALQUIER NOMBRE de fichero mientras el identificador sea el bueno.
 * WordPress hace lo mismo: el nombre es cosmético, manda el número. Exigir que
 * coincida rompería los enlaces de quien guardó una versión vieja del slug.
 *
 * Sirve por rangos porque un informativo de hora y media son cuarenta megas: sin
 * `Range` no se puede saltar al minuto veinte sin descargarlo entero, y los
 * reproductores de podcast lo piden siempre.
 */

/*
  Solo se manda a la descarga del propio gestor: una dirección cambiada en la base
  (o un campo mal puesto) no puede convertir www en un redireccionador hacia
  cualquier sitio (auditoría del 18-dic, hallazgo 24).
*/
const HOSTS_DE_AUDIO = new Set(['cms.actualidadalmanzora.es']);

function destinoDeAudioPropio(direccion: string): boolean {
  try {
    const url = new URL(direccion);
    // El gestor configurado vale tal cual, con su esquema y su puerto (en las pruebas va por http).
    if (wordpress && url.origin === new URL(wordpress).origin) return true;
    return url.protocol === 'https:' && HOSTS_DE_AUDIO.has(url.host);
  } catch {
    return false;
  }
}

export const GET: APIRoute = async ({ params, request }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id)) return new Response('No encontrado', { status: 404 });

  /*
    El episodio sale de la BASE, no del JSON de la importación.

    Si siguiera leyendo del fichero estático, todo lo que subiera la redacción a
    partir de ahora no se podría descargar: el panel daría el alta y la URL
    devolvería 404. La base tiene los 563 importados y los nuevos.
  */
  const episodio = await obtenerEpisodio(id);
  if (!episodio) return new Response('No encontrado', { status: 404 });
  // Con WordPress se manda a la descarga del gestor, que cuenta la escucha y
  // entrega el MP3; si no la hay, directamente al fichero.
  if (wordpress && episodio.ruta) {
    const destino = episodio.descarga ?? episodio.ruta;
    if (!destinoDeAudioPropio(destino)) {
      console.error(`[podcast] el episodio ${id} apunta fuera del gestor; no se redirige`);
      return new Response('No encontrado', { status: 404 });
    }
    return Response.redirect(destino, 307);
  }

  const fichero = ficheroDe(episodio);
  if (!fichero) return new Response('No encontrado', { status: 404 });

  let tam: number;
  try {
    const info = await stat(fichero);
    if (!info.isFile()) throw new Error('no es un fichero');
    tam = info.size;
  } catch {
    /*
      Todavía no está traído. Se contesta 404 y no 500 a propósito: es lo mismo
      que diría el servidor viejo ante un episodio que no existe, y ningún
      agregador va a reintentar eternamente contra un error del servidor.
    */
    return new Response('No encontrado', { status: 404 });
  }

  const comunes: Record<string, string> = {
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    /* Un informativo publicado no cambia nunca: se cachea a lo grande. */
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Disposition': `inline; filename="${episodio.slug}.mp3"`,
  };

  const rango = request.headers.get('range');
  if (rango) {
    const casa = /^bytes=(\d*)-(\d*)$/.exec(rango.trim());
    if (casa) {
      const pedidoDesde = casa[1];
      const pedidoHasta = casa[2];

      let desde: number;
      let hasta = tam - 1;

      if (pedidoDesde === '' && pedidoHasta !== '') {
        /*
          `bytes=-500` son los ÚLTIMOS 500 bytes, no los primeros. Aquí se
          leía el 500 como final y se devolvía el principio del fichero, con un
          `Content-Range` que además decía otra cosa. Lo piden los lectores de
          etiquetas, que van al final del MP3 a buscar el ID3, así que el
          síntoma era un episodio sin carátula ni título en algún agregador.
          `servidor.mjs` ya lo resolvía bien; esto era la copia que se quedó a
          medias.
        */
        desde = Math.max(0, tam - Number(pedidoHasta));
      } else {
        desde = pedidoDesde ? Number(pedidoDesde) : 0;
        if (pedidoHasta) hasta = Math.min(hasta, Number(pedidoHasta));
      }

      if (Number.isFinite(desde) && desde <= hasta && desde < tam) {
        const trozo = createReadStream(fichero, { start: desde, end: hasta });
        return new Response(Readable.toWeb(trozo) as ReadableStream, {
          status: 206,
          headers: {
            ...comunes,
            'Content-Range': `bytes ${desde}-${hasta}/${tam}`,
            'Content-Length': String(hasta - desde + 1),
          },
        });
      }

      /* Rango imposible: se responde 416 con el tamaño, que es lo que el
         reproductor necesita para volver a pedir bien. */
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${tam}` },
      });
    }
  }

  return new Response(Readable.toWeb(createReadStream(fichero)) as ReadableStream, {
    headers: { ...comunes, 'Content-Length': String(tam) },
  });
};
