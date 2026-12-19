import { useEffect, useState, type RefObject } from 'react';

/**
 * Si el elemento está en la pantalla (o a `margen` de entrar). Con `unaVez`,
 * se queda en sí. Lo usan los bloques de cámaras de /tiempo para no pedir
 * nada (ni la carta ni las imágenes) hasta que el lector se acerca.
 */
export function useALaVista(ref: RefObject<Element | null>, margen: string, unaVez = false): boolean {
  const [dentro, setDentro] = useState(false);
  useEffect(() => {
    const el = ref.current;
    // Como en el resto de la web: sin IntersectionObserver no se pide nada.
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([e]) => {
        setDentro(e.isIntersecting);
        if (unaVez && e.isIntersecting) obs.disconnect();
      },
      { rootMargin: margen }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, margen, unaVez]);
  return dentro;
}
