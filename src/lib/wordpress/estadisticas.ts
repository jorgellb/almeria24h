import { envSecreto } from '../env';
import { wordpress } from './cliente';

/*
  Envío de las estadísticas al gestor (POST almanzora/v1/estadisticas).

  Los lectores nunca hablan con cms: `/api/stats/registro` prepara cada suceso
  y lo deja en esta cola, que sale en lotes. galeon comparte máquina con la
  tienda, así que hay como mucho una petición en vuelo por proceso y, entre el
  final de un envío y el siguiente, al menos `LOTE_MS`. Si cms falla, el lote
  se pierde con un aviso y la pausa se dobla, hasta `PAUSA_MAXIMA_MS`:
  reintentar o insistir sería cargar más a un gestor que ya va mal, y unas
  pocas visitas sin contar no rompen nada. Lo que no quepa en la cola se tira.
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
      /** sha256(ip|ua), como en las vistas: el gestor cuenta los topes por lector. */
      huella: string;
      a: { slot: string; pieza?: string; impresiones: number; clics: number; vistasEmpresa?: number }[];
    };

export const LOTE_MS = 2000;
/**
 * Lo que espera un lote a medias a que se le junten más sucesos. Con los dos segundos de
 * `LOTE_MS`, casi cada visita arrancaba un WordPress entero para ella sola (26-dic). Los
 * llenos no esperan: en un pico salen cada `LOTE_MS`.
 */
export const LOTE_A_MEDIAS_MS = 10_000;
export const LOTE_MAXIMO = 200;
export const COLA_MAXIMA = 2000;
export const PAUSA_MAXIMA_MS = 30_000;
/** Tope de un lote en bytes, muy por debajo de los 256 KB que admite el gestor. */
export const LOTE_BYTES = 200_000;

let cola: SucesoWP[] = [];
let temporizador: ReturnType<typeof setTimeout> | undefined;
let enVuelo = false;
let ultimoAviso = 0;
/** Pausa tras el último envío: `LOTE_MS` si fue bien, el doble de la anterior si falló. */
let pausa = LOTE_MS;
/** Antes de este momento no sale ningún lote. */
let libreDesde = 0;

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

/*
  Un lote lleno sale en cuanto pasa la pausa; uno a medias espera además
  `LOTE_A_MEDIAS_MS` a que se le junten más sucesos.
*/
function programar(): void {
  if (enVuelo || cola.length === 0) return;
  const lleno = cola.length >= LOTE_MAXIMO;
  if (temporizador && !lleno) return;
  clearTimeout(temporizador);
  const espera = Math.max(libreDesde - Date.now(), lleno ? 0 : LOTE_A_MEDIAS_MS);
  temporizador = setTimeout(() => {
    temporizador = undefined;
    void enviar();
  }, espera);
  // El temporizador no retiene el proceso al apagarse.
  temporizador.unref?.();
}

/** Saca de la cola el siguiente lote: hasta `LOTE_MAXIMO` sucesos y `LOTE_BYTES`. */
function siguienteLote(): SucesoWP[] {
  let bytes = 0;
  let n = 0;
  while (n < cola.length && n < LOTE_MAXIMO) {
    const tamano = Buffer.byteLength(JSON.stringify(cola[n])) + 1;
    // El primero sale siempre: preparar.ts acota cada suceso a unos pocos KB.
    if (n > 0 && bytes + tamano > LOTE_BYTES) break;
    bytes += tamano;
    n++;
  }
  return cola.splice(0, n);
}

async function enviar(): Promise<void> {
  if (enVuelo) return;
  const sucesos = siguienteLote();
  if (sucesos.length === 0) return;
  enVuelo = true;
  let bien = false;
  try {
    const respuesta = await fetch(wordpress + '/wp-json/almanzora/v1/estadisticas', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-almanzora-clave': envSecreto('ALMANZORA_CLAVE') ?? '' },
      body: JSON.stringify({ sucesos }),
      signal: AbortSignal.timeout(10_000),
    });
    bien = respuesta.ok;
    // La respuesta no se usa, pero sin soltarla Node retiene la conexión.
    await respuesta.body?.cancel().catch(() => {});
    if (!respuesta.ok) {
      console.warn(`[estadisticas] El gestor respondió ${respuesta.status}: se pierden ${sucesos.length} sucesos`);
    }
  } catch (error) {
    console.warn(`[estadisticas] No se pudo enviar un lote de ${sucesos.length} sucesos:`, (error as Error).message);
  } finally {
    pausa = bien ? LOTE_MS : Math.min(pausa * 2, PAUSA_MAXIMA_MS);
    libreDesde = Date.now() + pausa;
    enVuelo = false;
    programar();
  }
}
