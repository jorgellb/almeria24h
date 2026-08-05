import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Radio, Sparkles, PhoneCall, Share2, Info, Activity, AlertCircle, RefreshCw } from 'lucide-react';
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);
  const [copiedToast, setCopiedToast] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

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

  // Timer for direct broadcast duration
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlaying && !hasError) {
      timer = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isPlaying, hasError]);

  // Audio Equalizer Canvas animation effect ("mucho rollo")
  useEffect(() => {
    let animationFrameId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barsCount = 24;
    const barWidth = 3;
    const gap = 3;

    const renderVisualizer = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < barsCount; i++) {
        let barHeight = 4;
        if (isPlaying && !hasError && !isLoading) {
          // Dynamic sine + random equalizer bars simulation
          const freq = (i + 1) * 0.4;
          const time = Date.now() * 0.005;
          barHeight = Math.max(4, Math.sin(time + freq) * (canvas.height / 2) + Math.random() * (canvas.height * 0.4));
        }

        const x = i * (barWidth + gap);
        const y = canvas.height - barHeight;

        // Gradient red to gold
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, '#DC2626');
        gradient.addColorStop(0.7, '#EF4444');
        gradient.addColorStop(1, '#F59E0B');

        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      animationFrameId = requestAnimationFrame(renderVisualizer);
    };

    renderVisualizer();

    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, hasError, isLoading]);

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

  const formatTime = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleShareRadio = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`Escucha Radio Almería 24h Noticias en directo: ${RADIO_STATION_INFO.streamUrl}`);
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
      <div class="fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 text-white border-t-2 border-red-700 shadow-2xl backdrop-blur-md transition-all">
        <div class="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          
          {/* Section 1: Station Brand & Now Playing */}
          <div class="flex items-center gap-3 min-w-[240px]">
            {/* Play/Pause Button with Pulsing Effect */}
            <button
              onClick={onTogglePlay}
              disabled={isLoading}
              class={`relative p-3.5 rounded-full transition-all shadow-lg flex items-center justify-center shrink-0 ${
                isPlaying
                  ? 'bg-red-600 text-white hover:bg-red-700 ring-4 ring-red-600/40'
                  : 'bg-zinc-800 text-zinc-100 hover:bg-red-600 hover:text-white'
              }`}
              title={isPlaying ? 'Pausar Radio Almería 24h' : 'Escuchar Radio Almería 24h en Directo'}
            >
              {isLoading ? (
                <RefreshCw class="w-6 h-6 animate-spin text-yellow-400" />
              ) : isPlaying ? (
                <Pause class="w-6 h-6 fill-current" />
              ) : (
                <Play class="w-6 h-6 fill-current ml-0.5" />
              )}

              {/* Pulsing indicator if playing */}
              {isPlaying && !hasError && (
                <span class="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span class="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-500"></span>
                </span>
              )}
            </button>

            {/* Title & Live Metadata */}
            <div class="overflow-hidden">
              <div class="flex items-center gap-2">
                <span class="inline-flex items-center gap-1 bg-red-700 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-xs tracking-wider">
                  <Radio class="w-3 h-3 animate-pulse" /> DIRECTO
                </span>
                <span class="text-xs text-zinc-400 font-mono hidden sm:inline">
                  94.177 FM
                </span>
              </div>
              <h4 class="font-extrabold text-sm sm:text-base text-white tracking-wide truncate mt-0.5">
                Radio Almería 24h Noticias
              </h4>
              <p class="text-xs text-zinc-400 truncate">
                {RADIO_STATION_INFO.currentShow} • <span class="text-yellow-400 font-semibold">{RADIO_STATION_INFO.presenter}</span>
              </p>
            </div>
          </div>

          {/* Section 2: Equalizer Visualizer & Broadcast Timer */}
          <div class="hidden md:flex items-center gap-4 bg-zinc-900/90 px-4 py-2 rounded-xl border border-zinc-800">
            {/* Equalizer Canvas */}
            <div class="flex flex-col items-center">
              <canvas
                ref={canvasRef}
                width={140}
                height={28}
                class="rounded-xs"
              />
              <span class="text-[10px] text-zinc-400 font-mono uppercase tracking-widest mt-0.5">
                ECUALIZADOR EN VIVO
              </span>
            </div>

            <div class="h-8 w-px bg-zinc-800"></div>

            {/* Broadcast Status / Error Alert */}
            {hasError ? (
              <div class="flex items-center gap-1.5 text-xs text-amber-400 font-semibold">
                <AlertCircle class="w-4 h-4 text-amber-400" />
                <span>Stream en reconexión...</span>
              </div>
            ) : (
              <div class="flex flex-col text-right font-mono text-xs">
                <span class="text-red-500 font-extrabold flex items-center justify-end gap-1">
                  <span class="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                  {formatTime(elapsedSeconds)}
                </span>
                <span class="text-[10px] text-zinc-400 uppercase">TIEMPO EN EMISORA</span>
              </div>
            )}
          </div>

          {/* Section 3: Volume Controls & Studio Modal Trigger */}
          <div class="flex items-center gap-3 ml-auto">
            {/* Volume Control */}
            <div class="hidden sm:flex items-center gap-2 bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800">
              <button
                onClick={toggleMute}
                class="text-zinc-400 hover:text-white transition-colors"
                title={isMuted ? 'Desmutear' : 'Mutear'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX class="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 class="w-4 h-4 text-zinc-300" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                class="w-16 md:w-20 accent-red-600 bg-zinc-700 h-1 rounded-lg cursor-pointer"
              />
            </div>

            {/* Studio Info Modal Trigger */}
            <button
              onClick={onOpenStudio}
              class="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold px-3 py-2 rounded-lg border border-zinc-700 transition-colors shadow-xs"
            >
              <Sparkles class="w-3.5 h-3.5 text-yellow-400" />
              <span class="hidden sm:inline">Estudio en Directo</span>
            </button>

            {/* Share Radio Stream */}
            <button
              onClick={handleShareRadio}
              class="p-2 text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg border border-zinc-800 transition-colors relative"
              title="Compartir Emisora"
            >
              <Share2 class="w-4 h-4" />
              {copiedToast && (
                <span class="absolute bottom-full mb-2 right-0 bg-red-600 text-white text-[10px] font-bold py-1 px-2 rounded shadow-lg whitespace-nowrap">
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
