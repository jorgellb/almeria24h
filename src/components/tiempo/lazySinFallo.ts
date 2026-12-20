import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * `React.lazy` que no tumba la página si el trozo no llega.
 *
 * Las cartas de las cámaras se cargan aparte porque pesan. Tras un despliegue,
 * una pestaña abierta de antes pide el trozo con su nombre viejo, que ya no
 * existe: la importación falla y, sin nada que recoja el error, React desmonta
 * la isla entera y /tiempo se queda en blanco —el tiempo, el mapa y las
 * cámaras—. Así solo falta la carta; lo demás sigue.
 */

type Modulo<P> = { default: ComponentType<P> };

/** No pinta nada: lo que queda en el sitio de la carta que no llegó. */
function Nada(): null {
  return null;
}

/** La carga, con el fallo recogido (se prueba en scripts/probar-lazy-sin-fallo.mjs). */
export function cargaSinFallo<P>(cargar: () => Promise<Modulo<P>>): () => Promise<Modulo<P>> {
  return () =>
    cargar().catch((error: unknown) => {
      console.warn('[tiempo] no se pudo cargar una parte de la página:', error);
      return { default: Nada as ComponentType<P> };
    });
}

export function lazySinFallo<P>(cargar: () => Promise<Modulo<P>>): LazyExoticComponent<ComponentType<P>> {
  return lazy(cargaSinFallo(cargar));
}
