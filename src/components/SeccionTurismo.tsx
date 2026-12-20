import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { ArticuloEnPortada } from '../data/newsData';
import { sinFirmaDuplicada } from './BloquesDestacados';
import { MostrarMas, POR_TANDA } from './MostrarMas';
import { sinPrefijoMancomunidad } from '../lib/titulos';
import { AdCentralUnidad, useAnunciosDeSeccion } from './AdCentral';
import { porOrdenEditorial } from '../lib/ordenEditorial';
import { propsDeFoto } from '../lib/fotos';

/**
 * Turismo: el archivo montado como una guía de destinos.
 *
 * De las sesenta piezas, CINCUENTA Y NUEVE llevan pueblo —Vera veintiuna,
 * Mojácar catorce, Cuevas once, Antas nueve, Garrucha seis, Pulpí seis,
 * Carboneras cinco— y las sesenta traen fotografía. Ninguna otra sección tiene
 * los dos datos tan redondos, y los dos dicen lo mismo: aquí no manda cuándo
 * pasó, manda DÓNDE, y se mira antes de leerse.
 *
 * Por eso esta sección no repite el recurso de Agricultura. Allí el
 * municipio es un filtro que se pone encima de una lista cronológica; aquí el municipio ES la estructura: el archivo va
 * agrupado por destino, con su índice arriba para saltar al que interese. Es
 * como está montada cualquier guía de viaje, y es lo que busca quien entra en
 * la sección de turismo de un periódico comarcal: no «lo último», sino «qué
 * hay en Mojácar».
 *
 * Y como todas traen foto, la fotografía manda en la ficha —rejilla de
 * tarjetas con imagen a 4:3— en vez de ir de miniatura al lado del titular
 * como en Agricultura.
 *
 * La tipografía no se toca: serif en titulares, la de cuerpo en entradillas,
 * monoespaciada en fechas y rótulos.
 */

export interface DestinoDeEntrada {
  slug: string;
  nombre: string;
}

interface Props {
  piezas: ArticuloEnPortada[];
  /** Municipios de cada pieza, por slug. Los calcula la página de sección. */
  municipios: Record<string, DestinoDeEntrada[]>;
  nombreSeccion: string;
  descripcion?: string | null;
}

/**
 * A partir de aquí una pieza deja de ser de un pueblo y es de la comarca.
 *
 * Diez de las sesenta nombran más de un municipio, y una de ellas nombra
 * siete: «Deportes náuticos, senderismo y catamarán: el Levante acoge un fin
 * de semana de actividades». Repitiéndola bajo cada destino saldría siete
 * veces en la misma página y parecería un fallo. Con dos —los espigones de
 * Vera y Garrucha, la carretera de Antas y Vera— sí sale en los dos, que es lo
 * que espera quien lee la guía por el pueblo que le toca.
 */
const DEMASIADOS_PUEBLOS = 3;

const COMARCA = { slug: 'levante', nombre: 'Todo el Levante' };

const RESPALDO = '/img/placeholder-almeria.svg';
const hayFoto = (url?: string) => Boolean(url) && url !== RESPALDO;

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });

const enlace = (p: ArticuloEnPortada) => p.href ?? `/entrada/${p.slug}`;

/** El rótulo de la sección: chincheta y nombre del sitio. */
const Rotulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#0f5a54] dark:text-teal-300">
    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    {children}
  </span>
);

/** Una pieza dentro de un destino. La fotografía manda. */
const Ficha: React.FC<{ pieza: ArticuloEnPortada }> = ({ pieza }) => {
  const entradilla = sinFirmaDuplicada(pieza.subtitle, pieza.author);
  return (
    <li>
      <a href={enlace(pieza)} className="group block">
        {hayFoto(pieza.imageUrl) && (
          <span className="block overflow-hidden rounded-lg bg-[#0f5a54]/10">
            <img
              src={pieza.imageUrl} {...propsDeFoto(pieza.imageUrl, '(min-width: 1024px) 648px, (min-width: 640px) 75vw, 145vw')}
              alt=""
              loading="lazy"
              className="aspect-4/3 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            />
          </span>
        )}
        <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
          {fechaCorta(pieza.publishedAt)}
        </span>
        <h3 className="mt-1.5 font-serif-title text-lg font-bold leading-snug transition-colors group-hover:text-[#0f5a54] dark:group-hover:text-teal-300">
          {sinPrefijoMancomunidad(pieza.title)}
        </h3>
        {entradilla && (
          <p className="mt-2 font-news-body text-sm leading-relaxed text-zinc-700 line-clamp-2 dark:text-zinc-400">
            {entradilla}
          </p>
        )}
      </a>
    </li>
  );
};

