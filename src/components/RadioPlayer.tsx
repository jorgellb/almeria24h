import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Radio, Share2, AlertCircle, RefreshCw, ExternalLink, Info, ChevronDown, ChevronUp } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';
import { DIRECT_STREAM_URL, PROXY_STREAM_PATH, resolveStreamUrl } from '../lib/radioStream';

interface RadioPlayerProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onOpenStudio: () => void;
}

/** Preferencia de barra recogida. Sobrevive a la recarga y al cambio de página. */
const CLAVE_OCULTA = 'a24h:radio-recogida';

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
  const [recogida, setRecogida] = useState<boolean>(false);
  const barra = useRef<HTMLDivElement | null>(null);

  // El src depende del protocolo de la página, así que se fija ya en cliente.
  const [streamUrl, setStreamUrl] = useState<string>(PROXY_STREAM_PATH);
  useEffect(() => {
    setStreamUrl(resolveStreamUrl());
  }, []);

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

  useEffect(() => {
    if (!audioRef.current) return;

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
      audioRef.current.pause();
      setIsLoading(false);
    }
  }, [isPlaying]);

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVol = parseFloat(e.target.value);
    setVolume(newVol);
    if (audioRef.current) audioRef.current.volume = newVol;
    if (newVol > 0) setIsMuted(false);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const next = !isMuted;
    audioRef.current.volume = next ? 0 : volume || 0.8;
    setIsMuted(next);
  };

  const handleShareRadio = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(
      `Escucha Radio Actualidad en directo: ${window.location.origin}`
    );
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 3000);
  };

  return (
    <>
      <audio
        ref={audioRef}
        src={streamUrl}
        preload="none"
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        onWaiting={() => setIsLoading(true)}
        onPlaying={() => {
          setIsLoading(false);
          setHasError(false);
        }}
      />

      {/*
        Recogida: sólo queda una pestaña pequeña abajo a la izquierda —la
        derecha es del Modo Servicio— y la emisión NO se corta. Esconder no es
        apagar: quien está oyendo la radio y quiere ver la noticia entera no
        quiere quedarse en silencio.
      */}
      {recogida && (
        <div
          ref={barra}
          className="fixed bottom-0 left-0 right-0 z-40 flex justify-start px-3 pb-3 pointer-events-none"
        >
          <button
            onClick={alternarRecogida}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-zinc-950/95 text-white pl-3 pr-2.5 py-2 shadow-xl ring-1 ring-white/15 backdrop-blur-md hover:ring-brand-600/60 transition-all"
            aria-expanded={false}
            aria-label="Mostrar el reproductor de radio"
          >
            <Radio className="w-4 h-4 text-brand-500" />
            <span className="text-[11px] font-bold uppercase tracking-wider">Radio</span>
            {isPlaying && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider">
                <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
                Directo
              </span>
            )}
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          </button>
        </div>
      )}

      <div
        ref={recogida ? undefined : barra}
        hidden={recogida}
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
              onClick={onTogglePlay}
              disabled={isLoading}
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

            <div className="min-w-0">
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
              EL ARCHIVO, AQUÍ.
            
              Es el mejor sitio de toda la web: quien tiene esta barra delante está
              oyendo la emisora, y es exactamente quien busca el informativo de ayer.
              La barra va además en todas las páginas, así que el archivo deja de
              depender de que alguien se fije en una entrada de menú.
            
              Se llama «Informativos» y no «Podcast» porque es la palabra que usa el
              oyente. En pantalla estrecha queda sólo el icono, que es lo que cabe.
            */}
            <a
              href="/podcast"
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-bold px-3 py-2.5 rounded-lg transition-colors"
              title="Archivo de informativos y agendas"
            >
              <Radio className="w-4 h-4" />
              <span className="hidden md:inline">Informativos</span>
            </a>

            <button
              onClick={onOpenStudio}
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-bold px-3 py-2.5 rounded-lg transition-colors"
            >
              <Info className="w-4 h-4" />
              <span className="hidden md:inline">La emisora</span>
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
      </div>
    </>
  );
};
