import React, { useState, useEffect } from 'react';
import { Radio, Search, Moon, Sun, X, Menu, ChevronRight } from 'lucide-react';
import { CATEGORIES } from '../data/newsData';
import { Logo } from './Logo';
import { Tiempo } from './Tiempo';
import { toggleRadio, useRadio } from '../lib/radioStore';

/**
 * Cabecera del diario. La misma en todas las páginas.
 *
 * Antes había dos: ésta en la portada y otra distinta en noticias, secciones y
 * legales. Se separaron solas —logo más pequeño y a un lado, sin fecha, sin el
 * tiempo, sin botón de radio, sin cambio de tema—, así que al abrir una noticia
 * el diario parecía otro. Con un único componente eso no puede volver a pasar.
 *
 * La única diferencia real entre portada e interiores es qué hace el menú: en
 * portada filtra las noticias que ya están cargadas, y en el resto no hay nada
 * que filtrar, así que son enlaces a la sección. Eso se decide con `filtro`.
 */

interface HeaderProps {
  /**
   * Sólo la portada lo pasa. Con él, las secciones y el buscador filtran en el
   * sitio; sin él, las secciones son enlaces y la lupa lleva a la portada.
   */
  filtro?: {
    onSearchChange: (query: string) => void;
    selectedCategory: string;
    onSelectCategory: (cat: string) => void;
  };
  /** Ruta actual, para marcar en el menú la sección en la que se está. */
  rutaActual?: string;
}

