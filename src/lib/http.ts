import { DOMINIO } from '../data/legal';

/*
  El dominio sale de la constante y no escrito aquí. Esta cadena la ven
  WordPress y Blogger en cada peticion de la ingesta, y llevaba un dominio que
  no es el del portal: quien mirara sus logs para saber quién les entra habría
  ido a parar a una web que no existe.
*/
const USER_AGENT = `Almeria24h-NewsAggregator/1.0 (+https://${DOMINIO})`;
const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * GET + JSON con timeout y un reintento. Se usa en el build, así que una
 * fuente caída no debe colgar el despliegue: lanza y el agregador lo captura.
 */
export async function fetchJson<T>(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
      }
    }
  }

  throw new Error(`No se pudo obtener ${url}: ${describe(lastError)}`);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
