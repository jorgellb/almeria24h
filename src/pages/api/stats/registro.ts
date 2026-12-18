import type { APIRoute } from 'astro';
import { registrarAnuncios, registrarSalida, registrarVista } from '../../../lib/stats/registrar';
import { leerAgente } from '../../../lib/stats/agente';
import { consumir, origenDe } from '../../../lib/limitador';
import { prepararSuceso } from '../../../lib/stats/preparar';
import { wordpress } from '../../../lib/wordpress/cliente';
import { encolarSuceso, estadisticasWPActivas } from '../../../lib/wordpress/estadisticas';
import { leerCuerpo, TOPE_SUCESO } from '../../../lib/cuerpo';

export const prerender = false;

/*
  Es el único endpoint público que ESCRIBE en la base, así que necesita freno.
  Sin él, un script podía inflar las cifras a voluntad y, peor, llenar el disco
  contado de la capa gratuita a base de filas inventadas.

  Ciento veinte sucesos por minuto y origen: una lectura normal genera dos o
  tres, así que no estorba ni al lector más inquieto y corta cualquier bucle.
*/
const LIMITE = { maximo: 120, ventanaS: 60 };
/* Los de publicidad, aparte: uno por página vista. Treinta por minuto ya es leer
   una página cada dos segundos (auditoría del 18-dic, hallazgo 8). */
const LIMITE_ANUNCIOS = { maximo: 30, ventanaS: 60 };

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

  // Se responde 204 igualmente al pasarse: no interesa dar pistas de que hay
  // un límite ni convertir esto en un canal de información para quien lo tantea.
  if (!consumir(`stats:${origenDe(request.headers)}`, LIMITE).permitido) return vacio;

  try {
    // Un suceso cabe de sobra en 4 KB; lo que pase se corta sin leerlo entero.
    const bruto = await leerCuerpo(request, TOPE_SUCESO);
    if (!bruto) return vacio;

    const datos = JSON.parse(bruto) as Record<string, unknown>;
    if (!datos || typeof datos !== 'object') return vacio;
    if (datos.t === 'anuncios' && !consumir(`stats-anuncios:${origenDe(request.headers)}`, LIMITE_ANUNCIOS).permitido) {
      return vacio;
    }

    // Con WordPress, el suceso va al gestor en el siguiente lote y Postgres
    // no se toca. Sin clave o sin portal, no se cuenta nada.
    if (wordpress) {
      if (!estadisticasWPActivas()) return vacio;
      const suceso = prepararSuceso(datos, request.headers, new URL(request.url).hostname);
      if (suceso) encolarSuceso(suceso);
      return vacio;
    }

    const sesion = typeof datos.s === 'string' ? datos.s : '';
    const ruta = typeof datos.r === 'string' ? datos.r : '';
    if (!sesion || !ruta) return vacio;

    if (datos.t === 'salida') {
      await registrarSalida(sesion, ruta, Number(datos.sec), Number(datos.p));
      return vacio;
    }

    if (datos.t === 'anuncios') {
      await registrarAnuncios(Array.isArray(datos.a) ? (datos.a as never[]) : []);
      return vacio;
    }

    await registrarVista(
      {
        sesion,
        ruta,
        titulo: typeof datos.ti === 'string' ? datos.ti : undefined,
        seccion: typeof datos.se === 'string' ? datos.se : undefined,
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
