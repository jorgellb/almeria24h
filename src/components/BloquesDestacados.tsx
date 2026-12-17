import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { sinFirmaEscrita } from '../lib/firma';
import { BandaEntrevistas } from './BandaEntrevistas';
import { BandaMancomunidad } from './BandaMancomunidad';
import { BandaOpinion } from './BandaOpinion';
import {
  fechaCorta,
  iniciales,
  type BloqueDestacado,
  type PiezaDestacada,
} from '../lib/destacados';
import { propsDeFoto } from '../lib/fotos';

/**
 * Los cuatro bloques con peso editorial propio de la portada.
 *
 * Cada uno lleva su fondo y su maquetación a propósito: el encargo es que se
 * note que son secciones distintas e importantes, y repetir la parrilla de
 * cuatro miniaturas con otro color de título no consigue eso.
 *
 * Las piezas enlazan a su página en vez de abrir el modal: son contenido
 * propio y su ficha es la que tiene que posicionar en Google.
 */

interface BloqueProps {
  bloque: BloqueDestacado;
  piezas: PiezaDestacada[];
}

const sinTildes = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Quita del arranque de la entradilla la firma, cuando el propio texto la
 * repite.
 *
 * Es costumbre en las columnas: el cuerpo empieza con el nombre del autor y un
 * asterisco. Al sacar la entradilla automáticamente, esa firma acababa
 * duplicada justo debajo de la que ya pinta el bloque.
 *
 * Se corta por longitud sólo si el trozo coincide una vez normalizado; si las
 * tildes hacen que no cuadre, se deja como está antes que cortar de más.
 */
/*
  Se exporta porque la sección de Opinión la reutiliza: comparte la maqueta de
  este bloque y arrastraría el mismo defecto —la firma repetida al principio de
  la entradilla— si tuviera su propia copia.
*/
export function sinFirmaDuplicada(entradilla?: string | null, autor?: string | null): string | null {
  if (!entradilla) return entradilla ?? null;
  // La firma escrita con asterisco («ALFONSO GARCÍA*») se quita aunque no
  // coincida con el usuario de WordPress, que en las columnas casi nunca lo hace.
  const limpia = sinFirmaEscrita(entradilla);
  if (!autor) return limpia;

  const texto = limpia.trimStart();
  const firma = autor.trim();
  if (firma.length === 0 || texto.length <= firma.length) return limpia;

  if (sinTildes(texto.slice(0, firma.length)) !== sinTildes(firma)) return limpia;

  return texto.slice(firma.length).replace(/^[\s*·,:;.\-–—]+/, '') || limpia;
}

export const BloqueDestacadoPortada: React.FC<BloqueProps> = ({ bloque, piezas }) => {
  if (piezas.length === 0) {
    /*
      Sin contenido hay dos salidas: no pintar nada —una banda de color con un
      hueco dentro llama la atención sobre lo que falta— o pintar sólo el
      rótulo, que anuncia la sección sin fingir que ya tiene material.
    */
    return bloque.mostrarVacio ? <SoloRotulo bloque={bloque} /> : null;
  }

  switch (bloque.variante) {
    case 'mancomunidad':
      return <BandaMancomunidad bloque={bloque} piezas={piezas} />;
    case 'entrevistas':
      return <BandaEntrevistas bloque={bloque} piezas={piezas} />;
    case 'opinion':
      return <BandaOpinion bloque={bloque} piezas={piezas} />;
    case 'fiestas':
      return <Fiestas bloque={bloque} piezas={piezas} />;
    default:
      return null;
  }
};

/**
 * Banda de sólo rótulo, para una sección anunciada pero todavía sin contenido.
 *
 * Azul liso y tipografía grande: nada de tarjetas vacías ni de «próximamente»,
 * que envejecen mal. Enlaza a su archivo, así que el día que haya material se
 * llega desde aquí.
 */
const SoloRotulo: React.FC<{ bloque: BloqueDestacado }> = ({ bloque }) => (
  <Banda className="bg-brand-600 dark:bg-brand-700 text-white">
    <a href={bloque.enlace ?? `/seccion/${bloque.slug}`} className="group block text-center py-6 sm:py-10">
      {bloque.antetitulo && (
        <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-white/70">
          {bloque.antetitulo}
        </p>
      )}
      <h2 className="mt-2 font-serif-title text-3xl sm:text-5xl font-black leading-[1.05] group-hover:text-white/85 transition-colors">
        {bloque.titulo}
      </h2>
      {bloque.subtitulo && (
        <p className="mt-3 text-sm sm:text-base font-medium tracking-wide text-white/75">
          {bloque.subtitulo}
        </p>
      )}
    </a>
  </Banda>
);

