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
 * Con el contenido centrado, cualquier raíl necesita el mismo espacio total
 * que dos, así que la columna central encoge cuando aparecen:
 *   < 1280px  sin raíles (no hay sitio: sería robarle ancho a la noticia)
 *   1280px    sólo el derecho
 *   1600px    los dos
 *
 * El derecho aparecía a 1.400. Se bajó a 1.280 (Jorge, 18-dic) porque ahí caen
 * los portátiles de 1.366×768 y los Full HD con el escalado de Windows al
 * 150 %, que el navegador ve como 1.280×720: sin raíl no veían ningún anuncio
 * sin bajar, porque el primer intercalado queda a unos 1.600 px. A 1.280 la
 * columna mide unos 900 px y las maquetas aguantan. Por debajo no: a 1.100 la
 * columna se queda en 700 y el titular de apertura se parte palabra a palabra.
 *
 * El izquierdo aparecía a 1.800 y se bajó a 1.600 el mismo día (Jorge): con
 * los dos, a 1.600 la columna mide lo mismo que a 1.280 con uno, unos 900 px.
 */
const VISIBILITY: Record<AdRailProps['side'], string> = {
  left: 'hidden min-[1600px]:block',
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

  /*
    ENTRE 1.280 Y 1.599 EL RAÍL DERECHO ACOGE A LOS DE LA IZQUIERDA.

    En esa franja —la de un portátil corriente— el raíl izquierdo no cabe, y
    sus huecos se quedaban sin sitio donde aparecer: en la portada los recogía
    el intercalado, pero las secciones con maqueta propia no lo llevan y ese
    anunciante perdía todas sus impresiones ahí.

    Acogerlos en el raíl que sí cabe los deja en una posición de verdad, no al
    final de la página. Se esconden solos en cuanto su raíl aparece a los
    1.600, así que ningún anuncio sale dos veces. Y como es CSS y no una medida
    tomada en JavaScript, no hay parpadeo al hidratar.
  */
  const acogidos = side === 'right' ? railSlots(all, 'left') : [];

  const visible = [...slots, ...acogidos].filter(isFilled);

  /*
    MIENTRAS LLEGA LA LISTA, EL CARRIL YA OCUPA SU SITIO (vacío).

    Antes no lo reservaba, por si al final no había campañas. Pero casi
    siempre las hay, y la columna de la noticia se estrechaba y se corría de
    lado al llegar los anuncios, unos dos segundos después de pintarse: en
    Opinión a 1.400 px era un salto de 0,59 (Google da por malo desde 0,25).
    Ahora el salto solo ocurre en el caso raro: un lado sin ninguna campaña,
    que se retira cuando la lista lo confirma.
  */
  if (ready && visible.length === 0) return null;

  return (
    <aside
      className={`${VISIBILITY[side]} shrink-0 self-start pt-6`}
      style={{ width: AD_WIDTH }}
      /* Duplica inventario publicitario: no aporta nada por lector de pantalla. */
      aria-hidden="true"
      data-ad-rail={side}
    >
      <p className="mb-2 text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600 text-center">
        Publicidad
      </p>
      <div className="flex flex-col gap-6">
        {slots.map((slot) => (
          <AdUnit key={slot.id} slot={slot} />
        ))}
        {acogidos.map((slot) => (
          <div key={slot.id} className="min-[1600px]:hidden">
            <AdUnit slot={slot} />
          </div>
        ))}
      </div>
    </aside>
  );
};

/**
 * El mismo anuncio, intercalado entre noticias cuando no cabe ningún raíl.
 *
 * El corte es uno solo, a 1.280, y vale para los dos lados. Antes los huecos
 * «izq-*» se intercalaban hasta que aparecía su raíl, porque antes no tenían
 * otro sitio; ahora, en esa franja, los acoge el raíl derecho —que sí cabe— y
 * salen en una posición de verdad. Mantener además el intercalado los pintaría
 * DOS VECES en la misma página.
 */
const INLINE_VISIBILITY = 'min-[1280px]:hidden';

export const AdInline: React.FC<{ slot?: AdSlot }> = ({ slot }) => {
  if (!slot || !isFilled(slot)) return null;

  return (
    <div
      className={`${INLINE_VISIBILITY} my-8 flex flex-col items-center`}
      aria-hidden="true"
    >
      <p className="mb-2 text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600">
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
 * el intercalado sin que nadie lo notara: el raíl izquierdo no aparece hasta
 * los 1.600 píxeles (antes, 1.800), así que entre medias —un portátil normal— los
 * huecos «izq-*» no se pintaban EN NINGÚN SITIO. Ese anunciante estaba pagando
 * por unas impresiones que en las secciones no ocurrían.
 *
 * Sólo se ven POR DEBAJO DE 1.280, que es donde no cabe ningún raíl. De ahí
 * hacia arriba los sirve el raíl derecho, que además acoge a los de la
 * izquierda hasta que el suyo aparece a los 1.600. Así cada anuncio sale
 * exactamente una vez a cualquier ancho. Al decidirlo con CSS y no midiendo la
 * pantalla en JavaScript, no hay parpadeo ni discrepancia entre lo que pinta
 * el servidor y lo que pinta el navegador.
 *
 * Van en el orden alterno de móvil —izq-1, der-1, izq-2…— para que los huecos
 * que se ven antes en escritorio sean también los primeros aquí.
 */
export const AdInlineTodos: React.FC = () => {
  const { slots } = useAdSlots();
  const enOrden = mobileOrder(slots).filter(isFilled);
  if (enOrden.length === 0) return null;

  return (
    <>
      {enOrden.map((slot) => (
        <AdInline key={slot.id} slot={slot} />
      ))}
    </>
  );
};

/**
 * Un hueco de 300×600. Si no tiene creatividad no se pinta en producción:
 * un diario con cajas grises vacías queda peor que uno sin publicidad, y
 * además evita estirar la página con un raíl más alto que el contenido.
 * En desarrollo sí se marca, para ver la estructura y el identificador.
 */
const AdUnit: React.FC<{ slot: AdSlot }> = ({ slot }) => {
  const filled = isFilled(slot);
  if (!filled && !import.meta.env.DEV) return null;

  return (
    <div
      className="shrink-0"
      style={{ width: AD_WIDTH, height: AD_HEIGHT }}
      data-ad-slot={slot.id}
      data-anunciante={slot.advertiser}
    >
      {filled ? (
        <AdCreative slot={slot} />
      ) : (
        <div className="w-full h-full rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 flex flex-col items-center justify-center gap-1 text-zinc-400 dark:text-zinc-600">
          <span className="font-mono text-sm">
            {AD_WIDTH} × {AD_HEIGHT}
          </span>
          <span className="font-mono text-xs uppercase tracking-widest">{slot.id}</span>
        </div>
      )}
    </div>
  );
};
