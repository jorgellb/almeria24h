import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { contador } from '../lib/contadorAnuncios';
import { ESCAPARATE_COMERCIAL_VERA } from '../data/escaparates';

/**
 * El espacio de Comercial Vera en la portada, debajo de la fila de trenes,
 * informativos y radio: el mismo sitio que tenía en la web original, donde era
 * un logotipo suelto y un vídeo de Elementor uno encima del otro.
 *
 * Aquí es un escaparate de la casa: una pared de azulejo blanco —es una
 * empresa de cerámica y baño— con el documental de su 50 aniversario colgado
 * como una pantalla, su logotipo en un azulejo y, abajo, un zócalo de
 * cincuenta azulejos, uno por año desde 1976. El último va esmaltado.
 *
 * SE REPARTE SEGÚN SU PROPIO ANCHO (consultas de contenedor, `@4xl:` y
 * compañía) y no según el de la pantalla: las dos columnas de anuncios aparecen
 * a 1280 px y le quitan sitio, así que de 1280 a 1600 px de pantalla el bloque
 * tiene unos 880-895. Con reglas de pantalla, la ficha se quedaba en 300 px y el
 * titular en cinco líneas.
 *
 * ES PUBLICIDAD Y LO DICE. Lleva el rótulo «Publicidad» como el resto de
 * anuncios del diario, y su enlace va marcado como patrocinado.
 *
 * Y CUENTA COMO PUBLICIDAD en las estadísticas del gestor, en el hueco
 * «Escaparate de portada» y a nombre de Comercial Vera (data/escaparates.ts):
 * una vista cuando el documental está a la vista al menos a la mitad, con la
 * misma regla que los banners, y un clic al ponerlo en marcha o al ir a su web.
 *
 * VA ESCRITO AQUÍ y no sale del gestor: es una pieza hecha a medida para un
 * anunciante, no un hueco de los que se rellenan desde el panel de publicidad.
 * Cambiar el vídeo o la imagen es cambiar las constantes de abajo.
 */

const DOCUMENTAL = {
  youtubeId: 'Iu752Gin1lI',
  titulo: 'Dos generaciones, un mismo camino',
  minutos: 36,
  /* El cartel que llevaba el vídeo en la web original. Va en la propia web,
     no en el gestor: así no depende de su dominio el día de la mudanza. */
  cartel: '/img/comercial-vera/documental.jpg',
};
const LOGO = '/img/comercial-vera/logo-50-aniversario.jpg';
const WEB = 'https://comercial-vera.es/';
const DESDE = 1976;

/** Un azulejo por año: de 1976 a 2026 van cincuenta. */
export const AZULEJOS = 50;

/**
 * La dirección del reproductor.
 *
 * El dominio sin seguimiento, que además es el único que la política de
 * contenido del diario deja enmarcar. CON SONIDO, a diferencia de los shorts
 * de la portada: aquí el vídeo no arranca solo, lo arranca el lector con un
 * clic, y un documental de media hora no se ve en silencio. `rel=0` evita que
 * al terminar YouTube proponga vídeos de otros canales.
 */
