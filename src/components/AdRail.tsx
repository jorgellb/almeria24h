import React from 'react';
import { AD_HEIGHT, AD_WIDTH, isFilled, type AdSlot } from '../data/ads';
import { mobileOrder, railSlots, useAdSlots } from '../lib/adsClient';
import { AdCreative } from './AdCreative';

/*
  Los raíles son componentes de React y no de Astro por una razón práctica:
  la portada entera vive dentro de una isla de React, y una isla no puede
  contener componentes .astro. Así los usan tanto la portada (dentro de la
  isla) como las fichas de noticia (donde Astro los renderiza a HTML estático,
  sin hidratar, porque no llevan directiva client:*).
*/

interface AdRailProps {
  side: 'left' | 'right';
}

/**
 * Visibilidad por ancho de pantalla.
 *
 *   < 1280px  sin raíles: se intercalan entre las noticias (`AdInlineTodos`)
 *   1280px    los dos, de 160 a 300 px según el ancho (`.con-bandas` en global.css)
 *   1600px    los dos, a 300 px
 *
 * El derecho aparecía a 1.400 y se bajó a 1.280 (Jorge, 18-dic): ahí caen los
 * portátiles de 1.366×768 y los Full HD con el escalado de Windows al 150 %,
 * que el navegador ve como 1.280×720. Por debajo no caben: a 1.100 la columna
 * se queda en 700 y el titular de apertura se parte palabra a palabra.
 *
 * El izquierdo aparecía a 1.600 y, hasta entonces, sus anuncios los acogía el
 * derecho. Jorge, 18-dic 21:06: «los portátiles de 13 y 14 pulgadas se tienen
 * que ver las dos bandas laterales». Ahora salen los dos desde 1.280 y lo que
 * se ajusta es su ancho, no su presencia: la columna se queda en unos 880-895
 * px, lo mismo que aguantaba con una sola banda.
 */
const VISIBILITY: Record<AdRailProps['side'], string> = {
  left: 'hidden min-[1280px]:block',
  /*
    `order-last`: en el HTML el derecho va ANTES de la columna, junto al
    izquierdo, y se coloca a la derecha por CSS. La página llega a trozos: si
    el carril venía detrás de la columna, el navegador pintaba la columna a
    todo lo ancho y la estrechaba al llegar él (un salto de 0,155 en la
    portada a 1.400 px). Va oculto a lectores de pantalla, así que el orden
    del HTML no le cambia nada a nadie.
  */
  right: 'hidden min-[1280px]:block order-last',
};

export const AdRail: React.FC<AdRailProps> = ({ side }) => {
  const { slots: all, ready } = useAdSlots();
  const slots = railSlots(all, side);

  const visible = slots.filter(isFilled);

  /*
    MIENTRAS LLEGA LA LISTA, EL CARRIL YA OCUPA SU SITIO (vacío).

    Antes no lo reservaba, por si al final no había campañas. Pero casi
    siempre las hay, y la columna de la noticia se estrechaba y se corría de
    lado al llegar los anuncios, unos dos segundos después de pintarse: en
    Opinión a 1.400 px era un salto de 0,59 (Google da por malo desde 0,25).
    Un lado sin ninguna campaña ya no se reserva: el servidor lo sabe al pintar
    la página y lo dice en el <body> (Layout.astro y global.css). Aquí se retira
    también al llegar la lista, por si alguien la vació entre medias.
  */
  if (ready && visible.length === 0) return null;

  return (
    <aside
      className={`${VISIBILITY[side]} banda-anuncios shrink-0 self-start pt-6`}
      /* Sin aria-hidden: lleva los enlaces de los anunciantes, que el tabulador
         alcanza, y ocultos al lector de pantalla se quedaban mudos. Que no salga
         dos veces lo decide el CSS: la banda y su intercalado no se ven a la vez. */
      // Dos bandas, dos nombres: con el mismo, el lector de pantalla no las distinguía (axe, 20-dic).
      aria-label={side === 'left' ? 'Publicidad, banda izquierda' : 'Publicidad, banda derecha'}
      data-ad-rail={side}
    >
      <p data-rotulo-anuncio className="mb-2 text-[10px] uppercase tracking-widest text-zinc-600 dark:text-zinc-400 text-center">
        Publicidad
      </p>
      {/* Alto reservado desde el principio según la cuenta del servidor (global.css). */}
      <div className="flex flex-col gap-6" data-huecos-banda>
        {slots.map((slot) => (
          <AdUnit key={slot.id} slot={slot} />
        ))}
      </div>
    </aside>
  );
};

