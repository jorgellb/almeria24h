/**
 * Resolución de la URL del stream.
 *
 * El Icecast sólo sirve por HTTP (comprobado: 8000, 8443 y 443 no responden
 * por TLS). Un navegador NO reproduce audio HTTP incrustado en una página
 * HTTPS: lo bloquea por mixed content, y eso no se puede sortear desde el
 * código. Por eso se resuelve en tres capas, de mejor a peor:
 *
 *   1. PUBLIC_RADIO_STREAM_URL — si algún día hay TLS propio o un Worker.
 *   2. /radio/stream — proxy de mismo origen, servido por el propio portal en
 *      src/pages/radio/stream.ts. Al ser relativo hereda el HTTPS de la web,
 *      así que no hay mixed content.
 *   3. La URL HTTP directa — válida en local, donde la página también es HTTP.
 *
 * Y si todo falla, queda abrir el stream en una pestaña aparte: una
 * navegación de primer nivel a HTTP sí está permitida.
 */

/** URL cruda del Icecast. Sirve de destino del proxy y del enlace de rescate. */
export const DIRECT_STREAM_URL = 'http://94.177.245.40:8000/actualidadalmanzora';

/** Ruta del proxy que sirve el propio portal. */
export const PROXY_STREAM_PATH = '/radio/stream';

const CONFIGURED_URL = import.meta.env.PUBLIC_RADIO_STREAM_URL as string | undefined;

/**
 * Se calcula en el navegador porque depende del protocolo de la página.
 * En el render de servidor se devuelve la ruta del proxy, que es válida
 * en los dos escenarios.
 */
export function resolveStreamUrl(): string {
  if (CONFIGURED_URL) return CONFIGURED_URL;

  if (typeof window === 'undefined') return PROXY_STREAM_PATH;

  return window.location.protocol === 'https:' ? PROXY_STREAM_PATH : DIRECT_STREAM_URL;
}

/** ¿Estamos en el caso en que el navegador bloquearía el audio incrustado? */
export function wouldBeBlocked(): boolean {
  if (typeof window === 'undefined') return false;
  const url = resolveStreamUrl();
  return window.location.protocol === 'https:' && url.startsWith('http:');
}
