import { cifrasDelReloj, ledsEncendidos, reloj, segmentosDe } from '../../lib/radio/reloj';
import { anguloDeAguja, enReposo, fraccionDeNivel, moverAguja, PIVOTE_VU, type Aguja } from '../../lib/radio/vumetro';
import { alCambiarLaRadio, radioSuena, setRadioState } from '../../lib/radioStore';
import { CLAVE_RELEVO, leerRelevo } from '../../lib/podcast/relevo';

/**
 * El estudio de la ficha de cada emisión: el reloj, el piloto, la mesa con sus
 * vúmetros, las teclas y la cinta.
 *
 * Mismas reglas que el reproductor de las noticias (ReproductorAudio.astro):
 * - Los vúmetros miden el sonido DE VERDAD (`AnalyserNode`). Sin Web Audio o
 *   sin permiso CORS las agujas se quedan en reposo: no se inventa nada.
 * - El sonido nunca depende de los vúmetros: solo se engancha un audio pedido
 *   con permiso, cuando ya suena y con el contexto en marcha; si falla a medias
 *   se conecta la fuente directa a la salida.
 * - Si el audio con permiso no carga, se pide sin él una vez y suena sin medir.
 * - El ClientRouter monta la página en un documento inerte y el `<audio>` llega
 *   rendido (networkState 3): se le pide que vuelva a cargar.
 *
 * La radio en directo de la barra de abajo y la emisión no suenan a la vez:
 * la que empieza calla a la otra. La tecla «Directo» de la mesa la pone.
 *
 * Quien llega desde la cabina del archivo sonoro con este programa puesto
 * sigue por el mismo segundo (relevo.ts).
 */

const VELOCIDADES = [1, 1.25, 1.5, 2];
const SALTO = 15;
const GIRO = `${PIVOTE_VU.x} ${PIVOTE_VU.y}`;

