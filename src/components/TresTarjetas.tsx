import React, { useEffect, useState } from 'react';
import { Play, Pause, ArrowRight, Train } from 'lucide-react';
import { useRadio, toggleRadio } from '../lib/radioStore';
import { OndasMaqueta } from './OndasMaqueta';
import { MAQUETA } from '../data/maqueta';
import { ORIGEN_DE_FOTOS, propsDeFoto } from '../lib/fotos';
import {
  duracionCorta,
  fechaDeEmisionLarga,
  fechaDePortada,
  nombreDelCartucho,
  parteDeDosHoras,
  ultimosDias,
  type DiaReciente,
  type EpisodioDelArchivo,
  type ProgramaDelDia,
} from '../lib/podcast/calendario';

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
/* 2. Los informativos: la portada sonora                              */

/*
  LA FECHA ES EL TITULAR (propuesta C, elegida por Jorge el 19-dic).

  Antes era una lista de títulos casi iguales («Agenda Cultural 18/1…»,
  cortados) que repetía el archivo y no decía qué había hoy. Ahora la tarjeta
  responde a una sola pregunta —qué se emitió el último día— como lo haría una
  portada de papel: el día en grande, un botón para escucharlo, lo demás que
  salió ese día y los días de antes, que abren la cabina en su día.

  El día de cada programa se calcula igual que en la cabina (ultimosDias usa
  diaDeEmision): la portada y el archivo no pueden discrepar.

  MIENTRAS LLEGAN LOS DATOS se pinta la misma tarjeta con los huecos
  reservados (aria-busy): llega en el HTML del servidor y no hace saltar la
  fila. Sólo desaparece si el archivo no devuelve nada.
*/

const CUARTOS = Array.from({ length: 9 }, (_, i) => i); // 0, 15′ … 2 h

