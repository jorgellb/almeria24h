import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useFocoAtrapado } from '../lib/focoModal';
import { propsDeFoto } from '../lib/fotos';

/**
 * El buscador del diario, en ventana emergente.
 *
 * Vive en la cabecera, así que funciona en TODAS las páginas: la portada, las
 * secciones, la ficha de una noticia, la agenda y el tiempo. Antes filtraba en
 * el navegador las noticias que la portada tenía cargadas, y fuera de ella la
 * lupa era un enlace a la portada porque no había nada que filtrar.
 *
 * Busca contra /api/buscar.json, que recorre el archivo entero y pliega los
 * acentos: «mojacar» encuentra Mojácar y «Mojácar» encuentra los titulares
 * donde alguien no puso la tilde.
 *
 * Detalles que hacen que se use sin pensar:
 *
 *   · Se escribe y busca solo, con un respiro de 250 ms para no lanzar una
 *     consulta por tecla.
 *   · Cada búsqueda anula la anterior. Sin eso, una respuesta lenta de
 *     «moja» podía llegar DESPUÉS de la de «mojacar» y pisar los resultados
 *     buenos con los viejos.
 *   · Esc cierra, y al cerrar se devuelve el foco a la lupa, que es de donde
 *     venía (lo hace la cabecera). Mientras está abierta, el tabulador da la
 *     vuelta dentro de la ventana y no se escapa a la página de detrás.
 *   · Mientras está abierta, la página de detrás no se desplaza.
 */

interface Resultado {
  href?: string;
  slug: string;
  titulo: string;
  entradilla: string | null;
  imagen: string | null;
  fecha: string | null;
  seccion: string | null;
}

interface Props {
  abierto: boolean;
  onCerrar: () => void;
}

const RESPIRO_MS = 250;

const fechaCorta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' }) : '';