/**
 * El mismo anuncio, intercalado entre noticias cuando no cabe ningún raíl.
 *
 * El corte es uno solo, a 1.280, y vale para los dos lados: ahí aparecen los
 * dos raíles. Mantener además el intercalado por encima pintaría cada anuncio
 * DOS VECES en la misma página.
 */
const INLINE_VISIBILITY = 'min-[1280px]:hidden';

export const AdInline: React.FC<{ slot?: AdSlot }> = ({ slot }) => {
  if (!slot || !isFilled(slot)) return null;

  return (
    <div className={`${INLINE_VISIBILITY} my-8 flex flex-col items-center`}>
      {/* El alto de renglón va fijo: con él calcula global.css lo que reserva cada intercalado. */}
      <p data-rotulo-anuncio className="mb-2 text-[10px] leading-[15px] uppercase tracking-widest text-zinc-600 dark:text-zinc-400">
        Publicidad
      </p>
      <AdUnit slot={slot} />
    </div>
  );
};

/**
 * Todos los huecos intercalados, para las páginas que no montan la portada.
 *
 * POR QUÉ HACE FALTA. El intercalado vivía sólo dentro de `NewsPortal`, y las
 * secciones lo usaban. Al darle maqueta propia a las nueve —Opinión,
 * Mancomunidad, Agricultura, Turismo, Cultura, Sucesos, Noticias, Actividades
 * y Entrevistas— esos componentes sustituyeron a `NewsPortal`, y con él se fue
 * el intercalado sin que nadie lo notara: el raíl izquierdo no aparecía hasta
 * los 1.800 píxeles, así que entre medias —un portátil normal— los huecos
 * «izq-*» no se pintaban EN NINGÚN SITIO. Ese anunciante estaba pagando
 * por unas impresiones que en las secciones no ocurrían.
 *
 * Sólo se ven POR DEBAJO DE 1.280, que es donde no cabe ningún raíl. De ahí
 * hacia arriba cada uno sale en su raíl, que desde el 18-dic aparecen los dos
 * a la vez. Así cada anuncio sale exactamente una vez a cualquier ancho. Al
 * decidirlo con CSS y no midiendo la pantalla en JavaScript, no hay parpadeo
 * ni discrepancia entre lo que pinta el servidor y lo que pinta el navegador.
 *
 * Van en el orden alterno de móvil —izq-1, der-1, izq-2…— para que los huecos
 * que se ven antes en escritorio sean también los primeros aquí.
 */
export const AdInlineTodos: React.FC = () => {
  const { slots } = useAdSlots();
  const enOrden = mobileOrder(slots).filter(isFilled);

  /*
    La caja va siempre, también vacía: así el servidor la pinta con el alto que
    van a ocupar los anuncios (cuenta en el <body>, cálculo en global.css) y el
    pie no baja de golpe cuando llegan. Por encima de 1.280 no se ve, como cada
    intercalado.
  */
  return (
    /* Un aside con nombre: va después de la región principal y, sin él, axe lo daba por contenido suelto. Solo se ve sin bandas, así que no coincide con las dos «Publicidad, banda…». */
    <aside aria-label="Publicidad" className={`${INLINE_VISIBILITY} anuncios-intercalados`} data-anuncios-intercalados>
      {enOrden.map((slot) => (
        <AdInline key={slot.id} slot={slot} />
      ))}
    </aside>
  );
};

/**
 * Un hueco de 300×600, o del ancho de su banda y el doble de alto entre 1.280
 * y 1.599 px (`.hueco-anuncio` en global.css). Si no tiene creatividad no se
 * pinta en producción: un diario con cajas grises vacías queda peor que uno
 * sin publicidad, y además evita estirar la página con un raíl más alto que el
 * contenido. En desarrollo sí se marca, para ver la estructura y el
 * identificador.
 */
const AdUnit: React.FC<{ slot: AdSlot }> = ({ slot }) => {
  const filled = isFilled(slot);
  if (!filled && !import.meta.env.DEV) return null;

  return (
    <div
      className="shrink-0 hueco-anuncio"
      data-ad-slot={slot.id}
      data-anunciante={slot.advertiser}
    >
      {filled ? (
        <AdCreative slot={slot} />
      ) : (
        <div className="w-full h-full rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 flex flex-col items-center justify-center gap-1 text-zinc-400 dark:text-zinc-600">
          <span className="font-mono text-sm">
            hasta {AD_WIDTH} × {AD_HEIGHT}
          </span>
          <span className="font-mono text-xs uppercase tracking-widest">{slot.id}</span>
        </div>
      )}
    </div>
  );
};
