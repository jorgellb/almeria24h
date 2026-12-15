import type { APIRoute } from 'astro';
import { predecirLevante } from '../../../lib/tiempoLevante';
import { MUNICIPIOS_LEVANTE } from '../../../data/levante';

export const prerender = false;

/**
 * Predicción de los catorce municipios del Levante, para el mapa.
 *
 * Esta ruta era la más enrevesada del proyecto: con AEMET hubo que montar una
 * cola a cuentagotas y un mapa que volvía a preguntar hasta completarse. Ahora
 * la predicción la trae `tiempoMet.ts` de MET Norway, que responde al momento
 * con lo último que tenga y actualiza por detrás, así que aquí sólo se ordena.
 *
 * `completo` significa lo de siempre: los catorce puestos. Si a alguno le
 * falló MET, sale sin tiempo y el mapa vuelve a preguntar un par de veces.
 */
export const GET: APIRoute = async () => {
  const prediccion = await predecirLevante();
  const porCodigo = new Map(prediccion.map((t) => [t.codigo, t]));

  const municipios = MUNICIPIOS_LEVANTE.map((m) => ({
    codigo: m.codigo,
    nombre: m.nombre,
    tiempo: porCodigo.get(m.codigo) ?? null,
  }));

  const completo = municipios.every((m) => m.tiempo);

  return new Response(
    JSON.stringify({ municipios, completo, actualizado: new Date().toISOString() }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        /*
          Media hora, que es lo que dura una predicción diaria. Si por lo que sea
          faltaran municipios no se guarda: guardar una respuesta coja la dejaría
          fija media hora.
        */
        'Cache-Control': completo
          ? 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600'
          : 'no-store',
      },
    }
  );
};
