import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, MapPin } from 'lucide-react';
import { PUEBLOS } from '../data/categorias';
import { esSeccionActiva } from '../lib/seccionActiva';
import '../styles/menu-pueblos.css';

/**
 * «Noticias» en la barra de escritorio, con sus pueblos (22-dic).
 *
 * Jorge: «en el menú principal hacemos un desplegable super estético con todos
 * los pueblos, como hemos puesto en el menú de móviles, pero que se desplieguen
 * del menú Noticias». El menú del móvil los lleva plegados al final; aquí
 * cuelgan de Noticias en un panel oscuro, como la barra de la que sale: los
 * catorce pueblos con sección, por orden alfabético y en columnas, y a su lado
 * el mapa de la comarca, en el que se ilumina el pueblo que se señala.
 *
 * «Noticias» sigue siendo un enlace a su sección; el panel se abre con la
 * flecha de al lado —con el teclado, con el dedo— o al dejar el ratón encima.
 * Es el patrón de «mostrar y ocultar» de un menú de navegación: el panel va en
 * el documento justo después de la flecha, así que el tabulador entra en él
 * sin trucos; Escape lo cierra y devuelve el foco a la flecha, y se cierra al
 * pulsar fuera o al salir de él con el tabulador.
 *
 * El panel no viaja en el HTML de cada página: los pueblos ya van en el pie de
 * todas (20-dic) y aquí se montan al abrir. El mapa, más pesado, se pide la
 * primera vez que el ratón se acerca.
 */

export interface EntradaDeBarra {
  id: string;
  label: string;
  href: string;
}

const cargarMapa = () => import('./MapaPueblosMenu');
const MapaPueblosMenu = lazy(cargarMapa);

/** Cuánto espera el ratón antes de abrir (para no abrir al cruzar la barra) y antes de cerrar (para no cerrar al bajar en diagonal). */
const ESPERA_ABRIR_MS = 110;
const ESPERA_CERRAR_MS = 260;

interface PanelProps {
  id: string;
  /** La sección de Noticias, para «Toda la actualidad». */
  todas: string;
  rutaActual: string;
  resaltado: string | null;
  onResaltar: (slug: string | null) => void;
  onElegir: (slug: string) => void;
  /** Al pulsar cualquier enlace del panel (con el ratón, el dedo o Intro): el panel se recoge. */
  onIr?: () => void;
  /** Sin mapa en el servidor y en las pruebas: el mapa se pide aparte. */
  conMapa: boolean;
}