function iniciar(raiz: HTMLElement): (() => void) | undefined {
  if (raiz.dataset.listo === '1') return;
  raiz.dataset.listo = '1';

  const estudioHallado = raiz.querySelector<HTMLElement>('[data-estudio]');
  const audioHallado = raiz.querySelector<HTMLAudioElement>('audio[data-audio]');
  if (!estudioHallado || !audioHallado) return;
  const estudio: HTMLElement = estudioHallado;
  const audio: HTMLAudioElement = audioHallado;
  const uno = <T extends Element>(selector: string) => estudio.querySelector<T>(selector);
  const todos = <T extends Element>(selector: string) => [...estudio.querySelectorAll<T>(selector)];

  const play = uno<HTMLButtonElement>('[data-play]');
  const atras = uno<HTMLButtonElement>('[data-atras]');
  const alante = uno<HTMLButtonElement>('[data-alante]');
  const velocidad = uno<HTMLButtonElement>('[data-velocidad]');
  const directo = uno<HTMLButtonElement>('[data-directo]');
  const silencio = uno<HTMLButtonElement>('[data-silencio]');
  const volumen = uno<HTMLInputElement>('[data-volumen]');
  const avance = uno<HTMLInputElement>('[data-avance]');
  const ahora = uno<HTMLElement>('[data-ahora]');
  const fallo = uno<HTMLElement>('[data-fallo]');
  const queda = uno<HTMLElement>('[data-queda]');
  const arco = uno<SVGCircleElement>('[data-arco]');
  const leds = todos<SVGCircleElement>('[data-led]');
  const cifras = todos<SVGGElement>('[data-cifra]').map((g) => ({
    segmentos: [...g.querySelectorAll<SVGPolygonElement>('[data-s]')],
  }));
  const agujas = todos<SVGGElement>('[data-aguja]');

  const conHoras = estudio.dataset.horas === '1';
  const declarada = Number(estudio.dataset.duracion);
  const vuelta = Number(arco?.dataset.vuelta) || 0;
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const duracion = () =>
    Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : Number.isFinite(declarada) && declarada > 0
        ? declarada
        : NaN;

  /* ---------- el reloj ---------- */

  let segundoPintado = -1;
  let encendiendo = false;
  function pintarReloj(t: number, forzar = false) {
    const s = Math.floor(t);
    if (!forzar && s === segundoPintado) return;
    segundoPintado = s;
    if (!encendiendo) {
      const n = ledsEncendidos(t);
      leds.forEach((led, i) => led.classList.toggle('on', i < n));
    }
    const digitos = cifrasDelReloj(t, conHoras).replaceAll(':', '');
    cifras.forEach((cifra, i) => {
      const encendidos = new Set<string>(segmentosDe(digitos[i] ?? ''));
      cifra.segmentos.forEach((p) => p.classList.toggle('on', encendidos.has(p.dataset.s ?? '')));
    });
  }

  /*
    Al entrar, el anillo se enciende entero una vez, como un reloj de estudio
    al darle corriente, y se queda en el segundo que toca. Va con las luces de
    la sala (CSS); con «reducir movimiento», no se hace.
  */
  function encender() {
    if (sinMovimiento.matches || !leds.length) return;
    encendiendo = true;
    const inicio = performance.now() + 350;
    const paso = (instante: number) => {
      const parte = Math.max(0, instante - inicio) / 900;
      const n = Math.min(leds.length, Math.floor(parte * leds.length));
      leds.forEach((led, i) => led.classList.toggle('on', i < n));
      if (parte < 1.15 && audio.paused && audio.currentTime === 0) {
        requestAnimationFrame(paso);
      } else {
        encendiendo = false;
        pintarReloj(audio.currentTime, true);
      }
    };
    requestAnimationFrame(paso);
  }

  /* ---------- la cinta ---------- */

  let arrastrando = false;
  function pintarAvance(t: number) {
    const d = duracion();
    const parte = Number.isFinite(d) ? Math.min(1, Math.max(0, t / d)) : 0;
    if (avance && !arrastrando) {
      avance.value = String(Math.round(parte * 1000));
      avance.style.setProperty('--avance', `${parte * 100}%`);
      avance.setAttribute('aria-valuetext', `${reloj(t)} de ${Number.isFinite(d) ? reloj(d) : '—'}`);
    }
    if (arco && vuelta) arco.setAttribute('stroke-dashoffset', String(vuelta * (1 - parte)));
    if (ahora) ahora.textContent = reloj(t);
    if (queda && Number.isFinite(d)) queda.textContent = `−${reloj(Math.max(0, d - t))}`;
  }

  function pintar() {
    const t = audio.currentTime;
    pintarReloj(t);
    pintarAvance(t);
    if ('mediaSession' in navigator && Number.isFinite(audio.duration)) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          position: Math.min(t, audio.duration),
          playbackRate: audio.playbackRate,
        });
      } catch {
        /* algún navegador no lo admite a medias */
      }
    }
  }

  avance?.addEventListener('input', () => {
    arrastrando = true;
    const parte = Number(avance.value) / 1000;
    avance.style.setProperty('--avance', `${parte * 100}%`);
    const d = duracion();
    if (ahora && Number.isFinite(d)) ahora.textContent = reloj(parte * d);
  });
  /* Se salta al soltar: saltar en cada movimiento obliga a pedir el trozo una y otra vez. */
  const soltar = () => {
    if (!arrastrando || !avance) return;
    arrastrando = false;
    const d = duracion();
    if (Number.isFinite(d)) audio.currentTime = (Number(avance.value) / 1000) * d;
    pintar();
  };
  avance?.addEventListener('change', soltar);
  avance?.addEventListener('pointerup', soltar);

  /* ---------- los vúmetros ---------- */

  let contexto: AudioContext | null = null;
  let contextoImposible = false;
  let analizadores: AnalyserNode[] = [];
  let muestras: Float32Array<ArrayBuffer> | null = null;
  let animando = 0;
  let anterior = 0;
  let fisica: Aguja[] = agujas.map(() => ({ pos: 0, vel: 0 }));

  function prepararContexto() {
    // Se crea al pulsar: el navegador solo deja arrancar el audio tras un gesto.
    if (contexto || contextoImposible || !audio.crossOrigin) return;
    const AC =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) {
      contextoImposible = true;
      return;
    }
    try {
      contexto = new AC();
    } catch {
      contextoImposible = true;
    }
  }

  /*
    La fuente va directa a la salida —el sonido no pasa por los medidores— y,
    aparte, a un divisor con un analizador por canal. Los analizadores acaban en
    una ganancia a cero para que el navegador los mantenga vivos sin sumar nada.
  */
  function engancharAnalizador() {
    if (analizadores.length || contextoImposible || !contexto || !audio.crossOrigin || audio.dataset.enganchado === '1') {
      return;
    }
    if (contexto.state !== 'running') {
      contexto.resume().then(
        () => {
          if (contexto?.state === 'running' && !audio.paused) engancharAnalizador();
        },
        () => undefined
      );
      return;
    }
    let fuente: MediaElementAudioSourceNode | null = null;
    try {
      fuente = contexto.createMediaElementSource(audio);
      audio.dataset.enganchado = '1';
      fuente.connect(contexto.destination);
      const divisor = contexto.createChannelSplitter(2);
      const mudo = contexto.createGain();
      mudo.gain.value = 0;
      mudo.connect(contexto.destination);
      fuente.connect(divisor);
      const nuevos = [0, 1].map((canal) => {
        const an = contexto!.createAnalyser();
        an.fftSize = 2048;
        divisor.connect(an, canal);
        an.connect(mudo);
        return an;
      });
      analizadores = nuevos;
      muestras = new Float32Array(nuevos[0].fftSize);
      arrancarAgujas();
    } catch {
      contextoImposible = true;
      analizadores = [];
      try {
        if (fuente && contexto) fuente.connect(contexto.destination);
      } catch {
        /* ya estaba */
      }
    }
  }

  function rmsDe(an: AnalyserNode | undefined): number {
    if (!an || !muestras) return 0;
    an.getFloatTimeDomainData(muestras);
    let suma = 0;
    for (const m of muestras) suma += m * m;
    return Math.sqrt(suma / muestras.length);
  }

  function pintarAgujas() {
    agujas.forEach((aguja, i) => {
      aguja.setAttribute('transform', `rotate(${anguloDeAguja(fisica[i]?.pos ?? 0).toFixed(2)} ${GIRO})`);
    });
  }

  function moverAgujas(instante: number) {
    const dt = anterior ? (instante - anterior) / 1000 : 1 / 60;
    anterior = instante;
    let objetivos = [0, 0];
    if (analizadores.length && !audio.paused) {
      const izquierdo = rmsDe(analizadores[0]);
      let derecho = rmsDe(analizadores[1]);
      // Un MP3 en mono llega solo por el primer canal: es la misma señal en los dos.
      if (derecho === 0 && izquierdo > 0) derecho = izquierdo;
      objetivos = [fraccionDeNivel(izquierdo), fraccionDeNivel(derecho)];
    }
    fisica = fisica.map((aguja, i) => moverAguja(aguja, objetivos[i] ?? 0, dt));
    pintarAgujas();
    if (audio.paused && fisica.every(enReposo)) {
      animando = 0;
      anterior = 0;
      return;
    }
    animando = requestAnimationFrame(moverAgujas);
  }

  function arrancarAgujas() {
    if (sinMovimiento.matches || animando || !analizadores.length || !agujas.length) return;
    anterior = 0;
    animando = requestAnimationFrame(moverAgujas);
  }

  /* ---------- mandos ---------- */

  let quiereSonar = false;
  const sonar = () => {
    quiereSonar = true;
    prepararContexto();
    if (contexto?.state === 'suspended') contexto.resume().catch(() => undefined);
    // Tras un fallo, otro intento desde el principio de la petición.
    if (audio.error) audio.load();
    audio.play().catch(() => undefined);
  };

  play?.addEventListener('click', () => {
    if (audio.paused) sonar();
    else {
      quiereSonar = false;
      audio.pause();
    }
  });
  atras?.addEventListener('click', () => {
    audio.currentTime = Math.max(0, audio.currentTime - SALTO);
    pintar();
  });
  alante?.addEventListener('click', () => {
    const d = duracion();
    if (Number.isFinite(d)) audio.currentTime = Math.min(d, audio.currentTime + SALTO);
    pintar();
  });

  let iVelocidad = 0;
  velocidad?.addEventListener('click', () => {
    iVelocidad = (iVelocidad + 1) % VELOCIDADES.length;
    audio.playbackRate = VELOCIDADES[iVelocidad];
    velocidad.textContent = `${VELOCIDADES[iVelocidad]}×`.replace('.', ',');
  });

  // El directo de la barra de abajo: la emisión se calla al ponerlo (ver alCambiarLaRadio).
  directo?.addEventListener('click', () => {
    quiereSonar = false;
    if (!audio.paused) audio.pause();
    setRadioState({ isPlaying: true });
  });

  const pintarVolumen = () => {
    const v = audio.muted ? 0 : audio.volume;
    if (volumen) {
      volumen.value = String(Math.round(v * 100));
      volumen.style.setProperty('--nivel', `${v * 100}%`);
    }
    silencio?.classList.toggle('mudo', v === 0);
    silencio?.setAttribute('aria-label', v === 0 ? 'Quitar el silencio' : 'Silenciar');
  };
  volumen?.addEventListener('input', () => {
    audio.muted = false;
    audio.volume = Number(volumen.value) / 100;
    pintarVolumen();
  });
  silencio?.addEventListener('click', () => {
    audio.muted = !audio.muted;
    pintarVolumen();
  });
  pintarVolumen();

  /* ---------- lo que dice el audio ---------- */

  audio.addEventListener('play', () => {
    estudio.dataset.estado = 'sonando';
    play?.setAttribute('aria-label', 'Pausar');
    if (fallo) fallo.textContent = '';
    // La radio en directo se calla: no suenan dos cosas a la vez.
    if (radioSuena()) setRadioState({ isPlaying: false });
    tomarMandos();
    arrancarAgujas();
  });
  const parar = () => {
    estudio.dataset.estado = 'parado';
    play?.setAttribute('aria-label', 'Escuchar');
    // Las agujas caen al reposo con su inercia; el bucle se para solo.
  };
  audio.addEventListener('pause', parar);
  audio.addEventListener('ended', parar);
  // Ya suena: el permiso estaba y se puede medir el nivel.
  audio.addEventListener('playing', engancharAnalizador);
  audio.addEventListener('timeupdate', pintar);
  audio.addEventListener('seeked', pintar);
  audio.addEventListener('durationchange', pintar);
  audio.addEventListener('loadedmetadata', pintar);

  audio.addEventListener('error', () => {
    // Sin permiso CORS se pide una vez sin él: suena igual, sin medir.
    if (audio.crossOrigin && audio.dataset.sinPermiso !== '1' && audio.dataset.enganchado !== '1') {
      audio.dataset.sinPermiso = '1';
      const t = audio.currentTime;
      audio.removeAttribute('crossorigin');
      audio.load();
      audio.currentTime = t;
      if (quiereSonar) audio.play().catch(() => undefined);
      return;
    }
    // Tampoco así: se dice, en vez de dejar el piloto encendido y en silencio.
    quiereSonar = false;
    parar();
    if (fallo) fallo.textContent = 'No se ha podido cargar el programa. Prueba otra vez dentro de un rato.';
  });

  /*
    Los mandos de los auriculares, el teclado y la pantalla de bloqueo: se piden
    al sonar y se sueltan al irse o al poner el directo, que no registra los suyos
    y depende de lo que haga el navegador por defecto.
  */
  const ACCIONES: MediaSessionAction[] = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto'];
  function tomarMandos() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: estudio.dataset.titulo ?? document.title,
      artist: 'Radio Actualidad · 105.6 FM',
      album: estudio.dataset.programa ?? 'Radio Actualidad',
    });
    const manejadores: Record<string, MediaSessionActionHandler> = {
      play: () => sonar(),
      pause: () => audio.pause(),
      seekbackward: () => (audio.currentTime = Math.max(0, audio.currentTime - SALTO)),
      seekforward: () => (audio.currentTime = audio.currentTime + SALTO),
      seekto: (d) => {
        if (typeof d.seekTime === 'number') audio.currentTime = d.seekTime;
      },
    };
    for (const accion of ACCIONES) {
      try {
        navigator.mediaSession.setActionHandler(accion, manejadores[accion]);
      } catch {
        /* acción no admitida en este navegador */
      }
    }
  }
  function soltarMandos() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = null;
    for (const accion of ACCIONES) {
      try {
        navigator.mediaSession.setActionHandler(accion, null);
      } catch {
        /* acción no admitida en este navegador */
      }
    }
  }

  // Si el oyente pone la radio en directo, la emisión se pausa y los mandos vuelven al directo.
  const soltarRadio = alCambiarLaRadio(() => {
    if (!radioSuena()) return;
    soltarMandos();
    if (!audio.paused) audio.pause();
  });

  // El documento inerte del ClientRouter deja el audio sin fuente.
  if (audio.networkState === 3 || audio.error) {
    try {
      audio.load();
    } catch {
      /* se queda como estaba */
    }
  }

  /*
    El relevo del archivo sonoro: el archivo dejó qué programa sonaba y por qué
    segundo. Si es este, se sigue por ahí. El ClientRouter mantiene el mismo
    documento, así que el navegador suele dejar sonar sin otro toque; si no lo
    deja, la ficha se queda preparada en ese segundo.
  */
  function recogerRelevo() {
    try {
      const relevo = leerRelevo(sessionStorage.getItem(CLAVE_RELEVO), Number(estudio.dataset.id), Date.now());
      sessionStorage.removeItem(CLAVE_RELEVO);
      return relevo;
    } catch {
      return null; // sin sessionStorage: desde el principio
    }
  }
  function seguirDesde(t: number, sonando: boolean) {
    const situar = () => {
      audio.currentTime = t;
      pintar();
    };
    if (audio.readyState >= 1) situar();
    else audio.addEventListener('loadedmetadata', situar, { once: true });
    pintarReloj(t, true);
    pintarAvance(t);
    if (sonando) sonar();
  }

  pintar();
  pintarAgujas();
  const relevo = recogerRelevo();
  if (relevo) seguirDesde(relevo.t, relevo.sonando);
  else encender();

  return () => {
    soltarRadio();
    soltarMandos();
    if (animando) cancelAnimationFrame(animando);
    contexto?.close().catch(() => undefined);
    // Fuera de la página no se sigue bajando un MP3 de cien megas.
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  };
}

let limpiar: Array<() => void> = [];

function repasar() {
  for (const raiz of document.querySelectorAll<HTMLElement>('[data-emision]')) {
    const fin = iniciar(raiz);
    if (fin) limpiar.push(fin);
  }
}

/* `astro:page-load` salta en la primera carga y tras cada navegación sin recarga. */
document.addEventListener('astro:page-load', repasar);
document.addEventListener('astro:before-swap', () => {
  for (const fin of limpiar) fin();
  limpiar = [];
});
if (document.readyState !== 'loading') repasar();