/**
 * Envoltura común.
 *
 * En móvil sale de los márgenes de la columna (-mx-4) para tocar los bordes de
 * la pantalla: una banda de color con franjas blancas a los lados no se lee
 * como una sección, se lee como una tarjeta suelta.
 */
const Banda: React.FC<{
  className: string;
  children: React.ReactNode;
}> = ({ className, children }) => (
  <section className={`-mx-4 sm:mx-0 sm:rounded-2xl overflow-hidden ${className}`}>
    {/* Más margen interior en pantallas grandes: el que servía a 680px de
        ancho se quedaba estrecho al pasar la banda a más de 1000. */}
    <div className="px-4 sm:px-7 lg:px-9 py-7 sm:py-9 lg:py-10">{children}</div>
  </section>
);

/** Cabecera de banda: antetítulo, título, subtítulo y enlace al archivo. */
const CabeceraBanda: React.FC<{
  bloque: BloqueDestacado;
  /** Clases de color, que cambian con el fondo de cada banda. */
  colorAntetitulo: string;
  colorTitulo: string;
  colorSubtitulo: string;
  colorEnlace: string;
  colorLinea: string;
}> = ({ bloque, colorAntetitulo, colorTitulo, colorSubtitulo, colorEnlace, colorLinea }) => (
  <header className={`mb-6 pb-4 border-b ${colorLinea}`}>
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        {bloque.antetitulo && (
          <p className={`text-[11px] font-bold uppercase tracking-[0.3em] ${colorAntetitulo}`}>
            {bloque.antetitulo}
          </p>
        )}
        <h2
          className={`mt-1 font-serif-title text-2xl sm:text-[2.1rem] font-black leading-[1.05] ${colorTitulo}`}
        >
          {bloque.titulo}
        </h2>
        {bloque.subtitulo && (
          <p className={`mt-1.5 text-sm font-medium ${colorSubtitulo}`}>{bloque.subtitulo}</p>
        )}
      </div>

      <a
        href={bloque.enlace ?? `/seccion/${bloque.slug}`}
        className={`shrink-0 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest transition-opacity hover:opacity-70 ${colorEnlace}`}
      >
        Ver todo <ArrowRight className="w-3.5 h-3.5" />
      </a>
    </div>
  </header>
);

/* ------------------------------------------------------------------ */
/* Fiestas — los cuadernillos: degradado cálido y portadas en fila.    */
/* ------------------------------------------------------------------ */

/*
  Solo los cuadernillos del gestor, en su orden (15-dic). Las portadas son
  verticales (4:5) y se pintan enteras: recortadas en cuadrado perdían la
  cabecera del cuadernillo. En el móvil se pasan de lado; desde tableta, en
  rejilla de tres y, en el ordenador, de cinco.
*/
const Fiestas: React.FC<BloqueProps> = ({ bloque, piezas }) => (
  <Banda className="bg-linear-to-br from-amber-500 via-rose-600 to-brand-700 dark:from-amber-800 dark:via-rose-900 dark:to-[#00224d] text-white">
    <CabeceraBanda
      bloque={bloque}
      colorAntetitulo="text-amber-100"
      colorTitulo="text-white"
      colorSubtitulo="text-white/85"
      colorEnlace="text-white"
      colorLinea="border-white/30"
    />

    <ul className="-mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 flex sm:grid sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-2 sm:pb-0">
      {piezas.map((pieza) => (
        <li key={pieza.id} className="snap-start shrink-0 w-[42%] sm:w-auto">
          <PortadaCuadernillo pieza={pieza} />
        </li>
      ))}
    </ul>
  </Banda>
);

const PortadaCuadernillo: React.FC<{ pieza: PiezaDestacada }> = ({ pieza }) => (
  <a
    href={pieza.href}
    target={pieza.nuevaPestana ? '_blank' : undefined}
    rel={pieza.nuevaPestana ? 'noopener' : undefined}
    className="group block"
  >
    <span className="relative block aspect-4/5 overflow-hidden rounded-lg bg-black/25 shadow-lg ring-1 ring-white/20">
      {pieza.imagen ? (
        <img
          src={pieza.imagen} {...propsDeFoto(pieza.imagen, '(min-width: 1024px) 448px, (min-width: 640px) 57vw, 78vw')}
          alt=""
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-white/40">
          <BookOpen className="w-8 h-8" aria-hidden="true" />
        </span>
      )}
    </span>
    <span className="mt-2 block font-serif-title text-[13px] sm:text-sm font-bold leading-snug line-clamp-2 group-hover:underline">
      {pieza.titulo}
    </span>
    {pieza.etiqueta && (
      <span className="mt-0.5 block text-[10px] font-mono uppercase text-white/75">{pieza.etiqueta}</span>
    )}
  </a>
);
