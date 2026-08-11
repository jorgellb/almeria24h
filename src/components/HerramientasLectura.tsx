import React, { useCallback, useEffect, useState } from 'react';
import { Headphones, Minus, Pause, Play, Plus, Square, Type } from 'lucide-react';
import { elegirVoz, frasear, useLocutor, type TrozoVoz } from '../lib/voz';

/**
 * Barra de lectura de la noticia: tamaño de letra y escucha en voz alta.
 *
 * No recibe el texto por props. Lo saca del propio HTML ya pintado, así que
 * vale igual para una noticia ingerida (párrafos sueltos) y para una entrada
 * escrita en el panel (HTML con títulos, listas y citas), sin duplicar el
 * contenido en el JavaScript que se descarga.
 *
 * La locución la pone `lib/voz`, compartida con el Modo Servicio: dos voces
 * distintas en la misma página se notarían enseguida.
 */

const TAMANOS = ['normal', 'grande', 'enorme'] as const;
type Tamano = (typeof TAMANOS)[number];

const CLAVE_TAMANO = 'a24h:tamano-lectura';

/** Elementos que se leen. El resto —pies de foto, anuncios— se salta. */
const LEIBLES = 'p, h2, h3, h4, li, blockquote';

interface Props {
  /** Titular, que se lee antes del cuerpo. */
  titulo: string;
  /** Id del contenedor del texto. */
  objetivo?: string;
}

export const HerramientasLectura: React.FC<Props> = ({
  titulo,
  objetivo = 'cuerpo-lectura',
}) => {
  const [tamano, setTamano] = useState<Tamano>('normal');
  const { estado, progreso, voces, soportado, hablar, alternarPausa, parar } = useLocutor();

  /* ---------------- tamaño de letra ---------------- */

  const aplicarTamano = useCallback(
    (nuevo: Tamano) => {
      const caja = document.getElementById(objetivo);
      if (caja) caja.dataset.tamano = nuevo;
      setTamano(nuevo);
      try {
        localStorage.setItem(CLAVE_TAMANO, nuevo);
      } catch {
        // Navegación privada con almacenamiento bloqueado: no es motivo para
        // que el botón deje de funcionar en esta página.
      }
    },
    [objetivo]
  );

  useEffect(() => {
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE_TAMANO);
    } catch {
      /* ignorado */
    }
    if (guardado && (TAMANOS as readonly string[]).includes(guardado)) {
      aplicarTamano(guardado as Tamano);
    }
  }, [aplicarTamano]);

  /* ---------------- escucha ---------------- */

  const empezar = () => hablar(recogerTexto(objetivo, titulo), 'es');

  const voz = elegirVoz(voces, 'es');
  const paso = TAMANOS.indexOf(tamano);

  return (
    <div className="my-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 px-4 py-3">
      {/* --------- tamaño de letra --------- */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          <Type className="w-3.5 h-3.5" />
          Tamaño
        </span>
        <div className="flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden">
          <button
            onClick={() => aplicarTamano(TAMANOS[Math.max(0, paso - 1)])}
            disabled={paso === 0}
            aria-label="Reducir el tamaño de letra"
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          {/* El escalón actual se ve, no hay que adivinarlo. */}
          <span className="px-2 text-xs font-bold tabular-nums text-zinc-500 border-x border-zinc-300 dark:border-zinc-700">
            {paso + 1}/3
          </span>
          <button
            onClick={() => aplicarTamano(TAMANOS[Math.min(TAMANOS.length - 1, paso + 1)])}
            disabled={paso === TAMANOS.length - 1}
            aria-label="Aumentar el tamaño de letra"
            className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <span className="hidden sm:block w-px h-6 bg-zinc-200 dark:bg-zinc-800" />

      {/* --------- escuchar --------- */}
      {!soportado ? (
        <span className="text-xs text-zinc-500">
          Este navegador no puede leer la noticia en voz alta.
        </span>
      ) : (
        <div className="flex items-center gap-2">
          {estado === 'parado' ? (
            <button
              onClick={empezar}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700 transition-colors"
            >
              <Headphones className="w-4 h-4" />
              Escuchar noticia
            </button>
          ) : (
            <>
              <button
                onClick={alternarPausa}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700 transition-colors"
              >
                {estado === 'leyendo' ? (
                  <>
                    <Pause className="w-4 h-4" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" /> Continuar
                  </>
                )}
              </button>
              <button
                onClick={parar}
                aria-label="Detener la lectura"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] tabular-nums text-zinc-500" aria-live="polite">
                {progreso.actual}/{progreso.total}
              </span>
            </>
          )}

          {voz && estado === 'parado' && (
            <span className="hidden md:inline text-[11px] text-zinc-400" title={voz.name}>
              voz: {voz.name.replace(/^Microsoft |^Google /, '').split(/[-(]/)[0].trim()}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- */

/** Texto de la noticia, troceado en frases y ligado a su párrafo. */
function recogerTexto(objetivo: string, titulo: string): TrozoVoz[] {
  const raiz = document.getElementById(objetivo);
  if (!raiz) return [];

  const trozos: TrozoVoz[] = [];
  const añadir = (texto: string, elemento: HTMLElement | null, ultimaDelBloque: boolean) => {
    trozos.push({ texto, elemento, pausa: ultimaDelBloque ? 320 : 0 });
  };

  // El titular primero, con una pausa larga antes del cuerpo.
  if (titulo.trim()) añadir(titulo.trim(), null, true);

  for (const nodo of Array.from(raiz.querySelectorAll<HTMLElement>(LEIBLES))) {
    /*
      Fuera la publicidad y todo lo marcado como decorativo: los anuncios
      llevan la palabra «Publicidad» encima, y leerla en mitad de la noticia
      es lo primero que haría abandonar a quien escucha.
    */
    if (nodo.closest('[aria-hidden="true"], [data-ad-formato], figure')) continue;

    const texto = nodo.textContent?.replace(/\s+/g, ' ').trim();
    if (!texto) continue;

    const frases = frasear(texto);
    frases.forEach((frase, i) => añadir(frase, nodo, i === frases.length - 1));
  }

  return trozos;
}
