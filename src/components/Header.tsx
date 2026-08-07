import React, { useState, useEffect } from 'react';
import { Radio, Search, Moon, Sun, X, Menu, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '../data/newsData';
import { Logo } from './Logo';
import { Tiempo } from './Tiempo';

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
        {/*
          Fecha y tiempo en columna, no anidados: un <span> con display:flex
          dentro de un <p> heredaba el interlineado del párrafo y dejaba el
          icono descolgado respecto a la línea de la fecha.
        */}
        <div className="hidden md:flex flex-col items-start gap-1 min-w-0">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {currentDateStr}
          </span>
          <Tiempo />
        </div>

        <a
          href="/"
          onClick={() => onSelectCategory('todas')}
          className="col-start-2 flex flex-col items-center"
          aria-label="Actualidad Almanzora — ir a portada"
        >
          <Logo />
        </a>

        {/*
          El indicativo va debajo del botón de radio, no bajo el logo: junto al
          «En directo» se lee como lo que es —dónde sintonizar la emisora— y no
          como un subtítulo del cabecero.
        */}
        <div className="col-start-3 flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleRadio}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold uppercase tracking-wide transition-colors ${
                isRadioPlaying
                  ? 'bg-brand-600 text-white'
                  : 'bg-zinc-900 text-white hover:bg-brand-600 dark:bg-zinc-800'
              }`}
              title={isRadioPlaying ? 'Pausar la radio' : 'Escuchar Radio Actualidad'}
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

          <span className="text-[11px] tracking-[0.16em] font-semibold text-zinc-500 dark:text-zinc-400 uppercase whitespace-nowrap">
            Noticias · 105.6 FM
          </span>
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
            <Logo variante="compacto" />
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
