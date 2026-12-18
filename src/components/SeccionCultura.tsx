import React, { useMemo } from 'react';
import { Amphora } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { MostrarMas, useTandas, POR_TANDA } from './MostrarMas';
import { porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';

/**
 * Cultura: el suplemento. Jerarquía escalonada y ningún índice.
 *
 * Es la sección más grande —ochenta y nueve piezas, contra sesenta de Turismo
 * y sesenta y tres de Agricultura— y la más desigual: excavaciones en el
 * Cabezo María, presentaciones de novela, el cine de verano de Garrucha, los
 * Moros y Cristianos, el derribo del convento de Cuevas, una copa argárica.
 * No es un tema, son muchos.
 *
 * POR QUÉ NO LLEVA ÍNDICE, que es lo primero que se echa en falta viniendo de
 * las otras tres. Se intentó, y los datos dijeron que no:
 *
 *   · Por asunto no sale. Buscando los nombres propios que se repiten, la
 *     clasificación cubría 58 de 89 y encima erraba: el cajón de «El Argar» se
 *     tragaba TODO lo del CICA —porque CICA es Centro de Interpretación de la
 *     Cultura Argárica— y colgaba esa etiqueta a un recital de lírica; el de
 *     «Cabezo María» se llevaba el Pendón del siglo XVIII de Vera. Un índice
 *     que mete piezas donde no van es peor que no tenerlo.
 *   · Por municipio sí saldría —Antas 33, Cuevas 21, Vera 10—, pero ése es ya
 *     el recurso de la Mancomunidad, de Agricultura y de Turismo. Repetirlo
 *     una cuarta vez no es darle diseño propio a Cultura.
 *
 * Así que aquí la navegación no la da un índice: la da la JERARQUÍA. Una
 * apertura grande, cuatro destacadas debajo y el resto en un archivo denso a
 * dos columnas, que es exactamente cómo está montado el cuadernillo cultural
 * de un periódico —portada, páginas centrales y las de índice al final— y lo
 * que permite recorrer ochenta y cuatro titulares sin fatiga.
 *
 * La escala baja con la fecha, que es lo único que aquí es verdad: lo último
 * manda. Ninguna pieza queda etiquetada con algo que no dice.
 *
 * El barro: el color sale de la cerámica argárica y de la tierra de la
 * comarca, y va más rosado que el crema de Opinión para que no se confundan.
 * La tipografía, la de siempre.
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

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });

/** Cuántas van en el segundo escalón, con fotografía mediana. */
const DESTACADAS = 4;

/** El antetítulo de la sección. El mismo gesto que el sello de las otras. */
const Rotulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8a3d2a] dark:text-orange-300">
    <Amphora className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    {children}
  </span>
);