export const Buscador: React.FC<Props> = ({ abierto, onCerrar }) => {
  const [consulta, setConsulta] = useState('');
  const [resultados, setResultados] = useState<Resultado[] | 'fallo' | null>(null);
  const [buscando, setBuscando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const ventana = useRef<HTMLDivElement>(null);
  const peticion = useRef<AbortController | null>(null);

  useFocoAtrapado(ventana, abierto);

  /* Al abrir: el foco al campo. Al cerrar: se limpia, para que la próxima vez
     no aparezca la búsqueda de la vez anterior. */
  useEffect(() => {
    if (abierto) {
      const t = setTimeout(() => campo.current?.focus(), 30);
      return () => clearTimeout(t);
    }
    setConsulta('');
    setResultados(null);
    setBuscando(false);
    peticion.current?.abort();
  }, [abierto]);

  /* Esc cierra desde donde sea, aunque el foco esté en un resultado. */
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [abierto, onCerrar]);

  /* La página de detrás se queda quieta mientras la ventana está abierta. */
  useEffect(() => {
    if (!abierto) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, [abierto]);

  const buscar = useCallback(async (texto: string) => {
    peticion.current?.abort();
    if (texto.trim().length < 2) {
      setResultados(null);
      setBuscando(false);
      return;
    }
    const control = new AbortController();
    peticion.current = control;
    setBuscando(true);
    try {
      const r = await fetch(`/api/buscar.json?q=${encodeURIComponent(texto.trim())}`, {
        signal: control.signal,
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const datos = await r.json();
      if (!control.signal.aborted) setResultados(datos.resultados ?? []);
    } catch {
      /*
        Si la han anulado, no es un fallo: es que ya se escribió otra cosa. Y si
        ha fallado se dice: con la lista vacía salía «Nada para…» y el lector se
        iba creyendo que el diario no había publicado nada de eso.
      */
      if (!control.signal.aborted) setResultados('fallo');
    } finally {
      if (!control.signal.aborted) setBuscando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void buscar(consulta), RESPIRO_MS);
    return () => clearTimeout(t);
  }, [consulta, buscar]);

  if (!abierto) return null;

  return (
    <div
      ref={ventana}
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[8vh] sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Buscar en Actualidad Almanzora"
    >
      {/* El velo. Pulsar fuera cierra, que es lo que todo el mundo intenta. */}
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-zinc-950/75 backdrop-blur-md"
        onClick={onCerrar}
        aria-label="Cerrar la búsqueda"
        tabIndex={-1}
      />

      {/*
        MÁS ANCHO: de 672 a 768 píxeles.

        Cada resultado lleva sección, fecha, titular, entradilla y miniatura. A
        672 los titulares se partían en tres líneas y la entradilla no cabía
        entera; con 768 la fila respira y se ven más resultados sin desplazarse.
      */}
      <div className="relative flex max-h-[78vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-white shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] dark:bg-zinc-900">
        {/* ---------- la caja de escribir ---------- */}
        <div className="relative flex items-center gap-3.5 px-5 py-4 sm:px-6 sm:py-5">
          <Search className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-500" aria-hidden="true" />
          <input
            ref={campo}
            type="search"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            placeholder="Buscar en el diario…"
            aria-label="Buscar en el diario"
            className="min-w-0 flex-1 bg-transparent font-serif-title text-xl font-bold text-zinc-900 outline-none placeholder:font-news-body placeholder:font-normal placeholder:text-zinc-500 [&::-webkit-search-cancel-button]:appearance-none dark:text-zinc-100 sm:text-2xl"
            /* El navegador no debe sugerir nada encima de los resultados. */
            autoComplete="off"
            spellCheck={false}
          />
          {consulta && (
            <button
              type="button"
              onClick={() => setConsulta('')}
              className="shrink-0 rounded-full p-1 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
              aria-label="Borrar lo escrito"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {/*
            El aviso de que está buscando es una LÍNEA que corre por debajo del
            campo, no una ruedecita al lado del texto. Ahí molestaba: aparecía y
            desaparecía junto a lo que se está escribiendo, y el ojo la seguía.
          */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden bg-zinc-200 dark:bg-zinc-800"
          >
            {buscando && (
              <span className="block h-full w-1/3 animate-[buscando_1.1s_ease-in-out_infinite] bg-brand-600" />
            )}
          </span>
        </div>

        {/* ---------- los resultados ---------- */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {consulta.trim().length < 2 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-news-body text-sm text-zinc-600 dark:text-zinc-400">
                Escribe al menos dos letras.
              </p>
              <p className="mt-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Las tildes dan igual
              </p>
            </div>
          ) : resultados === null ? (
            <p className="px-6 py-12 text-center font-news-body text-sm text-zinc-600 dark:text-zinc-400">Buscando…</p>
          ) : resultados === 'fallo' ? (
            <div className="px-6 py-12 text-center" role="alert">
              <p className="font-serif-title text-lg font-bold text-zinc-900 dark:text-zinc-100">
                No se ha podido buscar
              </p>
              <button
                type="button"
                onClick={() => {
                  setResultados(null);
                  void buscar(consulta);
                }}
                className="mt-3 rounded-full border border-zinc-300 px-4 py-1.5 font-news-body text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                Buscar otra vez
              </button>
            </div>
          ) : resultados.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-serif-title text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Nada para «{consulta.trim()}»
              </p>
              <p className="mt-1.5 font-news-body text-sm text-zinc-600 dark:text-zinc-400">
                Prueba con una palabra más corta o con el nombre de un pueblo.
              </p>
            </div>
          ) : (
            <>
              <p
                className="border-b border-zinc-100 px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600 sm:px-6 dark:text-zinc-400 dark:border-zinc-800"
                aria-live="polite"
              >
                {resultados.length} {resultados.length === 1 ? 'resultado' : 'resultados'}
              </p>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {resultados.map((r) => (
                  <li key={r.slug}>
                    <a
                      href={r.href ?? `/entrada/${r.slug}`}
                      className="group flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-zinc-50 sm:px-6 dark:hover:bg-zinc-800/60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2 font-mono text-[10px] uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                          {r.seccion && <span className="text-brand-600 dark:text-brand-500">{r.seccion}</span>}
                          <span>{fechaCorta(r.fecha)}</span>
                        </span>
                        <span className="mt-1 block font-serif-title text-base font-bold leading-snug text-zinc-900 transition-colors group-hover:text-brand-600 dark:text-zinc-100 dark:group-hover:text-brand-500">
                          {r.titulo}
                        </span>
                        {/* La entradilla va SIN `block`: `line-clamp` necesita
                            `display:-webkit-box` y la utilidad `block` se lo pisaba, así
                            que salía entera y un solo resultado ocupaba media ventana. */}
                        {r.entradilla && (
                          <span className="mt-1 font-news-body text-xs leading-relaxed text-zinc-600 line-clamp-2 dark:text-zinc-400">
                            {r.entradilla}
                          </span>
                        )}
                      </span>
                      {r.imagen && (
                        <img
                          src={r.imagen} {...propsDeFoto(r.imagen, '120px')}
                          alt=""
                          loading="lazy"
                          className="h-16 w-16 shrink-0 rounded-lg object-cover object-[center_38%]"
                        />
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/*
          El pie con el atajo. Cuesta una línea y ahorra el gesto de buscar la
          equis con el ratón, que es lo que hace quien no sabe que Esc cierra.
        */}
        <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-2.5 font-mono text-[10px] uppercase tracking-wider text-zinc-600 sm:px-6 dark:text-zinc-400 dark:border-zinc-800">
          <span>Actualidad Almanzora</span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-zinc-300 px-1.5 py-0.5 text-[9px] dark:border-zinc-700">Esc</kbd>
            cerrar
          </span>
        </div>
      </div>
    </div>
  );
};

