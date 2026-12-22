import React, { useState, useEffect, useRef } from 'react';
import { Radio, Search, Moon, Sun, Menu } from 'lucide-react';
import { Buscador } from './Buscador';
import { CATEGORIES, type EntradaDeMenu } from '../data/newsData';
import { Logo } from './Logo';
import { MenuMovil } from './MenuMovil';
import { NoticiasConPueblos } from './PueblosDesplegable';
import { OrejaTiempo, PildoraTiempo, useTiempoCabecera } from './Tiempo';
import { IndicativoRadio } from './IndicativoRadio';
import { toggleRadio, useRadio } from '../lib/radioStore';
import { esSeccionActiva } from '../lib/seccionActiva';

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
  /** El menú, leído de la base por la cabecera. */
  secciones?: EntradaDeMenu[];
  /**
   * Comprobar el menú contra el servidor al cargar.
   *
   * Sólo lo pide la portada, que es estática y lleva incrustado el menú del
   * último despliegue. Las páginas de sección se pintan en el servidor y ya
   * reciben el bueno, así que no tienen nada que comprobar.
   */
  revisarMenu?: boolean;
  /** Ruta actual, para marcar en el menú la sección en la que se está. */
  rutaActual?: string;
}

export const Header: React.FC<HeaderProps> = ({
  rutaActual = '',
  secciones: seccionesDelServidor,
  revisarMenu,
}) => {
  /*
    El menú del despliegue, y su corrección si alguien lo ha tocado desde el
    panel. Empieza con el que vino incrustado para que no haya parpadeo: en la
    inmensa mayoría de las visitas ya es el correcto y no se mueve nada.
  */
  const [menuVivo, setMenuVivo] = useState<EntradaDeMenu[] | null>(null);

  useEffect(() => {
    if (!revisarMenu) return;
    let vivo = true;
    fetch('/api/menu.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo || !d?.menu) return;
        /* Sólo se toca si de verdad ha cambiado, para no repintar por gusto. */
        const igual = JSON.stringify(d.menu) === JSON.stringify(seccionesDelServidor);
        if (!igual) setMenuVivo(d.menu);
      })
      .catch(() => {
        /* Si falla, se queda el del despliegue, que es perfectamente válido. */
      });
    return () => {
      vivo = false;
    };
  }, [revisarMenu, seccionesDelServidor]);

  const [currentDateStr, setCurrentDateStr] = useState('');
  /* La fecha corta, para la tableta: en su columna la larga partía en dos líneas. */
  const [fechaCorta, setFechaCorta] = useState('');
  /* Un solo pedido para la oreja del tiempo (escritorio y tableta) y la píldora del móvil. */
  const { tiempo, recien, reloj } = useTiempoCabecera();
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  /* Para devolver el foco a la lupa al cerrar: quien navega con el teclado
     tiene que volver a donde estaba, no al principio de la página. */
  const lupa = useRef<HTMLButtonElement>(null);
  const [isDark, setIsDark] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  /* Al cerrar el menú del móvil el foco vuelve a su botón, como con la lupa. */
  const botonMenu = useRef<HTMLButtonElement>(null);

  /* ¿Sobra menú por la derecha? Lo dice el propio carril, no una suposición. */
  const carril = useRef<HTMLDivElement>(null);
  const [desbordado, setDesbordado] = useState(false);

  useEffect(() => {
    const c = carril.current;
    if (!c) return;
    const mirar = () => setDesbordado(c.scrollWidth > c.clientWidth + 4);
    mirar();
    /* Un `ResizeObserver` en vez de depender de la lista de secciones: así
       vale igual cuando cambia el ancho de la ventana que cuando el menú se
       rellena más tarde, sin tener que acertar con las dependencias. */
    const ojo = new ResizeObserver(mirar);
    ojo.observe(c);
    window.addEventListener('resize', mirar);
    return () => {
      ojo.disconnect();
      window.removeEventListener('resize', mirar);
    };
  }, []);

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
      // La fecha de hoy en Almería, aunque el lector esté en otra zona.
      timeZone: 'Europe/Madrid',
    });
    // oxlint-disable-next-line react/set-state-in-effect -- la fecha es la del navegador al abrir: la página puede venir de la caché de ayer
    setCurrentDateStr(formatted.charAt(0).toUpperCase() + formatted.slice(1));
    const corta = new Date().toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Madrid',
    });
    setFechaCorta(corta.charAt(0).toUpperCase() + corta.slice(1));
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  /* El bloqueo del scroll de detrás, Escape y el foco los lleva el propio MenuMovil. */
  const cerrarMenu = () => {
    setMenuOpen(false);
    botonMenu.current?.focus();
  };

  const buscarDesdeElMenu = () => {
    setMenuOpen(false);
    setBuscadorAbierto(true);
  };

  const cerrarBuscador = () => {
    setBuscadorAbierto(false);
    lupa.current?.focus();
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

  /* El menú llega armado desde el servidor, leído de la tabla de categorías.
     Si no llega —la consulta falló— se tira de la lista de respaldo. */
  const delMenu: EntradaDeMenu[] =
    menuVivo ??
    seccionesDelServidor ??
    CATEGORIES.map((cat) => ({
      id: cat.id,
      label: cat.label,
      href: cat.href ?? (cat.id === 'todas' ? '/' : `/seccion/${cat.id}`),
    }));

  const secciones = delMenu.map((cat) => ({
    id: cat.id,
    label: cat.label,
    href: cat.href,
    /*
      Todas navegan, también desde la portada.

      Antes, en portada filtraban en memoria lo que ya estaba cargado, y sólo la
      Agenda navegaba —porque filtrar por ella dejaba la portada en blanco—. Ese
      mismo problema acabó alcanzando al resto: la portada trae una ventana de
      las 120 piezas más recientes y cada una lleva una sola categoría, así que
      al filtrar por una sección tranquila no encontraba nada y salía «No hay
      noticias que coincidan». Una ventana de 120 no puede responder por 1507
      piezas repartidas en 39 secciones; la página de sección sí, porque va a la
      base a buscarlas.
    */
    siempreEnlace: true,
  }));

  /** La sección activa es la de la dirección: ya no hay filtrado en memoria. */
  const esActiva = (seccion: { href: string }) => esSeccionActiva(rutaActual, seccion.href);

  /*
    Noticias, con sus pueblos (22-dic): si el gestor la pone la primera, sale del
    carril y cuelga de ella el desplegable de los pueblos. Tiene que estar fuera:
    el carril se desliza de lado y recortaría el panel. Si el gestor la quita o la
    mueve, la barra queda como antes.
  */
  const [primera, ...siguientes] = secciones;
  const conPueblos = primera?.href === '/seccion/noticias';
  const enCarril = conPueblos ? siguientes : secciones;

  const seccionActiva = secciones.find(esActiva);
  const etiquetaActiva = seccionActiva?.label ?? 'Portada';

  /** Clases del menú de escritorio, iguales para el botón y para el enlace. */
  const claseSeccion = (activa: boolean) =>
    `px-3 py-3 whitespace-nowrap transition-colors border-b-2 ${
      activa ? 'border-brand-600 text-white' : 'border-transparent text-zinc-400 hover:text-white'
    }`;

  return (
    <header className="w-full bg-[#FAF8F5] dark:bg-zinc-950 transition-colors">
      <div className="max-w-7xl mx-auto px-4 py-3 md:py-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/*
          Fecha y tiempo en columna, no anidados: un <span> con display:flex
          dentro de un <p> heredaba el interlineado del párrafo y dejaba el
          icono descolgado respecto a la línea de la fecha.

          El alto de la columna, reservado: la fecha y el tiempo llegan después de
          pintarse la página y, sin reserva, la cabecera crecía unos 20 px y todo
          lo de debajo saltaba (en cada carga y en cada cambio de página). Son la
          fecha (16) + el hueco (8) + la oreja del tiempo (62 en tableta, 66 en
          escritorio): todos sus renglones tienen el alto fijado, no dependen de
          la letra.
        */}
        <div className="hidden md:flex flex-col items-start gap-2 min-w-0 md:min-h-[86px] lg:min-h-[90px]">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
            <span className="lg:hidden">{fechaCorta}</span>
            <span className="hidden lg:inline">{currentDateStr}</span>
          </span>
          {tiempo && <OrejaTiempo tiempo={tiempo} recien={recien} reloj={reloj} />}
        </div>

        <a
          href="/"
          className="col-start-2 flex flex-col items-center"
          aria-label="Actualidad Almanzora — ir a portada"
        >
          <Logo />
        </a>

        {/*
          El indicativo va debajo del botón de radio, no bajo el logo: junto al
          «En directo» se lee como lo que es —dónde sintonizar la emisora— y no
          como un subtítulo del cabecero.

          La oreja es un bloque del ancho de la fila del botón y la luna, y la
          marca va de un borde al otro (22-dic): en escritorio, con «Escuchar»
          escrito, la marca quedaba más estrecha que la fila y, pegada a la
          derecha, parecía de la luna y no del botón.
        */}
        <div className="col-start-3 grid justify-self-end justify-items-stretch gap-1 md:gap-1.5">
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
              {/* Las dos palabras en la misma celda, una invisible: el botón mide siempre lo de «En directo» y nada se mueve al encender. */}
              <span className="hidden justify-items-center sm:grid">
                <span className={`[grid-area:1/1] ${isPlaying ? 'invisible' : ''}`}>Escuchar</span>
                <span className={`[grid-area:1/1] ${isPlaying ? '' : 'invisible'}`}>En directo</span>
              </span>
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

          <IndicativoRadio sonando={isPlaying} />
        </div>
      </div>

      <nav aria-label="Secciones" className="bg-zinc-950 text-white sticky top-0 z-30 border-y border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-2">

          {/*
            En móvil el scroll horizontal escondía 6 de las 9 secciones y no
            había forma de saber que estaban ahí. Se sustituye por un botón
            que abre el listado completo.
          */}
          <button
            ref={botonMenu}
            onClick={() => setMenuOpen(true)}
            className="md:hidden flex min-w-0 items-center gap-2 py-3 pr-3 font-bold uppercase tracking-wider text-sm"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            {/* El nombre empieza por la sección que se ve («Portada: abrir el menú…»), para quien maneja la web con la voz. */}
            <span className="truncate max-w-[9rem]">{etiquetaActiva}</span>
            <span className="sr-only">: abrir el menú de secciones</span>
          </button>

          {/*
            EL MENÚ SE DESBORDA Y NADIE LO SABÍA.

            Lleva `overflow-x-auto no-scrollbar`, así que las últimas entradas siguen
            ahí pero hay que arrastrar para verlas y no había NINGUNA señal de que
            existieran: en un portátil de 1.440 px, «Tiempo» se perdía sin más.

            El degradado del borde derecho es esa señal, y sólo sale cuando de verdad
            sobra menú: si cupiera entero, un degradado fijo sería una mancha sin
            motivo. Por eso se mide en el navegador, al montar y al redimensionar.
          */}
          {conPueblos && <NoticiasConPueblos seccion={primera} activa={esActiva(primera)} rutaActual={rutaActual} />}

          <div className="relative hidden min-w-0 flex-1 md:block">
            {desbordado && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-zinc-950 to-transparent"
              />
            )}
            <div
              ref={carril}
              className="flex items-center overflow-x-auto no-scrollbar text-sm font-bold uppercase tracking-wider"
            >
            {enCarril.map((seccion) => (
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
          </div>

          <div className="ml-auto md:ml-0 shrink-0 flex items-center gap-1">
            {tiempo && <PildoraTiempo tiempo={tiempo} reloj={reloj} />}
            {/*
              La lupa abre la ventana de búsqueda, y lo hace en TODAS las
              páginas. Antes el buscador filtraba las noticias que la portada
              tenía cargadas, así que fuera de ella no había nada que filtrar y
              la lupa se limitaba a llevar a la portada: quien quería buscar
              desde una noticia o desde una sección tenía que volver atrás y
              empezar de nuevo.
            */}
            <button
              ref={lupa}
              onClick={() => setBuscadorAbierto(true)}
              className="p-2.5 text-zinc-400 hover:text-white transition-colors"
              aria-label="Buscar en el diario"
              title="Buscar en el diario"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* El menú del móvil, «En antena»: el relieve con la torre arriba y las secciones al alcance del pulgar. */}
      {menuOpen && (
        <MenuMovil
          entradas={secciones}
          esActiva={esActiva}
          tiempo={tiempo}
          onCerrar={cerrarMenu}
          onBuscar={buscarDesdeElMenu}
        />
      )}

      {/* La ventana de búsqueda. Vive en la cabecera, así que está en todas
          las páginas del diario. */}
      <Buscador abierto={buscadorAbierto} onCerrar={cerrarBuscador} />
    </header>
  );
};
