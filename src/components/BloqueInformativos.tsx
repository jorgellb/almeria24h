import React, { useEffect, useState } from 'react';
import { Radio, Play, ArrowRight, Clock } from 'lucide-react';

/**
 * Los informativos, en la portada.
 *
 * Es la banda que dice que esto también es una radio. El archivo tiene 563
 * emisiones y hasta ahora un lector de la portada no sabía siquiera que existía.
 *
 * POR QUÉ NO REPRODUCE AQUÍ. Sería duplicar la lógica de sonido que ya está en
 * la barra de abajo y en la ficha del episodio, y sobre todo tendríamos dos
 * cosas capaces de sonar a la vez en la misma pantalla. Cada pieza lleva a su
 * ficha, que tiene el reproductor bueno; y quien quiera oír el último sin
 * moverse lo tiene a un toque en la barra.
 *
 * SE PIDEN LOS DATOS APARTE y no van en el HTML de la portada: así una avería
 * de la base en esta consulta deja el bloque sin pintar, pero no tumba la
 * portada. Mientras llega no se reserva hueco —un esqueleto gris que a veces no
 * se rellena es peor que nada—, y si no hay episodios no se pinta nada.
 */

interface Emision {
  id: number;
  slug: string;
  titulo: string;
  tipo: 'informativo' | 'agenda' | 'otro';
  duracionS: number | null;
  publicadoEn: string | null;
}

const reloj = (s: number | null) => {
  if (s === null) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

const fecha = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
    : '';

const diaCorto = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : '';

export const BloqueInformativos: React.FC = () => {
  const [emisiones, setEmisiones] = useState<Emision[] | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let vivo = true;
    fetch('/api/podcast/recientes.json?n=7')
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        setEmisiones(d.episodios ?? []);
        setTotal(d.total ?? 0);
      })
      .catch(() => {
        /* Sin emisiones el bloque no se pinta. La portada sigue igual. */
        if (vivo) setEmisiones([]);
      });
    return () => {
      vivo = false;
    };
  }, []);

  if (!emisiones || emisiones.length === 0) return null;

  const [abre, ...resto] = emisiones;

  return (
    <section className="mt-9 overflow-hidden rounded-2xl bg-gradient-to-br from-[#04101f] via-[#0a1f3d] to-[#061529] text-white">
      <div className="p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <Radio className="h-5 w-5 text-brand-500" />
          <h2 className="font-serif-title text-xl font-black sm:text-2xl">
            Radio Actualidad
          </h2>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400">
            105.6 FM
          </span>
          <a
            href="/podcast"
            className="ml-auto flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300 transition-colors hover:text-white"
          >
            El archivo · {total} emisiones
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* La última emisión, con su tamaño */}
          <a href={`/podcast/${abre.slug}`} className="group flex items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-900/40 transition-transform group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-current text-white" />
            </span>
            <span className="min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-brand-400">
                {abre.tipo === 'agenda' ? 'Última agenda' : 'Último informativo'}
              </span>
              <span className="mt-1 block font-serif-title text-xl font-bold leading-tight transition-colors group-hover:text-brand-400 sm:text-2xl">
                {abre.titulo}
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-3 font-mono text-[11px] text-zinc-400">
                <span className="first-letter:uppercase">{fecha(abre.publicadoEn)}</span>
                {reloj(abre.duracionS) && (
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {reloj(abre.duracionS)}
                  </span>
                )}
              </span>
            </span>
          </a>

          {/* Las anteriores, en lista apretada */}
          {resto.length > 0 && (
            <ul className="divide-y divide-white/10 border-t border-white/10 lg:border-t-0">
              {resto.map((e) => (
                <li key={e.id}>
                  <a
                    href={`/podcast/${e.slug}`}
                    className="group flex items-baseline gap-3 py-2"
                  >
                    <span className="w-14 shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                      {diaCorto(e.publicadoEn)}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[10px] uppercase tracking-wider ${
                        e.tipo === 'agenda' ? 'text-emerald-400' : 'text-brand-400'
                      }`}
                    >
                      {e.tipo === 'agenda' ? 'Agenda' : 'Informativo'}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-news-body text-sm text-zinc-200 transition-colors group-hover:text-white">
                      {e.titulo}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                      {reloj(e.duracionS)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
