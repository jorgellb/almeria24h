// page-flip 2.0.7 no trae tipos: lo que usa el visor de los libros (src/lib/flipbook/visor.ts).
declare module 'page-flip/dist/js/page-flip.module.js' {
  export interface AjustesPageFlip {
    width: number;
    height: number;
    size?: 'fixed' | 'stretch';
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
    drawShadow?: boolean;
    maxShadowOpacity?: number;
    flippingTime?: number;
    usePortrait?: boolean;
    startPage?: number;
    autoSize?: boolean;
    mobileScrollSupport?: boolean;
    swipeDistance?: number;
    clickEventForward?: boolean;
    useMouseEvents?: boolean;
    disableFlipByClick?: boolean;
    showCover?: boolean;
    showPageCorners?: boolean;
  }

  export type EstadoHoja = 'user_fold' | 'fold_corner' | 'flipping' | 'read';

  export class PageFlip {
    constructor(contenedor: HTMLElement, ajustes: AjustesPageFlip);
    loadFromHTML(paginas: HTMLElement[]): void;
    on(evento: 'init' | 'flip' | 'changeOrientation', escuchar: () => void): this;
    on(evento: 'changeState', escuchar: (e: { data: EstadoHoja }) => void): this;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): 'portrait' | 'landscape';
    flipNext(esquina?: 'top' | 'bottom'): void;
    flipPrev(esquina?: 'top' | 'bottom'): void;
    /** Pasa a esa página con la hoja doblándose una sola vez, aunque esté lejos. */
    flip(pagina: number, esquina?: 'top' | 'bottom'): void;
    turnToPage(pagina: number): void;
    getState(): EstadoHoja;
    getUI(): { getDistElement(): HTMLElement };
    startUserTouch(punto: { x: number; y: number }): void;
    userMove(punto: { x: number; y: number }, dedo: boolean): void;
    userStop(punto: { x: number; y: number }, deslizado?: boolean): void;
    update(): void;
    destroy(): void;
  }
}
