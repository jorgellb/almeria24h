import type { APIRoute } from 'astro';
import { predecirLevante } from '../../../lib/tiempoLevante';
import { MUNICIPIOS_LEVANTE } from '../../../data/levante';

export const prerender = false;

/**
 * Predicción de los catorce municipios del Levante, para el mapa.
 *
 * Esta ruta era la más enrevesada del proyecto y ha quedado en veinte líneas.
 *
 * Antes hablaba con AEMET, que va en dos pasos y sólo admite dieciséis
 * peticiones por minuto: catorce municipios eran veintiocho peticiones y no
 * cabían. Hubo que montar una cola a cuentagotas, tiempos de descanso por tipo
 * de fallo, respuesta parcial, y un mapa que volvía a preguntar cada tres
 * segundos hasta completarse. Aun con todo eso, en producción llegó a servir
 * UNO de catorce.
 *
 * Ahora los catorce vienen en una sola petición a Open-Meteo, así que no hay
 * nada que encolar ni que reintentar: o están los catorce o no hay respuesta.
 * Se conserva la forma de la respuesta —`municipios`, `completo`— para no tocar
 * el mapa, y `completo` sigue significando lo mismo: los catorce puestos.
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
