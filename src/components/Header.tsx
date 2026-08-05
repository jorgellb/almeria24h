import React, { useState, useEffect } from 'react';
import { Radio, Search, Moon, Sun, X } from 'lucide-react';
import { CATEGORIES } from '../data/newsData';

// El estudio en directo se abre desde el dock inferior y desde la caja de radio
// de la portada, así que la cabecera ya no necesita duplicar ese acceso.
interface HeaderProps {
  onSearchChange: (query: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  isRadioPlaying: boolean;
  onToggleRadio: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  isRadioPlaying,
  onToggleRadio,
}) => {
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const formatted = new Date().toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    setCurrentDateStr(formatted.charAt(0).toUpperCase() + formatted.slice(1));

    // El tema ya lo fijó el script inline del Layout; aquí sólo se lee.
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchChange(searchValue);
  };

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('a24h-theme', next ? 'dark' : 'light');
    } catch {
      /* Modo privado: el tema no persiste, pero sí se aplica. */
    }
  };

  return (
    <header className="w-full bg-[#FAF8F5] dark:bg-zinc-950 transition-colors">
      {/*
        Cabecera en una sola fila: fecha a la izquierda, mancheta centrada y
        acciones a la derecha. Antes eran dos bandas apiladas que se comían
        casi 300px antes de llegar al primer titular.
      */}
      <div className="max-w-7xl mx-auto px-4 py-3 md:py-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <p className="hidden md:block text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
          {currentDateStr}
          <span className="block text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600">
            Edición Almería 24h
          </span>
        </p>

        <a
          href="/"
          onClick={() => onSelectCategory('todas')}
          className="col-start-2 text-center group"
        >
          <h1 className="font-serif-title text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-zinc-950 dark:text-white uppercase leading-none">
            Almería <span className="text-brand-600 dark:text-brand-500">24h</span>
          </h1>
          <span className="block mt-0.5 text-[10px] tracking-[0.2em] font-semibold text-zinc-500 dark:text-zinc-400 uppercase">
            Noticias · 94.177 FM
          </span>
        </a>

        <div className="col-start-3 flex items-center justify-end gap-2">
          <button
            onClick={onToggleRadio}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide transition-colors ${
              isRadioPlaying
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-900 text-white hover:bg-brand-600 dark:bg-zinc-800'
            }`}
            title={isRadioPlaying ? 'Pausar la radio' : 'Escuchar Radio Almería 24h'}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full bg-white ${isRadioPlaying ? 'animate-pulse' : ''}`}
            />
            <Radio className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isRadioPlaying ? 'En directo' : 'Escuchar'}</span>
          </button>

          <button
            onClick={toggleTheme}
            title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="p-2 rounded-full text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Barra de secciones: se queda pegada arriba al hacer scroll. */}
      <nav className="bg-zinc-950 text-white sticky top-0 z-30 border-y border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-2">
          <div className="flex items-center overflow-x-auto no-scrollbar min-w-0 flex-1 text-[11px] md:text-xs font-bold uppercase tracking-wider">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                aria-current={selectedCategory === cat.id ? 'page' : undefined}
                className={`px-3 py-2.5 whitespace-nowrap transition-colors border-b-2 ${
                  selectedCategory === cat.id
                    ? 'border-brand-600 text-white'
                    : 'border-transparent text-zinc-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="shrink-0">
            {!searchOpen ? (
              <button
                onClick={() => setSearchOpen(true)}
                className="p-2 text-zinc-400 hover:text-white transition-colors"
                title="Buscar noticias"
                aria-label="Buscar noticias"
              >
                <Search className="w-4 h-4" />
              </button>
            ) : (
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-1 bg-zinc-800 px-2 py-1 rounded-md my-1">
                <input
                  type="search"
                  placeholder="Buscar…"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none w-28 sm:w-44"
                  autoFocus
                />
                <button type="submit" className="p-1 text-zinc-300 hover:text-white" aria-label="Buscar">
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchValue('');
                    onSearchChange('');
                  }}
                  className="p-1 text-zinc-400 hover:text-white"
                  aria-label="Cerrar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
};
