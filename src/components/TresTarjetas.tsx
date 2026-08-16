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
 * El dial de FM.
 *
 * Se muda desde la tarjeta de informativos, que es donde no pintaba nada: un
 * dial es la emisora en directo, no un archivo de grabaciones. Aquí sí, y con
 * sitio suficiente para que las marcas se lean.
 *
 * Banda real de 88 a 108 MHz y la aguja en el 105.6, que es donde emite. Si
 * alguien lo compara con el dial de su coche, cuadra: eso es lo que lo separa
 * de un adorno.
 */
const RADIO_FRECUENCIA = 105.6;
const DIAL_DESDE = 88;
const DIAL_HASTA = 108;
const enDial = (mhz: number) => ((mhz - DIAL_DESDE) / (DIAL_HASTA - DIAL_DESDE)) * 100;

const Dial: React.FC = () => (
  <div className="relative h-5 select-none" aria-hidden="true">
    <div className="absolute inset-x-0 top-2.5 h-px bg-white/15" />
    {Array.from({ length: 41 }, (_, i) => {
      const mhz = DIAL_DESDE + i * 0.5;
      const gorda = Number.isInteger(mhz / 2);
      return (
        <span
          key={mhz}
          className={`absolute top-2.5 w-px ${gorda ? 'h-2.5 bg-white/30' : 'h-1.5 bg-white/15'}`}
          style={{ left: `${enDial(mhz)}%` }}
        />
      );
    })}
    <span
      className="absolute top-0 h-5 w-0.5 rounded-full bg-brand-500 shadow-[0_0_10px_1px_rgba(77,148,240,0.9)]"
      style={{ left: `${enDial(RADIO_FRECUENCIA)}%` }}
    />
  </div>
);

/**
 * Cuánto lleva emitiendo sin cortar, dicho en español.
 *
 * El dato viene del propio Icecast —la hora en que se montó la emisión— y
 * sustituye al rótulo «24 horas», que lo ponía igual estuviera la emisora en
 * antena o caída. Esto es comprobable: si la emisión se corta y vuelve, el
 * contador se reinicia solo y la portada lo dice.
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
 * EL BOTÓN ES LA TARJETA: el disco va en el centro, grande, y todo lo demás lo
 * rodea. Una tarjeta cuya única acción es «dale al play» tiene que verse como
 * un botón, no como un texto con un botón dentro.
 *
 * Y DEBAJO, DATOS DE VERDAD en vez de rótulos. Decía «En directo · 24 horas»,
 * que es una frase que se pone igual esté la emisora emitiendo o apagada. Ahora
 * se lee el estado del propio Icecast y se dice cuánto lleva en antena sin
 * cortar y a qué calidad emite. Si el servidor de la emisora no contesta, esas
 * líneas no se pintan y no pasa nada.
 *
 * EL RECUENTO DE OYENTES NO SE ENSEÑA aunque el dato está disponible. En una
 * emisora comarcal, «2 escuchando» a las cuatro de la mañana no invita a nadie
 * a entrar, y elegir enseñarlo sólo cuando el número acompaña sería hacer
 * trampa. Queda en el punto de datos por si la redacción decide otra cosa.
 *
 * LAS ONDAS SALEN DEL PROPIO DISCO y son ondas de EMISIÓN, no niveles de
 * sonido: unas barras moviéndose parecerían medir lo que suena, y de un
 * `stream` remoto no se puede leer el volumen sin meter el audio en Web Audio y
 * arriesgarse a cortarlo. Sólo se mueven cuando la radio suena.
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
    <div className="relative flex min-h-[15rem] flex-col overflow-hidden rounded-2xl border border-brand-500/20 bg-gradient-to-br from-[#0b1f3f] via-[#071a33] to-[#04101f] text-white">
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

      <div className="relative flex flex-1 flex-col items-center justify-center px-5 py-6">
        {/* Las ondas, centradas en el disco. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[calc(50%-1.4rem)] h-44 w-44 -translate-x-1/2 -translate-y-1/2"
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`absolute inset-0 rounded-full border border-brand-400/30 ${
                isPlaying ? 'animate-[onda_3s_ease-out_infinite]' : 'opacity-20'
              }`}
              style={isPlaying ? { animationDelay: `${i}s` } : undefined}
            />
          ))}
        </span>

        <button
          type="button"
          onClick={toggleRadio}
          aria-label={isPlaying ? 'Pausar la emisión' : 'Escuchar la emisión en directo'}
          className="relative grid h-16 w-16 place-items-center rounded-full bg-brand-600 shadow-[0_10px_30px_-8px_rgba(0,90,192,0.9)] transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-400"
        >
          {isPlaying ? (
            <Pause className="h-6 w-6 fill-current text-white" />
          ) : (
            <Play className="ml-1 h-6 w-6 fill-current text-white" />
          )}
        </button>

        <h3 className="relative mt-4 font-serif-title text-xl font-black leading-tight">
          Radio Actualidad
        </h3>

        {/* La frecuencia, en grande: es lo que se busca en el coche. */}
        <p className="relative mt-1 flex items-baseline gap-1.5">
          <span className="font-serif-title text-3xl font-black tabular-nums text-brand-400">
            {RADIO_FRECUENCIA.toFixed(1).replace('.', ',')}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">FM</span>
        </p>
      </div>

      <div className="px-5 pb-3">
        <Dial />
      </div>

      {estado.bitrate && (
        <div className="border-t border-white/[0.07] px-5 py-2 text-center font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Emitiendo a {estado.bitrate} kbps
        </div>
      )}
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