export const SeccionCultura: React.FC<Props> = ({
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
  } = useTandas('cultura', piezas, POR_TANDA, Boolean(hayMasAlPrincipio));

  const todas = useMemo(
    () => [...cargadas].sort(porOrdenEditorial),
    [cargadas]
  );

  /* El archivo es la lista larga: ahí va la publicidad central. Las
     destacadas son cuatro y llevan foto grande; un banner entre ellas
     rompería la banda de apertura. Es un enganche de React, así que va antes
     del return de sección vacía: detrás, el número de enganches cambiaría
     entre un pintado y otro y React se rompería. */
  const enArchivo = Math.max(0, todas.length - 1 - DESTACADAS);
  const posicionesCentrales = useAnunciosDeSeccion(enArchivo);

  if (todas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl">
        Todavía no hay piezas en esta sección.
      </p>
    );
  }

  const [abre, ...resto] = todas;
  const destacadas = resto.slice(0, DESTACADAS);
  const archivo = resto.slice(DESTACADAS);

  return (
    <div className="text-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        {/* Cabecera: el mismo orden que en las otras secciones con maqueta propia */}
        <header className="border-b border-[#8a3d2a]/25 pb-5 dark:border-orange-200/20">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#8a3d2a] dark:text-orange-300">
            <Amphora className="h-4 w-4" aria-hidden="true" />
            Patrimonio y creación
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

        {/* La apertura del suplemento: fotografía a toda página y titular
            grande debajo, que es como abre un cuadernillo de cultura. */}
        <article className="border-b border-[#8a3d2a]/15 py-8 dark:border-orange-200/10">
          <a href={enlace(abre)} className="group block">
            {hayFoto(abre.imageUrl) && (
              <span className="mb-5 block w-full max-w-5xl overflow-hidden rounded-xl bg-[#8a3d2a]/10 shadow-[0_18px_44px_-28px_rgba(138,61,42,0.6)] ring-1 ring-[#8a3d2a]/10 dark:ring-orange-200/10">
                <img
                  src={abre.imageUrl} {...propsDeFoto(abre.imageUrl, '(min-width: 1024px) 1024px, (min-width: 640px) 96vw, 92vw')}
                  alt=""
                  fetchPriority="high"
                  className="aspect-16/9 w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.02] sm:aspect-[2.2/1] lg:aspect-[2.5/1]"
                />
              </span>
            )}
            <span className="block max-w-4xl">
              <Rotulo>Lo último</Rotulo>
              <h2 className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.11] transition-colors group-hover:text-[#8a3d2a] dark:group-hover:text-orange-300 sm:text-[2.25rem] lg:text-[2.6rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-3 font-news-body text-base leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {fechaLarga(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/* Segundo escalón: cuatro destacadas con fotografía mediana */}
        {destacadas.length > 0 && (
          <ul className="grid grid-cols-1 gap-x-8 gap-y-7 border-b border-[#8a3d2a]/15 py-8 sm:grid-cols-2 dark:border-orange-200/10">
            {destacadas.map((p) => {
              const entradilla = sinFirmaDuplicada(p.subtitle, p.author);
              return (
                <li key={p.id}>
                  <a href={enlace(p)} className="group grid gap-4 sm:grid-cols-[1fr_1.1fr] sm:items-start">
                    {hayFoto(p.imageUrl) && (
                      <span className="block overflow-hidden rounded-md bg-[#8a3d2a]/10">
                        <img
                          src={p.imageUrl} {...propsDeFoto(p.imageUrl, '(min-width: 1024px) 336px, (min-width: 640px) 25vw, 109vw')}
                          alt=""
                          loading="lazy"
                          className="aspect-3/2 w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                        />
                      </span>
                    )}
                    <span className="block">
                      <span className="block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                        {fechaCorta(p.publishedAt)}
                      </span>
                      <h3 className="mt-1 font-serif-title text-lg font-bold leading-snug transition-colors group-hover:text-[#8a3d2a] dark:group-hover:text-orange-300">
                        {sinPrefijoMancomunidad(p.title)}
                      </h3>
                      {entradilla && (
                        <p className="mt-1.5 font-news-body text-sm leading-relaxed text-zinc-700 line-clamp-2 dark:text-zinc-400">
                          {entradilla}
                        </p>
                      )}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}

        {/*
          El archivo. A dos columnas y sin entradilla: son ochenta y cuatro
          titulares y lo que hace falta aquí es recorrerlos con la vista, no
          leerlos. La miniatura va pequeña y cuadrada, sólo para reconocer.
        */}
        {archivo.length > 0 && (
          <section className="pt-8">
            <h2 className="mb-1 font-mono text-[10px] uppercase tracking-[0.22em] text-[#8a3d2a]/70 dark:text-orange-300/70">
              El archivo
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-9">
              {archivo.map((p, indice) => {
                const tocaAnuncio = posicionesCentrales.includes(indice + 1);
                return (
                <React.Fragment key={p.id}>
                <li className="border-t border-[#8a3d2a]/15 dark:border-orange-200/10">
                  <a href={enlace(p)} className="group flex items-start gap-3.5 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                        {fechaCorta(p.publishedAt)}
                      </span>
                      <h3 className="mt-1 font-serif-title text-[15px] font-bold leading-snug transition-colors group-hover:text-[#8a3d2a] dark:group-hover:text-orange-300">
                        {sinPrefijoMancomunidad(p.title)}
                      </h3>
                    </span>
                    {hayFoto(p.imageUrl) && (
                      <span className="block shrink-0 overflow-hidden rounded bg-[#8a3d2a]/10">
                        <img
                          src={p.imageUrl} {...propsDeFoto(p.imageUrl, '112px')}
                          alt=""
                          loading="lazy"
                          className="h-14 w-14 object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                        />
                      </span>
                    )}
                  </a>
                </li>

                {/* Cruza las dos columnas: media fila descuadraría el resto. */}
                {tocaAnuncio && (
                  <li className="py-2 sm:col-span-2">
                    <AdCentralUnidad indice={posicionesCentrales.indexOf(indice + 1)} />
                  </li>
                )}
                </React.Fragment>
                );
              })}
            </ul>
          </section>
        )}

        <MostrarMas
          restantes={0}
          hay={hayMas}
          cargando={cargando}
          onMas={mas}
          className="border-[#8a3d2a]/45 text-[#8a3d2a] hover:bg-[#8a3d2a] hover:text-white dark:border-orange-300/40 dark:text-orange-300 dark:hover:bg-orange-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
