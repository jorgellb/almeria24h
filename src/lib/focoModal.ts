import { useEffect, type RefObject } from 'react';

/**
 * El foco en las ventanas modales (buscador, ficha de la emisora, visor de vídeos).
 *
 * Una ventana con `aria-modal="true"` le dice al lector de pantalla que lo de
 * detrás no existe mientras está abierta. Si el tabulador saca el foco a la
 * página de detrás, quien navega con teclado acaba en un sitio que no ve y que
 * su lector dice que no está. Por eso: al abrir, el foco entra; con el
 * tabulador da la vuelta dentro; al cerrar, vuelve a donde estaba.
 */

const ENFOCABLES = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]',
].join(',');

/**
 * A qué elemento de la ventana pasa el foco al pulsar el tabulador, o null si
 * el navegador ya lo hace bien. `actual` es la posición del que tiene el foco
 * (-1 si está fuera de la ventana). Sin dependencias del navegador, para
 * probarlo tal cual (scripts/probar-foco-modal.mjs).
 */
export function siguienteFoco(total: number, actual: number, atras: boolean): number | null {
  if (total <= 0) return null;
  if (atras) return actual <= 0 ? total - 1 : null;
  return actual === -1 || actual >= total - 1 ? 0 : null;
}

/** Con la ventana abierta, el tabulador da la vuelta dentro de `caja`. */
export function useFocoAtrapado(caja: RefObject<HTMLElement | null>, activo: boolean): void {
  useEffect(() => {
    if (!activo) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !caja.current) return;
      // Fuera los que el tabulador no alcanza (velos con tabIndex -1) y los que no se ven.
      const lista = [...caja.current.querySelectorAll<HTMLElement>(ENFOCABLES)].filter(
        (el) => el.tabIndex >= 0 && el.getClientRects().length > 0
      );
      const i = siguienteFoco(lista.length, lista.indexOf(document.activeElement as HTMLElement), e.shiftKey);
      if (i === null) return;
      e.preventDefault();
      lista[i].focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [caja, activo]);
}

/**
 * Al abrir, el foco pasa a `primero` (el botón de cerrar, normalmente); al
 * cerrar, vuelve al elemento que lo tenía antes de abrir, si sigue en la página.
 */
export function useFocoDeVentana(activo: boolean, primero: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!activo) return;
    const antes = document.activeElement;
    primero.current?.focus({ preventScroll: true });
    return () => {
      if (antes instanceof HTMLElement && antes.isConnected) antes.focus({ preventScroll: true });
    };
  }, [activo, primero]);
}
