import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, GripVertical, Loader2, Search, X } from 'lucide-react';
import type { Relacionada } from '../../lib/cms/types';

/**
 * Elección a mano de las noticias que cierran una entrada.
 *
 * Busca a la vez entre las noticias ingeridas y las entradas propias. Al
 * elegir una se guarda una copia de su titular, su foto y su fecha, no sólo
 * una referencia: las ingeridas viven en la ingesta, que sólo trae las
 * últimas, y una elegida hoy puede salir de esa ventana en unas semanas. Con
 * la copia el bloque se sigue pintando y el enlace cae al medio de origen.
 *
 * Sin ninguna elegida, la entrada usa las suyas automáticas: quien no quiera
 * ocuparse de esto no tiene que hacer nada.
 */

interface Candidata {
  tipo: 'noticia' | 'entrada';
  slug: string;
  titulo: string;
  seccion: string;
  fecha: string | null;
  imagen: string;
  fuente: string;
  urlOrigen: string | null;
}

interface Props {
  valor: Relacionada[];
  onChange: (relacionadas: Relacionada[]) => void;
  /** Slug de la entrada que se edita, para no ofrecerse a sí misma. */
  slugPropio?: string;
}

const MAXIMO = 8;

export const SelectorRelacionadas: React.FC<Props> = ({ valor, onChange, slugPropio }) => {
  const [candidatas, setCandidatas] = useState<Candidata[] | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/noticias');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? 'No se pudieron cargar las noticias');
      setCandidatas(d.noticias);
    } catch (e) {
      setError((e as Error).message);
      setCandidatas([]);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const elegidas = valor ?? [];
  const yaElegida = (c: Candidata) =>
    elegidas.some((r) => r.tipo === c.tipo && r.slug === c.slug);

  const resultados = useMemo(() => {
    if (!candidatas) return [];
    const q = busqueda.trim().toLowerCase();

    return candidatas
      .filter((c) => !(c.tipo === 'entrada' && c.slug === slugPropio))
      .filter((c) => !yaElegida(c))
      .filter(
        (c) =>
          !q ||
          c.titulo.toLowerCase().includes(q) ||
          c.seccion.toLowerCase().includes(q)
      )
      .slice(0, q ? 30 : 8);
  }, [candidatas, busqueda, elegidas, slugPropio]);

  const anadir = (c: Candidata) => {
    if (elegidas.length >= MAXIMO) return;
    onChange([
      ...elegidas,
      {
        tipo: c.tipo,
        slug: c.slug,
        titulo: c.titulo,
        imagen: c.imagen || null,
        fecha: c.fecha,
        urlOrigen: c.urlOrigen,
      },
    ]);
  };

  const quitar = (indice: number) =>
    onChange(elegidas.filter((_, i) => i !== indice));

  /** Reordena moviendo una posición: el orden es el que verá el lector. */
  const mover = (indice: number, salto: number) => {
    const destino = indice + salto;
    if (destino < 0 || destino >= elegidas.length) return;
    const copia = [...elegidas];
    [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
    onChange(copia);
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <div>
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          Noticias relacionadas
        </h3>
        <p className="mt-1 text-xs text-zinc-500">
          Aparecen al final de la entrada. Si no eliges ninguna, se ponen solas
          las más recientes.
        </p>
      </div>

      {error && (
        <p className="text-xs font-semibold text-red-600">{error}</p>
      )}

      {elegidas.length > 0 && (
        <ol className="space-y-1.5">
          {elegidas.map((r, i) => (
            <li
              key={`${r.tipo}-${r.slug}`}
              className="flex items-center gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 px-2 py-1.5"
            >
              <span className="flex flex-col leading-none text-zinc-400">
                <button
                  type="button"
                  onClick={() => mover(i, -1)}
                  disabled={i === 0}
                  title="Subir"
                  className="hover:text-brand-600 disabled:opacity-30 text-[10px]"
                >
                  ▲
                </button>
                <button
                  type="button"
                  onClick={() => mover(i, 1)}
                  disabled={i === elegidas.length - 1}
                  title="Bajar"
                  className="hover:text-brand-600 disabled:opacity-30 text-[10px]"
                >
                  ▼
                </button>
              </span>

              {r.imagen ? (
                <img
                  src={r.imagen}
                  alt=""
                  className="w-10 h-7 shrink-0 rounded object-cover bg-zinc-200 dark:bg-zinc-800"
                />
              ) : (
                <span className="w-10 h-7 shrink-0 rounded bg-zinc-200 dark:bg-zinc-800" />
              )}

              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold leading-snug line-clamp-2">
                  {r.titulo}
                </span>
                {r.tipo === 'entrada' && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-brand-600">
                    Propia
                  </span>
                )}
              </span>

              <button
                type="button"
                onClick={() => quitar(i)}
                title="Quitar"
                className="shrink-0 p-1 text-zinc-400 hover:text-red-600"
              >
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ol>
      )}

      {elegidas.length >= MAXIMO ? (
        <p className="text-xs text-zinc-500">
          Máximo {MAXIMO}. Quita alguna para añadir otra.
        </p>
      ) : (
        <>
          <label className="relative block">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por título o sección…"
              className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:ring-2 focus:ring-brand-600"
            />
          </label>

          {candidatas === null ? (
            <p className="flex items-center gap-2 text-xs text-zinc-500 py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando…
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
              {resultados.map((c) => (
                <li key={`${c.tipo}-${c.slug}`}>
                  <button
                    type="button"
                    onClick={() => anadir(c)}
                    className="w-full text-left flex items-center gap-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 rounded transition-colors"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0 text-zinc-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs leading-snug line-clamp-2">
                        {c.titulo}
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-zinc-400">
                        {c.tipo === 'entrada' ? 'Propia' : c.seccion}
                      </span>
                    </span>
                  </button>
                </li>
              ))}

              {resultados.length === 0 && (
                <li className="py-3 text-center text-xs text-zinc-400">
                  {busqueda ? `Sin resultados para “${busqueda}”.` : 'Nada que añadir.'}
                </li>
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
};
