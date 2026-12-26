import type { APIRoute } from 'astro';
import { BASE_AZURACAST, DIRECT_STREAM_URL } from '../../lib/radioStream';
import { origenDe } from '../../lib/limitador';
import { entraOyente } from '../../lib/oyentes';
import { alPaso } from '../../lib/alPaso';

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

/*
  Lo que llega de la emisora se reenvía desde www, así que solo puede ser audio: si
  AzuraCast cayera en malas manos (o alguien se metiera entre los dos servidores, que
  hablan sin cifrar), una página con programas servida aquí funcionaría con el dominio
  del periódico. Cualquier otro tipo, 502; y lo que se sirve va encerrado y sin
  adivinar el tipo (auditoría del 18-dic, hallazgo 14).
*/
const TIPOS_DE_AUDIO = /^audio\/(mpeg|mp3|aac|aacp|ogg|opus|flac|x-flac|wav|x-wav|webm)(;|$)/i;
const CABECERAS_DE_AUDIO = {
  'Cache-Control': 'no-store',
  // Sin esto, algún intermediario intenta almacenar un flujo infinito.
  'Accept-Ranges': 'none',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Preguntar por la radio sin pedirla. Sin esto Astro usa el GET y tira el cuerpo sin cancelarlo:
 * cada HEAD dejaba una plaza y una conexión con la emisora ocupadas hasta reiniciar (26-dic).
 */
export const HEAD: APIRoute = () => new Response(null, { headers: { 'Content-Type': 'audio/mpeg', ...CABECERAS_DE_AUDIO } });

export const GET: APIRoute = async ({ request }) => {
  const acepta = request.headers.get('accept') ?? '*/*';
  const fallos: string[] = [];
  const salir = entraOyente(origenDe(request.headers));
  if (!salir) {
    return new Response('La emisora está llena ahora mismo. Inténtalo en un momento.', {
      status: 503,
      headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' },
    });
  }

  /*
    Quien corta mientras se conecta con la emisora ya no está cuando llega el audio, y nadie
    cancelaba ese flujo: la plaza y la conexión con la emisora quedaban ocupadas hasta reiniciar,
    y a los diez cortes esa casa recibía «la emisora está llena» (26-dic). Se suelta aquí, pase
    cuando pase; `salir` solo cuenta una vez.
  */
  request.signal.addEventListener('abort', salir, { once: true });

  for (const origen of ORIGENES) {
    if (request.signal.aborted) break;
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
        // Si el oyente se va, se deja de traer: también corta el audio ya empezado.
        signal: AbortSignal.any([control.signal, request.signal]),
      });
      clearTimeout(reloj);

      if (!arriba.ok || !arriba.body) {
        await arriba.body?.cancel().catch(() => {});
        fallos.push(`${origen} → ${arriba.status}`);
        continue;
      }
      const tipo = arriba.headers.get('content-type') ?? 'audio/mpeg';
      if (!TIPOS_DE_AUDIO.test(tipo)) {
        await arriba.body.cancel().catch(() => {});
        fallos.push(`${origen} → no es audio (${tipo.slice(0, 60)})`);
        continue;
      }

      /*
        Se devuelve el cuerpo tal cual, sin acumularlo: es un flujo continuo y
        sin final. Leerlo entero antes de responder llenaría la memoria del
        servidor y el oyente no oiría nunca nada.
      */
      return new Response(alPaso(arriba.body, salir), {
        headers: { 'Content-Type': tipo, ...CABECERAS_DE_AUDIO },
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
  salir();
  // Se fue antes de empezar: no hay a quien contestar ni fallo que apuntar.
  if (request.signal.aborted) return new Response(null, { status: 499 });
  console.error('[radio] Ningún origen respondió:', fallos.join(' | '));
  return new Response('La emisora no responde', { status: 502 });
};
