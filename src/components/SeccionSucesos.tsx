import React, { useMemo } from 'react';
import { ClipboardList } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { MostrarMas, usarTandas, POR_TANDA } from './MostrarMas';

/**
 * Sucesos: el parte. Un registro fechado, no un escaparate.
 *
 * Es con diferencia la sección más grande —227 piezas, dos veces y media
 * Cultura— y la que llega más a diario: están repartidas en 156 días
 * distintos, a razón de 1,46 por día. No es una revista que se hojea, es un
 * libro de registro que se consulta.
 *
 * De ahí la maqueta, que es la contraria a la de Turismo o Cultura: aquí no
 * manda la fotografía sino la FECHA, puesta en una columna a la izquierda en
 * monoespaciada, y las filas van apretadas para que se recorran doscientas
 * veintisiete con la vista. Es la página de sucesos de toda la vida.
 *
 * POR QUÉ TAMPOCO LLEVA ÍNDICE. Aquí el vocabulario es formulario —detenido,
 * incendio, accidente, robo, juicio— y parecía que clasificar sí saldría. Se
 * midió: con ocho reglas sobre el titular sólo se clasificaba el 65%, y del
 * resto se quedaban fuera reyertas, apuñalamientos, pateras, un terremoto y
 * una trata de personas. Peor aún, muchas piezas casan con dos reglas a la
 * vez —un incendio con víctimas es las dos cosas— y acababan donde mandara el
 * orden de las reglas, que es tanto como decir al azar. Sin índice.
 *
 * Los meses SÍ marcan, porque son ciertos y porque en esta sección el tiempo
 * es la información: en julio de 2026 hay 44 piezas y en diciembre de 2025
 * hay 3. Ese bulto es el incendio de Los Gallardos, y que se vea en el propio
 * archivo dice algo verdadero de lo que pasó aquí.
 *
 * El color es gris frío y deliberadamente sobrio: en esta sección murieron
 * catorce personas en un incendio y hay un niño asesinado. Ni rojos de alarma
 * ni fotografía a toda página.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
  /** Si el servidor guardó más piezas para las siguientes tandas. */
  hayMas?: boolean;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

/** «09 AGO», para la columna de fechas. */
const sello = (iso: string) =>
  new Date(iso)
    .toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })
    .replace('.', '')
    .toUpperCase();

const mesDe = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const mesEnLetra = (iso: string) => {
  const t = new Date(iso).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });

export const SeccionSucesos: React.FC<Props> = ({
  piezas,
  nombreSeccion,
  descripcion,
  hayMas: hayMasAlPrincipio,
}) => {
  const {
    piezas: cargadas,
    hayMas,
    cargando,
    mas,
  } = usarTandas('sucesos', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(
    () => [...cargadas].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)),
    [cargadas]
  );

  /*
    El archivo partido en meses. Se calcula aquí y no dentro del pintado para
    poder poner al lado de cada mes cuántas piezas trae: ese número es lo que
    deja ver de un vistazo que julio de 2026 no fue un mes normal.
  */
  const meses = useMemo(() => {
    const grupos: Array<{ clave: string; nombre: string; piezas: ArticuloEnPortada[] }> = [];
    for (const p of todas.slice(1)) {
      const clave = mesDe(p.publishedAt);
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.clave === clave) ultimo.piezas.push(p);
      else grupos.push({ clave, nombre: mesEnLetra(p.publishedAt), piezas: [p] });
    }
    return grupos;
  }, [todas]);

  if (todas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay piezas en esta sección.
      </p>
    );
  }

  const abre = todas[0];

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera: el mismo orden que en las otras secciones con maqueta propia */}
        <header className="border-b border-[#3a4452]/25 pb-5 dark:border-slate-300/20">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#3a4452] dark:text-slate-300">
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            El parte
          </p>
          <h1 className="mt-1.5 font-serif-title text-4xl font-black leading-none sm:text-5xl">
            {nombreSeccion}
          </h1>
          {descripcion && (
            <p className="mt-3 max-w-2xl font-news-body text-sm leading-relaxed text-zinc-700 dark:text-zinc-400">
              {descripcion}
            </p>
          )}
        </header>

        {/*
          Lo último. Con fotografía, pero contenida: en esta sección la
          apertura a toda página convierte una desgracia en cartel.
        */}
        <article className="border-b border-[#3a4452]/15 py-7 dark:border-slate-300/10">
          <a href={enlace(abre)} className="group grid gap-5 sm:grid-cols-[minmax(0,20rem)_1fr] sm:items-center">
            {hayFoto(abre.imageUrl) && (
              <span className="block overflow-hidden rounded-md bg-[#3a4452]/10">
                <img
                  src={abre.imageUrl}
                  alt=""
                  className="aspect-3/2 w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
              </span>
            )}
            <span className="block">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#3a4452] dark:text-slate-300">
                Lo último
              </span>
              <h2 className="mt-1.5 font-serif-title text-xl font-bold leading-[1.18] transition-colors group-hover:text-[#3a4452] dark:group-hover:text-slate-300 sm:text-[1.7rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-2.5 font-news-body text-sm leading-relaxed text-zinc-700 line-clamp-2 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-2.5 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {fechaLarga(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/* El registro, mes a mes */}
        {meses.map((mes) => (
          <section key={mes.clave} className="pt-7">
            <h2 className="flex items-baseline gap-2.5 border-b border-[#3a4452]/25 pb-1.5 dark:border-slate-300/20">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#3a4452] dark:text-slate-300">
                {mes.nombre}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                {mes.piezas.length}
              </span>
            </h2>

            <ul className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-9">
              {mes.piezas.map((p) => (
                <li key={p.id} className="border-b border-[#3a4452]/12 dark:border-slate-300/8">
                  <a href={enlace(p)} className="group flex items-start gap-3 py-3">
                    {/* La fecha, en columna fija: es lo que alinea el registro. */}
                    <span className="w-14 shrink-0 pt-0.5 font-mono text-[10px] tabular-nums tracking-wide text-zinc-500">
                      {sello(p.publishedAt)}
                    </span>

                    <h3 className="min-w-0 flex-1 font-serif-title text-[15px] font-bold leading-snug transition-colors group-hover:text-[#3a4452] dark:group-hover:text-slate-300">
                      {sinPrefijoMancomunidad(p.title)}
                    </h3>

                    {hayFoto(p.imageUrl) && (
                      <span className="block shrink-0 overflow-hidden rounded bg-[#3a4452]/10">
                        <img
                          src={p.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-12 w-12 object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                        />
                      </span>
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <MostrarMas
          restantes={0}
          hay={hayMas}
          cargando={cargando}
          onMas={mas}
          className="border-[#3a4452]/45 text-[#3a4452] hover:bg-[#3a4452] hover:text-white dark:border-slate-300/40 dark:text-slate-300 dark:hover:bg-slate-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
