import { envSecreto } from '../env';
import { wordpress } from './cliente';

/*
  Envío de las estadísticas al gestor (POST almanzora/v1/estadisticas).

  Los lectores nunca hablan con cms: `/api/stats/registro` prepara cada suceso
  y lo deja en esta cola, que sale en lotes. galeon comparte máquina con la
  tienda, así que hay como mucho una petición en vuelo por proceso, y una nueva
  cada `LOTE_MS` salvo que la cola ya tenga un lote lleno. Si cms falla, el
  lote se pierde con un aviso: reintentar sería cargar más a un gestor que ya
  va mal, y unas pocas visitas sin contar no rompen nada.
*/

export type SucesoWP =
  | {
      t: 'vista';
      sesion: string;
      ruta: string;
      huella: string;
      titulo?: string;
      seccion?: string;
      referente?: string;
      referenteTipo: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
      pais?: string;
      region?: string;
      ciudad?: string;
      navegador: string;
      sistema: string;
      dispositivo: string;
      idioma?: string;
      ancho?: number;
    }
  | { t: 'salida'; sesion: string; ruta: string; segundos: number; profundidad: number }
  | {
      t: 'anuncios';
      sesion: string;
      ruta: string;
      a: { slot: string; anunciante?: string; impresiones?: number; clics?: number }[];
    };

export const LOTE_MS = 2000;
export const LOTE_MAXIMO = 200;
export const COLA_MAXIMA = 2000;

let cola: SucesoWP[] = [];
let temporizador: ReturnType<typeof setTimeout> | undefined;
let enVuelo = false;
let ultimoAviso = 0;

/** Con WordPress, el portal activado y la clave compartida. */
export function estadisticasWPActivas(): boolean {
  return wordpress !== '' && envSecreto('WORDPRESS_PORTAL') === '1' && Boolean(envSecreto('ALMANZORA_CLAVE'));
}

export function encolarSuceso(suceso: SucesoWP): void {
  if (cola.length >= COLA_MAXIMA) {
    if (Date.now() - ultimoAviso > 60_000) {
      ultimoAviso = Date.now();
      console.warn(`[estadisticas] Cola llena (${COLA_MAXIMA}): se descartan sucesos hasta que el gestor responda`);
    }
    return;
  }
  cola.push(suceso);
  programar();
}

function programar(): void {
  if (enVuelo || cola.length === 0) return;
  if (cola.length >= LOTE_MAXIMO) {
    clearTimeout(temporizador);
    temporizador = undefined;
    void enviar();
    return;
  }
  if (!temporizador) {
    temporizador = setTimeout(() => {
      temporizador = undefined;
      void enviar();
    }, LOTE_MS);
    // El temporizador no retiene el proceso al apagarse.
    temporizador.unref?.();
  }
}

async function enviar(): Promise<void> {
  if (enVuelo) return;
  const sucesos = cola.splice(0, LOTE_MAXIMO);
  if (sucesos.length === 0) return;
  enVuelo = true;
  try {
    const respuesta = await fetch(wordpress + '/wp-json/almanzora/v1/estadisticas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-almanzora-clave': envSecreto('ALMANZORA_CLAVE') ?? '' },
      body: JSON.stringify({ sucesos }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) {
      console.warn(`[estadisticas] El gestor respondió ${respuesta.status}: se pierden ${sucesos.length} sucesos`);
    }
  } catch (error) {
    console.warn(`[estadisticas] No se pudo enviar un lote de ${sucesos.length} sucesos:`, (error as Error).message);
  } finally {
    enVuelo = false;
    programar();
  }
}
