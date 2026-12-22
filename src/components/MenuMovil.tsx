import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Headphones,
  MapPin,
  Pause,
  Play,
  Search,
  Snowflake,
  Sun,
  X,
} from 'lucide-react';
import { Logo } from './Logo';
import { MarcaRadio, useSintonizando } from './MarcaRadio';
import { OndasMaqueta } from './OndasMaqueta';
import type { TiempoCabecera } from './Tiempo';
import { MAQUETA } from '../data/maqueta';
import { PUEBLOS } from '../data/categorias';
import { toggleRadio, useRadio } from '../lib/radioStore';
import {
  capitalizar,
  detalleAgenda,
  detalleInformativo,
  detalleTiempo,
  diaEnAlmeria,
  repartirMenu,
  type ResumenMenu,
} from '../lib/menuMovil';

/**
 * El menú del móvil, «En antena» (propuesta C, elegida por Jorge el 19-dic).
 *
 * Arriba, el Levante en relieve con la torre emitiendo —la misma maqueta y las
 * mismas ondas que la tarjeta de la radio de la portada— y el botón de la radio
 * con la marca de la emisora (22-dic, sin la frecuencia).
 * Abajo, al alcance del pulgar, el buscador, las secciones en botones grandes y
 * las casillas con el dato del día: el próximo acto de la agenda, los grados de
 * ahora y el último informativo. Si las secciones son impares, la Agenda sube a
 * cerrar su fila (22-dic, al salir Actividades) y quedan dos casillas. En un
 * móvil corriente cabe entero sin deslizar.
 *
 * Al final, plegados, los catorce pueblos (20-dic): sus secciones no las
 * enlazaba nada fijo; plegados, el menú sigue cabiendo sin deslizar.
 *
 * Es un diálogo de verdad: el foco entra en la cruz, el tabulador no se escapa a
 * la página de detrás, Escape cierra y la página de detrás no se desliza.
 */

interface EntradaMenu {
  id: string;
  label: string;
  href: string;
}

interface MenuMovilProps {
  /** El menú del gestor, tal cual lo pinta la barra. */
  entradas: EntradaMenu[];
  esActiva: (entrada: EntradaMenu) => boolean;
  /** El de la cabecera: ya está pedido, no se vuelve a pedir. */
  tiempo: TiempoCabecera | null;
  onCerrar: () => void;
  onBuscar: () => void;
}

/*
  El dato de la agenda y de los informativos se pide al abrir el menú, no al
  cargar la página, y se guarda entre aperturas y entre páginas (con el
  ClientRouter la cabecera se vuelve a montar en cada navegación).
*/
const VIGENCIA_MS = 10 * 60_000;
/** El resumen y el día (en Almería) en que llegó, para decir «Hoy» en la agenda. */
interface Guardado {
  resumen: ResumenMenu;
  hoy: string;
  cuando: number;
}
let guardado: Guardado | null = null;
let enCamino: Promise<Guardado | null> | null = null;

function pedirResumen(): Promise<Guardado | null> {
  enCamino ??= fetch('/api/menu-movil.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d: ResumenMenu | null) => {
      if (d) guardado = { resumen: d, hoy: diaEnAlmeria(new Date()), cuando: Date.now() };
      return guardado;
    })
    // Sin dato, las casillas se quedan con su nombre, que es lo que importa.
    .catch(() => guardado)
    .finally(() => {
      enCamino = null;
    });
  return enCamino;
}

const ICONOS_CIELO = { sol: Sun, nubes: Cloud, lluvia: CloudRain, tormenta: CloudLightning, nieve: Snowflake, niebla: CloudFog };

