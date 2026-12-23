import { useEffect, type RefObject } from 'react';

/**
 * El teclado del móvil, para lo que está pegado abajo.
 *
 * En el iPhone el teclado se pone ENCIMA de la página sin que ella lo sepa: ni `dvh` ni
 * `innerHeight` cambian, así que un panel fijo al pie se queda detrás, y Safari desliza la
 * vista para enseñar la caja y deja el resto fuera. Lo que de verdad se ve solo lo cuenta
 * `visualViewport`. En Android, Chrome hace lo mismo desde la versión 108.
 */

/** Por debajo de esto no es un teclado: son las barras del navegador o la de atajos del iPad. */
const TECLADO_MINIMO = 120;
/** Aire entre el panel y los bordes de lo que se ve. */
const MARGEN = 8;
/** Con menos alto (el móvil tumbado) solo cabe la caja de escribir. */
const ALTO_JUSTO = 230;

export interface HuecoVisible {
  /** Hasta dónde puede llegar el panel por abajo, contado desde arriba. */
  fondo: number;
  alto: number;
  justo: boolean;
}

/** Dónde cabe el panel con el teclado abierto; nada si no lo está. */
export function huecoSobreElTeclado(
  altoPagina: number,
  visible: Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>
): HuecoVisible | null {
  // Página ampliada con los dedos: lo que falta es por eso, no por el teclado.
  if (visible.scale > 1.1) return null;
  // Se mira el alto y no `offsetTop`: iOS 26 lo deja puesto al cerrar el teclado.
  if (altoPagina - visible.height < TECLADO_MINIMO) return null;
  const alto = Math.round(visible.height - 2 * MARGEN);
  return { fondo: Math.round(visible.offsetTop + visible.height - MARGEN), alto, justo: alto < ALTO_JUSTO };
}

/** Mientras `activo`, mantiene el panel en lo que se ve. Los estilos leen `data-teclado` y las dos variables. */
export function useSobreElTeclado(panel: RefObject<HTMLElement | null>, activo: boolean) {
  useEffect(() => {
    const visible = window.visualViewport;
    const nodo = panel.current;
    if (!activo || !visible || !nodo) return;
    const { style: estilo } = nodo;

    const colocar = () => {
      const alto = Math.max(window.innerHeight, document.documentElement.clientHeight);
      const hueco = huecoSobreElTeclado(alto, visible);
      if (!hueco) {
        nodo.removeAttribute('data-teclado');
        estilo.removeProperty('--fondo-panel');
        estilo.removeProperty('--alto-panel');
        return;
      }
      /*
        Se corrige sobre lo medido y no se calcula desde el borde de la página: con las barras
        de Safari a medio recoger, cada versión cuenta ese borde desde un sitio.
      */
      const abajo = Number.parseFloat(getComputedStyle(nodo).bottom) || 0;
      const sobra = nodo.getBoundingClientRect().bottom - hueco.fondo;
      nodo.setAttribute('data-teclado', hueco.justo ? 'justo' : 'si');
      estilo.setProperty('--alto-panel', `${hueco.alto}px`);
      if (Math.abs(sobra) > 1) estilo.setProperty('--fondo-panel', `${Math.round(abajo + sobra)}px`);
    };

    colocar();
    visible.addEventListener('resize', colocar);
    visible.addEventListener('scroll', colocar);
    return () => {
      visible.removeEventListener('resize', colocar);
      visible.removeEventListener('scroll', colocar);
    };
  }, [panel, activo]);
}