export const Header: React.FC<HeaderProps> = ({ filtro, rutaActual = '' }) => {
  const [currentDateStr, setCurrentDateStr] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [isDark, setIsDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  /*
    El estado de la radio se lee del almacén compartido y no llega por props:
    así la cabecera funciona igual colgada de la portada que suelta en una
    ficha de noticia, sin que cada página tenga que cablearlo.
  */
  const { isPlaying } = useRadio();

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
    filtro?.onSearchChange(searchValue);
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

  const secciones = CATEGORIES.map((cat) => ({
    id: cat.id,
    label: cat.label,
    href: cat.href ?? (cat.id === 'todas' ? '/' : `/seccion/${cat.id}`),
    /*
      La Agenda es una página, no un filtro de titulares: aunque estemos en
      portada tiene que navegar. Sin esto, pulsarla filtraría por una categoría
      que no existe y la portada se quedaría en blanco.
    */
    siempreEnlace: Boolean(cat.href),
  }));

  /** En portada manda la categoría elegida; fuera, la dirección de la página. */
  const esActiva = (seccion: (typeof secciones)[number]) =>
    filtro && !seccion.siempreEnlace
      ? filtro.selectedCategory === seccion.id
      : seccion.href === '/'
        ? rutaActual === '/'
        : rutaActual.startsWith(seccion.href);

  const seccionActiva = secciones.find(esActiva);
  const etiquetaActiva = seccionActiva?.label ?? 'Portada';

  /** Clases del menú de escritorio, iguales para el botón y para el enlace. */
  const claseSeccion = (activa: boolean) =>
    `px-3 py-3 whitespace-nowrap transition-colors border-b-2 ${
      activa ? 'border-brand-600 text-white' : 'border-transparent text-zinc-400 hover:text-white'
    }`;

  /*
    py-3 y no py-4. Con nueve secciones sobraba sitio; con la Agenda son diez y
    en un móvil de 667px de alto —un iPhone SE, que sigue habiendo muchos— la
    última quedaba fuera del recorte, sin ningún indicio de que hubiera más. La
    altura de cada fila sigue por encima de los 48px que necesita un dedo.
  */
  const claseSeccionCajon = (activa: boolean) =>
    `w-full flex items-center justify-between py-2.5 border-b border-zinc-900 text-left font-bold uppercase tracking-wide transition-colors ${
      activa ? 'text-brand-500' : 'text-zinc-200 hover:text-white'
    }`;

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
          onClick={() => filtro?.onSelectCategory('todas')}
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
              onClick={toggleRadio}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold uppercase tracking-wide transition-colors ${
                isPlaying
                  ? 'bg-brand-600 text-white'
                  : 'bg-zinc-900 text-white hover:bg-brand-600 dark:bg-zinc-800'
              }`}
              title={isPlaying ? 'Pausar la radio' : 'Escuchar Radio Actualidad'}
            >
              <span className={`w-1.5 h-1.5 rounded-full bg-white ${isPlaying ? 'animate-pulse' : ''}`} />
              <Radio className="w-4 h-4" />
              <span className="hidden sm:inline">{isPlaying ? 'En directo' : 'Escuchar'}</span>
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
            <span className="truncate max-w-[9rem]">{etiquetaActiva}</span>
          </button>

          <div className="hidden md:flex items-center overflow-x-auto no-scrollbar min-w-0 flex-1 text-sm font-bold uppercase tracking-wider">
            {secciones.map((seccion) =>
              filtro && !seccion.siempreEnlace ? (
                <button
                  key={seccion.id}
                  onClick={() => filtro.onSelectCategory(seccion.id)}
                  aria-current={esActiva(seccion) ? 'page' : undefined}
                  className={claseSeccion(esActiva(seccion))}
                >
                  {seccion.label}
                </button>
              ) : (
                <a
                  key={seccion.id}
                  href={seccion.href}
                  aria-current={esActiva(seccion) ? 'page' : undefined}
                  className={claseSeccion(esActiva(seccion))}
                >
                  {seccion.label}
                </a>
              )
            )}
          </div>

          <div className="ml-auto md:ml-0 shrink-0">
            {!filtro ? (
              /*
                El buscador filtra sobre las noticias cargadas en la portada.
                Fuera de ella no hay nada que filtrar, así que la lupa lleva
                allí en vez de desaparecer y dejar el menú a medias.
              */
              <a
                href="/"
                className="block p-2.5 text-zinc-400 hover:text-white transition-colors"
                title="Buscar en portada"
                aria-label="Buscar en portada"
              >
                <Search className="w-5 h-5" />
              </a>
            ) : !searchOpen ? (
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
                    filtro.onSearchChange('');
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

        {/*
          El degradado de abajo es la única señal de que la lista sigue. Sin
          él, en una pantalla corta el menú parece acabar donde acaba el
          recorte y nadie desliza para buscar lo que no sabe que existe.
        */}
        <div className="relative flex-1 min-h-0">
          <nav className="h-full overflow-y-auto px-4 py-2">
            {secciones.map((seccion) =>
              filtro && !seccion.siempreEnlace ? (
                <button
                  key={seccion.id}
                  onClick={() => {
                    filtro.onSelectCategory(seccion.id);
                    setMenuOpen(false);
                  }}
                  aria-current={esActiva(seccion) ? 'page' : undefined}
                  className={claseSeccionCajon(esActiva(seccion))}
                >
                  <span className="text-lg">{seccion.label}</span>
                  <ChevronRight className="w-5 h-5 text-zinc-600" />
                </button>
              ) : (
                <a
                  key={seccion.id}
                  href={seccion.href}
                  aria-current={esActiva(seccion) ? 'page' : undefined}
                  className={claseSeccionCajon(esActiva(seccion))}
                >
                  <span className="text-lg">{seccion.label}</span>
                  <ChevronRight className="w-5 h-5 text-zinc-600" />
                </a>
              )
            )}
          </nav>

          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-linear-to-t from-zinc-950 to-transparent"
            aria-hidden="true"
          />
        </div>

          <div className="px-4 py-3 border-t border-zinc-800">
            <button
              onClick={() => {
                toggleRadio();
                setMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-600 text-white font-extrabold uppercase tracking-wide"
            >
              <Radio className="w-5 h-5" />
              {isPlaying ? 'Pausar la radio' : 'Escuchar la radio'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
