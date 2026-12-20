import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Radio, Share2, AlertCircle, RefreshCw, ExternalLink, Info, ChevronDown, ChevronUp } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';
import { DIRECT_STREAM_URL, resolveStreamUrl } from '../lib/radioStream';
import { ESPERA_MAXIMA_S, debeReconectar, esperaReintento, retrasoS, urlDirecto } from '../lib/directo';
import { crearVigiaDePausas } from '../lib/pausaRadio';
import { radioSuena, setRadioState } from '../lib/radioStore';

interface RadioPlayerProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onOpenStudio: () => void;
}

/** Preferencia de barra recogida. Sobrevive a la recarga y al cambio de página. */
const CLAVE_OCULTA = 'a24h:radio-recogida';

/*
  Avisos con el reproductor de los audios de las noticias (ReproductorAudio.astro).
  Es un script en línea y no puede importar el almacén de la radio, así que se
  hablan con eventos de `window`: nunca suenan los dos a la vez.
*/
/** Un audio de la noticia ha empezado a sonar: la radio se calla. */
const AUDIO_DE_LA_NOTICIA = 'almanzora:audio-suena';
/** La radio ha empezado a sonar: el audio de la noticia se pausa. */
const RADIO_SUENA = 'almanzora:radio-suena';

export const RadioPlayer: React.FC<RadioPlayerProps> = ({
  isPlaying,
  onTogglePlay,
  onOpenStudio
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);
  const [copiedToast, setCopiedToast] = useState<boolean>(false);
  const avisoCopiado = useRef<number | null>(null);
  const [recogida, setRecogida] = useState<boolean>(false);
  const barra = useRef<HTMLDivElement | null>(null);

  /*
    DOS FUENTES EN LA MISMA BARRA: el directo y el último informativo.

    La barra estaba pegada a la emisión en vivo, y quien la tiene delante es
    justo quien quiere oír el informativo de ayer. Ahora se cambia de una a otra
    sin salir de la página y sin perder lo que suena al navegar.

    El episodio NO se pide al cargar la página. La barra sale en todas, y traer
    ese dato en cada visita sería pagar una consulta por algo que casi nadie
    pulsa. Se pide la primera vez que alguien toca el botón.
  */
  type Fuente = 'directo' | 'informativo';
  const [fuente, setFuente] = useState<Fuente>('directo');
  interface EmisionEnBarra {
    id: number;
    slug: string;
    titulo: string;
    tipo: string;
    duracionS: number | null;
    audio: string;
  }
  const [episodio, setEpisodio] = useState<EmisionEnBarra | null>(null);
  const [buscandoEpisodio, setBuscandoEpisodio] = useState(false);
  const [enSegundo, setEnSegundo] = useState(0);

  const alDirecto = useCallback(() => {
    setFuente('directo');
    setEnSegundo(0);
  }, []);

  /*
    Pulsar «Informativos» ENCIENDE el sonido, no sólo cambia la fuente.

    Si la barra estaba parada, cambiar de fuente y quedarse en silencio deja al
    lector delante de un botón que aparentemente no ha hecho nada. Se pide play
    sólo cuando no había nada sonando: si ya sonaba la radio, el cambio de
    fuente basta.
  */
  const arrancarSiHaceFalta = useCallback(() => {
    if (!isPlaying) onTogglePlay();
  }, [isPlaying, onTogglePlay]);

  const alInformativo = useCallback(async () => {
    if (episodio) {
      setFuente('informativo');
      arrancarSiHaceFalta();
      return;
    }
    setBuscandoEpisodio(true);
    try {
      const r = await fetch('/api/podcast/recientes.json?n=8');
      const d = await r.json();
      /* El último INFORMATIVO, no la última emisión: las agendas salen el mismo
         día y son otro programa. Si no hubiera ninguno, vale la más reciente. */
      const lista = (d.episodios ?? []) as EmisionEnBarra[];
      const elegido = lista.find((e) => e.tipo === 'informativo') ?? lista[0];
      if (elegido) {
        setEpisodio(elegido);
        setFuente('informativo');
        arrancarSiHaceFalta();
      } else {
        /* Sin episodio no se deja el botón dando vueltas: se lleva al archivo,
           que es lo que la persona buscaba. */
        window.location.href = '/podcast';
      }
    } catch {
      window.location.href = '/podcast';
    } finally {
      setBuscandoEpisodio(false);
    }
  }, [episodio, arrancarSiHaceFalta]);

  const reloj = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return '0:00';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = Math.floor(s % 60);
    const dd = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${dd(m)}:${dd(r)}` : `${m}:${dd(r)}`;
  };

  /*
    EL DIRECTO SE CONECTA AL DAR AL PLAY Y SE CUELGA AL PAUSAR (lib/directo.ts).

    Antes el <audio> tenía la emisión puesta como un fichero: al pausar dejaba
    la conexión abierta y al volver seguía por donde se quedó, así que el
    oyente escuchaba con tanto retraso como hubiera durado la pausa (medido:
    90 s de pausa, 90 s por detrás). Ahora cada play abre una conexión nueva
    —siempre lo que se está emitiendo— y cada pausa la cierra, lo que además
    libera el puente del servidor mientras nadie escucha.

    La dirección se calcula al conectar, en el navegador, porque depende del
    protocolo de la página.
  */
  interface Conexion {
    /** Cuándo empezó a sonar (reloj) y en qué segundo del audio. */
    desde: number | null;
    inicio: number;
    /** Desde cuándo está esperando datos; null mientras suena. */
    esperandoDesde: number | null;
  }
  const conexion = useRef<Conexion | null>(null);
  const intentos = useRef(0);
  /** Si el oyente quiere el directo sonando ahora; lo leen los temporizadores. */
  const directoPedido = useRef(false);
  /** Distingue las pausas que hace este reproductor de las que llegan de fuera (lib/pausaRadio.ts). */
  const [vigiaPausas] = useState(crearVigiaDePausas);

  const [directo] = useState(() => {
    let reintento: number | null = null;

    /** Olvida la conexión y los reintentos pendientes, sin tocar el audio. */
    const soltar = () => {
      if (reintento !== null) window.clearTimeout(reintento);
      reintento = null;
      conexion.current = null;
    };

    /** Cierra la conexión de verdad: sin esto el navegador la deja abierta. */
    const colgar = () => {
      soltar();
      const audio = audioRef.current;
      if (!audio) return;
      vigiaPausas.antesDePausar(!audio.paused);
      audio.pause();
      if (audio.hasAttribute('src') || audio.currentSrc) {
        audio.removeAttribute('src');
        audio.load();
      }
    };

    /*
      Rendirse es decirlo y PARAR: el aviso sale y el botón vuelve a play,
      que es la verdad —no suena nada— y la forma de volver a intentarlo.
    */
    const rendirse = () => {
      colgar();
      setIsLoading(false);
      setHasError(true);
      directoPedido.current = false;
      setRadioState({ isPlaying: false });
    };

    const conectar = () => {
      const audio = audioRef.current;
      if (!audio) return;
      soltar();
      const ahora = Date.now();
      conexion.current = { desde: null, inicio: 0, esperandoDesde: ahora };
      setIsLoading(true);
      setHasError(false);
      audio.src = urlDirecto(resolveStreamUrl(), ahora);
      audio.play().catch((error: DOMException) => {
        /* Una conexión nueva interrumpe la promesa de la anterior: no es un fallo. */
        if (error?.name === 'AbortError') return;
        console.warn('[radio] no se pudo reproducir:', error);
        /* Si el navegador no deja sonar, insistir no lo arregla. */
        if (error?.name === 'NotAllowedError') rendirse();
        /* El resto de fallos los cuenta `onError`, que llega a la vez: contarlos
           aquí también gastaba dos reintentos por cada fallo. */
      });
    };

    /*
      Tres reintentos con calma (1, 3 y 8 s) y después el aviso. Un corte
      corto de la emisora o de la red se arregla solo sin que el oyente toque
      nada; uno largo no deja el botón dando vueltas para siempre.
    */
    const fallar = () => {
      /* Cada conexión falla una sola vez: lo que llegue de una ya soltada no cuenta. */
      if (!directoPedido.current || !conexion.current) return;
      soltar();
      const espera = esperaReintento(intentos.current);
      if (espera === null) {
        rendirse();
        return;
      }
      intentos.current += 1;
      setIsLoading(true);
      reintento = window.setTimeout(conectar, espera);
    };

    return { conectar, colgar, soltar, fallar };
  });

  useEffect(() => {
    try {
      setRecogida(localStorage.getItem(CLAVE_OCULTA) === '1');
    } catch {
      /* Modo privado: la barra sale desplegada, que es lo de siempre. */
    }
  }, []);

  const alternarRecogida = useCallback(() => {
    setRecogida((previo) => {
      const siguiente = !previo;
      try {
        localStorage.setItem(CLAVE_OCULTA, siguiente ? '1' : '0');
      } catch {
        /* ignorado */
      }
      return siguiente;
    });
  }, []);

  /*
    La altura real de la barra se publica en una variable de CSS.

    El botón del Modo Servicio flota justo encima y tenía la separación escrita
    a mano. Al poder recogerse la barra eso deja de valer: recogida, el botón
    se quedaba flotando en mitad de la nada. Se mide de verdad —con
    ResizeObserver, porque el aviso de «no se ha podido conectar» la hace más
    alta— y quien tenga que despejarla lee la variable.
  */
  useEffect(() => {
    const nodo = barra.current;
    if (!nodo) return;

    const publicar = () => {
      const alto = nodo.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--alto-radio', `${Math.round(alto)}px`);
    };

    publicar();
    const observador = new ResizeObserver(publicar);
    observador.observe(nodo);
    return () => observador.disconnect();
  }, [recogida, hasError]);

  /*
    Reproducir depende ahora de DOS cosas: de que se haya pulsado play y de qué
    fuente está puesta. Sin `fuente` en las dependencias, cambiar de la radio al
    informativo dejaba el elemento con la dirección nueva pero parado.
  */
  useEffect(() => {
    if (!audioRef.current) return;

    directoPedido.current = isPlaying && fuente === 'directo';
    if (fuente === 'directo') {
      if (isPlaying) {
        intentos.current = 0;
        directo.conectar();
      } else {
        directo.colgar();
        setIsLoading(false);
      }
      return;
    }

    /* El informativo es un fichero: ese sí se pausa y se retoma donde iba. */
    directo.soltar();
    if (isPlaying) {
      setIsLoading(true);
      setHasError(false);
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise.then(() => setIsLoading(false)).catch((error) => {
          console.warn('[radio] no se pudo reproducir:', error);
          setIsLoading(false);
          setHasError(true);
        });
      }
    } else {
      vigiaPausas.antesDePausar(!audioRef.current.paused);
      audioRef.current.pause();
      setIsLoading(false);
    }
  }, [isPlaying, fuente, episodio, directo, vigiaPausas]);

  /*
    El vigilante del directo, cada dos segundos y sólo mientras suena: si la
    escucha se ha quedado atrás por tirones de la red, o lleva demasiado
    esperando datos, vuelve a conectar. Es una cuenta en el navegador; al
    servidor no le pregunta nada.
  */
  useEffect(() => {
    if (!isPlaying || fuente !== 'directo') return;
    const vigilante = window.setInterval(() => {
      const audio = audioRef.current;
      const c = conexion.current;
      if (!audio || !c) return;
      const ahora = Date.now();
      const esperando = c.esperandoDesde === null ? 0 : (ahora - c.esperandoDesde) / 1000;
      const retraso = c.desde === null ? 0 : retrasoS({ desde: c.desde, ahora, oido: audio.currentTime - c.inicio });
      if (!debeReconectar({ retraso, esperando })) return;
      if (esperando > ESPERA_MAXIMA_S) {
        console.warn('[radio] la emisión lleva %d s sin llegar: se vuelve a conectar', Math.round(esperando));
        directo.fallar();
      } else {
        console.info('[radio] la escucha iba %d s por detrás del directo: se vuelve a él', Math.round(retraso));
        directo.conectar();
      }
    }, 2000);
    return () => window.clearInterval(vigilante);
  }, [isPlaying, fuente, directo]);

  /*
    MANDOS DEL SISTEMA (pantalla de bloqueo, notificación, auriculares).

    Sin ellos, el play de la pantalla de bloqueo le daba al <audio> por su
    cuenta: con el directo ya colgado no tiene dirección y no sonaba nada. Con
    ellos, play y pausa pasan por el mismo sitio que el botón de la barra.

    Mientras suena la radio son suyos. Si empieza a sonar otro audio de la
    página (el de una noticia, un informativo), se le devuelven al navegador,
    que los lleva a ese audio: con los de la radio puestos, la pausa de la
    pantalla de bloqueo no pararía el audio que de verdad suena. Los vídeos
    silenciados de los anuncios no cuentan.
  */
  useEffect(() => {
    if (!isPlaying || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => setRadioState({ isPlaying: true }));
      navigator.mediaSession.setActionHandler('pause', () => setRadioState({ isPlaying: false }));
    } catch {
      /* Un navegador que no admite estas acciones sigue con las suyas. */
    }
  }, [isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const alSonarOtro = (e: Event) => {
      const medio = e.target;
      if (!(medio instanceof HTMLMediaElement) || medio === audioRef.current || medio.muted) return;
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
      } catch {
        /* nada que devolver */
      }
    };
    // `play` no sube por el árbol: se escucha en la fase de captura.
    document.addEventListener('play', alSonarOtro, true);
    return () => document.removeEventListener('play', alSonarOtro, true);
  }, []);

  /* Nunca dos a la vez con el reproductor de las noticias (ver AUDIO_DE_LA_NOTICIA). */
  useEffect(() => {
    const callar = () => {
      if (radioSuena()) setRadioState({ isPlaying: false });
    };
    window.addEventListener(AUDIO_DE_LA_NOTICIA, callar);
    return () => window.removeEventListener(AUDIO_DE_LA_NOTICIA, callar);
  }, []);

  useEffect(() => {
    if (isPlaying) window.dispatchEvent(new CustomEvent(RADIO_SUENA));
  }, [isPlaying]);

  /*
    El volumen de la barra manda desde el principio. El control salía en 85 %
    pero el audio sonaba al 100 % hasta que alguien lo tocaba.
  */
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVol = parseFloat(e.target.value);
    setVolume(newVol);
    if (newVol > 0) setIsMuted(false);
  };

  const toggleMute = () => {
    const next = !isMuted;
    // Quitar el silencio con el control a cero dejaría la barra sin sonido: vuelve a 80 %.
    if (!next && volume === 0) setVolume(0.8);
    setIsMuted(next);
  };

  useEffect(
    () => () => {
      if (avisoCopiado.current !== null) window.clearTimeout(avisoCopiado.current);
    },
    []
  );

  /* «Enlace copiado» solo si se ha copiado: el portapapeles puede negarse (sin permiso, sin foco). */
  const handleShareRadio = async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(`Escucha Radio Actualidad en directo: ${window.location.origin}`);
    } catch {
      return;
    }
    setCopiedToast(true);
    if (avisoCopiado.current !== null) window.clearTimeout(avisoCopiado.current);
    avisoCopiado.current = window.setTimeout(() => setCopiedToast(false), 3000);
  };

  return (
    <>
      <audio
        ref={audioRef}
        /* El directo no va aquí: lo pone y lo quita `directo` al conectar y colgar. */
        src={fuente === 'informativo' && episodio ? episodio.audio : undefined}
        preload="none"
        onError={(e) => {
          if (fuente === 'directo') {
            /* Al colgar no hay dirección y el error no es de nadie. */
            if (e.currentTarget.getAttribute('src')) directo.fallar();
            return;
          }
          setHasError(true);
          setIsLoading(false);
        }}
        /*
          Pausado desde fuera de la página —pantalla de bloqueo, auriculares,
          Bluetooth, una llamada—, la barra lo refleja y deja de pedir: si
          seguía creyendo que sonaba, el vigilante del directo volvía a conectar
          a los 20 s y la radio arrancaba sola. Las pausas propias (colgar,
          parar el informativo) y la del final de un audio no cuentan.
        */
        onPause={(e) => {
          const audio = e.currentTarget;
          const deFuera = vigiaPausas.alPausar({
            pausado: audio.paused,
            terminado: audio.ended,
            conError: audio.error !== null,
          });
          if (deFuera && isPlaying) setRadioState({ isPlaying: false });
        }}
        onWaiting={() => {
          setIsLoading(true);
          if (conexion.current && conexion.current.esperandoDesde === null) {
            conexion.current.esperandoDesde = Date.now();
          }
        }}
        onPlaying={(e) => {
          vigiaPausas.alSonar();
          setIsLoading(false);
          setHasError(false);
          const c = conexion.current;
          if (c) {
            if (c.desde === null) {
              c.desde = Date.now();
              c.inicio = e.currentTarget.currentTime;
            }
            c.esperandoDesde = null;
            intentos.current = 0;
          }
        }}
        onTimeUpdate={(e) => {
          if (fuente === 'informativo') setEnSegundo(e.currentTarget.currentTime);
        }}
        /* Terminado el informativo se vuelve al directo: es lo que espera quien
           puso la radio, no quedarse en silencio con la barra parada. */
        onEnded={() => {
          if (fuente === 'informativo') alDirecto();
          /* Una emisión no termina: si se acaba es que se cortó la conexión. */
          else directo.fallar();
        }}
      />

      {/*
        Recogida: sólo queda una pestaña pequeña abajo a la izquierda —la
        derecha es del Modo Servicio— y la emisión NO se corta. Esconder no es
        apagar: quien está oyendo la radio y quiere ver la noticia entera no
        quiere quedarse en silencio.
      */}
      {recogida && (
        <section
          ref={barra}
          aria-label="Radio Actualidad"
          className="fixed bottom-0 left-0 right-0 z-40 flex justify-start px-3 pb-3 pointer-events-none"
        >
          <button
            onClick={alternarRecogida}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-zinc-950/95 text-white pl-3 pr-2.5 py-2 shadow-xl ring-1 ring-white/15 backdrop-blur-md hover:ring-brand-600/60 transition-all"
            aria-expanded={false}
            aria-label={`Radio${isPlaying ? ', directo' : ''}: mostrar el reproductor`}
          >
            <Radio className="w-4 h-4 text-brand-500" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-wider">Radio</span>
            {isPlaying && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider">
                <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
                Directo
              </span>
            )}
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          </button>
        </section>
      )}

      <section
        ref={recogida ? undefined : barra}
        hidden={recogida}
        aria-label="Radio Actualidad"
        className="fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/97 text-white border-t-2 border-brand-600 shadow-2xl backdrop-blur-md"
      >
        {/*
          Si el navegador bloquea o corta el stream, no se deja al oyente con
          un botón muerto: se ofrece abrir la emisión en una pestaña aparte.
          Una navegación de primer nivel a HTTP sí está permitida aunque la
          web vaya por HTTPS, así que este camino funciona siempre.
        */}
        {hasError && (
          <div className="bg-amber-500 text-zinc-950">
            <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                No se ha podido conectar con la emisora desde la web.
              </span>
              <a
                href={DIRECT_STREAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 bg-zinc-950 text-white px-3 py-1.5 rounded-full text-xs font-bold hover:bg-zinc-800 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Escuchar en una pestaña nueva
              </a>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">

          <div className="flex items-center gap-3 min-w-0">
            <button
              /* Nunca desactivado: mientras conecta o reintenta, pulsarlo es la forma de pararlo. */
              onClick={onTogglePlay}
              className={`relative p-3.5 rounded-full transition-colors shadow-lg flex items-center justify-center shrink-0 ${
                isPlaying
                  ? 'bg-brand-600 text-white hover:bg-brand-700'
                  : 'bg-white text-zinc-950 hover:bg-zinc-200'
              }`}
              aria-label={isPlaying ? 'Pausar la radio' : 'Escuchar la radio en directo'}
            >
              {isLoading ? (
                <RefreshCw className="w-6 h-6 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              {fuente === 'directo' ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 bg-brand-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded tracking-wider">
                      <span className={`w-1.5 h-1.5 rounded-full bg-white ${isPlaying ? 'animate-pulse' : ''}`} />
                      Directo
                    </span>
                    <span className="text-xs text-zinc-400 font-mono hidden sm:inline">
                      {RADIO_STATION_INFO.frequency}
                    </span>
                  </div>
                  <h2 className="font-bold text-base sm:text-lg text-white truncate mt-0.5">
                    Radio Actualidad
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 truncate hidden sm:block">
                    {RADIO_STATION_INFO.currentShow}
                  </p>
                </>
              ) : (
                episodio && (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 bg-zinc-700 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded tracking-wider">
                        Informativo
                      </span>
                      {/* El archivo a un toque: quien oye el último suele querer ver si hay más. */}
                      <a
                        href="/podcast"
                        className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
                      >
                        Ver archivo
                      </a>
                    </div>
                    <h2 className="font-bold text-base sm:text-lg text-white truncate mt-0.5">
                      <a href={`/podcast/${episodio.slug}`} className="hover:underline">
                        {episodio.titulo}
                      </a>
                    </h2>
                    {/*
                      La barra de avance sólo tiene sentido con un episodio: el directo
                      no tiene principio ni final que enseñar.
                    */}
                    <div className="mt-1 hidden sm:flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                        {reloj(enSegundo)}
                      </span>
                      <span className="relative h-1 flex-1 max-w-xs rounded-full bg-zinc-700">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-brand-500"
                          style={{
                            width: episodio.duracionS
                              ? `${Math.min(100, (enSegundo / episodio.duracionS) * 100)}%`
                              : '0%',
                          }}
                        />
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                        {episodio.duracionS ? reloj(episodio.duracionS) : '--:--'}
                      </span>
                    </div>
                  </>
                )
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 bg-zinc-900 px-3 py-2 rounded-lg border border-zinc-800">
              <button
                onClick={toggleMute}
                className="text-zinc-400 hover:text-white transition-colors"
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                aria-label="Volumen"
                className="w-20 accent-brand-600 cursor-pointer"
              />
            </div>

              {/*
                EL INTERRUPTOR DE FUENTE.

                La barra tiene dos cosas que sonar: la emisora en directo y el último
                informativo. Un solo botón las alterna, y el que está sonando se dice en el
                propio botón —«Informativos» cuando suena el directo, «En directo» cuando
                suena el informativo—, que es lo que hace falta saber para decidir si
                pulsarlo.

                El episodio se pide al servidor la PRIMERA vez que se pulsa, no al cargar
                cada página: esta barra sale en todas y casi nadie usa esto.
              */}
              <button
                onClick={fuente === 'directo' ? alInformativo : alDirecto}
                disabled={buscandoEpisodio}
                className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 text-white text-sm font-bold px-3 py-2.5 rounded-lg transition-colors"
                title={fuente === 'directo' ? 'Oír el último informativo' : 'Volver a la emisión en directo'}
              >
                {buscandoEpisodio ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Radio className="w-4 h-4" />
                )}
                {/* En el móvil solo se ve el icono: el texto queda para los lectores de pantalla (20-dic). */}
                <span className="sr-only md:not-sr-only">
                  {fuente === 'directo' ? 'Informativos' : 'En directo'}
                </span>
              </button>

            <button
              onClick={onOpenStudio}
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-bold px-3 py-2.5 rounded-lg transition-colors"
            >
              <Info className="w-4 h-4" aria-hidden="true" />
              <span className="sr-only md:not-sr-only">La emisora</span>
            </button>

            <button
              onClick={handleShareRadio}
              className="p-2.5 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors relative"
              aria-label="Compartir la emisora"
            >
              <Share2 className="w-4 h-4" />
              {copiedToast && (
                <span className="absolute bottom-full mb-2 right-0 bg-brand-600 text-white text-[11px] font-bold py-1 px-2 rounded whitespace-nowrap">
                  ¡Enlace copiado!
                </span>
              )}
            </button>

            {/*
              Recoger la barra. En móvil y en escritorio: la barra ocupa lo
              mismo en los dos sitios y estorba en los dos cuando lo que se
              quiere es leer.
            */}
            <button
              onClick={alternarRecogida}
              className="p-2.5 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors"
              aria-expanded={true}
              aria-label="Esconder el reproductor de radio"
              title="Esconder la barra de radio"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
