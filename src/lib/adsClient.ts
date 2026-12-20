import { useEffect, useState } from 'react';
import { LEFT_RAIL, RIGHT_RAIL, isFilled, type AdSlot } from '../data/ads';
import { cargaFresca } from './cargaFresca';

/**
 * Carga de anuncios en el navegador.
 *
 * Los anuncios NO se congelan en el build: se piden a /api/ads.json al cargar
 * la página. Así, un cambio en el panel se ve en menos de un minuto sin tener
 * que desplegar, que es justo lo que se espera de un gestor de publicidad.
 *
 * La petición se memoiza a nivel de módulo porque hay varias instancias en
 * pantalla (raíl izquierdo, derecho y los intercalados de móvil) y no tiene
 * sentido que cada una pida lo mismo. Pero solo durante un minuto: con el
 * ClientRouter la pestaña no se recarga en toda la visita, y guardada para
 * siempre una campaña retirada seguía saliendo —y contando— hasta cerrarla.
 */

/** Lo que vale la lista pedida antes de volver a pedirla al cambiar de página. */
const FRESCURA_MS = 60_000;

async function fetchSlots(): Promise<AdSlot[]> {
  const response = await fetch('/api/ads.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  return Array.isArray(data.slots) ? data.slots : [];
}

/** Una sola petición a la vez; si falla se olvida y la siguiente vuelve a intentarlo. */
const pedirSlots = cargaFresca(fetchSlots, FRESCURA_MS);

export async function loadSlots(): Promise<AdSlot[]> {
  try {
    return await pedirSlots();
  } catch (error) {
    console.warn('[ads] No se pudieron cargar los anuncios:', (error as Error).message);
    // Que falle la publicidad no debe romper la web: se sigue sin anuncios.
    return [];
  }
}

/** Los huecos configurados, o los vacíos por defecto mientras llegan. */
export function useAdSlots(): { slots: AdSlot[]; ready: boolean } {
  const [slots, setSlots] = useState<AdSlot[]>([...LEFT_RAIL, ...RIGHT_RAIL]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadSlots().then((loaded) => {
      if (!alive) return;
      if (loaded.length > 0) setSlots(loaded);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  return { slots, ready };
}

export function railSlots(slots: AdSlot[], side: 'left' | 'right'): AdSlot[] {
  const prefix = side === 'left' ? 'izq' : 'der';
  return slots.filter((slot) => slot.id.startsWith(prefix));
}

/**
 * Orden de aparición en móvil: alterna izquierda y derecha (izq-1, der-1,
 * izq-2…) para que los huecos que primero se ven en escritorio sean también
 * los primeros en el teléfono.
 */
export function mobileOrder(slots: AdSlot[]): AdSlot[] {
  const left = railSlots(slots, 'left');
  const right = railSlots(slots, 'right');
  const ordered: AdSlot[] = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if (left[i]) ordered.push(left[i]);
    if (right[i]) ordered.push(right[i]);
  }
  return ordered.filter(isFilled);
}
