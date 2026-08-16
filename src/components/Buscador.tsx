import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X, Loader2 } from 'lucide-react';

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
 *     venía.
 *   · Mientras está abierta, la página de detrás no se desplaza.
 */

interface Resultado {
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
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

export const Buscador: React.FC<Props> = ({ abierto, onCerrar }) => {
  const [consulta, setConsulta] = useState('');
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const peticion = useRef<AbortController | null>(null);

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
      const datos = await r.json();
      if (!control.signal.aborted) setResultados(datos.resultados ?? []);
    } catch {
      /* Si la han anulado, no es un fallo: es que ya se escribió otra cosa. */
      if (!control.signal.aborted) setResultados([]);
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
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Buscar en Actualidad Almanzora"
    >
      {/* El velo. Pulsar fuera cierra, que es lo que todo el mundo intenta. */}
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-zinc-950/70 backdrop-blur-sm"
        onClick={onCerrar}
        aria-label="Cerrar la búsqueda"
        tabIndex={-1}
      />

      <div className="relative flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-zinc-900">
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <Search className="h-5 w-5 shrink-0 text-zinc-400" aria-hidden="true" />
          <input
            ref={campo}
            type="search"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            placeholder="Buscar en el diario…"
            className="min-w-0 flex-1 bg-transparent font-news-body text-base text-zinc-900 outline-none placeholder:text-zinc-400 [&::-webkit-search-cancel-button]:appearance-none dark:text-zinc-100"
            /* El navegador no debe sugerir nada encima de los resultados. */
            autoComplete="off"
            spellCheck={false}
          />
          {buscando && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-400" aria-hidden="true" />}
          <button
            type="button"
            onClick={onCerrar}
            className="shrink-0 rounded p-1 text-zinc-400 transition-colors hover:text-zinc-900 dark:hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {consulta.trim().length < 2 ? (
            <p className="px-4 py-10 text-center font-news-body text-sm text-zinc-500">
              Escribe al menos dos letras. Las tildes dan igual.
            </p>
          ) : resultados === null ? (
            <p className="px-4 py-10 text-center font-news-body text-sm text-zinc-500">Buscando…</p>
          ) : resultados.length === 0 ? (
            <p className="px-4 py-10 text-center font-news-body text-sm text-zinc-500">
              Nada para «{consulta.trim()}».
            </p>
          ) : (
            <>
              <p
                className="px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400"
                aria-live="polite"
              >
                {resultados.length} {resultados.length === 1 ? 'resultado' : 'resultados'}
              </p>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {resultados.map((r) => (
                  <li key={r.slug}>
                    <a
                      href={`/entrada/${r.slug}`}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2 font-mono text-[10px] uppercase tracking-wide text-zinc-400">
                          {r.seccion && <span className="text-brand-600 dark:text-brand-500">{r.seccion}</span>}
                          <span>{fechaCorta(r.fecha)}</span>
                        </span>
                        <span className="mt-1 block font-serif-title text-[15px] font-bold leading-snug text-zinc-900 dark:text-zinc-100">
                          {r.titulo}
                        </span>
                        {/* La entradilla va SIN `block`: `line-clamp` necesita
                            `display:-webkit-box` y la utilidad `block` se lo pisaba, así
                            que salía entera y un solo resultado ocupaba media ventana. */}
                        {r.entradilla && (
                          <span className="mt-1 font-news-body text-xs leading-relaxed text-zinc-500 line-clamp-2">
                            {r.entradilla}
                          </span>
                        )}
                      </span>
                      {r.imagen && (
                        <img
                          src={r.imagen}
                          alt=""
                          loading="lazy"
                          className="h-14 w-14 shrink-0 rounded object-cover"
                        />
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
