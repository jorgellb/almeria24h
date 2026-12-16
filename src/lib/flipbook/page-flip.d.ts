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
  }

  export class PageFlip {
    constructor(contenedor: HTMLElement, ajustes: AjustesPageFlip);
    loadFromHTML(paginas: HTMLElement[]): void;
    on(evento: 'init' | 'flip' | 'changeOrientation', escuchar: () => void): this;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): 'portrait' | 'landscape';
    flipNext(esquina?: 'top' | 'bottom'): void;
    flipPrev(esquina?: 'top' | 'bottom'): void;
    update(): void;
    destroy(): void;
  }
}
