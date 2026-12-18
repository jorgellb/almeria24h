import React, { useMemo } from 'react';
import { TrainFront, ArrowRight } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { propsDeFoto } from '../lib/fotos';

/**
 * Una investigación por entregas. Hoy, «Accidentes de trenes y
 * responsabilidades», de Clemente Flores Montoya.
 *
 * ES LA ÚNICA SECCIÓN QUE SE LEE AL REVÉS QUE LAS DEMÁS, y ahí está todo el
 * diseño. Las otras nueve son corrientes de actualidad y abren por lo último,
 * porque lo último es lo que importa. Aquí no: la entrega V no se entiende sin
 * la I. Presentarla arriba, como hace el resto del periódico, sería empezar un
 * reportaje por el final.
 *
 * Así que el archivo va EN ORDEN DE PUBLICACIÓN, de la primera a la última, y
 * numerado. El número no se saca del título —vienen escritos de seis maneras:
 * «(I)», «II», «(III): El gran apagón», «¿Qué es Red Eléctrica?», «(V)»— sino de
 * la posición en el tiempo, que es el único dato fiable que hay.
 *
 * LA VÍA. La columna de la izquierda es una vía de tren con sus traviesas, y
 * cada entrega una estación. No es un adorno pegado al tema: es lo que dibuja
 * una secuencia que hay que recorrer en orden, que es exactamente lo que esto
 * es. Los índices por municipio o por asunto de otras secciones aquí no valen
 * porque no hay nada que clasificar: hay cinco piezas y un orden.
 *
 * SIN BOTÓN DE «MOSTRAR MÁS». Una serie se enseña entera o no se enseña: quien
 * llega quiere saber cuántas partes hay antes de empezar, y esconder la mitad
 * detrás de un botón contesta justo lo contrario.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

const mesCorto = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', timeZone: 'Europe/Madrid' });

/** I, II, III… No pasa de doce porque una serie de trece entregas no existe. */
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const romano = (n: number) => ROMANOS[n - 1] ?? String(n);

/**
 * El título, sin la numeración que ya pone la maqueta.
 *
 * Los titulares repiten el nombre de la serie y su número —«Accidentes de trenes
 * y responsabilidades (III): El gran apagón»— y al lado de un rótulo que ya dice
 * «Entrega III» eso se lee dos veces. Se quita el tronco común y lo que queda es
 * el subtítulo de verdad; si no queda nada, se deja el título entero, que es
 * mejor que una fila vacía.
 */
function tituloLimpio(titulo: string, nombreSerie: string): string {
  /* El número puede ir delante —«(III): El gran apagón»— o detrás —«¿Qué es Red
     Eléctrica? (IV)»—. Se quita esté donde esté; el rótulo ya lo dice. */
  const sinNumero = (s: string) =>
    s
      .replace(/^[\s.:,–—-]*\(?[IVX]{1,4}\)?[\s.:,–—-]*/i, '')
      .replace(/[\s.:,–—-]*\(?[IVX]{1,4}\)?[\s.:,–—-]*$/i, '')
      /* Y la puntuación que queda suelta al arrancar el nombre de la serie:
         «Accidentes… . ¿Qué es Red Eléctrica?» dejaba el punto delante. */
      .replace(/^[\s.:,;–—-]+/, '')
      .trim();

  const tronco = nombreSerie.trim().toLowerCase();
  const sinTronco = titulo.toLowerCase().startsWith(tronco)
    ? titulo.slice(tronco.length)
    : titulo;

  const limpio = sinNumero(sinTronco);
  /* Si al quitar el nombre de la serie y el número no queda nada, es que esa
     entrega no tenía subtítulo: se pone el nombre de la serie a secas. Repetir
     «(I)» al lado de un rótulo que ya dice «Entrega I» era decirlo dos veces. */
  return limpio.length > 2 ? limpio : nombreSerie;
}

