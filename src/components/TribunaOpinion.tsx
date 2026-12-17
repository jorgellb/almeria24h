import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';
import type { DatosColumna } from '../lib/tribuna';
import { anioDeColumna as anio, fechaDeColumna as fechaCorta } from '../lib/fechaDeColumna';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { MostrarMas, useReveladas, POR_TANDA } from './MostrarMas';
import { porOrdenEditorial } from '../lib/ordenEditorial';
import { enCapital, esLaCasa } from '../lib/opinion';
import '../styles/tribuna.css';
import { propsDeFoto } from '../lib/fotos';

/**
 * La sección de Opinión.
 *
 * Habla el idioma de la columna por dentro (opinion/CabeceraTribuna.astro): el
 * SELLO —retrato redondo con un anillo que lleva el nombre— abre la página con
 * la última columna, y su seña propia es la MESA DE FIRMAS: un retrato por
 * columnista, en tinta hasta que se le señala. Pulsar uno cambia la apertura
 * por la ficha de esa firma y deja abajo solo sus columnas.
 *
 * De las tres maquetas de agosto se conservan las cinco decisiones que
 * funcionaban en el bloque de portada: retrato pequeño y redondo junto a la
 * firma, titular en cursiva, fecha en monoespaciada, filete bajo la firma y
 * entradilla en Merriweather. Lo nuevo es lo que el bloque no tenía sitio para
 * hacer: presentar a quien escribe.
 *
 * La firma de cada columna se lee de su texto en el servidor
 * (lib/cms/columnasDeOpinion.ts) y llega en `columnas`, por slug. Sin ese dato
 * —si el gestor falló— se usa el autor de WordPress, como antes.
 */

interface Props {
  piezas: ArticuloEnPortada[];
  nombreSeccion: string;
  descripcion?: string | null;
  /** Lo leído de cada columna, por slug. */
  columnas?: Record<string, DatosColumna>;
}

interface Columna {
  pieza: ArticuloEnPortada;
  firma: string | null;
  titulo: string;
  quienEs: string | null;
  retrato: string | null;
  entradilla: string | null;
}

const RESPALDO = '/img/placeholder-almeria.svg';
const SIN_DATOS: Record<string, DatosColumna> = {};

