import React, { useEffect, useState } from 'react';
import { Play, ArrowRight } from 'lucide-react';

/**
 * Los informativos, en la portada.
 *
 * Es la banda que dice que esto también es una radio. El archivo tiene 563
 * emisiones y hasta ahora un lector de la portada no sabía siquiera que existía.
 *
 * EL DIAL ES EL MOTIVO, y no una forma de onda. Una onda dibujada que no sale
 * del audio sería un gráfico que parece un dato y no lo es; el dial, en cambio,
 * es verdad: la emisora está en el 105.6 y ese número es lo que un oyente busca
 * en el coche. Las marcas están calculadas sobre la escala real de FM —de 88 a
 * 108 MHz—, así que la aguja cae donde caería en una radio de verdad.
 *
 * POR QUÉ NO REPRODUCE AQUÍ. Sería duplicar la lógica de sonido que ya está en
 * la barra de abajo y en la ficha del episodio, y sobre todo dejaría dos cosas
 * capaces de sonar a la vez en la misma pantalla. Cada pieza lleva a su ficha,
 * que tiene el reproductor bueno; y quien quiera oír el último sin moverse lo
 * tiene a un toque en la barra.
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
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : '';

const diaCorto = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : '';

/**
 * El dial de FM.
 *
 * Banda real: de 88 a 108 MHz. La aguja va en el 105.6, que es donde emite, y
 * las marcas se reparten por esa escala. Nada de esto es decorado inventado:
 * si alguien compara con el dial de su coche, cuadra.
 */
const DIAL_DESDE = 88;
const DIAL_HASTA = 108;
const FRECUENCIA = 105.6;
const enDial = (mhz: number) => ((mhz - DIAL_DESDE) / (DIAL_HASTA - DIAL_DESDE)) * 100;

const Dial: React.FC = () => (
  <div className="relative mt-3 h-6 select-none" aria-hidden="true">
    <div className="absolute inset-x-0 top-3 h-px bg-white/15" />
    {Array.from({ length: 41 }, (_, i) => {
      const mhz = DIAL_DESDE + i * 0.5;
      const gorda = Number.isInteger(mhz / 2);
      return (
        <span
          key={mhz}
          className={`absolute top-3 w-px ${gorda ? 'h-2.5 bg-white/30' : 'h-1.5 bg-white/15'}`}
          style={{ left: `${enDial(mhz)}%` }}
        />
      );
    })}
    <span
      className="absolute top-0 h-6 w-0.5 rounded-full bg-brand-500 shadow-[0_0_10px_1px_rgba(77,148,240,0.9)]"
      style={{ left: `${enDial(FRECUENCIA)}%` }}
    />
    <span
      className="absolute top-0 -translate-x-1/2 font-mono text-[10px] font-bold tracking-wider text-brand-400"
      style={{ left: `${enDial(FRECUENCIA)}%`, marginLeft: '1.6rem' }}
    >
      105.6
    </span>
  </div>
);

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
    <section className="mt-9 overflow-hidden rounded-2xl border border-white/10 bg-[#04101f] text-white">
      {/* Cabecera con el dial */}
      <div className="border-b border-white/10 bg-gradient-to-r from-[#0a1f3d] to-[#04101f] px-5 pb-4 pt-5 sm:px-7">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-serif-title text-xl font-black sm:text-2xl">Radio Actualidad</h2>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400">
            Emisión continua · Levante almeriense
          </span>
          <a
            href="/podcast"
            className="ml-auto flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300 transition-colors hover:text-white"
          >
            {total} emisiones en el archivo
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
        <Dial />
      </div>

      <div className="grid items-stretch gap-px bg-white/10 lg:grid-cols-[1fr_1.15fr]">
        {/*
          La última emisión, en su propia superficie.

          Antes era texto suelto en una columna y al lado una lista larga: la
          mitad izquierda quedaba vacía y el bloque parecía descuadrado. Dándole
          panel propio, las dos mitades pesan lo mismo.
        */}
        <a
          href={`/podcast/${abre.slug}`}
          className="group flex flex-col justify-between gap-5 bg-[#061529] p-5 transition-colors hover:bg-[#08203c] sm:p-7"
        >
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-brand-400">
              {abre.tipo === 'agenda' ? 'Última agenda' : 'Último informativo'}
            </span>
            <h3 className="mt-2 font-serif-title text-2xl font-black leading-tight transition-colors group-hover:text-brand-400 sm:text-3xl">
              {abre.titulo}
            </h3>
            <p className="mt-2 font-mono text-[11px] text-zinc-400 first-letter:uppercase">
              {fecha(abre.publicadoEn)}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-600 shadow-lg shadow-brand-900/50 transition-transform group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-current text-white" />
            </span>
            <span className="font-mono text-xs uppercase tracking-wider text-zinc-300">
              Escuchar
              {reloj(abre.duracionS) && (
                <span className="ml-2 text-zinc-500">{reloj(abre.duracionS)}</span>
              )}
            </span>
          </div>
        </a>

        {/* Las anteriores */}
        <ul className="divide-y divide-white/[0.07] bg-[#04101f]">
          {resto.map((e) => (
            <li key={e.id}>
              <a
                href={`/podcast/${e.slug}`}
                className="group flex items-baseline gap-3 px-5 py-2.5 transition-colors hover:bg-white/[0.04] sm:px-7"
              >
                <span className="w-12 shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                  {diaCorto(e.publicadoEn)}
                </span>
                <span
                  className={`w-1 shrink-0 self-stretch rounded-full ${
                    e.tipo === 'agenda' ? 'bg-emerald-500/70' : 'bg-brand-500/70'
                  }`}
                />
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
      </div>
    </section>
  );
};
