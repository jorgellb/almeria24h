import { env, envSecreto } from '../env.ts';
import { hayClave } from '../asistente/openrouter.ts';
import { gestorActivo, pedirAlGestor } from '../wordpress/gestor.ts';
import { crearPresupuesto } from './presupuesto.ts';
import { hacerEscaleta, type Emision } from './proceso.ts';
import { EsperaServicio, modeloDeAudio, modeloDeTexto, temasDeLaEmision, transcribirTrozo } from './servicios.ts';
import { reloj } from './texto.ts';

/**
 * El trabajo de fondo que prepara las escaletas.
 *
 * Una emisión cada vez: pide a cms la siguiente sin escaleta (la más nueva
 * primero), la hace y la devuelve. Si no queda ninguna, vuelve a mirar en un
 * rato; así las de cada día salen solas poco después de publicarse.
 *
 * Solo corre en el servidor de producción, con las dos claves y el gestor
 * activo; con ESCALETA=0 no arranca. Sus esperas no retienen el proceso
 * (`unref`): nunca impide que el servidor se pare.
 */

const ARRANQUE_MS = 60_000;
const ENTRE_EMISIONES_MS = 30_000;
const SIN_TRABAJO_MS = 20 * 60_000;
const TRAS_FALLO_MS = 10 * 60_000;

const presupuesto = crearPresupuesto(Number(env('ESCALETA_HORAS_DIA')));

export function iniciarTrabajadorEscaleta(): void {
  const global = globalThis as { __escaleta?: boolean };
  if (global.__escaleta) return;
  global.__escaleta = true;
  if (!import.meta.env?.PROD || env('ESCALETA') === '0') return;
  if (!gestorActivo() || !hayClave() || !envSecreto('TRANSCRIPCION_API_KEY')) return;
  console.log('[escaleta] En marcha: prepara las escaletas que falten, de la emisión más nueva a la más vieja.');
  programar(ARRANQUE_MS);
}

function programar(ms: number): void {
  setTimeout(() => void vuelta(), ms).unref();
}

async function descargar(url: string, desde: number, hasta: number) {
  const respuesta = await fetch(url, {
    headers: { Range: `bytes=${desde}-${hasta}` },
    signal: AbortSignal.timeout(180_000),
  });
  if (respuesta.status !== 206 && respuesta.status !== 200) throw new Error(`El audio respondió ${respuesta.status}.`);
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  if (respuesta.status === 200) return { bytes: bytes.subarray(desde, hasta + 1), total: bytes.length };
  const total = Number(respuesta.headers.get('content-range')?.split('/')[1]);
  if (!Number.isFinite(total) || total <= 0) throw new Error('El audio no dice cuánto mide.');
  return { bytes, total };
}

async function vuelta(): Promise<void> {
  let espera = ENTRE_EMISIONES_MS;
  try {
    if (!presupuesto.cabe()) {
      espera = presupuesto.msHastaManana() + 60_000;
      console.log('[escaleta] Tope de horas de audio de hoy alcanzado; sigue mañana.');
      return;
    }
    const respuesta = await pedirAlGestor('escaleta/siguiente', { metodo: 'POST', cuerpo: {}, esperaMs: 20_000 });
    if (respuesta.status === 204) {
      espera = SIN_TRABAJO_MS;
      return;
    }
    if (!respuesta.ok) throw new Error(`cms respondió ${respuesta.status} al pedir la siguiente emisión.`);
    espera = await preparar((await respuesta.json()) as Emision);
  } catch (error) {
    console.error('[escaleta]', (error as Error).message);
    espera = TRAS_FALLO_MS;
  } finally {
    programar(espera);
  }
}

/** Hace una emisión y la guarda. Devuelve cuánto esperar antes de la siguiente. */
async function preparar(emision: Emision): Promise<number> {
  const empezo = Date.now();
  try {
    const escaleta = await hacerEscaleta(emision, {
      descargar,
      transcribir: transcribirTrozo,
      temas: temasDeLaEmision,
    });
    presupuesto.gastar(escaleta.duracion);
    const guardar = await pedirAlGestor(`escaleta/${emision.id}`, {
      metodo: 'POST',
      cuerpo: { ...escaleta, modelos: { audio: modeloDeAudio(), texto: modeloDeTexto() } },
      esperaMs: 60_000,
    });
    // 409: otra web la terminó antes. No es un fallo de nadie.
    if (!guardar.ok && guardar.status !== 409) throw new Error(`cms no guardó la escaleta (${guardar.status}).`);
    console.log(
      `[escaleta] ${emision.id} «${emision.titulo}»: ${reloj(escaleta.duracion)}, ${escaleta.temas.length} temas, ` +
        `${escaleta.frases.length} frases, en ${Math.round((Date.now() - empezo) / 1000)} s.`
    );
    return ENTRE_EMISIONES_MS;
  } catch (error) {
    const mensaje = (error as Error).message;
    // Un servicio que pide esperar no es culpa de la emisión: se suelta sin contar el fallo.
    const pausa = error instanceof EsperaServicio ? error.segundos * 1000 : /respondió 429/.test(mensaje) ? TRAS_FALLO_MS : null;
    await pedirAlGestor(`escaleta/${emision.id}/fallo`, {
      metodo: 'POST',
      cuerpo: { mensaje, contar: pausa === null },
      esperaMs: 20_000,
    }).catch(() => undefined);
    console.error(`[escaleta] ${emision.id} «${emision.titulo}»: ${mensaje}`);
    return pausa ?? TRAS_FALLO_MS;
  }
}
