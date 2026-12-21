import React, { useState, useEffect } from 'react';
import { Zap, ChevronRight, ChevronLeft } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { useMedia } from './tiempo/useMedia';

interface BreakingNewsTickerProps {
  articles: ArticuloEnPortada[];
}

export const BreakingNewsTicker: React.FC<BreakingNewsTickerProps> = ({ articles }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  /*
    El titular no cambia solo mientras se está leyendo o se va a pulsar: con el
    ratón encima o el foco dentro, cambiarlo a los 6 s llevaba a otra noticia
    distinta de la que se quería abrir. Y con «reducir movimiento» no pasa solo
    nunca: se cambia con las flechas.
  */
  const [conRaton, setConRaton] = useState(false);
  const [conFoco, setConFoco] = useState(false);
  const quieto = useMedia('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    if (articles.length <= 1 || conRaton || conFoco || quieto) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % articles.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [articles.length, conRaton, conFoco, quieto]);

  if (articles.length === 0) return null;

  const current = articles[currentIndex];

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % articles.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + articles.length) % articles.length);
  };

  return (
    /*
      Antes era una banda roja a todo lo ancho que competía con la mancheta y
      con el antetítulo de la apertura. Ahora el rojo se limita a la etiqueta.
    */
    // Una región con nombre: entre la cabecera y la portada, el lector de pantalla la anuncia como «Última hora».
    <section aria-label="Última hora" className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60">
      <div
        className="max-w-7xl mx-auto px-4 flex items-center gap-3 text-xs min-h-9 py-1.5"
        onMouseEnter={() => setConRaton(true)}
        onMouseLeave={() => setConRaton(false)}
        onFocus={() => setConFoco(true)}
        onBlur={(e) => {
          // Solo cuando el foco sale de la banda, no al pasar del enlace a una flecha.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setConFoco(false);
        }}
      >
        <div className="flex items-center gap-1.5 shrink-0 font-extrabold uppercase tracking-wider text-brand-600 dark:text-brand-500">
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span className="hidden sm:inline">Última hora</span>
        </div>

        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700 shrink-0" />

        {/*
          Enlace y no botón: es la última hora, y quien la pulsa quiere leerla
          entera. Además así funciona abrir en otra pestaña, y el buscador
          sigue el enlace.
        */}
        {/*
          El titular va ENTERO, también en el móvil, donde ocupa dos o tres
          líneas (21-dic, el director: «los titulares no pueden salir
          cortados»). Para que la página no salte cada seis segundos al cambiar
          de noticia, los cinco titulares se apilan en la misma celda y solo se
          ve el actual: la barra mide lo que el más largo y no se mueve.
        */}
        <a href={current.href ?? `/noticia/${current.slug}`} className="flex-1 min-w-0 grid text-left group">
          {articles.map((articulo, i) => (
            <span
              key={articulo.id}
              aria-hidden={i !== currentIndex || undefined}
              className={`[grid-area:1/1] leading-4 text-zinc-800 dark:text-zinc-200 group-hover:text-brand-600 dark:group-hover:text-brand-500 transition-colors ${
                i === currentIndex ? '' : 'invisible'
              }`}
            >
              <span className="font-semibold uppercase text-zinc-500 dark:text-zinc-400 mr-2 hidden md:inline">
                {articulo.categoryLabel}
              </span>
              {articulo.title}
            </span>
          ))}
        </a>

        <div className="hidden sm:flex items-center gap-0.5 shrink-0 text-zinc-400">
          <span className="font-mono text-[10px] tabular-nums mr-1 text-zinc-500 dark:text-zinc-400">
            {currentIndex + 1}/{articles.length}
          </span>
          <button
            onClick={handlePrev}
            className="p-1 hover:text-zinc-900 dark:hover:text-white transition-colors"
            aria-label="Titular anterior"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleNext}
            className="p-1 hover:text-zinc-900 dark:hover:text-white transition-colors"
            aria-label="Titular siguiente"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
