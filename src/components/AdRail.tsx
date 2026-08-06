import React from 'react';
import { AD_HEIGHT, AD_WIDTH, LEFT_RAIL, RIGHT_RAIL, isFilled, type AdSlot } from '../data/ads';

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
 *   < 1400px  sin raíles (no hay sitio: sería robarle ancho a la noticia)
 *   1400px    sólo el derecho
 *   1800px    los dos
 */
const VISIBILITY: Record<AdRailProps['side'], string> = {
  left: 'hidden min-[1800px]:block',
  right: 'hidden min-[1400px]:block',
};

export const AdRail: React.FC<AdRailProps> = ({ side }) => {
  const slots = side === 'left' ? LEFT_RAIL : RIGHT_RAIL;
  const visible = slots.filter(isFilled);

  // Sin creatividades no se ocupa espacio en producción.
  if (visible.length === 0 && !import.meta.env.DEV) return null;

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
      </div>
    </aside>
  );
};

/**
 * El mismo anuncio, intercalado entre noticias cuando su raíl no cabe.
 *
 * El punto de corte va por hueco, no global: el raíl derecho aparece a 1400px
 * y el izquierdo a 1800px, así que entre esos dos anchos los huecos "izq-*"
 * deben seguir saliendo intercalados. Con un único corte a 1400px se quedaban
 * sin verse en ningún sitio y ese anunciante perdía todas las impresiones
 * entre 1400 y 1799px.
 */
const INLINE_VISIBILITY: Record<string, string> = {
  izq: 'min-[1800px]:hidden',
  der: 'min-[1400px]:hidden',
};

export const AdInline: React.FC<{ slot?: AdSlot }> = ({ slot }) => {
  if (!slot || !isFilled(slot)) return null;

  const side = slot.id.startsWith('izq') ? 'izq' : 'der';

  return (
    <div
      className={`${INLINE_VISIBILITY[side]} my-8 flex flex-col items-center`}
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
    >
      {slot.html ? (
        /* Código de red publicitaria. Sólo pegar aquí redes de confianza. */
        <div className="w-full h-full" dangerouslySetInnerHTML={{ __html: slot.html }} />
      ) : slot.creative ? (
        <a
          href={slot.creative.href}
          target={slot.creative.sameTab ? undefined : '_blank'}
          rel="noopener noreferrer sponsored"
          className="block w-full h-full overflow-hidden rounded-lg"
        >
          <img
            src={slot.creative.image}
            alt={slot.creative.alt}
            width={AD_WIDTH}
            height={AD_HEIGHT}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </a>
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
