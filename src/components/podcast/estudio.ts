import { cifrasDelReloj, ledsEncendidos, segmentosDe } from '../../lib/escaleta/reloj';
import { reloj, temaEn } from '../../lib/escaleta/texto';
import { alCambiarLaRadio, radioSuena, setRadioState } from '../../lib/radioStore';

/**
 * El estudio de la ficha de cada emisión: el reloj, el piloto, los mandos, el
 * medidor y la escaleta que sigue al audio.
 *
 * Mismas reglas que el reproductor de las noticias (ReproductorAudio.astro):
 * - El medidor es el sonido DE VERDAD (`AnalyserNode`). Sin Web Audio o sin
 *   permiso CORS se queda apagado: no se inventa nada.
 * - El sonido nunca depende del medidor: solo se engancha un audio pedido con
 *   permiso, cuando ya suena y con el contexto en marcha; si falla a medias se
 *   conecta la fuente directa a la salida.
 * - Si el audio con permiso no carga, se pide sin él una vez y suena sin medidor.
 * - El ClientRouter monta la página en un documento inerte y el `<audio>` llega
 *   rendido (networkState 3): se le pide que vuelva a cargar.
 *
 * La radio en directo de la barra de abajo y la emisión no suenan a la vez:
 * la que empieza calla a la otra.
 */

const VELOCIDADES = [1, 1.25, 1.5, 2];
const SALTO = 15;
const ANCHO_VUMETRO = 300;
/** Cuánto deja de seguir la escaleta al audio después de que el oyente la mueva. */
const SIN_SEGUIR_MS = 8000;

