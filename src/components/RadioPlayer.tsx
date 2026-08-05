import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Radio, Sparkles, Share2, AlertCircle, RefreshCw } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';

interface RadioPlayerProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onOpenStudio: () => void;
}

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

  // Synchronize audio element state with isPlaying prop
  useEffect(() => {
    if (!audioRef.current) return;

    if (isPlaying) {
      setIsLoading(true);
      setHasError(false);
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsLoading(false);
          })
          .catch((err) => {
            console.warn("Audio playback error:", err);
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
    if (audioRef.current) {
      audioRef.current.volume = newVol;
    }
    if (newVol > 0) setIsMuted(false);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    if (isMuted) {
      audioRef.current.volume = volume || 0.8;
      setIsMuted(false);
    } else {
      audioRef.current.volume = 0;
      setIsMuted(true);
    }
  };

  const handleShareRadio = () => {
    if (navigator.clipboard) {
      // Se comparte la web, no la URL cruda del Icecast.
      navigator.clipboard.writeText(
        `Escucha Radio Almería 24h Noticias en directo: ${window.location.origin}`
      );
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 3000);
    }
  };

  return (
    <>
      {/* HTML5 Audio Element streaming from Icecast */}
      <audio
        ref={audioRef}
        src={RADIO_STATION_INFO.streamUrl}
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

      {/* Floating Bottom Radio Player Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 text-white border-t-2 border-red-700 shadow-2xl backdrop-blur-md transition-all">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          
          {/* Section 1: Station Brand & Now Playing */}
          <div className="flex items-center gap-3 min-w-[240px]">
            {/* Play/Pause Button with Pulsing Effect */}
            <button
              onClick={onTogglePlay}
              disabled={isLoading}
              className={`relative p-3.5 rounded-full transition-all shadow-lg flex items-center justify-center shrink-0 ${
                isPlaying
                  ? 'bg-red-600 text-white hover:bg-red-700 ring-4 ring-red-600/40'
                  : 'bg-zinc-800 text-zinc-100 hover:bg-red-600 hover:text-white'
              }`}
              title={isPlaying ? 'Pausar Radio Almería 24h' : 'Escuchar Radio Almería 24h en Directo'}
            >
              {isLoading ? (
                <RefreshCw className="w-6 h-6 animate-spin text-yellow-400" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}

              {/* Pulsing indicator if playing */}
              {isPlaying && !hasError && (
                <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500"></span>
                </span>
              )}
            </button>

            {/* Title & Live Metadata */}
            <div className="overflow-hidden">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 bg-red-700 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-xs tracking-wider">
                  <Radio className="w-3 h-3 animate-pulse" /> DIRECTO
                </span>
                <span className="text-xs text-zinc-400 font-mono hidden sm:inline">
                  94.177 FM
                </span>
              </div>
              <h4 className="font-extrabold text-sm sm:text-base text-white tracking-wide truncate mt-0.5">
                Radio Almería 24h Noticias
              </h4>
              <p className="text-xs text-zinc-400 truncate">
                {RADIO_STATION_INFO.currentShow} • <span className="text-yellow-400 font-semibold">{RADIO_STATION_INFO.presenter}</span>
              </p>
            </div>
          </div>

          {/*
            Aquí había un "ecualizador" de canvas que no analizaba el audio
            (seno + random) y un contador que medía el rato transcurrido desde
            el play, no el tiempo de emisión. Se sustituyen por el único estado
            que sí es real: si está sonando o si el stream ha fallado.
          */}
          {hasError && (
            <div className="hidden md:flex items-center gap-1.5 text-xs text-amber-400 font-semibold">
              <AlertCircle className="w-4 h-4" />
              <span>No se puede conectar con la emisora</span>
            </div>
          )}

          {/* Section 3: Volume Controls & Studio Modal Trigger */}
          <div className="flex items-center gap-3 ml-auto">
            {/* Volume Control */}
            <div className="hidden sm:flex items-center gap-2 bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800">
              <button
                onClick={toggleMute}
                className="text-zinc-400 hover:text-white transition-colors"
                title={isMuted ? 'Desmutear' : 'Mutear'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-zinc-300" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 md:w-20 accent-red-600 bg-zinc-700 h-1 rounded-lg cursor-pointer"
              />
            </div>

            {/* Studio Info Modal Trigger */}
            <button
              onClick={onOpenStudio}
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold px-3 py-2 rounded-lg border border-zinc-700 transition-colors shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
              <span className="hidden sm:inline">Estudio en Directo</span>
            </button>

            {/* Share Radio Stream */}
            <button
              onClick={handleShareRadio}
              className="p-2 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg border border-zinc-800 transition-colors relative"
              title="Compartir Emisora"
            >
              <Share2 className="w-4 h-4" />
              {copiedToast && (
                <span className="absolute bottom-full mb-2 right-0 bg-red-600 text-white text-[10px] font-bold py-1 px-2 rounded shadow-lg whitespace-nowrap">
                  ¡Enlace copiado!
                </span>
              )}
            </button>
          </div>

        </div>
      </div>
    </>
  );
};
