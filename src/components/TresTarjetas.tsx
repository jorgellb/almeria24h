import React, { useEffect, useState } from 'react';
import { Play, ArrowRight, Train } from 'lucide-react';
import { useRadio, toggleRadio } from '../lib/radioStore';
import { RadioAntigua } from './RadioAntigua';
import { ORIGEN_DE_FOTOS, propsDeFoto } from '../lib/fotos';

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
/**
 * El retrato del firmante de la serie.
 *
 * Va escrito aquí y no sale de la base porque el gestor no tiene fichas de
 * autor: las firmas son texto suelto en cada entrada. Cuando las haya, esto
 * saldrá de ahí; mientras tanto, una ruta con su motivo escrito al lado es
 * mejor que no poner cara.
 */
const RETRATO_FIRMANTE = `${ORIGEN_DE_FOTOS}/wp-content/uploads/2025/03/clemente-flores.png`;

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
          src={conFoto.imagenUrl} {...propsDeFoto(conFoto.imagenUrl, '(min-width: 1024px) 632px, (min-width: 640px) 96vw, 110vw')}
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
          <span className="mt-2.5 flex items-center gap-2.5">
            {/*
              El retrato del firmante.

              Una serie de opinión firmada se lee distinto si se le ve la cara a
              quien la firma: deja de ser «una sección» y pasa a ser alguien
              contando algo. La fotografía ya estaba en la biblioteca, recortada
              en círculo y en blanco y negro, así que encaja sin tocarla.

              Si el fichero faltara, la imagen SE QUITA SOLA en vez de dejar el
              icono roto del navegador: la firma se lee igual sin cara, y una
              tarjeta de portada no puede enseñar un hueco partido.
            */}
            <img
              src={RETRATO_FIRMANTE} {...propsDeFoto(RETRATO_FIRMANTE, '32px')}
              alt=""
              loading="lazy"
              width="32"
              height="32"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-amber-400/50"
            />
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-300">
              {firma}
            </span>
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

/** Compacto para la lista: «1h49», «14m». Con «1 h 49 min» la columna se
    partía en dos líneas y descuadraba la fila. */
