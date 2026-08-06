import React, { useState, useEffect } from 'react';
import { Radio, Search, Moon, Sun, X, Menu, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '../data/newsData';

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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const formatted = new Date().toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    setCurrentDateStr(formatted.charAt(0).toUpperCase() + formatted.slice(1));
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  // Con el cajón abierto no debe poder scrollarse la página de detrás.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  // Cerrar con Escape es lo esperable en cualquier panel modal.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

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
      /* Modo privado: se aplica aunque no persista. */
    }
  };

  const pickCategory = (id: string) => {
    onSelectCategory(id);
    setMenuOpen(false);
  };

  const selectedLabel =
    CATEGORIES.find((c) => c.id === selectedCategory)?.label ?? 'Portada';

  return (
    <header className="w-full bg-[#FAF8F5] dark:bg-zinc-950 transition-colors">
      <div className="max-w-7xl mx-auto px-4 py-3 md:py-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <p className="hidden md:block text-xs text-zinc-500 dark:text-zinc-400 font-medium">
          {currentDateStr}
          <span className="block text-[11px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600">
            Edición Almería 24h
          </span>
        </p>

        <a href="/" onClick={() => onSelectCategory('todas')} className="col-start-2 text-center">
          <span className="block font-serif-title text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-zinc-950 dark:text-white uppercase leading-none">
            Almería <span className="text-brand-600 dark:text-brand-500">24h</span>
          </span>
          <span className="block mt-1 text-[11px] tracking-[0.2em] font-semibold text-zinc-500 dark:text-zinc-400 uppercase">
            Noticias · 94.177 FM
          </span>
        </a>

        <div className="col-start-3 flex items-center justify-end gap-2">
          <button
            onClick={onToggleRadio}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold uppercase tracking-wide transition-colors ${
              isRadioPlaying
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-900 text-white hover:bg-brand-600 dark:bg-zinc-800'
            }`}
            title={isRadioPlaying ? 'Pausar la radio' : 'Escuchar Radio Almería 24h'}
          >
            <span className={`w-1.5 h-1.5 rounded-full bg-white ${isRadioPlaying ? 'animate-pulse' : ''}`} />
            <Radio className="w-4 h-4" />
            <span className="hidden sm:inline">{isRadioPlaying ? 'En directo' : 'Escuchar'}</span>
          </button>

          <button
            onClick={toggleTheme}
            title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            className="p-2 rounded-full text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 transition-colors"
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <nav className="bg-zinc-950 text-white sticky top-0 z-30 border-y border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-2">

          {/*
            En móvil el scroll horizontal escondía 6 de las 9 secciones y no
            había forma de saber que estaban ahí. Se sustituye por un botón
            que abre el listado completo.
          */}
          <button
            onClick={() => setMenuOpen(true)}
            className="md:hidden flex items-center gap-2 py-3 pr-3 font-bold uppercase tracking-wider text-sm"
            aria-expanded={menuOpen}
            aria-label="Abrir el menú de secciones"
          >
            <Menu className="w-5 h-5" />
            <span className="truncate max-w-[9rem]">{selectedLabel}</span>
          </button>

          <div className="hidden md:flex items-center overflow-x-auto no-scrollbar min-w-0 flex-1 text-sm font-bold uppercase tracking-wider">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                aria-current={selectedCategory === cat.id ? 'page' : undefined}
                className={`px-3 py-3 whitespace-nowrap transition-colors border-b-2 ${
                  selectedCategory === cat.id
                    ? 'border-brand-600 text-white'
                    : 'border-transparent text-zinc-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="ml-auto md:ml-0 shrink-0">
            {!searchOpen ? (
              <button
                onClick={() => setSearchOpen(true)}
                className="p-2.5 text-zinc-400 hover:text-white transition-colors"
                aria-label="Buscar noticias"
              >
                <Search className="w-5 h-5" />
              </button>
            ) : (
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-1 bg-zinc-800 px-2 py-1.5 rounded-md my-1.5">
                <input
                  type="search"
                  placeholder="Buscar…"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  className="bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none w-32 sm:w-48"
                  autoFocus
                />
                <button type="submit" className="p-1 text-zinc-300 hover:text-white" aria-label="Buscar">
                  <Search className="w-4 h-4" />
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
                  <X className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </nav>

      {/* Cajón de secciones (sólo móvil) */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col bg-zinc-950 text-white">
          <div className="flex items-center justify-between px-4 py-4 border-b border-zinc-800">
            <span className="font-serif-title text-2xl font-black uppercase tracking-tight">
              Almería <span className="text-brand-500">24h</span>
            </span>
            <button
              onClick={() => setMenuOpen(false)}
              className="p-2 text-zinc-400 hover:text-white"
              aria-label="Cerrar el menú"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-4 py-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => pickCategory(cat.id)}
                aria-current={selectedCategory === cat.id ? 'page' : undefined}
                className={`w-full flex items-center justify-between py-4 border-b border-zinc-900 text-left font-bold uppercase tracking-wide transition-colors ${
                  selectedCategory === cat.id
                    ? 'text-brand-500'
                    : 'text-zinc-200 hover:text-white'
                }`}
              >
                <span className="text-lg">{cat.label}</span>
                <ChevronRight className="w-5 h-5 text-zinc-600" />
              </button>
            ))}
          </nav>

          <div className="px-4 py-4 border-t border-zinc-800">
            <button
              onClick={() => {
                onToggleRadio();
                setMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-brand-600 text-white font-extrabold uppercase tracking-wide"
            >
              <Radio className="w-5 h-5" />
              {isRadioPlaying ? 'Pausar la radio' : 'Escuchar la radio'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
