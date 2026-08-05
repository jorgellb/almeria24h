import React, { useState, useEffect } from 'react';
import { Zap, ChevronRight, ChevronLeft } from 'lucide-react';
import { BREAKING_NEWS } from '../data/newsData';

interface BreakingNewsTickerProps {
  onSelectBreaking: (title: string) => void;
}

export const BreakingNewsTicker: React.FC<BreakingNewsTickerProps> = ({ onSelectBreaking }) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % BREAKING_NEWS.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % BREAKING_NEWS.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + BREAKING_NEWS.length) % BREAKING_NEWS.length);
  };

  return (
    <div class="bg-red-700 text-white py-2 px-4 shadow-sm border-b border-red-800">
      <div class="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs md:text-sm">
        
        {/* Left Badge */}
        <div class="flex items-center gap-2 font-extrabold uppercase shrink-0 tracking-wider bg-zinc-950 px-3 py-1 rounded-sm text-white">
          <Zap class="w-4 h-4 text-yellow-400 fill-yellow-400 animate-bounce" />
          <span>ÚLTIMA HORA</span>
        </div>

        {/* Current Breaking Headline */}
        <div class="flex-1 overflow-hidden cursor-pointer group" onClick={() => onSelectBreaking(BREAKING_NEWS[currentIndex])}>
          <p class="font-bold truncate group-hover:underline transition-all flex items-center gap-2">
            <span class="text-yellow-300 font-mono">[{currentIndex + 1}/{BREAKING_NEWS.length}]</span>
            <span>{BREAKING_NEWS[currentIndex]}</span>
          </p>
        </div>

        {/* Controls */}
        <div class="hidden sm:flex items-center gap-1 shrink-0">
          <button
            onClick={handlePrev}
            class="p-1 hover:bg-red-800 rounded transition-colors"
            title="Anterior última hora"
          >
            <ChevronLeft class="w-4 h-4" />
          </button>
          <button
            onClick={handleNext}
            class="p-1 hover:bg-red-800 rounded transition-colors"
            title="Siguiente última hora"
          >
            <ChevronRight class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
