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
 * El archivo sonoro, en corto.
 *
 * EL DIAL SE MUDA A LA TARJETA DE AL LADO. Estaba aquí y no le correspondía: un
 * dial es la emisora en directo, y esto son grabaciones. Además, a ese tamaño
 * las marcas no se leían y quedaba como una raya decorativa. Repartido, cada
 * tarjeta tiene un motivo suyo y ninguno se pisa.
 *
 * Lo que manda ahora es lo que de verdad se busca aquí: la última emisión, con
 * su botón y su duración, en su propia caja; y debajo las tres anteriores, para
 * que se vea que esto es un archivo y no una pieza suelta.
 */
const TarjetaInformativos: React.FC<{ emisiones: Emision[]; total: number }> = ({
  emisiones,
  total,
}) => {
  if (emisiones.length === 0) return null;
  const [abre, ...resto] = emisiones;

  return (
    <div className="flex min-h-[15rem] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#04101f] text-white">
      <div className="flex items-baseline gap-2 border-b border-white/[0.07] px-5 py-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand-400">
          Informativos
        </span>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          {total} en el archivo
        </span>
      </div>

      {/* La última, en caja propia: es lo que casi todo el mundo viene a buscar. */}
      <a
        href={`/podcast/${abre.slug}`}
        className="group flex items-center gap-3.5 bg-white/[0.03] px-5 py-4 transition-colors hover:bg-white/[0.07]"
      >
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-600 transition-transform group-hover:scale-105">
          <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
        </span>
        <span className="min-w-0">
          <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-brand-400">
            Lo último
          </span>
          <span className="mt-0.5 block truncate font-serif-title text-base font-bold leading-tight transition-colors group-hover:text-brand-400">
            {abre.titulo}
          </span>
          {reloj(abre.duracionS) && (
            <span className="mt-0.5 block font-mono text-[10px] text-zinc-500">
              {reloj(abre.duracionS)}
            </span>
          )}
        </span>
      </a>

      <ul className="flex-1 divide-y divide-white/[0.07]">
        {resto.slice(0, 3).map((e) => (
          <li key={e.slug}>
            <a
              href={`/podcast/${e.slug}`}
              className="group flex items-center gap-3 px-5 py-2 transition-colors hover:bg-white/[0.04]"
            >
              <span className="w-11 shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                {diaCorto(e.publicadoEn)}
              </span>
              <span
                className={`h-3.5 w-[3px] shrink-0 rounded-full ${
                  e.tipo === 'agenda' ? 'bg-emerald-500' : 'bg-brand-500'
                }`}
              />
              <span className="min-w-0 flex-1 truncate font-news-body text-xs text-zinc-300 transition-colors group-hover:text-white">
                {e.titulo}
              </span>
            </a>
          </li>
        ))}
      </ul>

      <a
        href="/podcast"
        className="flex items-center gap-1.5 border-t border-white/[0.07] px-5 py-2.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-white"
      >
        Ver el archivo completo
        <ArrowRight className="h-3 w-3" />
      </a>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 3. La radio en directo                                              */

/**
 * EL DIAL ES LA TARJETA.
 *
 * La tarjeta de radio ya ha pasado por dos versiones que no funcionaban: la
 * primera era un rótulo con un botón pequeño y un hueco muerto en medio; la
 * segunda, un disco centrado con dos líneas de texto. En las dos, el dial era
 * un detalle al pie.
 *
 * Ahora manda él, y la tarjeta se lee como lo que representa: un receptor. La
 * escala ocupa el ancho entero, con sus números de banda y la aguja clavada en
 * el 105.6.
 *
 * Y ES VERDAD, que es lo que lo separa de un adorno: la banda va de 88 a 108
 * MHz, que es la de FM comercial, y la aguja cae donde caería en la radio del
 * coche. Nada aquí está puesto «porque queda bien».
 */
const RADIO_FRECUENCIA = 105.6;
const DIAL_DESDE = 88;
const DIAL_HASTA = 108;
const enDial = (mhz: number) => ((mhz - DIAL_DESDE) / (DIAL_HASTA - DIAL_DESDE)) * 100;

/** Los números rotulados, los mismos que lleva un dial de verdad. */
const ROTULADAS = [88, 92, 96, 100, 104, 108];

const Dial: React.FC<{ encendida: boolean }> = ({ encendida }) => (
  <div className="relative select-none" aria-hidden="true">
    {/* Los números de banda */}
    <div className="relative h-3.5">
      {ROTULADAS.map((mhz) => (
        <span
          key={mhz}
          className="absolute -translate-x-1/2 font-mono text-[9px] tabular-nums text-zinc-500"
          style={{
            left: `${enDial(mhz)}%`,
            /* Los de los extremos se salen de la caja si se centran. */
            transform:
              mhz === DIAL_DESDE ? 'none' : mhz === DIAL_HASTA ? 'translateX(-100%)' : undefined,
          }}
        >
          {mhz}
        </span>
      ))}
    </div>

    {/* La escala */}
    <div className="relative mt-1 h-9 rounded-md border border-white/10 bg-black/25">
      {/* El cristal del sintonizador: un brillo, no un color. */}
      <span className="pointer-events-none absolute inset-0 rounded-md bg-gradient-to-b from-white/[0.07] to-transparent" />

      {Array.from({ length: 81 }, (_, i) => {
        const mhz = DIAL_DESDE + i * 0.25;
        const rotulada = ROTULADAS.includes(mhz);
        const media = Number.isInteger(mhz);
        return (
          <span
            key={mhz}
            className={`absolute bottom-1.5 w-px ${
              rotulada ? 'h-5 bg-white/40' : media ? 'h-3 bg-white/22' : 'h-1.5 bg-white/12'
            }`}
            style={{ left: `${enDial(mhz)}%` }}
          />
        );
      })}

      {/* La aguja */}
      <span
        className={`absolute inset-y-1 w-0.5 rounded-full bg-brand-400 ${
          encendida ? 'aguja-viva animate-[aguja_2.4s_ease-in-out_infinite]' : ''
        }`}
        style={{
          left: `${enDial(RADIO_FRECUENCIA)}%`,
          boxShadow: encendida ? undefined : '0 0 8px 1px rgba(77,148,240,0.55)',
        }}
      />
    </div>
  </div>
);

/**
 * Cuánto lleva emitiendo sin cortar, dicho en español.
 *
 * Sale de la hora en que se montó la emisión en el Icecast, y sustituye al
 * rótulo «24 horas», que se escribía igual estuviera la emisora en antena o
 * caída. Esto es comprobable: si la emisión se corta y vuelve, el contador se
 * reinicia solo y la portada lo dice.
 */
function llevaEnAntena(desde: string | null): string | null {
  if (!desde) return null;
  const ms = Date.now() - Date.parse(desde);
  if (!Number.isFinite(ms) || ms < 0) return null;

  const horas = Math.floor(ms / 3_600_000);
  if (horas < 1) return 'en antena ahora mismo';
  if (horas < 48) return `${horas} h sin cortar`;
  return `${Math.floor(horas / 24)} días sin cortar`;
}

/**
 * La emisora, en directo.
 *
 * Debajo del dial van datos LEÍDOS DEL PROPIO ICECAST, no rótulos: cuánto lleva
 * en antena sin cortar y a qué calidad emite. «En directo · 24 horas» se escribe
 * igual esté la emisora emitiendo o caída; esto no.
 *
 * EL RECUENTO DE OYENTES NO SE PINTA aunque el dato viene. En una emisora
 * comarcal, «2 escuchando» a las cuatro de la mañana no invita a nadie a entrar,
 * y enseñarlo sólo cuando el número acompaña sería hacer trampa.
 */
const RadioEnVivo: React.FC = () => {
  const { isPlaying } = useRadio();
  const [estado, setEstado] = useState<{ enAntenaDesde: string | null; bitrate: number | null }>({
    enAntenaDesde: null,
    bitrate: null,
  });

  useEffect(() => {
    let vivo = true;
    fetch('/api/radio/estado.json')
      .then((r) => r.json())
      .then((d) => vivo && setEstado(d))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const antena = llevaEnAntena(estado.enAntenaDesde);

  return (
    <div className="flex min-h-[15rem] flex-col overflow-hidden rounded-2xl border border-brand-500/20 bg-gradient-to-b from-[#0b1f3f] to-[#04101f] text-white">
      <div className="flex items-baseline gap-2 border-b border-white/[0.07] px-5 py-3">
        <span className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isPlaying ? 'animate-pulse bg-red-500' : 'bg-red-500/70'
            }`}
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-300">
            {isPlaying ? 'Sonando ahora' : 'En antena'}
          </span>
        </span>
        {antena && (
          <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {antena}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between px-5 py-4">
        <Dial encendida={isPlaying} />

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="flex items-baseline gap-1.5">
              <span className="font-serif-title text-4xl font-black tabular-nums leading-none text-brand-400">
                {RADIO_FRECUENCIA.toFixed(1).replace('.', ',')}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                FM
              </span>
            </p>
            <p className="mt-1.5 font-serif-title text-base font-bold leading-tight">
              Radio Actualidad
            </p>
          </div>

          {estado.bitrate && (
            <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-zinc-600">
              {estado.bitrate} kbps
            </span>
          )}
        </div>
      </div>

      {/* El botón, a todo el ancho: es la única acción de la tarjeta. */}
      <button
        type="button"
        onClick={toggleRadio}
        className="flex items-center justify-center gap-2.5 border-t border-white/[0.07] bg-brand-600/90 py-3 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-300"
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        )}
        {isPlaying ? 'Pausar la emisión' : 'Escuchar en directo'}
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