/** Colores de la tarjeta: papel claro de día y papel tostado de noche. */
const ROJO = 'text-[#c4261d] dark:text-[#ff5a4c]';
const APAGADO = 'text-[#5f5a52] dark:text-[#b3ab9e]';
const FOCO =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4261d] dark:focus-visible:outline-[#ff5a4c]';

const CAJA_ANTES =
  'flex min-w-[30px] flex-col items-center rounded-md border border-[#141414]/20 px-1 py-[3px] dark:border-[#f3efe7]/20';
const HUECOS_ANTES = ['a', 'b', 'c', 'd'];

const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const articulo = (p: ProgramaDelDia, nombre: string) =>
  p.tipo === 'informativo' ? `el ${nombre.toLowerCase()}` : p.tipo === 'agenda' ? `la ${nombre.toLowerCase()}` : `«${nombre}»`;

const PortadaSonora: React.FC<{ dias: DiaReciente[] | null }> = ({ dias }) => {
  if (dias && dias.length === 0) return null;
  const cargando = dias === null;
  const ultimo = dias?.[0];
  const principal = ultimo?.programas[0];
  const otros = ultimo ? ultimo.programas.slice(1, 3) : [];
  const antes = (dias ?? []).slice(1, 5);
  const fecha = ultimo ? fechaDePortada(ultimo.dia) : null;
  const nombre = principal && ultimo ? nombreDelCartucho(principal, ultimo.programas) : 'Informativos';
  const duracion = duracionCorta(principal?.duracionS ?? null);
  /** El texto de verdad, o un hueco del mismo tamaño mientras se carga. */
  const hueco = (valor: React.ReactNode, muestra: string) =>
    cargando ? <span className="invisible">{muestra}</span> : valor;

  return (
    <article
      data-portada-sonora
      aria-busy={cargando || undefined}
      aria-label={cargando ? 'Cargando los informativos' : undefined}
      className="flex min-h-[15rem] flex-col overflow-hidden rounded-2xl border border-[#e6dfd2] bg-[#fffdf8] px-[18px] pb-3.5 pt-4 text-[#141414] shadow-[0_1px_0_#efe9de] dark:border-[#2c2820] dark:bg-[#16140f] dark:text-[#f3efe7] dark:shadow-none"
    >
      <div className="flex items-baseline justify-between gap-3 border-b-2 border-current pb-[7px] font-util text-[10px] uppercase tracking-[0.2em]">
        <span data-programa className={`truncate ${ROJO}`}>
          {nombre}
        </span>
        {/* El archivo entero, arriba: abajo, junto a los días de antes, no cabía en la tarjeta más
            estrecha (274 px, entre 1.280 y 1.600 de ancho, con las bandas de publicidad). */}
        <a
          data-archivo
          href="/podcast"
          className={`shrink-0 whitespace-nowrap rounded-sm transition-colors hover:text-[#c4261d] hover:underline dark:hover:text-[#ff5a4c] ${APAGADO} ${FOCO}`}
        >
          Archivo <span aria-hidden="true">→</span>
        </a>
      </div>

      <p className="mt-1.5 flex items-end gap-2.5 whitespace-nowrap">
        <span
          data-numero
          className="font-serif-title text-[88px] font-black leading-[0.82] tracking-[-0.04em] [font-variant-numeric:lining-nums] min-[360px]:text-[104px]"
        >
          {hueco(fecha?.numero, '00')}
        </span>
        <span data-fecha className={`flex flex-col pb-1.5 font-serif-title text-lg italic leading-[1.1] ${APAGADO}`}>
          <b className="text-xl font-extrabold not-italic text-[#141414] dark:text-[#f3efe7]">
            {hueco(fecha && conMayuscula(fecha.diaSemana), 'Miércoles')}
          </b>
          {hueco(fecha?.mes, 'septiembre')}
        </span>
      </p>

      {principal && ultimo ? (
        <a
          data-escuchar
          href={`/podcast/${principal.slug}`}
          aria-label={`Escuchar ${articulo(principal, nombre)} del ${fechaDeEmisionLarga(ultimo.dia)}${duracion ? `, ${duracion}` : ''}`}
          className={`group mt-4 flex items-center gap-3 self-start rounded-full pr-2 ${FOCO}`}
        >
          <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-[#c4261d] text-white shadow-[0_6px_16px_rgb(196_38_29/0.28)] transition-transform group-hover:scale-105 dark:bg-[#ff5a4c] dark:text-[#16140f]">
            <Play className="ml-0.5 h-[18px] w-[18px] fill-current" />
          </span>
          <span className="flex flex-col">
            <span className="font-sans text-sm font-extrabold uppercase tracking-[0.08em]">Escuchar</span>
            <span className={`font-util text-[11px] ${APAGADO}`}>{duracion || '\u00a0'}</span>
          </span>
        </a>
      ) : (
        <span className="mt-4 flex items-center gap-3 self-start" aria-hidden="true">
          <span className="h-[46px] w-[46px] rounded-full bg-[#141414]/[0.07] dark:bg-[#f3efe7]/[0.08]" />
          <span className="flex flex-col">
            <span className="font-sans text-sm font-extrabold uppercase tracking-[0.08em] invisible">Escuchar</span>
            <span className="font-util text-[11px] invisible">0 h 00</span>
          </span>
        </span>
      )}

      {/* La regla: dos horas fijas, una marca cada cuarto de hora y más larga en las horas. */}
      <div
        aria-hidden="true"
        className="relative mt-3 flex h-3 items-end justify-between border-b border-[#141414]/25 dark:border-[#f3efe7]/25"
      >
        {CUARTOS.map((i) => (
          <i
            key={i}
            className={`block w-px ${i % 4 === 0 ? 'h-2.5' : 'h-[5px]'} ${
              !cargando && (principal?.duracionS ?? 0) >= i * 900
                ? 'bg-[#c4261d] dark:bg-[#ff5a4c]'
                : 'bg-[#141414]/30 dark:bg-[#f3efe7]/30'
            }`}
          />
        ))}
        {!cargando && (
          <span
            className="absolute -bottom-px left-0 h-0.5 bg-[#c4261d] dark:bg-[#ff5a4c]"
            style={{ width: `${parteDeDosHoras(principal?.duracionS ?? null) * 100}%` }}
          />
        )}
      </div>

      <p className="mb-3 mt-3 min-h-5 truncate font-news-body text-[12.5px] leading-5 text-[#4a463f] dark:text-[#d6cfc3]">
        {otros.length > 0 && ultimo && (
          <>
            También:{' '}
            {otros.map((p, i) => (
              <React.Fragment key={p.slug}>
                {i > 0 && ' · '}
                <a data-tambien href={`/podcast/${p.slug}`} className={`rounded-sm hover:underline ${FOCO}`}>
                  <b className="text-[#141414] dark:text-[#f3efe7]">{nombreDelCartucho(p, ultimo.programas)}</b>
                  {p.duracionS ? ` · ${duracionCorta(p.duracionS)}` : ''}{' '}
                  <span aria-hidden="true" className={ROJO}>
                    →
                  </span>
                </a>
              </React.Fragment>
            ))}
          </>
        )}
      </p>

      <div
        className={`mt-auto flex min-h-[3.1rem] items-center gap-1.5 border-t border-[#141414]/15 pt-3 font-util text-[9px] uppercase tracking-[0.16em] dark:border-[#f3efe7]/15 ${APAGADO}`}
      >
        <span className="mr-0.5">Antes</span>
        {cargando
          ? HUECOS_ANTES.map((h) => (
              <span key={h} aria-hidden="true" className={CAJA_ANTES}>
                <small className="invisible text-[8px] tracking-[0.1em]">mié</small>
                <b className="invisible font-serif-title text-[15px] leading-none tracking-normal">00</b>
              </span>
            ))
          : antes.map((d) => {
              const f = fechaDePortada(d.dia);
              return (
                <a
                  key={d.dia}
                  data-antes
                  href={`/podcast#${d.dia}`}
                  aria-label={`${f.diaCorto} ${f.numero}: ${fechaDeEmisionLarga(d.dia)}, en el archivo sonoro`}
                  className={`${CAJA_ANTES} transition-colors hover:border-[#c4261d] dark:hover:border-[#ff5a4c] ${FOCO}`}
                >
                  <small className="text-[8px] tracking-[0.1em]">{f.diaCorto}</small>
                  <b className="font-serif-title text-[15px] leading-none tracking-normal text-[#141414] dark:text-[#f3efe7]">
                    {f.numero}
                  </b>
                </a>
              );
            })}
      </div>
    </article>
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
 * La emisora, en directo: la maqueta.
 *
 * EL LEVANTE EN 3D, CON LA ANTENA EN MEDIO. Una maqueta blanca del relieve de
 * verdad (los catorce municipios en blanco, lo de alrededor en gris, el mar como
 * la base) con una torre de celosía roja en el emisor, de la que salen cúpulas de
 * onda que crecen sobre el territorio y lo tiñen al pasar. Lo eligió Jorge entre
 * veinticuatro maquetas (la «U»). La maqueta es una imagen que se dibuja una vez
 * (scripts/dibujar-maqueta.mjs) y se ve aunque no cargue el JavaScript; lo que se
 * mueve lo pinta OndasMaqueta encima. Es clara también en el tema oscuro: es una
 * maqueta iluminada.
 *
 * TODA LA TARJETA ENCIENDE Y APAGA LA RADIO: un `<button>` de verdad estirado
 * sobre ella, para que funcione con teclado y un lector de pantalla diga qué
 * hace. Lo de dentro es decorativo; quien lo describe es la etiqueta del botón.
 * Sólo el crédito del mapa queda por encima, porque es un enlace.
 *
 * Arriba, un dato LEÍDO DEL PROPIO ICECAST: cuánto lleva en antena sin cortar.
 * El recuento de oyentes viene en el dato pero no se pinta: «2 escuchando» a las
 * cuatro de la mañana no invita a nadie a entrar, y enseñarlo sólo cuando el
 * número acompaña sería hacer trampa.
 *
 * El emisor está, de momento, en Vera: el sitio de verdad se pone en
 * src/lib/radio/maqueta.ts y se vuelve a dibujar la maqueta.
 */
const RadioEnVivo: React.FC = () => {
  const { isPlaying } = useRadio();
  const [enAntenaDesde, setEnAntenaDesde] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch('/api/radio/estado.json')
      .then((r) => r.json())
      .then((d) => vivo && setEnAntenaDesde(d.enAntenaDesde ?? null))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const antena = llevaEnAntena(enAntenaDesde);

  return (
    <div
      data-radio-maqueta
      className="group relative isolate flex min-h-[21rem] flex-col overflow-hidden rounded-2xl border border-[#d9d1c4] bg-[#ece7df] text-[#221c17] shadow-[0_18px_40px_-28px_rgba(60,40,25,0.55)]"
    >
      <img
        data-maqueta
        src={MAQUETA.imagen}
        alt=""
        width={1000}
        height={1000}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover"
      />
      <OndasMaqueta encendida={isPlaying} />

      <header className="flex items-center gap-2 bg-gradient-to-b from-[#f4f1eb] from-55% to-transparent px-4 pb-7 pt-3.5">
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full bg-[#c4261d] ${isPlaying ? 'animate-pulse' : ''}`} />
        <span className="font-util text-[10px] font-bold uppercase tracking-[0.2em] text-[#3d332b]">
          {isPlaying ? 'Sonando ahora' : 'En antena'}
        </span>
        {antena && (
          <span data-antena className="ml-auto whitespace-nowrap font-util text-[10px] uppercase tracking-wider text-[#5f544a]">
            {antena}
          </span>
        )}
      </header>

      <div className="flex-1" />

      <footer className="bg-gradient-to-t from-[#e8e3da] from-70% to-transparent px-4 pb-3 pt-10">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-[#c4261d] text-white shadow-[0_8px_18px_-8px_rgba(196,38,29,0.8)] transition-transform duration-200 group-hover:scale-105"
          >
            {isPlaying ? <Pause className="h-6 w-6 fill-current" /> : <Play className="ml-1 h-6 w-6 fill-current" />}
          </span>
          <span className="font-serif-title text-[46px] font-black leading-[0.9] tracking-tight">
            105,6
            <small className="ml-1.5 font-util text-[13px] font-bold tracking-[0.12em] text-[#b3231b]">FM</small>
          </span>
        </div>
        <p data-lema className="mt-2 whitespace-nowrap font-serif-title text-[13px] italic text-[#4f4339]">
          Radio Actualidad, desde el Levante
        </p>
        <p className="relative z-20 mt-1.5 font-util text-[10px] leading-snug text-[#5f544a]">
          Relieve © DLR y Airbus, Copernicus (UE, ESA) · Lindes ©{' '}
          <a href="https://www.openstreetmap.org/copyright" rel="noopener" className="underline decoration-[#5f544a]/40 underline-offset-2 hover:decoration-current">
            OpenStreetMap
          </a>
        </p>
      </footer>

      <button
        type="button"
        onClick={toggleRadio}
        aria-label={isPlaying ? 'Pausar la emisión de Radio Actualidad' : 'Encender Radio Actualidad, en el 105.6 FM'}
        className="absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#c4261d]"
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */

export const TresTarjetas: React.FC = () => {
  /* null mientras llegan: la tarjeta de los informativos se pinta con los huecos reservados. */
  const [dias, setDias] = useState<DiaReciente[] | null>(null);
  const [serie, setSerie] = useState<PiezaSerie[]>([]);

  useEffect(() => {
    let vivo = true;

    /*
      Las dos consultas van sueltas y ninguna puede tumbar la fila: si falla la
      del podcast se pinta la serie y la radio, y al revés. Una portada no se
      queda coja porque un bloque lateral no cargue.

      Catorce emisiones alcanzan para cinco días aunque alguno tenga sólo un
      programa (informativo y agenda suelen salir juntos).
    */
    fetch('/api/podcast/recientes.json?n=14')
      .then((r) => r.json())
      .then((d) => {
        if (vivo) setDias(ultimosDias((d.episodios ?? []) as EpisodioDelArchivo[], 5));
      })
      .catch(() => {
        if (vivo) setDias([]);
      });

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
      <PortadaSonora dias={dias} />
      <RadioEnVivo />
    </section>
  );
};