export const MenuMovil: React.FC<MenuMovilProps> = ({ entradas, esActiva, tiempo, onCerrar, onBuscar }) => {
  const { isPlaying } = useRadio();
  const sintonizando = useSintonizando();
  const [llegado, setLlegado] = useState<Guardado | null>(guardado);
  const dialogo = useRef<HTMLDivElement>(null);
  const cruz = useRef<HTMLButtonElement>(null);
  const cerrarRef = useRef(onCerrar);

  useEffect(() => {
    cerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    if (guardado && Date.now() - guardado.cuando < VIGENCIA_MS) return;
    let vivo = true;
    void pedirResumen().then((r) => {
      if (vivo && r) setLlegado(r);
    });
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    cruz.current?.focus();
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrarRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogo.current) return;
      // El botón de los pueblos es un <summary>; lo de dentro de un plegable cerrado no tiene caja y se salta.
      const enfocables = [...dialogo.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary')].filter(
        (el) => el.getClientRects().length > 0
      );
      if (!enfocables.length) return;
      const [primero, ultimo] = [enfocables[0], enfocables[enfocables.length - 1]];
      const activo = document.activeElement;
      const dentro = dialogo.current.contains(activo);
      if (e.shiftKey && (activo === primero || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (activo === ultimo || !dentro)) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      document.body.style.overflow = antes;
    };
  }, []);

  const { secciones, servicios } = repartirMenu(entradas);
  const resumen = llegado?.resumen;

  /** Icono y dato del día de cada casilla de abajo. */
  const casilla = (entrada: EntradaMenu) => {
    if (entrada.href.startsWith('/agenda'))
      return { Icono: CalendarDays, dato: llegado?.resumen.agenda ? detalleAgenda(llegado.resumen.agenda, llegado.hoy) : null };
    if (entrada.href.startsWith('/tiempo'))
      return { Icono: (tiempo && ICONOS_CIELO[tiempo.icono]) || Cloud, dato: detalleTiempo(tiempo) };
    if (entrada.href.startsWith('/podcast'))
      return { Icono: Headphones, dato: resumen?.informativo ? detalleInformativo(resumen.informativo.publicadoEn) : null };
    return { Icono: ArrowUpRight, dato: null };
  };

  return (
    <div
      ref={dialogo}
      data-menu-movil
      role="dialog"
      aria-modal="true"
      aria-label="Menú de secciones"
      className="menu-movil md:hidden"
    >
      <div className="menu-movil__mapa">
        <img data-maqueta src={MAQUETA.imagen} alt="" decoding="async" className="menu-movil__relieve" />
        <OndasMaqueta encendida={isPlaying} />

        <div className="menu-movil__arriba">
          <span data-logo className="menu-movil__logo">
            <Logo variante="compacto" />
          </span>
          <button ref={cruz} type="button" onClick={onCerrar} aria-label="Cerrar el menú" className="menu-movil__cerrar">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <p data-en-antena className="menu-movil__vivo">
          <i aria-hidden="true" />
          {isPlaying ? 'Sonando ahora' : 'En antena'}
        </p>

        {/* Pone o quita la radio sin cerrar el menú: las ondas se aceleran y se ve que suena. */}
        <button
          data-radio-menu
          type="button"
          onClick={toggleRadio}
          aria-label={isPlaying ? 'Pausar la emisión de Radio Actualidad' : 'Encender Radio Actualidad'}
          className="menu-movil__radio"
        >
          <span className="menu-movil__disco" aria-hidden="true">
            {isPlaying ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="ml-1 h-6 w-6" fill="currentColor" />}
          </span>
          <span className="menu-movil__emisora">
            <MarcaRadio variante="menu" sonando={isPlaying} sintonizando={sintonizando} />
            <span className="menu-movil__lema">{isPlaying ? 'Pausar la emisión' : 'Escuchar en directo'}</span>
          </span>
        </button>
      </div>

      <nav aria-label="Secciones" className="menu-movil__cuerpo">
        <button type="button" onClick={onBuscar} className="menu-movil__buscar">
          <Search className="h-5 w-5" aria-hidden="true" />
          Buscar en el diario
        </button>

        <div data-secciones className="menu-movil__secciones">
          {secciones.map((seccion, i) => (
            <a
              key={seccion.id}
              href={seccion.href}
              aria-current={esActiva(seccion) ? 'page' : undefined}
              className="menu-movil__seccion"
              style={{ '--i': i } as React.CSSProperties}
            >
              <span>{capitalizar(seccion.label)}</span>
              <ChevronRight className="menu-movil__flecha" aria-hidden="true" />
            </a>
          ))}
        </div>

        {servicios.length > 0 && (
          <div
            data-servicios
            className="menu-movil__servicios"
            style={{ '--columnas': servicios.length } as React.CSSProperties}
          >
            {servicios.map((servicio, i) => {
              const { Icono, dato } = casilla(servicio);
              return (
                <a
                  key={servicio.id}
                  href={servicio.href}
                  aria-current={esActiva(servicio) ? 'page' : undefined}
                  className="menu-movil__servicio"
                  style={{ '--i': secciones.length + i } as React.CSSProperties}
                >
                  <Icono className="h-5 w-5" aria-hidden="true" />
                  <b>{capitalizar(servicio.label)}</b>
                  {/* El hueco del dato, reservado aunque aún no haya llegado: así no salta nada. */}
                  <span className="menu-movil__dato">{dato ?? '\u00a0'}</span>
                </a>
              );
            })}
          </div>
        )}

        <details
          data-pueblos
          className="menu-movil__pueblos"
          style={{ '--i': secciones.length + servicios.length } as React.CSSProperties}
        >
          <summary>
            <MapPin className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>Noticias por pueblo</span>
            <ChevronDown className="menu-movil__pliegue" aria-hidden="true" />
          </summary>
          <ul className="menu-movil__pueblos-lista">
            {PUEBLOS.map((pueblo) => {
              const href = `/seccion/${pueblo.slug}`;
              return (
                <li key={pueblo.slug}>
                  <a href={href} aria-current={esActiva({ id: pueblo.slug, label: pueblo.nombre, href }) ? 'page' : undefined}>
                    {pueblo.nombre}
                  </a>
                </li>
              );
            })}
          </ul>
        </details>
      </nav>
    </div>
  );
};