export const PanelPueblos: React.FC<PanelProps> = ({ id, todas, rutaActual, resaltado, onResaltar, onElegir, onIr, conMapa }) => {
  const actual = PUEBLOS.find((p) => esSeccionActiva(rutaActual, `/seccion/${p.slug}`))?.slug ?? null;
  const titulo = `${id}-titulo`;
  return (
    <div id={id} data-menu-pueblos className="menu-pueblos">
      <div className="menu-pueblos__marco">
        <div className="menu-pueblos__lista">
          <div className="menu-pueblos__cabeza">
            <p id={titulo} className="menu-pueblos__titulo">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Noticias por pueblo
            </p>
            <a href={todas} className="menu-pueblos__todas" onClick={onIr}>
              Toda la actualidad
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          <ul aria-labelledby={titulo} className="menu-pueblos__pueblos" onPointerLeave={() => onResaltar(null)}>
            {PUEBLOS.map((p) => (
              <li key={p.slug}>
                <a
                  href={`/seccion/${p.slug}`}
                  data-pueblo={p.slug}
                  aria-current={p.slug === actual ? 'page' : undefined}
                  data-resaltado={p.slug === resaltado ? 'si' : undefined}
                  onPointerEnter={() => onResaltar(p.slug)}
                  onFocus={() => onResaltar(p.slug)}
                  onClick={onIr}
                >
                  <span>{p.nombre}</span>
                  <ArrowUpRight className="menu-pueblos__flecha" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
        {conMapa && (
          <div className="menu-pueblos__mapa">
            {/* Mientras llega el mapa, su hueco con su forma: nada salta. */}
            <Suspense fallback={<div aria-hidden="true" className="mapa-pueblos mapa-pueblos--esperando" />}>
              <MapaPueblosMenu resaltado={resaltado} actual={actual} onResaltar={onResaltar} onElegir={onElegir} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
};

interface Props {
  seccion: EntradaDeBarra;
  activa: boolean;
  rutaActual: string;
}

export const NoticiasConPueblos: React.FC<Props> = ({ seccion, activa, rutaActual }) => {
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState<string | null>(null);
  const grupo = useRef<HTMLDivElement>(null);
  const flecha = useRef<HTMLButtonElement>(null);
  /** Abierto con el ratón encima (se cierra al irse) o con la flecha (se queda hasta pulsar fuera). */
  const porRaton = useRef(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = 'menu-pueblos';

  const cerrar = useCallback((devolverFoco = false) => {
    clearTimeout(espera.current);
    setAbierto(false);
    setResaltado(null);
    if (devolverFoco) flecha.current?.focus();
  }, []);

  /* Abierto: Escape cierra y devuelve el foco a la flecha; pulsar fuera, cierra. */
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      cerrar(grupo.current?.contains(document.activeElement) ?? false);
    };
    const alPulsar = (e: PointerEvent) => {
      if (!grupo.current?.contains(e.target as Node)) cerrar();
    };
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('pointerdown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('pointerdown', alPulsar);
    };
  }, [abierto, cerrar]);

  useEffect(() => () => clearTimeout(espera.current), []);

  const alEntrar = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    void cargarMapa();
    clearTimeout(espera.current);
    if (abierto) return;
    espera.current = setTimeout(() => {
      porRaton.current = true;
      setAbierto(true);
    }, ESPERA_ABRIR_MS);
  };

  const alSalir = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(espera.current);
    if (abierto && porRaton.current) espera.current = setTimeout(() => cerrar(), ESPERA_CERRAR_MS);
  };

  const alPulsarFlecha = () => {
    clearTimeout(espera.current);
    /* Abierto con el ratón encima, el clic lo deja fijo en vez de cerrarlo: es lo que se esperaba al pulsar. */
    if (abierto && porRaton.current) {
      porRaton.current = false;
      return;
    }
    porRaton.current = false;
    if (abierto) cerrar();
    else {
      void cargarMapa();
      setAbierto(true);
    }
  };

  /* Pulsar un pueblo en el mapa es pulsar su enlace: así navega como cualquier otro enlace del diario. */
  const elegir = useCallback((slug: string) => {
    grupo.current?.querySelector<HTMLAnchorElement>(`[data-menu-pueblos] a[data-pueblo="${slug}"]`)?.click();
  }, []);

  const marcada = activa || abierto;

  return (
    <div
      ref={grupo}
      data-noticias
      className="menu-noticias"
      onPointerEnter={alEntrar}
      onPointerLeave={alSalir}
      onBlur={(e) => {
        if (abierto && e.relatedTarget && !grupo.current?.contains(e.relatedTarget as Node)) cerrar();
      }}
    >
      <div className={`menu-noticias__pestana${marcada ? ' is-marcada' : ''}`}>
        <a href={seccion.href} aria-current={activa ? 'page' : undefined} className="menu-noticias__enlace">
          {seccion.label}
        </a>
        <button
          ref={flecha}
          type="button"
          aria-expanded={abierto}
          aria-controls={abierto ? id : undefined}
          aria-label="Noticias por pueblo"
          title="Noticias por pueblo"
          onClick={alPulsarFlecha}
          className="menu-noticias__flecha"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {abierto && (
        <PanelPueblos
          id={id}
          todas={seccion.href}
          rutaActual={rutaActual}
          resaltado={resaltado}
          onResaltar={setResaltado}
          onElegir={elegir}
          onIr={() => cerrar()}
          conMapa
        />
      )}
    </div>
  );
};
