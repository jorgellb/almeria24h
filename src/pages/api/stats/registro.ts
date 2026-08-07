import type { APIRoute } from 'astro';
import { registrarSalida, registrarVista } from '../../../lib/stats/registrar';
import { leerAgente } from '../../../lib/stats/agente';

export const prerender = false;

/**
 * Recolector de visitas. Público: lo llama el navegador de cada lector.
 *
 * Responde 204 pase lo que pase. Es deliberado: si la base falla o llega un
 * cuerpo raro, el lector no debe ver un error en su consola por una analítica,
 * y devolver detalles a una ruta pública sólo serviría para que alguien
 * tantease el sistema.
 *
 * Llega por `sendBeacon`, que manda el cuerpo como texto plano, así que se
 * parsea a mano en vez de con `request.json()`.
 */
export const POST: APIRoute = async ({ request }) => {
  const vacio = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

  /*
    El descarte de rastreadores se hace aquí, antes de tocar nada.

    Estaba sólo dentro del registro de vistas, y el aviso de salida se colaba:
    creaba las tablas y lanzaba dos consultas por cada rastreador que ejecutara
    JavaScript, para no encontrar ninguna fila que actualizar.
  */
  if (leerAgente(request.headers.get('user-agent')).esBot) return vacio;

  try {
    const bruto = await request.text();
    if (!bruto || bruto.length > 4000) return vacio;

    const datos = JSON.parse(bruto) as Record<string, unknown>;
    const sesion = typeof datos.s === 'string' ? datos.s : '';
    const ruta = typeof datos.r === 'string' ? datos.r : '';
    if (!sesion || !ruta) return vacio;

    if (datos.t === 'salida') {
      await registrarSalida(sesion, ruta, Number(datos.sec));
      return vacio;
    }

    await registrarVista(
      {
        sesion,
        ruta,
        titulo: typeof datos.ti === 'string' ? datos.ti : undefined,
        referente: typeof datos.rf === 'string' ? datos.rf : undefined,
        utmSource: typeof datos.us === 'string' ? datos.us : undefined,
        utmMedium: typeof datos.um === 'string' ? datos.um : undefined,
        utmCampaign: typeof datos.uc === 'string' ? datos.uc : undefined,
        idioma: typeof datos.la === 'string' ? datos.la : undefined,
        ancho: Number(datos.an),
      },
      request.headers,
      new URL(request.url).hostname
    );

    return vacio;
  } catch (error) {
    console.warn('[stats] No se pudo registrar:', (error as Error).message);
    return vacio;
  }
};
