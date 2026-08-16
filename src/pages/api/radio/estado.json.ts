import type { APIRoute } from 'astro';
import { DIRECT_STREAM_URL } from '../../../lib/radioStream';

export const prerender = false;

/**
 * El estado real de la emisora, leído del propio Icecast.
 *
 * La tarjeta de la portada decía «En directo · 24 horas», que es un rótulo sin
 * nada detrás: lo pone igual esté la emisora en antena o caída. El servidor de
 * la emisora publica su estado, así que se lee de ahí y se dice algo que es
 * verdad y comprobable.
 *
 * VA EN EL SERVIDOR Y NO EN EL NAVEGADOR por dos razones: la emisora está en
 * HTTP plano y la web en HTTPS —el navegador bloquearía la petición—, y así la
 * dirección de la emisora no viaja a cada visita.
 *
 * SI ALGO FALLA SE DEVUELVE VACÍO, nunca un error: la portada no puede caerse
 * porque el panel de una emisora no conteste, y la tarjeta simplemente no pinta
 * esa línea.
 */

const MESES: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

/** «04/Aug/2026:17:35:40 +0200», que es como lo escribe Icecast. */
function fechaIcecast(texto: string): string | null {
  const m = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s*([+-]\d{2})(\d{2})$/.exec(
    texto.trim()
  );
  if (!m) return null;
  const mes = MESES[m[2]];
  if (mes === undefined) return null;

  const sinZona = Date.UTC(
    Number(m[3]), mes, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6])
  );
  const desfase = (Number(m[7]) * 60 + Math.sign(Number(m[7])) * Number(m[8])) * 60_000;
  return new Date(sinZona - desfase).toISOString();
}

const laBase = () => {
  const u = new URL(DIRECT_STREAM_URL);
  return `${u.protocol}//${u.host}`;
};

const vacio = () =>
  new Response(JSON.stringify({ enAntenaDesde: null, bitrate: null, oyentes: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const GET: APIRoute = async () => {
  try {
    /* Un segundo y medio de tope. Si la emisora tarda más, la portada no espera
       por ella: esto es un adorno informativo, no contenido. */
    const corta = AbortSignal.timeout(1500);
    const r = await fetch(`${laBase()}/status.xsl`, { signal: corta });
    if (!r.ok) return vacio();

    const html = await r.text();
    const texto = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

    const inicio = /Mount Start:\s*([0-9]{2}\/[A-Za-z]{3}\/[0-9]{4}:[0-9:]+\s*[+-][0-9]{4})/.exec(texto);
    const oyentes = /Current Listeners:\s*(\d+)/.exec(texto);
    const bitrate = /Bitrate:\s*(\d+)/.exec(texto);

    return new Response(
      JSON.stringify({
        enAntenaDesde: inicio ? fechaIcecast(inicio[1]) : null,
        bitrate: bitrate ? Number(bitrate[1]) : null,
        /* Se devuelve pero la portada no lo pinta: enseñar «2 escuchando» a las
           cuatro de la mañana no ayuda a nadie. Queda disponible por si la
           redacción decide que sí quiere el dato a la vista. */
        oyentes: oyentes ? Number(oyentes[1]) : null,
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          /* Un minuto: el dato cambia despacio y así no se golpea la emisora. */
          'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.warn('[radio] No se pudo leer el estado de la emisora:', (error as Error).message);
    return vacio();
  }
};
