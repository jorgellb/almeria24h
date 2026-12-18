import type { APIRoute } from 'astro';
import { predecirMunicipio } from '../../lib/tiempoLevante';
import { leerAjustes } from '../../lib/cms/ajustes';

export const prerender = false;

/**
 * Predicción para la cabecera. Pública y de sólo lectura.
 *
 * Sale de las MISMAS consultas que alimentan el mapa del Levante: los catorce
 * municipios se piden a MET Norway y se guardan lo que dura su predicción, así
 * que la cabecera no cuesta ninguna petición extra.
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
      // El motivo se queda en el registro: al lector no le sirve y a quien tantea, sí.
      JSON.stringify({ tiempo: null }),
      { headers: { ...cabeceras, 'Cache-Control': 'no-store' } }
    );
  }
};