const relojCorto = (s: number | null) => {
  if (s === null) return '';
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m}m`;
};

const reloj = (s: number | null) => {
  if (s === null) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

const diaCorto = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', timeZone: 'Europe/Madrid' }) : '';

/**
 * La duración, dibujada.
 *
 * Es el dato que de verdad distingue los dos programas y no se veía en ninguna
 * parte: un informativo dura casi dos horas y una agenda diez minutos. Puestos
 * en una lista de títulos, los dos ocupan un renglón igual y parecen lo mismo.
 * Con una barra proporcional, la diferencia se ve antes de leer nada.
 *
 * LA REFERENCIA ES FIJA —dos horas—, no la pieza más larga de las que se estén
 * enseñando. Si fuera relativa, la barra de una agenda crecería o encogería
 * según qué otras emisiones la acompañaran ese día, y estaría midiendo el
 * contexto en vez de la emisión. Con referencia fija, una barra a la mitad son
 * siempre sesenta minutos.
 *
 * Las que pasen de las dos horas se quedan al tope, que es honesto: la barra
 * dice «de las más largas», y el minutaje exacto está escrito al lado.
 */
const REFERENCIA_S = 2 * 3600;

const BarraDuracion: React.FC<{ segundos: number | null; tipo: string }> = ({ segundos, tipo }) => {
  if (!segundos) return null;
  const parte = Math.min(1, segundos / REFERENCIA_S);
  return (
    <span className="block h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
      <span
        className={`block h-full rounded-full ${
          tipo === 'agenda' ? 'bg-emerald-500/80' : 'bg-brand-500/80'
        }`}
        style={{ width: `${Math.max(3, parte * 100)}%` }}
      />
    </span>
  );
};

/**
 * El archivo sonoro, en corto.
 *
 * EL DIAL SE MUDÓ A LA TARJETA DE AL LADO, que es donde le corresponde: un dial
 * es la emisora en directo, no un archivo de grabaciones.
 *
 * Lo que manda aquí es lo que de verdad se busca: la última emisión, con su
 * botón y su duración, en su propia caja; y debajo las anteriores, cada una con
 * la barra que dice cuánto dura. Así se ve de un vistazo que hay dos programas
 * distintos y no una sucesión de títulos parecidos.
 */
const TarjetaInformativos: React.FC<{ emisiones: Emision[]; total: number; horas: number }> = ({
  emisiones,
  total,
  horas,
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
          {total} emisiones{horas > 0 && ` · ${horas} h`}
        </span>
      </div>

      {/* La última, en caja propia: es lo que casi todo el mundo viene a buscar. */}
      <a
        href={`/podcast/${abre.slug}`}
        className="group flex items-center gap-3.5 bg-white/[0.04] px-5 py-4 transition-colors hover:bg-white/[0.08]"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-600 transition-transform group-hover:scale-105">
          <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-brand-400">
            Lo último
          </span>
          <span className="mt-0.5 block truncate font-serif-title text-base font-bold leading-tight transition-colors group-hover:text-brand-400">
            {abre.titulo}
          </span>
          <span className="mt-1.5 flex items-center gap-2">
            <BarraDuracion segundos={abre.duracionS} tipo={abre.tipo} />
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
              {reloj(abre.duracionS)}
            </span>
          </span>
        </span>
      </a>

      <ul className="flex-1 divide-y divide-white/[0.07]">
        {resto.slice(0, 4).map((e) => (
          <li key={e.slug}>
            <a
              href={`/podcast/${e.slug}`}
              className="group flex items-center gap-3 px-5 py-2 transition-colors hover:bg-white/[0.04]"
            >
              <span className="w-10 shrink-0 font-mono text-[10px] tabular-nums text-zinc-500">
                {diaCorto(e.publicadoEn)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-news-body text-xs text-zinc-300 transition-colors group-hover:text-white">
                  {e.titulo}
                </span>
                <span className="mt-1 block">
                  <BarraDuracion segundos={e.duracionS} tipo={e.tipo} />
                </span>
              </span>
              <span className="w-9 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-600">
                {relojCorto(e.duracionS)}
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
 * LA TARJETA ES EL APARATO. Tres versiones anteriores decían «radio» con
 * palabras —un rótulo con botón, un disco centrado, un dial plano— y ninguna lo
 * parecía. Ahora hay un receptor dibujado, y encenderlo es pulsarlo.
 *
 * TODO EL APARATO ES EL BOTÓN, envuelto en un `<button>` de verdad para que
 * funcione con teclado y para que un lector de pantalla anuncie qué hace. El
 * dibujo es decorativo por dentro; quien lo describe es la etiqueta del botón.
 *
 * Debajo, datos LEÍDOS DEL PROPIO ICECAST: cuánto lleva en antena sin cortar y
 * a qué calidad emite. El recuento de oyentes viene en el dato pero no se
 * pinta: «2 escuchando» a las cuatro de la mañana no invita a nadie a entrar, y
 * enseñarlo sólo cuando el número acompaña sería hacer trampa.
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
    <div className="flex min-h-[15rem] flex-col overflow-hidden rounded-2xl border border-amber-200/15 bg-gradient-to-b from-[#241a12] to-[#12100e] text-white">
      <div className="flex items-baseline gap-2 border-b border-white/[0.07] px-5 py-3">
        <span className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isPlaying ? 'animate-pulse bg-red-500' : 'bg-red-500/70'
            }`}
          />
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-100/80">
            {isPlaying ? 'Sonando ahora' : 'En antena'}
          </span>
        </span>
        {antena && (
          <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-amber-100/40">
            {antena}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={toggleRadio}
        aria-label={
          isPlaying
            ? 'Pausar la emisión de Radio Actualidad'
            : 'Encender Radio Actualidad, en el 105.6 FM'
        }
        className="group flex flex-1 items-center justify-center px-3 py-2 transition-transform hover:scale-[1.02] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-amber-300"
      >
        <RadioAntigua encendida={isPlaying} />
      </button>

      <div className="flex items-baseline gap-2 border-t border-white/[0.07] px-5 py-2.5">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-200">
          105,6 FM
        </span>
        <span className="font-serif-title text-sm font-bold text-amber-50">Radio Actualidad</span>
        {estado.bitrate && (
          <span className="ml-auto font-mono text-[9px] uppercase tracking-wider text-amber-100/35">
            {estado.bitrate} kbps
          </span>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const TresTarjetas: React.FC = () => {
  const [emisiones, setEmisiones] = useState<Emision[]>([]);
  const [total, setTotal] = useState(0);
  const [horas, setHoras] = useState(0);
  const [serie, setSerie] = useState<PiezaSerie[]>([]);

  useEffect(() => {
    let vivo = true;

    /*
      Las dos consultas van sueltas y ninguna puede tumbar la fila: si falla la
      del podcast se pinta la serie y la radio, y al revés. Una portada no se
      queda coja porque un bloque lateral no cargue.
    */
    fetch('/api/podcast/recientes.json?n=6')
      .then((r) => r.json())
      .then((d) => {
        if (!vivo) return;
        setEmisiones(d.episodios ?? []);
        setTotal(d.total ?? 0);
        setHoras(d.horas ?? 0);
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
      <TarjetaInformativos emisiones={emisiones} total={total} horas={horas} />
      <RadioEnVivo />
    </section>
  );
};
