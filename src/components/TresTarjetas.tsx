import React, { useEffect, useState } from 'react';
import { Play, Pause, ArrowRight, Train } from 'lucide-react';
import { useRadio, toggleRadio } from '../lib/radioStore';
import { RADIO_STATION_INFO } from '../data/newsData';

/**
 * La fila de tres, entre la apertura de portada y los bloques de sección.
 *
 * Las tres son la misma pieza de maqueta —mismo alto, mismo radio, mismo ritmo
 * por dentro— y cada una dice una cosa distinta del periódico: una serie de
 * investigación, el archivo sonoro y la emisora en directo. Puestas juntas son
 * el escaparate de lo que este medio es además de una lista de noticias.
 *
 * VAN A LA MISMA ALTURA a propósito, con `items-stretch` y el contenido
 * repartido de arriba abajo: tres tarjetas de altos distintos en una fila
 * horizontal se leen como un error de maqueta, no como una decisión.
 */

/* ------------------------------------------------------------------ */
/* 1. La serie                                                         */

/**
 * «Accidentes de trenes y responsabilidades», de Clemente Flores Montoya.
 *
 * Cinco entregas publicadas entre febrero y marzo de 2026 bajo su propia
 * categoría. No es una noticia suelta: es una investigación por entregas, y en
 * una portada cronológica una serie así se hunde en cuanto pasa una semana.
 * La tarjeta la mantiene a la vista y dice de cuántas partes consta, que es lo
 * que un lector necesita saber para decidir si empieza.
 *
 * El número de entregas y la portada se piden al servidor: escribir «5» aquí
 * dejaría la tarjeta mintiendo el día que se publique la sexta.
 */
interface PiezaSerie {
  slug: string;
  titulo: string;
  autor: string | null;
  imagenUrl: string | null;
}