export const SeccionTurismo: React.FC<Props> = ({
  piezas,
  municipios,
  nombreSeccion,
  descripcion,
}) => {
  const todas = useMemo(
    () => [...piezas].sort(porOrdenEditorial),
    [piezas]
  );

  /*
    Los destinos, con sus piezas dentro. Se ordenan por número, que es donde
    está la actualidad: Vera y Mojácar primero, y «Todo el Levante» al final
    porque no es un sitio al que se vaya, es el cajón de lo comarcal.
  */
  const destinos = useMemo(() => {
    const grupos = new Map<string, { nombre: string; piezas: ArticuloEnPortada[] }>();

    const meter = (destino: DestinoDeEntrada, pieza: ArticuloEnPortada) => {
      const grupo = grupos.get(destino.slug) ?? { nombre: destino.nombre, piezas: [] };
      grupo.piezas.push(pieza);
      grupos.set(destino.slug, grupo);
    };

    for (const p of todas) {
      const suyos = municipios[p.slug] ?? [];
      if (suyos.length === 0 || suyos.length >= DEMASIADOS_PUEBLOS) meter(COMARCA, p);
      else for (const m of suyos) meter(m, p);
    }

    return [...grupos.entries()]
      .map(([slug, g]) => ({ slug, ...g }))
      .sort((a, b) => {
        if (a.slug === COMARCA.slug) return 1;
        if (b.slug === COMARCA.slug) return -1;
        return b.piezas.length - a.piezas.length || a.nombre.localeCompare(b.nombre);
      });
  }, [todas, municipios]);

  /*
    Aquí el botón no puede cortar por el final, como en las demás: el índice de
    arriba salta con anclas a cada destino, y si Pulpí no estuviera pintado
    todavía, su enlace no llevaría a ninguna parte.

    Así que el tope va DENTRO de cada destino —se enseñan las primeras de cada
    uno— y el botón lo sube para todos a la vez. Siguen estando los nueve
    destinos y todas las anclas funcionan; lo que crece es cuánto se ve de cada
    sitio, que es como se hojea una guía.
  */
  const POR_DESTINO = 9;
  const [porDestino, setPorDestino] = useState(POR_DESTINO);

  /* Se cuenta sobre todas las fichas a la vista, no destino a destino: por
     destinos, uno con dos piezas se llevaría un anuncio igual que otro con
     veinte, y la publicidad saldría a rachas.

     VA DESPUÉS DE `porDestino` Y NO ANTES. Puesto arriba, el componente
     reventaba al renderizar —se usa una constante de bloque antes de su
     declaración—, y la sección salía en blanco: cero fichas y la respuesta
     cortada a la mitad. El comprobador de tipos no dijo nada. */
  const posicionesCentrales = useAnunciosDeSeccion(
    destinos.reduce((n, d) => n + Math.min(d.piezas.length, porDestino), 0)
  );

  /* Se cuenta al pintar, para saber tras qué ficha va cada anuncio. */
  let celda = 0;
  const restantes = useMemo(
    () => destinos.reduce((n, d) => n + Math.max(0, d.piezas.length - porDestino), 0),
    [destinos, porDestino]
  );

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
        <header className="border-b border-[#0f5a54]/25 pb-5 dark:border-teal-200/20">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-[#0f5a54] dark:text-teal-300">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Guía de destinos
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

        {/* Lo último de la sección, con la fotografía a toda página. En
            turismo la imagen ES la noticia: un paisaje de 320 píxeles no
            convence a nadie de ir. */}
        <article className="border-b border-[#0f5a54]/15 py-8 dark:border-teal-200/10">
          <a href={enlace(abre)} className="group block">
            {hayFoto(abre.imageUrl) && (
              <span className="mb-5 block w-full max-w-5xl overflow-hidden rounded-xl bg-[#0f5a54]/10 shadow-[0_18px_44px_-28px_rgba(15,90,84,0.6)] ring-1 ring-[#0f5a54]/10 dark:ring-teal-200/10">
                <img
                  src={abre.imageUrl} {...propsDeFoto(abre.imageUrl, '(min-width: 1024px) 1024px, (min-width: 640px) 96vw, 92vw')}
                  alt=""
                  fetchPriority="high"
                  className="aspect-16/9 w-full object-cover object-[center_38%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.02] sm:aspect-[2.2/1] lg:aspect-[2.5/1]"
                />
              </span>
            )}
            <span className="block max-w-4xl">
              <Rotulo>
                {(municipios[abre.slug] ?? []).length > 0
                  ? (municipios[abre.slug] ?? []).map((m) => m.nombre).join(' · ')
                  : COMARCA.nombre}
              </Rotulo>
              <h2 className="mt-2 font-serif-title text-[1.75rem] font-bold leading-[1.13] transition-colors group-hover:text-[#0f5a54] dark:group-hover:text-teal-300 sm:text-[2.2rem] lg:text-[2.5rem]">
                {sinPrefijoMancomunidad(abre.title)}
              </h2>
              {sinFirmaDuplicada(abre.subtitle, abre.author) && (
                <p className="mt-3 font-news-body text-base leading-relaxed text-zinc-700 line-clamp-3 dark:text-zinc-400">
                  {sinFirmaDuplicada(abre.subtitle, abre.author)}
                </p>
              )}
              <span className="mt-3 block font-mono text-[10px] uppercase tracking-wide text-zinc-500">
                {fechaCorta(abre.publishedAt)}
              </span>
            </span>
          </a>
        </article>

        {/*
          El índice de destinos. Aquí no filtra: LLEVA. En Opinión y en
          Agricultura el índice esconde lo que no has elegido, porque allí lo
          que se busca es una firma o un pueblo concretos dentro de una lista.
          Una guía no funciona así: están todos los sitios, siempre, y el
          índice sólo te ahorra el desplazamiento hasta el que te interesa.
        */}
        <nav aria-label="Destinos" className="border-b border-[#0f5a54]/15 py-5 dark:border-teal-200/10">
          <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#0f5a54]/70 dark:text-teal-300/70">
            Destinos
          </p>
          <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            {destinos.map((d) => (
              <li key={d.slug}>
                <a
                  href={`#destino-${d.slug}`}
                  className="flex items-baseline gap-1.5 border-b border-transparent transition-colors hover:border-[#0f5a54]/40 dark:hover:border-teal-300/40"
                >
                  <span className="font-serif-title text-[15px] font-bold">{d.nombre}</span>
                  <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                    {d.piezas.length}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Cada destino, con lo suyo */}
        {destinos.map((d) => (
          <section
            key={d.slug}
            id={`destino-${d.slug}`}
            /* Hueco arriba para que la cabecera fija no tape el título al
               llegar desde el índice. */
            className="scroll-mt-24 border-b border-[#0f5a54]/15 py-9 last:border-b-0 dark:border-teal-200/10"
          >
            <header className="mb-6 flex items-baseline gap-3">
              <h2 className="flex items-center gap-2 font-serif-title text-2xl font-black sm:text-3xl">
                <MapPin
                  className="h-5 w-5 shrink-0 text-[#0f5a54] dark:text-teal-300"
                  aria-hidden="true"
                />
                {d.nombre}
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-zinc-500">
                {d.piezas.length}
              </span>
            </header>

            <ul className="grid grid-cols-1 gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {d.piezas.slice(0, porDestino).map((p) => {
                const numero = celda++;
                const tocaAnuncio = posicionesCentrales.includes(numero + 1);
                return (
                  <React.Fragment key={`${d.slug}-${p.id}`}>
                    <Ficha pieza={p} />
                    {/* Cruza las tres columnas: una ficha de ancho suelto
                        dejaría la rejilla descuadrada hacia abajo. */}
                    {tocaAnuncio && (
                      <li className="py-2 sm:col-span-2 lg:col-span-3">
                        <AdCentralUnidad indice={posicionesCentrales.indexOf(numero + 1)} />
                      </li>
                    )}
                  </React.Fragment>
                );
              })}
            </ul>
          </section>
        ))}

        <MostrarMas
          restantes={restantes}
          conCifra
          onMas={() => setPorDestino((n) => n + POR_TANDA)}
          className="border-[#0f5a54]/45 text-[#0f5a54] hover:bg-[#0f5a54] hover:text-white dark:border-teal-300/40 dark:text-teal-300 dark:hover:bg-teal-300 dark:hover:text-zinc-900"
        />
      </div>
    </div>
  );
};
