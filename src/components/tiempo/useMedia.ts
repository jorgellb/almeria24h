import { useMemo, useSyncExternalStore } from 'react';

/** Si la pantalla cumple la consulta (media query). En el servidor, no. */
export function useMedia(consulta: string): boolean {
  const fuente = useMemo(
    () => ({
      suscribir: (avisar: () => void) => {
        const m = window.matchMedia(consulta);
        m.addEventListener('change', avisar);
        return () => m.removeEventListener('change', avisar);
      },
      leer: () => window.matchMedia(consulta).matches,
    }),
    [consulta]
  );
  return useSyncExternalStore(fuente.suscribir, fuente.leer, () => false);
}
