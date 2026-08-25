import { env, envSecreto } from '../env';

/**
 * Pide un redespliegue de la web.
 *
 * Hace falta porque la portada es estática: se arma en el build y ahí se
 * congela. Las fichas de entrada y los archivos de sección van por servidor y
 * se actualizan solos, pero una entrada nueva no aparecería en su banda de
 * portada hasta el siguiente despliegue.
 *
 * El workflow de GitHub sólo reconstruye cuando publican Actualidad Almanzora
 * o Almería Hoy: no sabe nada de lo que se escribe en el panel. Sin esta
 * llamada, publicar una entrada podía tardar horas en verse en portada.
 *
 * Es el mismo destino que usa el workflow (DEPLOY_HOOK_URL), así que el valor
 * se pone en los dos sitios: aquí en el entorno del servidor y allí como
 * secret del repositorio.
 *
 * Sin la variable configurada no hace nada y lo dice por consola: es preferible
 * a reventar el guardado de una entrada por un despliegue que no se pudo pedir.
 *
 * PERO LO DEVUELVE, y eso importa tanto como no reventar. Callar por consola
 * deja al panel anunciando «Guardado» y prometiendo un despliegue que nunca se
 * pidió: el director cambia el estilo de la portada, el panel le dice que sí,
 * y la portada no cambia nunca. Nadie relaciona eso con una variable de
 * entorno que falta en el servidor, porque en pantalla no hay ningún síntoma.
 * Quien llama puede ahora contarlo.
 */

/** Qué ha pasado de verdad con la petición de despliegue. */
export type ResultadoDespliegue =
  | { estado: 'lanzado' }
  /** Había otro reciente; éste sale solo al vencer la espera. */
  | { estado: 'en-cola'; segundos: number }
  /** Falta DEPLOY_HOOK_URL: no se ha pedido nada y no se va a pedir. */
  | { estado: 'sin-configurar' }
  | { estado: 'fallo'; detalle: string };

/**
 * Anti-repetición: publicar tres entradas seguidas no debe lanzar tres builds.
 *
 * Pero APLAZA, no descarta, y ésa es la diferencia que importa. Antes se
 * devolvía sin más si la anterior era reciente, así que la segunda pieza de una
 * ráfaga se quedaba sin despliegue propio: publicabas a las 10:00 —arranca el
 * build— y a las 10:00:40, y la segunda no salía en portada hasta que alguien
 * publicara otra cosa. En una redacción, dos piezas seguidas es lo normal, y el
 * síntoma —una entrada que existe, se abre por su enlace y no está en
 * portada— no se parece a un fallo del programa, así que nadie lo denuncia.
 *
 * Ahora la petición que llega dentro de la ventana queda anotada y se manda al
 * vencer. Varias seguidas se funden en una sola: lo que se quería evitar era
 * encadenar builds, no perder el último.
 */
const ESPERA_MS = 60_000;
let ultimaPeticion = 0;
/** Lo que quedó pendiente durante la espera, si es que quedó algo. */
let aplazado: { motivo: string; temporizador: NodeJS.Timeout } | null = null;

export async function pedirReconstruccion(motivo: string): Promise<ResultadoDespliegue> {
  const url = env('DEPLOY_HOOK_URL');
  if (!url) {
    console.info(
      `[reconstruir] Sin DEPLOY_HOOK_URL: ${motivo} no se verá en portada hasta el siguiente despliegue.`
    );
    return { estado: 'sin-configurar' };
  }

  const ahora = Date.now();
  const falta = ESPERA_MS - (ahora - ultimaPeticion);

  if (falta > 0) {
    /*
      Ya hay uno esperando: se le cambia el motivo por el último —que es el que
      describe mejor por qué hay que reconstruir ahora— y se deja su reloj como
      estaba. Reiniciarlo en cada guardado dejaría el despliegue eternamente a
      un minuto vista mientras alguien corrige un titular a ratos.
    */
    if (aplazado) {
      aplazado.motivo = motivo;
      console.info(`[reconstruir] Ya hay uno en cola; se suma (${motivo}).`);
      return { estado: 'en-cola', segundos: Math.ceil(falta / 1000) };
    }

    console.info(`[reconstruir] Se pidió hace poco; queda en cola (${motivo}).`);
    const pendiente: { motivo: string; temporizador: NodeJS.Timeout } = {
      motivo,
      temporizador: setTimeout(() => {
        aplazado = null;
        ultimaPeticion = Date.now();
        void lanzar(url, pendiente.motivo);
      }, falta),
    };
    /* Un despliegue en cola no puede ser lo que mantenga vivo al proceso si
       Node ya no tiene nada más que hacer. */
    pendiente.temporizador.unref?.();
    aplazado = pendiente;
    return { estado: 'en-cola', segundos: Math.ceil(falta / 1000) };
  }

  ultimaPeticion = ahora;
  return lanzar(url, motivo);
}

async function lanzar(url: string, motivo: string): Promise<ResultadoDespliegue> {
  // El API de Coolify pide Bearer; un webhook sin autenticar no lo necesita.
  const token = envSecreto('DEPLOY_HOOK_TOKEN');

  try {
    const respuesta = await fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`el servidor respondió ${respuesta.status}`);
    console.info(`[reconstruir] Despliegue solicitado: ${motivo}`);
    return { estado: 'lanzado' };
  } catch (error) {
    // Nunca se propaga: la entrada ya está guardada y eso es lo que importa.
    const detalle = (error as Error).message;
    console.warn('[reconstruir] No se pudo pedir el despliegue:', detalle);
    return { estado: 'fallo', detalle };
  }
}
