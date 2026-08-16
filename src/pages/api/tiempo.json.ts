import type { APIRoute } from 'astro';
import { predecirMunicipio } from '../../lib/tiempoLevante';
import { leerAjustes } from '../../lib/cms/ajustes';

export const prerender = false;

/**
 * Predicción para la cabecera. Pública y de sólo lectura.
 *
 * Sale de la MISMA petición que alimenta el mapa del Levante: los catorce
 * municipios vienen juntos en una sola llamada a Open-Meteo y se guardan media
 * hora, así que la cabecera no cuesta ninguna petición extra. Antes cada visita
 * podía gastar una llamada a AEMET, que limita por clave.
 *
 * El municipio se elige en el panel. Si el que hay configurado no está entre los
 * catorce del Levante se devuelve el primero, que es preferible a dejar la
 * cabecera en blanco.
 */
export const GET: APIRoute = async () => {
  const cabeceras = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=1800, stale-while-revalidate=7200',
  };

  try {
    const ajustes = await leerAjustes();
    const tiempo = await predecirMunicipio(ajustes.aemetMunicipio);

    return new Response(
      JSON.stringify({ tiempo, municipioPedido: ajustes.aemetMunicipio }),
      {
        headers: {
          ...cabeceras,
          /*
            Un fallo no se cachea media hora: si el proveedor tuvo un tropiezo y
            ya se ha recuperado, el error se quedaría pegado en el CDN media hora
            haciendo creer que sigue roto.
          */
          ...(tiempo ? {} : { 'Cache-Control': 'no-store' }),
        },
      }
    );
  } catch (error) {
    console.warn('[api/tiempo]', (error as Error).message);
    return new Response(
      JSON.stringify({ tiempo: null, detalle: (error as Error).message }),
      { headers: { ...cabeceras, 'Cache-Control': 'no-store' } }
    );
  }
};
