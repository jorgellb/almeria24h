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

/**
 * La MISMA emisión, servida por el nginx de AzuraCast en el puerto 80.
 *
 * La emisora corre AzuraCast, que expone su Icecast por dos puertas: el 8000 en
 * crudo y su propio nginx por el 80, que hace de proxy hacia ese mismo Icecast.
 * Suena y responde exactamente igual por las dos.
 *
 * Existe aquí porque el servidor del diario dejó de alcanzar el 8000 —las
 * conexiones se quedaban colgadas hasta agotar el plazo, que es lo que hace un
 * cortafuegos cuando descarta paquetes en vez de contestar— mientras el 80
 * seguía respondiendo al instante. Todo lo que este servidor le pide a la
 * emisora pasa por aquí; el 8000 queda de relevo.
 */
export const BASE_AZURACAST = 'http://94.177.245.40/radio/8000';

/** Ruta del proxy que sirve el propio portal. */
export const PROXY_STREAM_PATH = '/radio/stream';

const CONFIGURED_URL = import.meta.env.PUBLIC_RADIO_STREAM_URL as string | undefined;

/**
 * Se calcula en el navegador porque depende del protocolo de la página.
 * En el render de servidor se devuelve la ruta del proxy, que es válida
 * en los dos escenarios.
 */
export function resolveStreamUrl(): string {
  /* En el render de servidor no se conoce el protocolo de la página. El puente
     sirve en los dos escenarios, así que es la respuesta segura. */
  if (typeof window === 'undefined') return PROXY_STREAM_PATH;

  const enHttps = window.location.protocol === 'https:';

  /*
    LA URL CONFIGURADA MANDA SÓLO SI EL NAVEGADOR VA A PODER REPRODUCIRLA.

    Antes mandaba siempre, y eso dejó la radio muda durante días. En Coolify
    había un PUBLIC_RADIO_STREAM_URL apuntando al Icecast en HTTP plano; como
    la variable se resuelve al construir, el empaquetador vio una constante
    cierta, dio por muerto todo lo que venía detrás y dejó la función entera
    reducida a `return "http://…:8000/…"`. Toda la defensa contra contenido
    mixto —que estaba escrita justo debajo— desapareció del paquete sin que
    nada fallara ni al construir ni al desplegar.

    El navegador hacía el resto: en una página HTTPS, ese http:// se bloquea, y
    el reproductor sacaba la barra de «no se ha podido conectar» apuntando a
    una emisora que estaba perfectamente en antena.

    Esta variable existe para el día que la emisora tenga TLS propio. Hasta
    entonces, una URL en claro se ignora aquí y se pasa por el puente, que es
    exactamente lo que hace falta. No depende de que nadie se acuerde de
    corregir el panel: el código ya no se deja romper desde fuera.
  */
  if (CONFIGURED_URL && !(enHttps && CONFIGURED_URL.startsWith('http:'))) {
    return CONFIGURED_URL;
  }

  if (CONFIGURED_URL && enHttps) {
    /* Que se vea. Un ajuste mal puesto que se ignora en silencio es un ajuste
       que nadie corrige, y este costó varios días de emisión. */
    console.warn(
      `[radio] PUBLIC_RADIO_STREAM_URL está en HTTP (${CONFIGURED_URL}) y la web va por HTTPS: ` +
        'se ignora y se usa el puente. Ponla en HTTPS o vacíala.'
    );
  }

  return enHttps ? PROXY_STREAM_PATH : DIRECT_STREAM_URL;
}

/** ¿Estamos en el caso en que el navegador bloquearía el audio incrustado? */
export function wouldBeBlocked(): boolean {
  if (typeof window === 'undefined') return false;
  const url = resolveStreamUrl();
  return window.location.protocol === 'https:' && url.startsWith('http:');
}
