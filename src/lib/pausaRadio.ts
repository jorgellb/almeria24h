/**
 * Quién ha pausado la radio: el propio reproductor o alguien de fuera de la página.
 *
 * Desde la pantalla de bloqueo, el botón de los auriculares, al desconectarse el
 * Bluetooth o con una llamada en el iPhone, el navegador pausa el <audio> por su
 * cuenta. Si el reproductor no se entera, sigue creyendo que suena y su vigilante
 * del directo (RadioPlayer.tsx) lo vuelve a conectar a los 20 s: la radio
 * arrancaba sola. Por eso cada `pause` que llega se mira aquí.
 *
 * El reproductor pausa el audio él mismo al colgar el directo o al parar el
 * informativo. Cada una de esas pausas lanza exactamente un evento `pause`, que
 * llega después; se apuntan antes para reconocerlas cuando llegan. Sin
 * dependencias, para probarlo tal cual (scripts/probar-pausa-radio.mjs).
 */

export interface EstadoAlPausar {
  /** Si el audio sigue parado cuando llega el aviso. */
  pausado: boolean;
  /** Si se ha acabado: al terminar, el navegador también avisa con `pause`. */
  terminado: boolean;
  /** Si ha fallado: de eso se encarga el reintento, no esto. */
  conError: boolean;
}

export interface VigiaDePausas {
  /** Antes de que el reproductor pause el audio. `sonaba`: si no estaba parado ya. */
  antesDePausar(sonaba: boolean): void;
  /** Al llegar el evento `pause`: true si lo ha pausado alguien de fuera de la página. */
  alPausar(estado: EstadoAlPausar): boolean;
  /** Ya suena otra vez: las pausas propias pendientes ya llegaron o no llegarán. */
  alSonar(): void;
}

export function crearVigiaDePausas(): VigiaDePausas {
  let propias = 0;
  return {
    antesDePausar(sonaba) {
      // Pausar lo que ya está parado no lanza evento: apuntarlo se tragaría el siguiente.
      if (sonaba) propias += 1;
    },
    alPausar({ pausado, terminado, conError }) {
      if (propias > 0) {
        propias -= 1;
        return false;
      }
      return pausado && !terminado && !conError;
    },
    alSonar() {
      propias = 0;
    },
  };
}