const SerieTrenes: React.FC<{ piezas: PiezaSerie[] }> = ({ piezas }) => {
  if (piezas.length === 0) return null;
  const conFoto = piezas.find((p) => p.imagenUrl);
  const firma = piezas.find((p) => p.autor)?.autor ?? null;

  return (
    <a
      href="/seccion/accidentes-trenes"
      className="group relative flex min-h-[15rem] flex-col justify-end overflow-hidden rounded-2xl bg-zinc-900 p-5 text-white"
    >
      {conFoto?.imagenUrl && (
        <img
          src={conFoto.imagenUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-[center_35%] opacity-45 transition-transform duration-700 group-hover:scale-105"
        />
      )}
      {/* El velo va de abajo arriba: el texto vive abajo y ahí es donde hace
          falta contraste, no sobre toda la fotografía. */}
      <span className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/75 to-zinc-950/10" />

      <span className="relative">
        <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-amber-400">
          <Train className="h-3.5 w-3.5" />
          Serie · {piezas.length} {piezas.length === 1 ? 'entrega' : 'entregas'}
        </span>
        <span className="mt-2 block font-serif-title text-xl font-black leading-tight transition-colors group-hover:text-amber-300">
          Accidentes de trenes y responsabilidades
        </span>
        {firma && (
          <span className="mt-2 block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
            {firma}
          </span>
        )}
        <span className="mt-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300 group-hover:text-white">
          Leer la serie <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </span>
    </a>
  );
};

/* ------------------------------------------------------------------ */
/* 2. Los informativos, en versión corta                               */

interface Emision {
  slug: string;
  titulo: string;
  tipo: string;
  duracionS: number | null;
  publicadoEn: string | null;
}

const reloj = (s: number | null) => {
  if (s === null) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

const diaCorto = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : '';

/**
 * El dial de FM, en pequeño.
 *
 * Banda real de 88 a 108 MHz y la aguja en el 105.6, que es donde emite. Se
 * mantiene porque es verdad y porque un dial se reconoce al instante; lo que no
 * se dibuja es una forma de onda, que parecería un dato sacado del audio sin
 * serlo.
 */
const RADIO_FRECUENCIA = 105.6;
const DIAL_DESDE = 88;
const DIAL_HASTA = 108;
const enDial = (mhz: number) => ((mhz - DIAL_DESDE) / (DIAL_HASTA - DIAL_DESDE)) * 100;

const DialMini: React.FC = () => (
  <div className="relative h-4 select-none" aria-hidden="true">
    <div className="absolute inset-x-0 top-2 h-px bg-white/15" />
    {Array.from({ length: 21 }, (_, i) => {
      const mhz = DIAL_DESDE + i;
      return (
        <span
          key={mhz}
          className={`absolute top-2 w-px ${mhz % 4 === 0 ? 'h-2 bg-white/30' : 'h-1 bg-white/15'}`}
          style={{ left: `${enDial(mhz)}%` }}
        />
      );
    })}
    <span
      className="absolute top-0 h-4 w-0.5 rounded-full bg-brand-500 shadow-[0_0_8px_1px_rgba(77,148,240,0.9)]"
      style={{ left: `${enDial(RADIO_FRECUENCIA)}%` }}
    />
  </div>
);

const TarjetaInformativos: React.FC<{ emisiones: Emision[]; total: number }> = ({
  emisiones,
  total,
}) => {
  if (emisiones.length === 0) return null;
  const [abre, ...resto] = emisiones;

  return (
    <div className="flex min-h-[15rem] flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#04101f] p-5 text-white">
      <div>
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-brand-400">
            Informativos
          </span>
          <a
            href="/podcast"
            className="ml-auto font-mono text-[10px] uppercase tracking-wider text-zinc-400 transition-colors hover:text-white"
          >
            {total} en el archivo
          </a>
        </div>
        <div className="mt-2.5">
          <DialMini />
        </div>

        <a href={`/podcast/${abre.slug}`} className="group mt-3 flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 transition-transform group-hover:scale-105">
            <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
          </span>
          <span className="min-w-0">
            <span className="block font-serif-title text-base font-bold leading-tight transition-colors group-hover:text-brand-400">
              {abre.titulo}
            </span>
            <span className="mt-0.5 block font-mono text-[10px] text-zinc-500">
              {reloj(abre.duracionS)}
            </span>
          </span>
        </a>
      </div>

      <ul className="mt-3 divide-y divide-white/[0.07] border-t border-white/[0.07]">
        {resto.slice(0, 3).map((e) => (
          <li key={e.slug}>
            <a
              href={`/podcast/${e.slug}`}
              className="group flex items-baseline gap-2.5 py-1.5"
            >
              <span className="w-11 shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                {diaCorto(e.publicadoEn)}
              </span>
              <span
                className={`h-3 w-0.5 shrink-0 rounded-full ${
                  e.tipo === 'agenda' ? 'bg-emerald-500/70' : 'bg-brand-500/70'
                }`}
              />
              <span className="min-w-0 flex-1 truncate font-news-body text-xs text-zinc-300 transition-colors group-hover:text-white">
                {e.titulo}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 3. La radio en directo                                              */

/**
 * La emisora, en directo, con las ondas saliendo de la antena.
 *
 * LA ANIMACIÓN SON ONDAS DE EMISIÓN, no niveles de sonido. Es la diferencia que
 * importa: unas barras moviéndose parecerían medir lo que suena —y no lo miden,
 * porque de un `stream` remoto no se puede leer el volumen sin meter el audio en
 * Web Audio y arriesgarse a cortarlo—. Unos círculos saliendo de una antena son
 * el símbolo de «esto está emitiendo», que es verdad las veinticuatro horas.
 *
 * Sólo se mueven cuando la radio está sonando. Parada, la tarjeta está quieta:
 * animar algo que no está pasando es contar una mentira pequeña.
 */
const RadioEnVivo: React.FC = () => {
  const { isPlaying } = useRadio();

  return (
    <div className="relative flex min-h-[15rem] flex-col justify-between overflow-hidden rounded-2xl border border-brand-500/20 bg-gradient-to-br from-[#0b1f3f] via-[#071a33] to-[#04101f] p-5 text-white">
      {/* Las ondas */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 h-40 w-40">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`absolute inset-0 rounded-full border border-brand-500/25 ${
              isPlaying ? 'animate-[onda_3s_ease-out_infinite]' : 'opacity-30'
            }`}
            style={isPlaying ? { animationDelay: `${i}s` } : undefined}
          />
        ))}
      </span>

      <div className="relative">
        <span className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${isPlaying ? 'animate-pulse bg-red-500' : 'bg-zinc-500'}`}
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-zinc-300">
            {isPlaying ? 'Sonando ahora' : 'En directo · 24 h'}
          </span>
        </span>
        <h3 className="mt-2 font-serif-title text-2xl font-black leading-tight">
          Radio Actualidad
        </h3>
        <p className="mt-1 font-mono text-[11px] tracking-wider text-brand-400">
          {RADIO_STATION_INFO.frequency}
        </p>
        <p className="mt-2 max-w-[16rem] font-news-body text-xs leading-relaxed text-zinc-400">
          La emisora de la comarca, en directo y sin parar.
        </p>
      </div>

      <button
        type="button"
        onClick={toggleRadio}
        className="relative mt-4 flex items-center gap-3 self-start rounded-full bg-white/10 py-2 pl-2 pr-5 transition-colors hover:bg-white/20"
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 shadow-lg shadow-brand-900/50">
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current text-white" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
          )}
        </span>
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
          {isPlaying ? 'Pausar' : 'Escuchar ahora'}
        </span>
      </button>
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const TresTarjetas: React.FC = () => {
  const [emisiones, setEmisiones] = useState<Emision[]>([]);
  const [total, setTotal] = useState(0);
  const [serie, setSerie] = useState<PiezaSerie[]>([]);

  useEffect(() => {
    let vivo = true;

    /*
      Las dos consultas van sueltas y ninguna puede tumbar la fila: si falla la
      del podcast se pinta la serie y la radio, y al revés. Una portada no se
      queda coja porque un bloque lateral no cargue.
    */
    fetch('/api/podcast/recientes.json?n=4')
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        setEmisiones(d.episodios ?? []);
        setTotal(d.total ?? 0);
      })
      .catch(() => undefined);

    fetch('/api/serie/accidentes-trenes.json')
      .then((r) => r.json())
      .then((d) => {
        if (vivo) setSerie(d.piezas ?? []);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  return (
    <section className="mt-8 grid items-stretch gap-5 lg:grid-cols-3">
      <SerieTrenes piezas={serie} />
      <TarjetaInformativos emisiones={emisiones} total={total} />
      <RadioEnVivo />
    </section>
  );
};
