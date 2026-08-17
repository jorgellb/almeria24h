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
 * Carril central: publicidad intercalada en el cuerpo del diario.
 *
 * El carril se reparte en UNIDADES colocables:
 *   - cada banner ancho (970×250) es una unidad,
 *   - todos los pequeños (300×250) juntos forman una sola: la marquesina.
 *
 * Se reparte así porque quien coloca —la portada entre secciones, la ficha
 * entre párrafos— necesita saber cuántas piezas puede repartir, no cuántas
 * campañas hay. Cinco anunciantes pequeños ocupan un hueco, no cinco.
 */

export type UnidadCentral =
  | { tipo: 'ancho'; slot: AdSlot }
  | { tipo: 'marquesina'; slots: AdSlot[] };

export function useUnidadesCentrales(): UnidadCentral[] {
  const { slots } = useAdSlots();

  const centrales = slots.filter((s) => s.id.startsWith('centro') && isFilled(s));
  if (centrales.length === 0) return [];

  const unidades: UnidadCentral[] = centrales
    .filter((s) => s.formato !== 'pequeno')
    .map((slot) => ({ tipo: 'ancho' as const, slot }));

  const pequenos = centrales.filter((s) => s.formato === 'pequeno');
  if (pequenos.length > 0) {
    unidades.push({ tipo: 'marquesina', slots: pequenos });
  }

  return unidades;
}

/**
 * Pinta la unidad que ocupa una posición.
 *
 * Si se piden más posiciones que unidades disponibles, se reutilizan en
 * ciclo: con dos campañas y tres huecos, la primera vuelve a salir abajo.
 * Es lo que hace cualquier gestor publicitario cuando falta inventario, y
 * evita dejar huecos vacíos a mitad de página.
 */
export const AdCentralUnidad: React.FC<{ indice: number }> = ({ indice }) => {
  const unidades = useUnidadesCentrales();
  if (unidades.length === 0) return null;

  const unidad = unidades[indice % unidades.length];

  return (
    <div className="my-8" aria-hidden="true">
      {unidad.tipo === 'ancho' ? (
        <BannerAncho slot={unidad.slot} />
      ) : (
        <Marquesina slots={unidad.slots} />
      )}
    </div>
  );
};

const Etiqueta = () => (
  <p className="mb-2 text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-600 text-center">
    Publicidad
  </p>
);

const BannerAncho: React.FC<{ slot: AdSlot }> = ({ slot }) => (
  <div data-ad-slot={slot.id} data-anunciante={slot.advertiser} data-ad-formato="ancho">
    <Etiqueta />
    {/*
      Ocupa todo el ancho del carril, sin tope.

      Antes se limitaba a los 970px de la creatividad estándar del IAB, y con
      el carril ya en 1036 quedaban dos franjas muertas a los lados: el banner
      no llegaba a los bordes y parecía descolocado respecto a las bandas de
      sección, que sí llegan.

      La proporción se mantiene, así que el hueco crece y encoge sin deformar
      nada. Es 970×330 y no 970×250 como antes: las creatividades que se cargan
      de verdad rondan la proporción 3, y con el hueco a 3,88 se les recortaba
      una cuarta parte del alto. Ahora encajan sin recorte.
    */}
    <div
      className="w-full overflow-hidden rounded-lg"
      style={{ aspectRatio: `${AD_CENTRAL_ANCHO.width} / ${AD_CENTRAL_ANCHO.height}` }}
    >
      <AdCreative slot={slot} />
    </div>
  </div>
);

const Marquesina: React.FC<{ slots: AdSlot[] }> = ({ slots }) => {
  // Con una sola pieza no hay nada que desplazar.
  const animar = slots.length > 1;
  const duracion = marquesinaSegundos(
    slots[0].rotationMs ? Math.round(slots[0].rotationMs / 1000) : undefined
  );

  return (
    <div data-ad-formato="pequeno">
      <Etiqueta />

      {/*
        La lista se duplica para que el bucle no dé un salto al reiniciarse:
        cuando la primera copia sale por la izquierda, la segunda ocupa
        exactamente su sitio. Por eso la animación llega sólo al -50%.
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
                  data-anunciante={copia === 0 ? slot.advertiser : undefined}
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