export function urlDelDocumental(youtubeId: string): string {
  const parametros = new URLSearchParams({
    autoplay: '1',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${parametros}`;
}

/*
  Los tonos de la tira son los de la pared de la exposición que sale en el
  cartel, sacados de la propia foto: los grises tostados de las piezas grandes y
  el mosaico oscuro de debajo. El orden salta a propósito, como en una pared de
  verdad; con un patrón regular parecería una barra de progreso.
*/
const TONOS = ['#9C928F', '#796E69', '#AAA19C', '#5E5752', '#8A827E', '#9F9289', '#47413D', '#95867E'];
const tonoDe = (i: number) => TONOS[(i * 5 + (i >> 2)) % TONOS.length];

// Empieza por lo que se ve en el cartel («Ver el documental, 36 min»), para quien maneja la web con la voz (20-dic).
const ETIQUETA_VER = `Ver el documental, ${DOCUMENTAL.minutos} min: «${DOCUMENTAL.titulo}»`;

type EstadoTira = 'colocada' | 'pendiente' | 'colocando';

export const EscaparateComercialVera: React.FC = () => {
  const [viendo, setViendo] = useState(false);
  const pantalla = useRef<HTMLDivElement | null>(null);

  /* La vista, como en AdCreative: la pantalla a la vista al menos a la mitad.
     El contador no la repite en la misma página. */
  useEffect(() => {
    const nodo = pantalla.current;
    if (!nodo || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting && entrada.intersectionRatio >= 0.49) contador.vista(ESCAPARATE_COMERCIAL_VERA);
      },
      { threshold: 0.5 }
    );
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  /*
    La tira se coloca azulejo a azulejo cuando el lector llega a ella.

    Sale del servidor YA COLOCADA: sin JavaScript, o si el lector prefiere
    menos movimiento, se ve entera y quieta. Sólo se esconde para colocarla si
    al cargar queda por debajo de la pantalla; si ya está a la vista, esconderla
    para volver a ponerla sería un parpadeo.
  */
  const tira = useRef<HTMLDivElement | null>(null);
  const [estadoTira, setEstadoTira] = useState<EstadoTira>('colocada');
  useEffect(() => {
    const el = tira.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    setEstadoTira('pendiente');
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setEstadoTira('colocando');
          observador.disconnect();
        }
      },
      { threshold: 0.6 }
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const ver = () => {
    /* Un clic por ponerlo en marcha: el botón de la ficha sigue ahí con el
       vídeo ya sonando, y volver a pulsarlo no es otro clic. */
    if (!viendo) contador.clic(ESCAPARATE_COMERCIAL_VERA);
    setViendo(true);
    /* En el móvil el botón del texto queda debajo del vídeo: se sube lo justo
       para que el lector vea que ha arrancado. */
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pantalla.current?.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  };

  return (
    <section aria-label="Publicidad: Comercial Vera" className="escaparate-cv @container mt-8 overflow-hidden rounded-t-2xl rounded-b-lg p-4 sm:p-6 lg:p-7">
      <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--cv-tenue)]">Publicidad</p>

      <div className="grid gap-5 @4xl:grid-cols-12 @4xl:gap-8">
        {/* ── La pantalla ── */}
        <div ref={pantalla} className="cv-pantalla relative aspect-video overflow-hidden rounded-lg bg-zinc-950 @4xl:col-span-7">
          {viendo ? (
            <iframe
              src={urlDelDocumental(DOCUMENTAL.youtubeId)}
              title={`Documental «${DOCUMENTAL.titulo}», de Comercial Vera`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              className="absolute inset-0 h-full w-full border-0"
            />
          ) : (
            <button
              type="button"
              onClick={ver}
              aria-label={ETIQUETA_VER}
              className="group absolute inset-0 block h-full w-full text-left focus-visible:outline focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-white"
            >
              <img
                src={DOCUMENTAL.cartel}
                alt=""
                width={1280}
                height={720}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              {/* El velo, sólo abajo: arriba el cartel lleva escrito el título
                  y en medio están los dos protagonistas. */}
              <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
              <span className="absolute bottom-3 left-3 flex items-center gap-3 @md:bottom-5 @md:left-5 @4xl:bottom-6 @4xl:left-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[var(--cv-pizarra)] shadow-lg transition-transform duration-300 group-hover:scale-110 @md:h-14 @md:w-14">
                  <Play className="ml-0.5 h-5 w-5 fill-current @md:h-6 @md:w-6" />
                </span>
                {/* En el móvil el cartel es pequeño y el rótulo taparía a los
                    dos protagonistas: ahí basta el botón redondo. */}
                <span className="hidden flex-col text-white @md:flex">
                  <span className="text-base font-bold">Ver el documental</span>{' '}
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/70">
                    {DOCUMENTAL.minutos} min
                  </span>
                </span>
              </span>
            </button>
          )}
        </div>

        {/* ── La ficha ── */}
        <div className="flex flex-col @4xl:col-span-5">
          <div className="cv-azulejo w-64 max-w-full rounded-[3px] bg-white px-4 py-3">
            <img
              src={LOGO}
              alt="Comercial Vera, cerámica y baño. 50 aniversario"
              width={400}
              height={109}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
            />
          </div>

          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--cv-tenue)]">
            Documental · {DOCUMENTAL.minutos} min
          </p>
          {/* El cartel ya lleva escrito el título del documental. El rótulo
              grande es el titular con que lo publicó el periódico, con el
              mismo juego de fino y grueso que la letra del cartel. */}
          <p className="mt-2 text-[1.65rem] leading-[1.1] tracking-[-0.02em] @lg:text-3xl @4xl:text-[1.8rem] @6xl:text-[2rem]">
            <span className="block font-normal">
              50 años <span className="@4xl:block">construyendo historia</span>
            </span>{' '}
            <span className="block font-extrabold">en el Levante almeriense</span>
          </p>
          <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-[var(--cv-tenue)]">
            «{DOCUMENTAL.titulo}» recorre la empresa familiar que Paco Gallardo abrió en {DESDE} en la
            calle Alfredo Almunia de Vera, contada por quienes la levantaron.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 @4xl:mt-auto @4xl:pt-6">
            <button
              type="button"
              onClick={ver}
              aria-label={ETIQUETA_VER}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--cv-pizarra)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cv-pizarra)] dark:bg-white dark:text-[var(--cv-pizarra)] dark:hover:bg-zinc-200 dark:focus-visible:outline-white"
            >
              <Play className="h-4 w-4 fill-current" />
              Ver el documental
            </button>
            <a
              href={WEB}
              target="_blank"
              rel="sponsored noopener"
              onClick={() => contador.clic(ESCAPARATE_COMERCIAL_VERA)}
              className="inline-flex items-center gap-1 text-sm font-semibold underline decoration-[var(--cv-junta-fuerte)] decoration-2 underline-offset-4 transition-colors hover:decoration-current"
            >
              comercial-vera.es
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>

      {/*
        ── El zócalo: cincuenta años, un azulejo por año ──

        Va de borde a borde, al pie de la pared, como el zócalo de azulejo de
        una casa andaluza. Las juntas son el hueco entre piezas, que deja ver
        el color de la junta que hay debajo. Por él la pared redondea poco las
        esquinas de abajo: con el radio de las de arriba se comería media pieza
        de cada extremo, y una de ellas es la esmaltada.
      */}
      <div className="mt-7 flex items-baseline justify-between gap-3 font-mono text-[11px] font-semibold tracking-wider text-[var(--cv-tenue)]">
        <span>{DESDE}</span>
        <span className="text-[10px] font-normal uppercase tracking-[0.22em]">Un azulejo por año</span>
        <span>{DESDE + AZULEJOS}</span>
      </div>
      <div
        ref={tira}
        data-tira={estadoTira}
        aria-hidden="true"
        className="cv-zocalo -mx-4 -mb-4 mt-2 grid grid-cols-[repeat(25,minmax(0,1fr))] gap-[2px] pt-[2px] sm:-mx-6 sm:-mb-6 @2xl:grid-cols-[repeat(50,minmax(0,1fr))] lg:-mx-7 lg:-mb-7"
      >
        {Array.from({ length: AZULEJOS }, (_, i) => (
          <span
            key={i}
            data-azulejo={i}
            className={`cv-pieza aspect-square ${i === AZULEJOS - 1 ? 'cv-esmaltada' : ''}`}
            style={{ '--i': i, backgroundColor: i === AZULEJOS - 1 ? undefined : tonoDe(i) } as React.CSSProperties}
          />
        ))}
      </div>
      <p className="sr-only">Cincuenta años de Comercial Vera, de {DESDE} a {DESDE + AZULEJOS}.</p>
    </section>
  );
};