function iniciar(raiz: HTMLElement): (() => void) | undefined {
  if (raiz.dataset.listo === '1') return;
  raiz.dataset.listo = '1';

  const estudioHallado = raiz.querySelector<HTMLElement>('[data-estudio]');
  const audioHallado = raiz.querySelector<HTMLAudioElement>('audio[data-audio]');
  if (!estudioHallado || !audioHallado) return;
  const estudio: HTMLElement = estudioHallado;
  const audio: HTMLAudioElement = audioHallado;
  const uno = <T extends Element>(selector: string) => estudio.querySelector<T>(selector);
  const todos = <T extends Element>(selector: string) => [...raiz.querySelectorAll<T>(selector)];

  const play = uno<HTMLButtonElement>('[data-play]');
  const atras = uno<HTMLButtonElement>('[data-atras]');
  const alante = uno<HTMLButtonElement>('[data-alante]');
  const velocidad = uno<HTMLButtonElement>('[data-velocidad]');
  const silencio = uno<HTMLButtonElement>('[data-silencio]');
  const volumen = uno<HTMLInputElement>('[data-volumen]');
  const avance = uno<HTMLInputElement>('[data-avance]');
  const ahora = uno<HTMLElement>('[data-ahora]');
  const queda = uno<HTMLElement>('[data-queda]');
  const etiquetaSuena = uno<HTMLElement>('[data-etiqueta-suena]');
  const temaActual = uno<HTMLElement>('[data-tema-actual]');
  const arco = uno<SVGCircleElement>('[data-arco]');
  const nivel = uno<SVGRectElement>('[data-nivel]');
  const pico = uno<SVGRectElement>('[data-pico]');
  const leds = todos<SVGCircleElement>('[data-led]');
  const cifras = todos<SVGGElement>('[data-cifra]').map((g) => ({
    segmentos: [...g.querySelectorAll<SVGPolygonElement>('[data-s]')],
  }));
  const marcas = todos<SVGElement>('[data-marca]');

  const botonesTema = todos<HTMLButtonElement>('[data-tema]');
  const temas = botonesTema.map((b) => ({ t: Number(b.dataset.ir), titulo: b.dataset.titulo ?? '' }));
  const lista = raiz.querySelector<HTMLElement>('[data-escaleta]');
  const transcripcion = raiz.querySelector<HTMLDetailsElement>('details[data-transcripcion]');
  const parrafos = todos<HTMLElement>('[data-parrafo]');
  const tiemposParrafo = parrafos.map((p) => ({ t: Number(p.dataset.t) }));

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
    al darle corriente, y se queda en el segundo que toca. Es el único
    movimiento que no viene del audio; con «reducir movimiento», no se hace.
  */
  function encender() {
    if (sinMovimiento.matches || !leds.length) return;
    encendiendo = true;
    const inicio = performance.now();
    const paso = (instante: number) => {
      const parte = (instante - inicio) / 900;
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

  /* ---------- la escaleta ---------- */

  let tocadaEn = 0;
  const tocada = () => {
    tocadaEn = Date.now();
  };
  lista?.addEventListener('wheel', tocada, { passive: true });
  lista?.addEventListener('touchmove', tocada, { passive: true });
  lista?.addEventListener('keydown', tocada);

  /* Solo se mueve la propia lista, y solo si tiene scroll: la página no salta nunca. */
  function seguir(i: number) {
    if (!lista || i < 0 || audio.paused) return;
    if (lista.scrollHeight <= lista.clientHeight + 4) return;
    if (Date.now() - tocadaEn < SIN_SEGUIR_MS) return;
    const fila = botonesTema[i]?.closest('li');
    if (!fila) return;
    lista.scrollTo({ top: Math.max(0, fila.offsetTop - 12), behavior: sinMovimiento.matches ? 'auto' : 'smooth' });
  }

  /* Hasta que el oyente pulsa, no suena nada: ningún tema está «en el aire». */
  let empezado = false;
  let temaPintado = -2;
  function pintarTema(t: number) {
    const i = empezado ? temaEn(temas, t) : -1;
    if (i === temaPintado) return;
    temaPintado = i;
    botonesTema.forEach((boton, j) => {
      const fila = boton.closest('li');
      fila?.classList.toggle('actual', j === i);
      fila?.classList.toggle('pasado', j < i);
      if (j === i) boton.setAttribute('aria-current', 'true');
      else boton.removeAttribute('aria-current');
    });
    marcas.forEach((marca, j) => marca.classList.toggle('actual', j === i));
    if (temaActual && etiquetaSuena) {
      etiquetaSuena.hidden = i < 0;
      if (i >= 0) temaActual.textContent = temas[i].titulo;
    }
    seguir(i);
  }

  let parrafoPintado = -2;
  function pintarParrafo(t: number) {
    if (!empezado || !transcripcion?.open || !parrafos.length) return;
    const i = temaEn(tiemposParrafo, t);
    if (i === parrafoPintado) return;
    parrafos[parrafoPintado]?.classList.remove('sonando');
    parrafoPintado = i;
    parrafos[i]?.classList.add('sonando');
  }

  /* ---------- el avance ---------- */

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
    pintarTema(t);
    pintarParrafo(t);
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

  /* ---------- el medidor de nivel ---------- */

  let contexto: AudioContext | null = null;
  let contextoImposible = false;
  let analizador: AnalyserNode | null = null;
  let muestras: Float32Array<ArrayBuffer> | null = null;
  let animando = 0;
  let nivelAnterior = 0;
  let picoNivel = 0;
  let picoDesde = 0;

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

  function engancharAnalizador() {
    if (analizador || contextoImposible || !contexto || !audio.crossOrigin || audio.dataset.enganchado === '1') return;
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
      const an = contexto.createAnalyser();
      an.fftSize = 1024;
      fuente.connect(an);
      an.connect(contexto.destination);
      analizador = an;
      muestras = new Float32Array(an.fftSize);
      if (!sinMovimiento.matches && !animando && !audio.paused) animando = requestAnimationFrame(pintarNivel);
    } catch {
      contextoImposible = true;
      analizador = null;
      try {
        if (fuente && contexto) fuente.connect(contexto.destination);
      } catch {
        /* ya estaba */
      }
    }
  }

  function apagarNivel() {
    nivelAnterior = 0;
    picoNivel = 0;
    nivel?.setAttribute('width', '0');
    pico?.setAttribute('x', '-20');
  }

  /*
    Nivel en decibelios, como un medidor de mesa: de −48 dB a 0. Sube al
    momento y baja despacio, que es como se lee un nivel; el pico se queda un
    segundo arriba.
  */
  function pintarNivel(instante: number) {
    if (!analizador || !muestras || audio.paused) {
      animando = 0;
      apagarNivel();
      return;
    }
    analizador.getFloatTimeDomainData(muestras);
    let suma = 0;
    for (const m of muestras) suma += m * m;
    const rms = Math.sqrt(suma / muestras.length);
    const db = rms > 0 ? 20 * Math.log10(rms) : -100;
    const medido = Math.min(1, Math.max(0, (db + 48) / 48));
    const valor = medido > nivelAnterior ? medido : Math.max(medido, nivelAnterior - 0.018);
    nivelAnterior = valor;
    if (valor >= picoNivel || instante - picoDesde > 1000) {
      picoNivel = valor;
      picoDesde = instante;
    }
    nivel?.setAttribute('width', (valor * ANCHO_VUMETRO).toFixed(1));
    pico?.setAttribute('x', picoNivel > 0.02 ? String(Math.min(ANCHO_VUMETRO - 2, Math.floor(picoNivel * 30) * 10)) : '-20');
    animando = requestAnimationFrame(pintarNivel);
  }

  /* ---------- mandos ---------- */

  let quiereSonar = false;
  const sonar = () => {
    quiereSonar = true;
    if (!empezado) {
      empezado = true;
      temaPintado = -2;
    }
    prepararContexto();
    if (contexto?.state === 'suspended') contexto.resume().catch(() => undefined);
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

  /* Cualquier minuto de la página —escaleta, transcripción— lleva a su sitio y suena. */
  const irA = (evento: Event) => {
    const boton = (evento.target as Element | null)?.closest<HTMLElement>('[data-ir]');
    if (!boton || !raiz.contains(boton)) return;
    const t = Number(boton.dataset.ir);
    if (!Number.isFinite(t)) return;
    audio.currentTime = t;
    pintar();
    if (audio.paused) sonar();
  };
  raiz.addEventListener('click', irA);

  transcripcion?.addEventListener('toggle', () => {
    parrafoPintado = -2;
    parrafos.forEach((p) => p.classList.remove('sonando'));
    pintarParrafo(audio.currentTime);
  });

  /* ---------- lo que dice el audio ---------- */

  audio.addEventListener('play', () => {
    if (!empezado) {
      empezado = true;
      temaPintado = -2;
      pintarTema(audio.currentTime);
      pintarParrafo(audio.currentTime);
    }
    estudio.dataset.estado = 'sonando';
    play?.setAttribute('aria-label', 'Pausar');
    // La radio en directo se calla: no suenan dos cosas a la vez.
    if (radioSuena()) setRadioState({ isPlaying: false });
    if (analizador && !sinMovimiento.matches && !animando) animando = requestAnimationFrame(pintarNivel);
  });
  const parar = () => {
    estudio.dataset.estado = 'parado';
    play?.setAttribute('aria-label', 'Escuchar');
    if (animando) cancelAnimationFrame(animando);
    animando = 0;
    apagarNivel();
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
    if (!audio.crossOrigin || audio.dataset.sinPermiso === '1' || audio.dataset.enganchado === '1') return;
    audio.dataset.sinPermiso = '1';
    const t = audio.currentTime;
    audio.removeAttribute('crossorigin');
    audio.load();
    audio.currentTime = t;
    if (quiereSonar) audio.play().catch(() => undefined);
  });

  // Si el oyente pone la radio en directo, la emisión se pausa.
  const soltarRadio = alCambiarLaRadio(() => {
    if (radioSuena() && !audio.paused) audio.pause();
  });

  if ('mediaSession' in navigator) {
    const titulo = estudio.dataset.titulo ?? document.title;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: titulo,
      artist: 'Radio Actualidad · 105.6 FM',
      album: estudio.dataset.programa ?? 'Radio Actualidad',
    });
    const acciones: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => sonar()],
      ['pause', () => audio.pause()],
      ['seekbackward', () => (audio.currentTime = Math.max(0, audio.currentTime - SALTO))],
      ['seekforward', () => (audio.currentTime = audio.currentTime + SALTO)],
      [
        'seekto',
        (d) => {
          if (typeof d.seekTime === 'number') audio.currentTime = d.seekTime;
        },
      ],
    ];
    for (const [accion, manejador] of acciones) {
      try {
        navigator.mediaSession.setActionHandler(accion, manejador);
      } catch {
        /* acción no admitida en este navegador */
      }
    }
  }

  // El documento inerte del ClientRouter deja el audio sin fuente.
  if (audio.networkState === 3 || audio.error) {
    try {
      audio.load();
    } catch {
      /* se queda como estaba */
    }
  }

  pintar();
  encender();

  return () => {
    soltarRadio();
    if (animando) cancelAnimationFrame(animando);
    contexto?.close().catch(() => undefined);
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
