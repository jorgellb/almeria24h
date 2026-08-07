import React from 'react';
import {
  AD_CENTRAL_ANCHO,
  AD_CENTRAL_PEQUENO,
  isFilled,
  marquesinaSegundos,
  type AdSlot,
} from '../data/ads';
import { useAdSlots } from '../lib/adsClient';
import { AdCreative } from './AdCreative';

/**
 * Carril central: banda horizontal de publicidad dentro del cuerpo.
 *
 * Dos comportamientos según lo que haya cargado:
 *  - Los huecos de formato "ancho" (970×250) se pintan uno debajo de otro,
 *    ocupando toda la columna.
 *  - Los "pequeños" (300×250) se agrupan en una marquesina que pasa de
 *    derecha a izquierda. Con uno solo NO se anima: mover una pieza sola
 *    sería movimiento gratuito que sólo molesta al leer.
 */

interface Props {
  /** Permite colocar varios carriles y repartir los huecos entre ellos. */
  desde?: number;
  hasta?: number;
}

export const AdCentral: React.FC<Props> = ({ desde = 0, hasta }) => {
  const { slots } = useAdSlots();

  const centrales = slots
    .filter((slot) => slot.id.startsWith('centro') && isFilled(slot))
    .slice(desde, hasta);

  if (centrales.length === 0) return null;

  const anchos = centrales.filter((s) => s.formato !== 'pequeno');
  const pequenos = centrales.filter((s) => s.formato === 'pequeno');

  return (
    <div className="my-8 space-y-6" aria-hidden="true">
      {anchos.map((slot) => (
        <BannerAncho key={slot.id} slot={slot} />
      ))}

      {pequenos.length > 0 && <Marquesina slots={pequenos} />}
    </div>
  );
};

const Etiqueta = () => (
  <p className="mb-2 text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600 text-center">
    Publicidad
  </p>
);

const BannerAncho: React.FC<{ slot: AdSlot }> = ({ slot }) => (
  <div data-ad-slot={slot.id} data-ad-formato="ancho">
    <Etiqueta />
    {/*
      La creatividad es 970×250. Se limita a ese ancho pero se deja encoger,
      conservando la proporción: en un móvil de 390px bajaría a unos 100px de
      alto, que sigue siendo legible.
    */}
    <div
      className="mx-auto w-full overflow-hidden rounded-lg"
      style={{
        maxWidth: AD_CENTRAL_ANCHO.width,
        aspectRatio: `${AD_CENTRAL_ANCHO.width} / ${AD_CENTRAL_ANCHO.height}`,
      }}
    >
      <AdCreative slot={slot} />
    </div>
  </div>
);

const Marquesina: React.FC<{ slots: AdSlot[] }> = ({ slots }) => {
  // Con una sola pieza no hay nada que desplazar.
  const animar = slots.length > 1;
  const duracion = marquesinaSegundos(
    // La velocidad se toma del primer hueco: es una tira, no piezas sueltas.
    slots[0].rotationMs ? Math.round(slots[0].rotationMs / 1000) : undefined
  );

  return (
    <div data-ad-formato="pequeno">
      <Etiqueta />

      {/*
        La lista se duplica para que el bucle no dé un salto al reiniciarse:
        cuando la primera copia sale por la izquierda, la segunda ocupa
        exactamente su sitio. Por eso la animación llega sólo al -50%.
        El duplicado se marca aria-hidden para no repetir el contenido.
      */}
      <div className={`marquesina ${animar ? '' : 'marquesina--quieta'}`}>
        <div
          className="marquesina__pista"
          style={{ ['--marquesina-duracion' as string]: `${duracion}s` }}
        >
          {[0, 1].map((copia) => (
            <div className="marquesina__grupo" key={copia} aria-hidden={copia === 1}>
              {slots.map((slot) => (
                <div
                  key={`${copia}-${slot.id}`}
                  className="shrink-0 overflow-hidden rounded-lg"
                  style={{ width: AD_CENTRAL_PEQUENO.width, height: AD_CENTRAL_PEQUENO.height }}
                  data-ad-slot={copia === 0 ? slot.id : undefined}
                >
                  <AdCreative slot={slot} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
