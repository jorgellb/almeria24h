import React, { useState, useEffect } from 'react';
import { Radio, Sun, Wind, Search, Volume2, Calendar, MapPin, Sparkles, Moon, Award } from 'lucide-react';
import { RADIO_STATION_INFO } from '../data/newsData';

interface HeaderProps {
  onOpenRadioStudio: () => void;
  onSearchChange: (query: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  isRadioPlaying: boolean;
  onToggleRadio: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenRadioStudio,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  isRadioPlaying,
  onToggleRadio,
}) => {
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [highContrast, setHighContrast] = useState(false);

  useEffect(() => {
    const now = new Date();
    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    };
    const dateFormatted = now.toLocaleDateString('es-ES', options);
    // Capitalize first letter
    setCurrentDateStr(dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1));
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(searchValue);
  };

  const toggleContrast = () => {
    setHighContrast(!highContrast);
    if (!highContrast) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const categories = [
    { id: 'todas', label: 'PORTADA' },
    { id: 'almeria-capital', label: 'ALMERÍA CAPITAL' },
    { id: 'provincia', label: 'PROVINCIA & ALMANZORA' },
    { id: 'deportes', label: 'UD ALMERÍA' },
    { id: 'cultura', label: 'CULTURA & TAPAS' },
    { id: 'opinion', label: 'OPINIÓN' },
    { id: 'economia', label: 'MAR DE PLÁSTICO' },
  ];

  return (
    <header class="w-full bg-[#FAF8F5] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors border-b border-zinc-300 dark:border-zinc-800">
      {/* Top Utility Bar */}
      <div class="border-b border-zinc-200 dark:border-zinc-800 text-xs py-1.5 px-4 bg-zinc-100/70 dark:bg-zinc-900/80">
        <div class="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-2">
          
          {/* Left: Date & Edition */}
          <div class="flex items-center gap-4 text-zinc-600 dark:text-zinc-400 font-medium">
            <span class="flex items-center gap-1.5">
              <Calendar class="w-3.5 h-3.5 text-red-700 dark:text-red-500" />
              {currentDateStr || 'Miércoles, 5 de Agosto de 2026'}
            </span>
            <span class="hidden md:inline text-zinc-300 dark:text-zinc-700">|</span>
            <span class="hidden md:flex items-center gap-1">
              <MapPin class="w-3.5 h-3.5 text-amber-600" />
              <strong class="text-zinc-800 dark:text-zinc-200">EDICIÓN ALMERÍA 24H</strong>
            </span>
          </div>

          {/* Center: Weather Widget Almería */}
          <div class="hidden lg:flex items-center gap-3 text-zinc-700 dark:text-zinc-300 bg-white/80 dark:bg-zinc-800/80 px-3 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-700 shadow-xs">
            <span class="flex items-center gap-1 font-semibold">
              <Sun class="w-4 h-4 text-amber-500 animate-pulse" />
              Almería Capital: 31°C Sol
            </span>
            <span class="text-zinc-300 dark:text-zinc-600">•</span>
            <span class="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <Wind class="w-3.5 h-3.5" />
              Cabo de Gata: Bandera Verde (24°C Mar)
            </span>
          </div>

          {/* Right: Radio quick play & Contrast */}
          <div class="flex items-center gap-3">
            {/* Quick Radio Button */}
            <button
              onClick={onToggleRadio}
              class={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-xs ${
                isRadioPlaying
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-zinc-900 dark:bg-red-700 text-white hover:bg-red-600'
              }`}
            >
              <Radio class="w-3.5 h-3.5" />
              <span>{isRadioPlaying ? 'EN DIRECTO: ESCUCHANDO' : 'ESCUCHAR RADIO 24H'}</span>
            </button>

            <button
              onClick={onOpenRadioStudio}
              class="hidden sm:flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold underline underline-offset-2"
            >
              <Sparkles class="w-3.5 h-3.5 text-amber-500" />
              Estudio en Directo
            </button>

            <button
              onClick={toggleContrast}
              title="Modo Lectura / Alto Contraste"
              class="p-1 rounded-md text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              <Moon class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Journalistic Masthead (El Mundo Style) */}
      <div class="max-w-7xl mx-auto px-4 py-6 md:py-8 flex flex-col items-center justify-center text-center relative border-b-2 border-zinc-900 dark:border-zinc-100">
        
        {/* Editorial Subheader Badge */}
        <div class="flex items-center justify-center gap-2 mb-2">
          <span class="h-0.5 w-12 bg-red-700"></span>
          <span class="text-[10px] md:text-xs tracking-[0.25em] font-extrabold uppercase text-red-700 dark:text-red-500">
            EL PERIÓDICO Y EMISORA LÍDER DE LA PROVINCIA
          </span>
          <span class="h-0.5 w-12 bg-red-700"></span>
        </div>

        {/* Brand Title */}
        <a href="#" onClick={() => onSelectCategory('todas')} class="group">
          <h1 class="font-serif-title text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-tight text-zinc-950 dark:text-white uppercase leading-none">
            ALMERÍA <span class="text-red-700 dark:text-red-600">24H</span>
          </h1>
          <div class="flex items-center justify-center gap-3 mt-1 text-xs md:text-sm font-headline tracking-[0.2em] font-bold text-zinc-700 dark:text-zinc-300 uppercase">
            <span>NOTICIAS</span>
            <span>•</span>
            <span class="text-red-700 dark:text-red-500 flex items-center gap-1">
              <Radio class="w-4 h-4 inline-block" /> RADIO EN DIRECTO (94.177 FM)
            </span>
          </div>
        </a>

        {/* Radio Banner Badge Header */}
        <div class="mt-4 inline-flex items-center gap-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-1.5 rounded-full text-xs font-semibold text-red-900 dark:text-red-200 shadow-xs">
          <span class="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
          <span>EMISION EN VIVO: <strong>{RADIO_STATION_INFO.currentShow}</strong></span>
          <button 
            onClick={onOpenRadioStudio}
            class="underline hover:text-red-700 ml-1 font-bold text-red-700 dark:text-red-400"
          >
            Ver Parrilla
          </button>
        </div>
      </div>

      {/* Primary Navigation Menu */}
      <nav class="bg-zinc-900 text-white dark:bg-zinc-900 border-t border-b border-zinc-800 sticky top-0 z-30 shadow-md">
        <div class="max-w-7xl mx-auto px-4 flex items-center justify-between">
          {/* Scrollable Categories list */}
          <div class="flex items-center overflow-x-auto no-scrollbar py-1 space-x-1 sm:space-x-2 text-xs md:text-sm font-bold uppercase tracking-wider">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                class={`px-3 py-2 whitespace-nowrap transition-colors border-b-2 ${
                  selectedCategory === cat.id
                    ? 'border-red-600 text-red-500 bg-zinc-800/80'
                    : 'border-transparent text-zinc-300 hover:text-white hover:bg-zinc-800/40'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Search Trigger */}
          <div class="relative py-2 pl-2">
            {!searchOpen ? (
              <button
                onClick={() => setSearchOpen(true)}
                class="p-2 text-zinc-400 hover:text-white transition-colors"
                title="Buscar Noticias"
              >
                <Search class="w-4 h-4" />
              </button>
            ) : (
              <form onSubmit={handleSearchSubmit} class="flex items-center gap-1 bg-zinc-800 px-2 py-1 rounded-md">
                <input
                  type="text"
                  placeholder="Buscar en Almería 24h..."
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  class="bg-transparent text-xs text-white focus:outline-none w-36 sm:w-48"
                  autoFocus
                />
                <button type="submit" class="p-1 text-red-500 hover:text-white">
                  <Search class="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchValue('');
                    onSearchChange('');
                  }}
                  class="p-1 text-zinc-400 hover:text-white text-xs font-bold"
                >
                  ✕
                </button>
              </form>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
};
