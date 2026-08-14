import type { APIRoute } from 'astro';
import {
  esperaAemetMs,
  obtenerTiempo,
  tiempoEnCache,
  type MotivoSinTiempo,
  type Tiempo,
} from '../../../lib/tiempo';
import { MUNICIPIOS_LEVANTE } from '../../../data/levante';

export const prerender = false;

/**
 * Predicción de los catorce municipios del Levante, para el mapa.
 *
 * Pública y de sólo lectura, como la de la cabecera.
 *
 * Aquí no se espera a AEMET. Catorce municipios son veintiocho peticiones —la
 * API va en dos pasos— y AEMET no las admite seguidas: pedirlas todas antes de
 * contestar dejaba al lector veinte segundos mirando un mapa vacío, y en
 * paralelo devolvía 429 en ocho de los catorce.
 *
 * Así que se contesta AL MOMENTO con lo que haya en caché y se deja el relleno
 * corriendo por detrás, municipio a municipio. El mapa pide de nuevo cada pocos
 * segundos mientras falte alguno, y se va poblando a la vista. Media hora
 * después la caché sigue caliente y la respuesta es completa desde la primera.
 */

/** Motivo del último fallo de cada municipio, para poder explicarlo. */
const motivos = new Map<string, MotivoSinTiempo>();

/**
 * Cuándo se puede volver a intentar un municipio que falló.
 *
 * Sin esto, uno que AEMET rechace de manera persistente se reintentaría en
 * cada visita, y como la respuesta sale «incompleta» el mapa vuelve a
 * preguntar a los pocos segundos: un bucle contra una API que ya nos limita.
 *
 * El descanso depende de la causa. Que la clave no valga no se arregla
 * insistiendo, así que ahí se espera de verdad; un tropiezo suelto de AEMET
 * sí se arregla solo, y castigar cinco minutos a ese municipio es dejar un
 * hueco en el mapa mucho después de que el problema haya pasado.
 */
const REPOSO_MS: Record<MotivoSinTiempo, number> = {
  'sin-clave': 10 * 60 * 1000,
  'aemet-rechaza': 10 * 60 * 1000,
  'aemet-sin-datos': 60 * 1000,
  'aemet-caido': 60 * 1000,
};
const proximoIntento = new Map<string, number>();

let rellenando: Promise<void> | null = null;

const dormir = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

function rellenar(): Promise<void> {
  if (rellenando) return rellenando;

  rellenando = (async () => {
    for (const m of MUNICIPIOS_LEVANTE) {
      if (tiempoEnCache(m.codigo)?.fresco) continue;
      if ((proximoIntento.get(m.codigo) ?? 0) > Date.now()) continue;

      /* Si AEMET nos ha cortado por cupo, se espera al minuto siguiente. La
         barrida sí puede esperar: nadie está pendiente de ella. */
      const espera = esperaAemetMs();
      if (espera > 0) await dormir(espera);

      const { tiempo, motivo } = await obtenerTiempo(m.codigo);
      if (tiempo) {
        motivos.delete(m.codigo);
        proximoIntento.delete(m.codigo);
      } else {
        if (motivo) motivos.set(m.codigo, motivo);
        /* Un corte por cupo no es un fallo del municipio: se vuelve a por él
           en la siguiente vuelta, sin castigarlo. */
        if (esperaAemetMs() === 0) {
          proximoIntento.set(m.codigo, Date.now() + REPOSO_MS[motivo ?? 'aemet-caido']);
        }
      }
    }
  })()
    .catch(() => undefined)
    .finally(() => {
      rellenando = null;
    });

  return rellenando;
}

/*
  Y una barrida sola, cada veinticinco minutos, para que la caché no llegue a
  enfriarse: así el primero que entre por la mañana encuentra los catorce
  puestos y no un mapa rellenándose. `unref` para que este reloj no sea motivo
  de que el proceso siga vivo al apagar el servidor.
*/
const CADA_MS = 25 * 60 * 1000;
setInterval(() => void rellenar(), CADA_MS).unref?.();

export const GET: APIRoute = async () => {
  /*
    Se lanza el relleno y no se espera. Salvo la primerísima vez, cuando no hay
    nada de nada: ahí conviene esperar al primero para que el mapa no aparezca
    entero en blanco, y el resto ya llega en las siguientes vueltas.
  */
  const vacia = MUNICIPIOS_LEVANTE.every((m) => !tiempoEnCache(m.codigo));
  const tarea = rellenar();
  if (vacia) await Promise.race([tarea, new Promise((r) => setTimeout(r, 4_000))]);

  const municipios = MUNICIPIOS_LEVANTE.map((m) => {
    const guardado = tiempoEnCache(m.codigo);
    return {
      codigo: m.codigo,
      nombre: m.nombre,
      tiempo: (guardado?.valor ?? null) as Tiempo | null,
      motivo: guardado ? undefined : motivos.get(m.codigo),
    };
  });

  /*
    Completo quiere decir los catorce puestos, y nada más.

    Antes contaba como completo si los que faltaban estaban descansando tras
    un fallo, y el resultado fue un mapa con un hueco donde Mojácar: se le
    cortó la conexión una vez, entró en su minuto de descanso y la respuesta
    salió diciendo «ya está» con trece. El descanso es cosa nuestra —para no
    machacar a AEMET—, no una razón para que el mapa se dé por terminado. Que
    el que mira siga esperando: al minuto se reintenta y aparece.
  */
  const completo = municipios.every((m) => m.tiempo);

  return new Response(
    JSON.stringify({ municipios, completo, actualizado: new Date().toISOString() }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        /*
          Media hora en caché, que es lo que dura la predicción diaria. Mientras
          falten municipios no se guarda nada: el mapa está preguntando cada
          pocos segundos precisamente para ver los que van llegando, y una
          respuesta cacheada a medias congelaría el mapa incompleto.
        */
        'Cache-Control': completo
          ? 'public, max-age=0, s-maxage=1800, stale-while-revalidate=7200'
          : 'no-store',
      },
    }
  );
};
