/**
 * El medidor de nivel de la cabina del archivo sonoro: el mismo enganche de
 * Web Audio que la ficha (estudio.ts), para un reproductor que cambia de
 * `<audio>` en cada programa.
 *
 * - Mide el sonido DE VERDAD (`AnalyserNode`). Sin Web Audio o sin permiso
 *   CORS no mide: las luces se quedan apagadas y no se inventa nada.
 * - El sonido nunca depende del medidor: la fuente va directa a la salida y,
 *   aparte, a un divisor con un analizador por canal que acaba en una ganancia
 *   a cero. Si algo falla a medias, la fuente queda conectada a la salida.
 * - Un `<audio>` solo se puede enganchar una vez: por eso la cabina crea uno
 *   nuevo por programa y aquí se suelta el anterior.
 */

export interface Medidor {
  /** Al pulsar: el navegador solo deja crear el contexto de audio tras un gesto. */
  preparar(audio: HTMLAudioElement): void;
  /** Ya suena con permiso: se engancha para medir. */
  enganchar(audio: HTMLAudioElement): void;
  /** Si este `<audio>` ya pasa por el medidor (entonces no se le puede quitar el permiso). */
  enganchado(audio: HTMLAudioElement): boolean;
  /** Nivel RMS de cada canal, de 0 a 1; [0, 0] si no mide. */
  niveles(): [number, number];
  /**
   * Deja de medir el programa anterior, al cambiar de programa. Sin esto, uno que
   * llega sin permiso CORS heredaba los analizadores del de antes: el medidor decía
   * que medía y las luces leían ceros sesenta veces por segundo mientras sonaba.
   */
  soltar(): void;
  midiendo(): boolean;
  cerrar(): void;
}

export function crearMedidor(alMedir: () => void = () => undefined): Medidor {
  let contexto: AudioContext | null = null;
  let imposible = false;
  let fuente: MediaElementAudioSourceNode | null = null;
  let analizadores: AnalyserNode[] = [];
  let muestras: Float32Array<ArrayBuffer> | null = null;
  const enganchados = new WeakSet<HTMLAudioElement>();

  function soltar() {
    try {
      fuente?.disconnect();
    } catch {
      /* ya estaba suelta */
    }
    fuente = null;
    analizadores = [];
  }

  function rmsDe(an: AnalyserNode | undefined): number {
    if (!an || !muestras) return 0;
    an.getFloatTimeDomainData(muestras);
    let suma = 0;
    for (const m of muestras) suma += m * m;
    return Math.sqrt(suma / muestras.length);
  }

  const medidor: Medidor = {
    preparar(audio) {
      if (contexto || imposible || !audio.crossOrigin) return;
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) {
        imposible = true;
        return;
      }
      try {
        contexto = new AC();
      } catch {
        imposible = true;
      }
    },

    enganchar(audio) {
      if (imposible || !contexto || !audio.crossOrigin || enganchados.has(audio)) return;
      if (contexto.state !== 'running') {
        contexto.resume().then(
          () => {
            if (contexto?.state === 'running' && !audio.paused) medidor.enganchar(audio);
          },
          () => undefined
        );
        return;
      }
      soltar();
      let nueva: MediaElementAudioSourceNode | null = null;
      try {
        nueva = contexto.createMediaElementSource(audio);
        enganchados.add(audio);
        nueva.connect(contexto.destination);
        const divisor = contexto.createChannelSplitter(2);
        const mudo = contexto.createGain();
        mudo.gain.value = 0;
        mudo.connect(contexto.destination);
        nueva.connect(divisor);
        analizadores = [0, 1].map((canal) => {
          const an = contexto!.createAnalyser();
          an.fftSize = 2048;
          divisor.connect(an, canal);
          an.connect(mudo);
          return an;
        });
        fuente = nueva;
        muestras = new Float32Array(analizadores[0].fftSize);
        alMedir();
      } catch {
        imposible = true;
        analizadores = [];
        try {
          if (nueva && contexto) nueva.connect(contexto.destination);
        } catch {
          /* ya estaba */
        }
      }
    },

    enganchado: (audio) => enganchados.has(audio),

    niveles() {
      if (!analizadores.length) return [0, 0];
      const izquierdo = rmsDe(analizadores[0]);
      let derecho = rmsDe(analizadores[1]);
      // Un MP3 en mono llega solo por el primer canal: es la misma señal en los dos.
      if (derecho === 0 && izquierdo > 0) derecho = izquierdo;
      return [izquierdo, derecho];
    },

    midiendo: () => analizadores.length > 0,

    soltar,

    cerrar() {
      soltar();
      contexto?.close().catch(() => undefined);
      contexto = null;
    },
  };
  return medidor;
}