export const SeccionSerie: React.FC<Props> = ({ piezas, nombreSeccion, descripcion }) => {
  /* De la primera a la última. Es lo contrario que en el resto del periódico. */
  const entregas = useMemo(
    () => [...piezas].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt)),
    [piezas]
  );

  if (entregas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl text-zinc-100">
        Todavía no hay entregas publicadas.
      </p>
    );
  }

  /* La firma sale de las piezas, no está escrita aquí: si mañana la serie la
     continúa otra persona, el crédito cambia solo. */
  const firmas = [...new Set(entregas.map((p) => p.author).filter(Boolean))];
  const desde = entregas[0].publishedAt;
  const hasta = entregas[entregas.length - 1].publishedAt;
  const portada = entregas.find((p) => hayFoto(p.imageUrl));

  return (
    <div className="text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* ---------- la cabecera ---------- */}
        <header className="relative overflow-hidden rounded-2xl border border-amber-200/15 bg-[#0e1114]">
          {portada && (
            <img
              src={portada.imageUrl} {...propsDeFoto(portada.imageUrl, '(min-width: 1280px) 1248px, 100vw')}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover object-[center_40%] opacity-25"
            />
          )}
          <span className="absolute inset-0 bg-gradient-to-r from-[#0e1114] via-[#0e1114]/90 to-[#0e1114]/40" />

          <div className="relative max-w-3xl p-6 sm:p-9">
            <p className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-amber-400">
              <TrainFront className="h-4 w-4" aria-hidden="true" />
              Investigación por entregas
              <span className="text-amber-200/40">·</span>
              {entregas.length} {entregas.length === 1 ? 'parte' : 'partes'}
            </p>

            <h1 className="mt-3 font-serif-title text-3xl font-black leading-[1.05] sm:text-5xl">
              {nombreSeccion}
            </h1>

            {descripcion && (
              <p className="mt-4 font-news-body text-base leading-relaxed text-zinc-300">
                {descripcion}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              {firmas.length > 0 && (
                <span className="text-amber-200">{firmas.join(' · ')}</span>
              )}
              <span>
                {mesCorto(desde)} — {mesCorto(hasta)} {new Date(hasta).toLocaleDateString('es-ES', { year: 'numeric', timeZone: 'Europe/Madrid' })}
              </span>
            </div>

            <a
              href={enlace(entregas[0])}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-amber-300"
            >
              Empezar por la primera
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </header>

        {/* ---------- la vía ---------- */}
        <ol className="relative mt-10 pl-10 sm:pl-14">
          {/*
            El raíl y sus traviesas. Va detrás de todo y no captura el ratón:
            es dibujo, no interfaz.
          */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[13px] top-3 w-0.5 bg-amber-200/25 sm:left-[21px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-0 top-3 w-7 sm:w-11"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(253,230,138,0.16) 0 2px, transparent 2px 14px)',
            }}
          />

          {entregas.map((p, i) => {
            const entradilla = sinFirmaDuplicada(p.subtitle, p.author);
            return (
              <li key={p.id} className="relative pb-9 last:pb-0">
                {/* La estación */}
                <span
                  aria-hidden="true"
                  className="absolute -left-10 top-1 grid h-7 w-7 place-items-center rounded-full border border-amber-400/60 bg-[#15181c] font-mono text-[11px] font-bold text-amber-400 sm:-left-14 sm:h-9 sm:w-9 sm:text-xs"
                >
                  {romano(i + 1)}
                </span>

                <a href={enlace(p)} className="group block">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                    Entrega {romano(i + 1)} · {fecha(p.publishedAt)}
                  </span>

                  <div className="mt-2 grid gap-4 sm:grid-cols-[1fr_minmax(0,13rem)] sm:items-start">
                    <div>
                      <h2 className="font-serif-title text-xl font-bold leading-snug transition-colors group-hover:text-amber-300 sm:text-2xl">
                        {tituloLimpio(p.title, nombreSeccion)}
                      </h2>
                      {entradilla && (
                        <p className="mt-2 font-news-body text-sm leading-relaxed text-zinc-400 line-clamp-3">
                          {entradilla}
                        </p>
                      )}
                    </div>

                    {hayFoto(p.imageUrl) && (
                      <span className="block overflow-hidden rounded-lg border border-amber-200/10">
                        <img
                          src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 640px) 208px, 90vw')}
                          alt=""
                          loading="lazy"
                          className="aspect-3/2 w-full object-cover object-[center_38%] opacity-90 transition-all duration-700 group-hover:scale-[1.03] group-hover:opacity-100"
                        />
                      </span>
                    )}
                  </div>
                </a>
              </li>
            );
          })}

          {/* Fin de trayecto: sin esto, la vía se cortaba en seco y parecía que
              faltaba una entrega por cargar. */}
          <li className="relative pt-1">
            <span
              aria-hidden="true"
              className="absolute -left-10 top-0 grid h-7 w-7 place-items-center rounded-full border border-zinc-600 bg-[#15181c] sm:-left-14 sm:h-9 sm:w-9"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
              Fin de la serie
            </span>
          </li>
        </ol>
      </div>
    </div>
  );
};