/** Iniciales para cuando no hay retrato. */
const iniciales = (nombre: string | null) =>
  (nombre ?? '')
    .split(/\s+/)
    .filter((p) => p && !/^(de|del|la|las|los|y)$/i.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

const columnasDeTexto = (n: number) => `${n} ${n === 1 ? 'columna' : 'columnas'}`;

/** Lo de cada pieza: lo leído en el servidor o, sin ello, lo que trae WordPress. */
function leer(p: ArticuloEnPortada, datos?: DatosColumna): Columna {
  if (datos) return { pieza: p, ...datos, titulo: datos.titulo || p.title };
  const autor = p.author?.trim();
  return {
    pieza: p,
    firma: autor && !esLaCasa(autor) ? enCapital(autor) : null,
    titulo: p.title,
    quienEs: null,
    retrato: p.imageUrl && p.imageUrl !== RESPALDO ? p.imageUrl : null,
    entradilla: sinFirmaDuplicada(p.subtitle, p.author) || null,
  };
}

/**
 * El sello de la columna por dentro: el anillo lleva el nombre y gira hasta su
 * sitio al aparecer. Con «reducir movimiento», ya está quieto (tribuna.css).
 */
const Sello: React.FC<{ firma: string | null; retrato: string | null }> = ({ firma, retrato }) => {
  const id = useId();
  const R = 84;
  const vuelta = Number((2 * Math.PI * R).toFixed(2));
  const unidad = `${(firma ?? 'Actualidad Almanzora').toUpperCase()} · OPINIÓN · `;
  const leyenda = unidad.repeat(Math.max(1, Math.round(48 / unidad.length)));
  const cuerpo = Math.min(15, Math.max(9.5, 660 / leyenda.length)).toFixed(1);
  const arco = `M100 ${100 - R}a${R} ${R} 0 1 1 0 ${2 * R}a${R} ${R} 0 1 1 0 ${-2 * R}`;
  const letras = iniciales(firma);

  return (
    <div className="trib-sello gira" aria-hidden="true">
      {retrato ? (
        <img className="trib-sello-foto" src={retrato} {...propsDeFoto(retrato, '(min-width: 1024px) 128px, (min-width: 640px) 14vw, 20vw')} alt="" />
      ) : (
        <span className="trib-sello-foto trib-sello-vacio">{letras || '“'}</span>
      )}
      <svg className="trib-sello-anillo" viewBox="0 0 200 200">
        <defs>
          <path id={`${id}-arco`} d={arco} />
        </defs>
        <circle cx="100" cy="100" r="99" className="trib-sello-borde" />
        <circle cx="100" cy="100" r="70" className="trib-sello-borde" />
        <text className="trib-sello-texto" fontSize={cuerpo}>
          <textPath href={`#${id}-arco`} textLength={vuelta} lengthAdjust="spacing">
            {leyenda}
          </textPath>
        </text>
      </svg>
    </div>
  );
};

/** Firma y fecha, con el filete debajo: el gesto que ordena cada columna de la rejilla. */
const Credito: React.FC<{ c: Columna }> = ({ c }) => (
  <>
    <span className="flex items-center gap-3.5">
      <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-amber-900/10 ring-1 ring-amber-900/20 dark:bg-amber-100/10 dark:ring-amber-100/15">
        {c.retrato ? (
          <img src={c.retrato} {...propsDeFoto(c.retrato, '56px')} alt="" loading="lazy" className="h-full w-full object-cover object-[center_30%]" />
        ) : (
          <span className="font-serif-title text-base font-black italic text-amber-900/70 dark:text-amber-500/80">
            {iniciales(c.firma) || '“'}
          </span>
        )}
      </span>
      <span className="min-w-0">
        {/* Sin recorte: una firma cortada a la mitad se lee como un fallo. */}
        <span className="block text-[11px] font-bold uppercase leading-tight tracking-[0.15em] text-amber-900 dark:text-amber-500">
          {c.firma ?? 'Redacción'}
        </span>
        <span className="mt-0.5 block font-mono text-[10px] uppercase text-zinc-500">
          {fechaCorta(c.pieza.publishedAt)}
        </span>
      </span>
    </span>
    <span className="mt-4 mb-3 block h-px bg-amber-900/20 dark:bg-amber-100/15" />
  </>
);

export const TribunaOpinion: React.FC<Props> = ({ piezas, nombreSeccion, descripcion, columnas = SIN_DATOS }) => {
  /*
    Firma elegida. Se filtra aquí y no navegando porque esta sección tiene el
    archivo COMPLETO (43 columnas): la mesa cuenta sobre todo.
  */
  const [firmaActiva, setFirmaActiva] = useState<string | null>(null);
  const ficha = useRef<HTMLElement>(null);

  const todas = useMemo(
    () => [...piezas].sort(porOrdenEditorial).map((p) => leer(p, columnas[p.slug])),
    [piezas, columnas]
  );

  /* La mesa, sobre TODAS: con una firma elegida sigue entera para poder cambiar. */
  const firmas = useMemo(() => {
    const mesa = new Map<string, { n: number; retrato: string | null; quienEs: string | null; desde: number; hasta: number }>();
    for (const c of todas) {
      if (!c.firma) continue;
      const cuando = anio(c.pieza.publishedAt);
      const f = mesa.get(c.firma);
      if (!f) {
        mesa.set(c.firma, { n: 1, retrato: c.retrato, quienEs: c.quienEs, desde: cuando, hasta: cuando });
        continue;
      }
      f.n += 1;
      f.retrato ??= c.retrato;
      f.quienEs ??= c.quienEs;
      f.desde = Math.min(f.desde, cuando);
      f.hasta = Math.max(f.hasta, cuando);
    }
    return [...mesa.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0], 'es'));
  }, [todas]);

  const ordenadas = useMemo(
    () => (firmaActiva ? todas.filter((c) => c.firma === firmaActiva) : todas),
    [todas, firmaActiva]
  );

  /*
    Sin firma elegida, la primera columna abre y la rejilla sigue con el resto;
    con firma, abre su ficha y la rejilla las lleva todas.

    El enganche va ANTES del return de lista vacía: React no admite que cambie
    el número de enganches entre un pintado y otro.
  */
  const lista = firmaActiva ? ordenadas : ordenadas.slice(1);
  const { visibles: aLaVista, restantes, mas, reiniciar } = useReveladas(lista, POR_TANDA);
  useEffect(reiniciar, [firmaActiva, reiniciar]);

  /* Al elegir firma, su ficha a la vista si se quedó por encima. */
  useEffect(() => {
    if (!firmaActiva || !ficha.current) return;
    if (ficha.current.getBoundingClientRect().top < 0) {
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ficha.current.scrollIntoView({ block: 'start', behavior: quieto ? 'auto' : 'smooth' });
    }
  }, [firmaActiva]);

  const posicionesCentrales = useAnunciosDeSeccion(aLaVista.length);

  /* Tramos: uno por anuncio y el resto al final; cada uno es su propia rejilla
     para que los filetes, que van por posición en la fila, no se descuadren. */
  const tramos = useMemo(() => {
    const grupos: { columnas: Columna[]; anuncio: number | null }[] = [];
    let actual: Columna[] = [];
    aLaVista.forEach((c, i) => {
      actual.push(c);
      if (posicionesCentrales.includes(i + 1)) {
        grupos.push({ columnas: actual, anuncio: posicionesCentrales.indexOf(i + 1) });
        actual = [];
      }
    });
    if (actual.length > 0) grupos.push({ columnas: actual, anuncio: null });
    return grupos;
  }, [aLaVista, posicionesCentrales]);

  if (todas.length === 0) {
    return (
      <p className="py-16 text-center font-serif-title text-2xl italic">Todavía no hay columnas publicadas.</p>
    );
  }

  const abre = ordenadas[0]!;
  const elegida = firmaActiva ? firmas.find(([f]) => f === firmaActiva)?.[1] : undefined;
  const elegir = (firma: string) => setFirmaActiva((actual) => (actual === firma ? null : firma));

  return (
    <div className="tribuna-seccion">
      <div className="mx-auto max-w-7xl px-4 pb-5 md:pb-6">
        <header className="pb-2">
          <p className="trib-ante">
            <strong>Tribuna</strong>
            <span className="trib-hilo" aria-hidden="true" />
            <span>
              {columnasDeTexto(todas.length)} · {firmas.length} firmas
            </span>
          </p>
          <h1 className="trib-h1">{nombreSeccion}</h1>
          {descripcion && <p className="trib-descripcion">{descripcion}</p>}
        </header>

        {firmaActiva && elegida ? (
          /* La ficha de la firma elegida: quién es y cuánto ha escrito aquí. */
          <section ref={ficha} className="trib-apertura trib-ficha" aria-label={`Columnas de ${firmaActiva}`}>
            <Sello key={firmaActiva} firma={firmaActiva} retrato={elegida.retrato} />
            <span className="trib-apertura-ante">Firma de la Tribuna</span>
            <h2 className="trib-apertura-titulo">{firmaActiva}</h2>
            {elegida.quienEs && <p className="trib-entradilla trib-ficha-quien">{elegida.quienEs}</p>}
            <p className="trib-pie">
              <span>
                {columnasDeTexto(elegida.n)} ·{' '}
                {elegida.desde === elegida.hasta ? elegida.desde : `${elegida.desde}–${elegida.hasta}`}
              </span>
              <button type="button" className="trib-volver" onClick={() => setFirmaActiva(null)}>
                Ver todas las firmas
              </button>
            </p>
          </section>
        ) : (
          /* La columna que abre, con el sello de la columna por dentro. */
          <article className="trib-apertura">
            <a href={enlace(abre.pieza)} className="block">
              <Sello key="abre" firma={abre.firma} retrato={abre.retrato} />
              <span className="trib-apertura-ante">
                <time dateTime={abre.pieza.publishedAt}>{fechaCorta(abre.pieza.publishedAt)}</time>
              </span>
              <h2 className="trib-apertura-titulo">{abre.titulo}</h2>
              <p className="trib-firma">
                <span className="trib-raya" aria-hidden="true" />
                <span className="trib-nombre">{abre.firma ?? 'Redacción'}</span>
                {abre.quienEs && <span className="trib-quien">{abre.quienEs}</span>}
              </p>
              {abre.entradilla && <p className="trib-entradilla">{abre.entradilla}</p>}
              <p className="trib-pie">
                <span className="trib-leer">Leer la columna →</span>
              </p>
            </a>
          </article>
        )}

        {/* La mesa de firmas: un retrato por columnista. */}
        {firmas.length > 1 && (
          <nav className="trib-mesa" aria-label="Firmas de la Tribuna">
            <p className="trib-mesa-cabeza">
              <strong>Las firmas</strong>
              <span>Pulsa una para leer solo sus columnas</span>
            </p>
            <ul className="trib-mesa-lista">
              {firmas.map(([nombre, f]) => {
                const activa = firmaActiva === nombre;
                return (
                  <li key={nombre}>
                    <button
                      type="button"
                      className="trib-firma-boton"
                      aria-pressed={activa}
                      /* Pulsar la misma firma deshace el filtro. */
                      onClick={() => elegir(nombre)}
                    >
                      <span className="trib-mini" aria-hidden="true">
                        <svg viewBox="0 0 76 76">
                          <circle cx="38" cy="38" r="36" className="trib-mini-picado" />
                          <circle cx="38" cy="38" r="31" className="trib-mini-aro" />
                        </svg>
                        {f.retrato ? (
                          <img src={f.retrato} {...propsDeFoto(f.retrato, '56px')} alt="" loading="lazy" />
                        ) : (
                          <span className="trib-mini-iniciales">{iniciales(nombre)}</span>
                        )}
                      </span>
                      <span className="trib-firma-nombre">{nombre}</span>
                      <span className="trib-firma-cuenta">{columnasDeTexto(f.n)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {tramos.map((tramo) => (
          <React.Fragment key={tramo.columnas[0]!.pieza.id}>
            <ul className="grid grid-cols-1 sm:-mx-4 sm:grid-cols-2 lg:grid-cols-3">
              {tramo.columnas.map((c) => (
                <li
                  key={c.pieza.id}
                  /* Filetes por posición en la fila (las `lg:` mandan en tres columnas). */
                  className="border-amber-900/15 px-0 py-7 [&:not(:first-child)]:border-t sm:px-4 sm:[&:nth-child(-n+2)]:border-t-0 sm:[&:nth-child(2n)]:border-l lg:[&:nth-child(-n+3)]:border-t-0 lg:[&:nth-child(3n)]:border-l lg:[&:nth-child(3n+1)]:border-l-0 lg:[&:nth-child(3n+2)]:border-l dark:border-amber-100/10"
                >
                  <a href={enlace(c.pieza)} className="group block">
                    <Credito c={c} />
                    <h3 className="font-serif-title text-xl font-bold italic leading-snug transition-colors group-hover:text-amber-800 dark:group-hover:text-amber-500">
                      {c.titulo}
                    </h3>
                    {c.entradilla && (
                      <p className="mt-2.5 line-clamp-4 font-news-body text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {c.entradilla}
                      </p>
                    )}
                  </a>
                </li>
              ))}
            </ul>

            {tramo.anuncio !== null && (
              <div className="py-7">
                <AdCentralUnidad indice={tramo.anuncio} />
              </div>
            )}
          </React.Fragment>
        ))}

        <MostrarMas
          restantes={restantes}
          conCifra
          onMas={mas}
          className="border-amber-900/40 text-amber-900 hover:bg-amber-900 hover:text-[#f4ecdd] dark:border-amber-500/40 dark:text-amber-500 dark:hover:bg-amber-500 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
