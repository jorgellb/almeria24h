import type { APIRoute } from 'astro';
import { BASE_AZURACAST, DIRECT_STREAM_URL } from '../../lib/radioStream';

export const prerender = false;

/**
 * Puente hacia la emisión de la radio.
 *
 * El Icecast sólo sirve por HTTP, y un navegador en una web HTTPS bloquea ese
 * audio por contenido mixto: la radio simplemente no sonaba. Este puente lo
 * pide desde el servidor y lo reenvía por HTTPS.
 *
 * Antes lo hacía una reescritura en vercel.json, que fuera de Vercel no lee
 * nadie. Al mudarse a un servidor propio la radio se habría quedado muda sin
 * que nada avisara, así que el puente pasa a ser código del propio portal.
 */

/*
  DOS CAMINOS AL MISMO AUDIO, y se prueban en este orden.

  La emisora corre AzuraCast, que expone la emisión por dos sitios: el Icecast
  en crudo por el puerto 8000, y su propio nginx por el 80, que hace de proxy
  hacia ese mismo Icecast. Suena exactamente lo mismo por los dos.

  El 80 va primero porque el 8000 dejó de ser alcanzable desde este servidor:
  las conexiones a ese puerto se quedaban colgadas hasta agotar el plazo —no
  rechazadas, agotadas, que es la huella de un cortafuegos que descarta los
  paquetes en vez de contestar—, mientras el 80 respondía al instante. Un
  puerto raro tiene muchas más papeletas de acabar filtrado, en la salida de
  aquí o en la entrada de allí, que el puerto de toda la web.

  El 8000 se queda detrás y no se borra: si algún día el que se cae es el
  nginx de AzuraCast, la radio sigue sonando por el camino de siempre sin que
  nadie tenga que tocar nada.
*/
const ORIGENES = [`${BASE_AZURACAST}/actualidadalmanzora`, DIRECT_STREAM_URL];

/*
  Cuatro segundos para dar la cara. El plazo que traía Node por defecto era de
  diez, y diez segundos de silencio con el botón de play pulsado es tiempo de
  sobra para que el oyente crea que la web está rota y se vaya.
*/
const ESPERA_CABECERAS = 4000;

export const GET: APIRoute = async ({ request }) => {
  const acepta = request.headers.get('accept') ?? '*/*';
  const fallos: string[] = [];

  for (const origen of ORIGENES) {
    /*
      EL PLAZO ES SÓLO PARA LAS CABECERAS, y por eso se desarma en cuanto
      llegan. Con `AbortSignal.timeout` puesto en el fetch entero, la señal
      también alcanza al cuerpo: la radio arrancaría bien y se cortaría sola a
      los cuatro segundos. Al probarlo por encima parecería arreglada.

      `fetch` resuelve al recibir las cabeceras y el cuerpo llega después, así
      que este es el punto exacto donde ya no hay nada que vigilar: a partir de
      ahí el flujo tiene que poder durar horas.
    */
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ESPERA_CABECERAS);

    try {
      const arriba = await fetch(origen, {
        headers: {
          // Icecast decide el formato por esto; sin reenviarlo, algunos
          // servidores devuelven la página de estado en vez del audio.
          Accept: acepta,
          'User-Agent': 'Almeria24h/1.0',
        },
        signal: control.signal,
      });
      clearTimeout(reloj);

      if (!arriba.ok || !arriba.body) {
        fallos.push(`${origen} → ${arriba.status}`);
        continue;
      }

      /*
        Se devuelve el cuerpo tal cual, sin acumularlo: es un flujo continuo y
        sin final. Leerlo entero antes de responder llenaría la memoria del
        servidor y el oyente no oiría nunca nada.
      */
      return new Response(arriba.body, {
        headers: {
          'Content-Type': arriba.headers.get('content-type') ?? 'audio/mpeg',
          'Cache-Control': 'no-store',
          // Sin esto, algún intermediario intenta almacenar un flujo infinito.
          'Accept-Ranges': 'none',
        },
      });
    } catch (error) {
      clearTimeout(reloj);
      fallos.push(`${origen} → ${(error as Error).message}`);
    }
  }

  /*
    Se apuntan los dos fallos con su motivo. El mensaje que había sólo decía
    que no se pudo, y con dos caminos posibles saber CUÁL falló y por qué es la
    diferencia entre mirar el registro y adivinar.
  */
  console.error('[radio] Ningún origen respondió:', fallos.join(' | '));
  return new Response('La emisora no responde', { status: 502 });
};
