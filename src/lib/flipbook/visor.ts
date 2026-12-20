/**
 * El libro de las ferias: convierte la tarjeta del PDF en un libro que pasa páginas.
 *
 * Es el visor del plugin «Actualidad Almanzora Flipbook» (assets/js/frontend.js,
 * 1.0.1) traído a la web: el del plugin solo funciona dentro de WordPress, con
 * PDF.js y StPageFlip servidos desde otros dominios que la política de contenido
 * de la web no deja cargar, y en Astro se quedaba en «Preparando cuadernillo…».
 * Aquí las dos librerías van en la propia web y el PDF se pide por `/pdf/…`.
 *
 * Los ajustes son los de fábrica del plugin, que son los que tienen los cinco
 * libros del gestor. Cómo trabaja: dibuja solo las páginas cercanas a la que se
 * ve (y libera las lejanas) y pide el PDF a trozos, sin bajarlo entero.
 */
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
// `?url` es de Vite: la exportación por defecto la pone el empaquetador, no el módulo.
// oxlint-disable-next-line import/default
import trabajador from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import { enlacesCompartir, paginasCercanas, ultimaPosicion } from './logica';

GlobalWorkerOptions.workerSrc = trabajador;

const AJUSTES = {
  flippingTime: 780,
  shadowOpacity: 0.14,
  swipeDistance: 18,
  mobileBreakpoint: 768,
  paginasIniciales: 4,
  radioDibujo: 3,
  radioGuardado: 4,
  maxDpr: 2,
  trozo: 262_144,
};

const ICONOS = {
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.532-4.697 1.313 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.887v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>',
  copiar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>',
  descargar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
  ampliar: 'M5 10V5h5v2H7v3H5zm9-5h5v5h-2V7h-3V5zM7 17h3v2H5v-5h2v3zm10-3h2v5h-5v-2h3v-3z',
  reducir: 'M8 5v3H5v2h5V5H8zm6 0v5h5V8h-3V5h-2zM5 14v2h3v3h2v-5H5zm14 0h-5v5h2v-3h3v-2z',
};

/** Un elemento con su clase y, si se da, su texto. */
function crear<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function pantallaCompletaNativa(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

interface Pagina {
  numero: number;
  caja: HTMLDivElement;
  lienzo: HTMLCanvasElement;
  aviso: HTMLDivElement;
  dibujando: boolean;
  dibujada: boolean;
  clave: string;
  turno: number;
}

class Libro {
  private raiz: HTMLDivElement;
  private carga: HTMLDivElement;
  private barra: HTMLDivElement;
  private textoCarga: HTMLDivElement;
  private error: HTMLDivElement;
  private escena: HTMLDivElement;
  private interior: HTMLDivElement;
  private funda: HTMLDivElement;
  private libro: HTMLDivElement;
  private anterior: HTMLButtonElement;
  private siguiente: HTMLButtonElement;
  private acciones: HTMLDivElement;
  private ampliar: HTMLButtonElement;
  private pista: HTMLParagraphElement;
  private pdf: PDFDocumentProxy | null = null;
  private tarea: PDFDocumentLoadingTask | null = null;
  private hojear: PageFlip | null = null;
  private observador: ResizeObserver | null = null;
  /** Corta de una vez las escuchas en `document` y `window` al desmontar. */
  private parar = new AbortController();
  private desmontado = false;
  private paginas: Pagina[] = [];
  private cola: number[] = [];
  private colaEnMarcha = false;
  private anchoBase = 0;
  private altoBase = 0;
  private relojMedida: ReturnType<typeof setTimeout> | null = null;
  private relojCambio: ReturnType<typeof setTimeout> | null = null;

  constructor(private tarjeta: HTMLElement, private ruta: string, enlace: string, titulo: string) {
    this.raiz = crear('div', 'aalfb');
    this.raiz.tabIndex = 0;
    this.raiz.dataset.aalfbState = 'loading';
    this.raiz.setAttribute('role', 'region');
    this.raiz.setAttribute('aria-label', titulo);

    this.carga = crear('div', 'aalfb-load');
    this.carga.setAttribute('aria-live', 'polite');
    const giro = crear('div', 'aalfb-spin');
    giro.setAttribute('aria-hidden', 'true');
    const fondoBarra = crear('div', 'aalfb-bar');
    this.barra = crear('div', 'aalfb-bar-fill');
    fondoBarra.append(this.barra);
    this.textoCarga = crear('div', 'aalfb-load-txt', 'Preparando cuadernillo…');
    this.carga.append(giro, fondoBarra, this.textoCarga,
      crear('div', 'aalfb-load-sub', 'El visor carga sólo las páginas necesarias para reducir consumo y peticiones.'));

    this.error = crear('div', 'aalfb-error');
    this.error.hidden = true;
    const directo = crear('a', 'aalfb-error-download', 'abrirlo directamente');
    directo.href = enlace;
    directo.target = '_blank';
    directo.rel = 'noopener';
    const explicacion = crear('p', '', 'No se ha podido cargar el PDF. Puedes ');
    explicacion.append(directo, '.');
    this.error.append(crear('h3', '', 'No se pudo mostrar el cuadernillo'), explicacion);

    this.escena = crear('div', 'aalfb-stage');
    this.escena.hidden = true;
    this.interior = crear('div', 'aalfb-stage-inner');
    this.anterior = crear('button', 'aalfb-book-nav aalfb-prev', '‹');
    this.anterior.type = 'button';
    this.anterior.setAttribute('aria-label', 'Página anterior');
    this.siguiente = crear('button', 'aalfb-book-nav aalfb-next', '›');
    this.siguiente.type = 'button';
    this.siguiente.setAttribute('aria-label', 'Página siguiente');
    this.funda = crear('div', 'aalfb-book-shell');
    this.libro = crear('div', 'aalfb-book');
    this.funda.append(this.libro);
    this.interior.append(this.anterior, this.funda, this.siguiente);
    this.escena.append(this.interior);

    this.acciones = crear('div', 'aalfb-actions');
    this.acciones.hidden = true;
    const compartir = crear('div', 'aalfb-share');
    const url = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || location.href;
    const enlaces = enlacesCompartir(url, titulo);
    for (const [red, nombre, clase] of [['facebook', 'Facebook', 'fb'], ['x', 'X', 'x'], ['whatsapp', 'WhatsApp', 'wa']] as const) {
      const a = crear('a', `aalfb-icon aalfb-share-${clase}`);
      a.href = enlaces[red];
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = nombre;
      a.setAttribute('aria-label', 'Compartir en ' + nombre);
      a.innerHTML = ICONOS[red];
      compartir.append(a);
    }
    const copiar = crear('button', 'aalfb-icon aalfb-share-copy');
    copiar.type = 'button';
    copiar.title = 'Copiar enlace';
    copiar.setAttribute('aria-label', 'Copiar enlace');
    copiar.innerHTML = ICONOS.copiar;
    copiar.addEventListener('click', () => {
      const hecho = () => {
        copiar.textContent = '✓';
        setTimeout(() => { copiar.innerHTML = ICONOS.copiar; }, 1400);
      };
      navigator.clipboard?.writeText(url).then(hecho, () => undefined);
    });
    compartir.append(copiar);
    const descargar = crear('a', 'aalfb-download');
    descargar.href = enlace;
    descargar.target = '_blank';
    descargar.rel = 'noopener';
    descargar.innerHTML = ICONOS.descargar;
    descargar.append(' Descargar');
    this.ampliar = crear('button', 'aalfb-fs-btn');
    this.ampliar.type = 'button';
    this.acciones.append(compartir, descargar, this.ampliar);

    this.pista = crear('p', 'aalfb-hint');
    this.pista.hidden = true;
    this.pista.append(crear('span', 'aalfb-hint-desktop', '← → Teclado · Arrastra o usa las flechas laterales'),
      crear('span', 'aalfb-hint-mobile', 'Desliza o toca las flechas laterales'));

    this.raiz.append(this.carga, this.error, this.escena, this.acciones, this.pista);
    this.botonAmpliar();
    this.escuchar();
  }

  /** Cambia la tarjeta por el libro y lo carga. */
  async montar(): Promise<void> {
    this.tarjeta.replaceWith(this.raiz);
    try {
      await this.cargar();
      if (this.desmontado) return;
      this.raiz.dataset.aalfbState = 'ready';
    } catch (e) {
      // Desmontado a media carga, la promesa de PDF.js se rechaza: no es un fallo que enseñar.
      if (!this.desmontado) this.fallo(e);
    }
  }

  /*
    Al cambiar de página con el ClientRouter, el documento no se recarga: lo
    que el libro deja colgado de `document` y `window` (escuchas, el
    ResizeObserver, el hojeador con las suyas) y el PDF abierto en PDF.js, con
    su trabajador y sus trozos en memoria, seguían vivos por cada cuadernillo
    visitado. Esto lo suelta todo.
  */
  desmontar(): void {
    if (this.desmontado) return;
    this.desmontado = true;
    this.parar.abort();
    this.observador?.disconnect();
    this.observador = null;
    if (this.relojMedida) clearTimeout(this.relojMedida);
    if (this.relojCambio) clearTimeout(this.relojCambio);
    this.cola = [];
    try { this.hojear?.destroy(); } catch { /* ya no estaba */ }
    this.hojear = null;
    // Destruir la tarea cierra también el documento y su trabajador, cargado o a medias.
    void this.tarea?.destroy().catch(() => undefined);
    this.tarea = null;
    this.pdf = null;
    if (this.enPantallaCompleta()) this.soltarDesplazamiento();
  }

  private escuchar(): void {
    this.anterior.addEventListener('click', (e) => { e.preventDefault(); this.retroceder(); });
    this.siguiente.addEventListener('click', (e) => { e.preventDefault(); this.avanzar(); });
    this.ampliar.addEventListener('click', (e) => { e.preventDefault(); this.alternarPantallaCompleta(); });
    this.raiz.addEventListener('keydown', (e) => {
      if (!this.hojear) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); this.avanzar(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.retroceder(); }
      if (e.key === 'Escape' && this.raiz.classList.contains('aalfb-fake-fullscreen')) {
        e.preventDefault();
        this.salirFalsa();
      }
    });
    this.raiz.addEventListener('pointerdown', () => this.raiz.focus({ preventScroll: true }));
    const { signal } = this.parar;
    for (const evento of ['fullscreenchange', 'webkitfullscreenchange']) {
      document.addEventListener(evento, () => {
        if (!this.enPantallaCompleta() && !pantallaCompletaNativa()) this.soltarDesplazamiento();
        this.botonAmpliar();
        this.alCambiarTamano(true);
        setTimeout(() => this.alCambiarTamano(true), 280);
      }, { signal });
    }
    window.addEventListener('resize', () => this.alCambiarTamano(false), { passive: true, signal });
    window.addEventListener('orientationchange', () => setTimeout(() => this.alCambiarTamano(true), 260), { passive: true, signal });
  }

  private progreso(pct: number, texto?: string): void {
    this.barra.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (texto) this.textoCarga.textContent = texto;
  }

  private fallo(e: unknown): void {
    this.raiz.dataset.aalfbState = 'error';
    this.carga.hidden = true;
    this.escena.hidden = true;
    this.error.hidden = false;
    this.acciones.hidden = false;
    console.error('[libro]', e);
  }

  private async cargar(): Promise<void> {
    this.progreso(5, 'Conectando con el servidor…');
    const tarea = getDocument({
      url: this.ruta,
      rangeChunkSize: AJUSTES.trozo,
      // A trozos y solo los que hacen falta: el de la feria de Vera pesa 50 MB.
      disableAutoFetch: true,
      disableStream: true,
      enableXfa: false,
    });
    this.tarea = tarea;
    tarea.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      if (!total) return;
      const mb = (n: number) => (n / 1048576).toFixed(1);
      this.progreso(Math.min(72, Math.round((loaded / total) * 72)), `Descargando… ${mb(loaded)} MB / ${mb(total)} MB`);
    };
    this.pdf = await tarea.promise;
    if (this.desmontado) return;
    if (!this.pdf.numPages) throw new Error('El PDF no tiene páginas');

    const primera = (await this.pdf.getPage(1)).getViewport({ scale: 1 });
    if (this.desmontado) return;
    this.anchoBase = Math.round(primera.width);
    this.altoBase = Math.round(primera.height);

    this.progreso(80, 'Preparando visor…');
    this.crearPaginas(this.pdf.numPages);
    this.escena.hidden = false;
    this.escena.style.visibility = 'hidden';
    this.crearLibro();

    await esperar(120);
    if (this.desmontado) return;
    this.progreso(92, 'Preparando portada y primeras páginas…');
    for (let i = 0; i < Math.min(this.paginas.length, AJUSTES.paginasIniciales); i++) await this.dibujar(i, true);
    if (this.desmontado) return;

    this.progreso(100, 'Listo');
    this.carga.hidden = true;
    this.escena.style.visibility = 'visible';
    this.acciones.hidden = false;
    this.pista.hidden = false;
    this.encolar(this.cercanas(AJUSTES.radioDibujo), true);
    for (const ms of [40, 180, 360]) this.medirLuego(ms);
    this.flechas();
    if ('ResizeObserver' in window) {
      this.observador = new ResizeObserver(() => this.alCambiarTamano(false));
      this.observador.observe(this.libro);
    }
  }

  private crearPaginas(total: number): void {
    this.libro.replaceChildren();
    this.paginas = [];
    for (let i = 0; i < total; i++) {
      const caja = crear('div', 'aalfb-page');
      caja.dataset.page = String(i + 1);
      const dentro = crear('div', 'aalfb-page-inner');
      const lienzo = crear('canvas', 'aalfb-page-canvas');
      lienzo.width = 1;
      lienzo.height = 1;
      const aviso = crear('div', 'aalfb-page-ph', 'Página ' + (i + 1));
      dentro.append(lienzo, aviso);
      caja.append(dentro);
      this.libro.append(caja);
      this.paginas.push({ numero: i + 1, caja, lienzo, aviso, dibujando: false, dibujada: false, clave: '', turno: 0 });
    }
  }

  private crearLibro(): void {
    const pantalla = Math.max(screen.width, screen.height);
    const hojear = new PageFlip(this.libro, {
      width: this.anchoBase,
      height: this.altoBase,
      size: 'stretch',
      minWidth: Math.round(this.anchoBase * 0.44),
      maxWidth: Math.max(Math.round(this.anchoBase * 4), Math.max(pantalla, innerWidth, 1920) * 2),
      minHeight: Math.round(this.altoBase * 0.44),
      maxHeight: Math.max(Math.round(this.altoBase * 4), Math.max(pantalla, innerHeight, 1600) * 2),
      drawShadow: true,
      maxShadowOpacity: AJUSTES.shadowOpacity,
      flippingTime: AJUSTES.flippingTime,
      usePortrait: true,
      startPage: 0,
      autoSize: true,
      mobileScrollSupport: true,
      swipeDistance: AJUSTES.swipeDistance,
      clickEventForward: true,
      useMouseEvents: true,
      disableFlipByClick: false,
      showCover: false,
    });
    this.hojear = hojear;
    hojear.on('init', () => {
      this.flechas();
      this.encolar(this.cercanas(AJUSTES.radioDibujo), true);
      for (const ms of [40, 160, 300]) this.medirLuego(ms);
    });
    hojear.on('flip', () => {
      this.flechas();
      this.encolar(this.cercanas(AJUSTES.radioDibujo), true);
      this.liberarLejanas();
      for (const ms of [20, 180]) this.medirLuego(ms);
    });
    hojear.on('changeOrientation', () => {
      this.flechas();
      this.redibujarVisibles();
      this.liberarLejanas();
      for (const ms of [40, 220]) this.medirLuego(ms);
    });
    hojear.loadFromHTML(this.paginas.map((p) => p.caja));
  }

  private vertical(): boolean {
    return this.hojear ? this.hojear.getOrientation() === 'portrait' : innerWidth < AJUSTES.mobileBreakpoint;
  }

  private cercanas(radio: number): number[] {
    return paginasCercanas(this.hojear?.getCurrentPageIndex() ?? 0, this.paginas.length, this.vertical(), radio);
  }

  private encolar(indices: number[], primero: boolean): void {
    const validos = indices.filter((i) => i >= 0 && i < this.paginas.length);
    this.cola = primero
      ? [...validos, ...this.cola.filter((i) => !validos.includes(i))]
      : [...this.cola, ...validos.filter((i) => !this.cola.includes(i))];
    void this.vaciarCola();
  }

  private async vaciarCola(): Promise<void> {
    if (this.colaEnMarcha) return;
    this.colaEnMarcha = true;
    while (this.cola.length) {
      const i = this.cola.shift()!;
      try { await this.dibujar(i, false); } catch { /* la página se queda con su aviso */ }
    }
    this.colaEnMarcha = false;
  }

  private async dibujar(indice: number, forzar: boolean): Promise<void> {
    const p = this.paginas[indice];
    if (!p || !this.pdf) return;
    const ancho = Math.max(1, Math.round(p.caja.clientWidth || this.anchoBase));
    const dpr = Math.min(devicePixelRatio || 1, AJUSTES.maxDpr);
    const clave = ancho + '|' + dpr;
    if ((!forzar && p.dibujada && p.clave === clave) || p.dibujando) return;
    p.dibujando = true;
    const turno = ++p.turno;
    p.aviso.classList.remove('is-hidden');
    p.aviso.textContent = 'Cargando página ' + p.numero;
    try {
      const pagina = await this.pdf.getPage(p.numero);
      if (turno !== p.turno) return;
      const escala = (ancho * dpr) / pagina.getViewport({ scale: 1 }).width;
      const vista = pagina.getViewport({ scale: escala });
      p.lienzo.width = Math.ceil(vista.width);
      p.lienzo.height = Math.ceil(vista.height);
      p.lienzo.style.width = '100%';
      p.lienzo.style.height = '100%';
      await pagina.render({ canvas: p.lienzo, viewport: vista, background: '#ffffff' }).promise;
      if (turno !== p.turno) return;
      p.dibujada = true;
      p.clave = clave;
      p.aviso.classList.add('is-hidden');
      this.medir();
    } finally {
      p.dibujando = false;
    }
  }

  /** Vacía los lienzos lejanos: así un cuadernillo largo no se come la memoria del móvil. */
  private liberarLejanas(): void {
    const guardar = new Set(this.cercanas(AJUSTES.radioGuardado));
    this.paginas.forEach((p, i) => {
      if (guardar.has(i) || !p.dibujada || p.dibujando) return;
      p.turno++;
      p.lienzo.width = 1;
      p.lienzo.height = 1;
      p.dibujada = false;
      p.clave = '';
      p.aviso.classList.remove('is-hidden');
      p.aviso.textContent = 'Página ' + p.numero;
    });
  }

  private flechas(): void {
    if (!this.hojear) return;
    const actual = this.hojear.getCurrentPageIndex();
    this.anterior.disabled = actual <= 0;
    this.siguiente.disabled = actual >= ultimaPosicion(this.hojear.getPageCount(), this.vertical());
  }

  private avanzar(): void {
    try { this.hojear?.flipNext('top'); } catch { /* a medio pasar */ }
  }

  private retroceder(): void {
    if (!this.hojear || this.hojear.getCurrentPageIndex() <= 0) return;
    try { this.hojear.flipPrev('top'); } catch { /* a medio pasar */ }
  }

  /** El alto del libro manda en el de la escena, que si no se queda corta o larga. */
  private medir(): void {
    const destino = this.libro.querySelector<HTMLElement>('.stf__parent') ?? this.libro.querySelector<HTMLElement>('.stf__wrapper') ?? this.libro;
    const alto = Math.ceil(destino.getBoundingClientRect().height);
    if (alto <= 0) return;
    this.libro.style.height = alto + 'px';
    if (!this.enPantallaCompleta()) {
      for (const el of [this.funda, this.interior, this.escena]) el.style.minHeight = alto + 'px';
    }
  }

  private medirLuego(ms: number): void {
    if (this.relojMedida) clearTimeout(this.relojMedida);
    this.relojMedida = setTimeout(() => { this.medir(); this.relojMedida = null; }, ms);
  }

  private redibujarVisibles(): void {
    const visibles = this.cercanas(AJUSTES.radioDibujo);
    for (const i of visibles) this.paginas[i].clave = '';
    this.encolar(visibles, true);
  }

  private alCambiarTamano(forzar: boolean): void {
    if (!this.hojear) return;
    if (this.relojCambio) clearTimeout(this.relojCambio);
    this.relojCambio = setTimeout(() => {
      this.ajustarPantallaCompleta();
      try { this.hojear?.update(); } catch { /* sin páginas todavía */ }
      if (forzar) for (const p of this.paginas) p.clave = '';
      this.redibujarVisibles();
      this.flechas();
      this.medir();
      this.liberarLejanas();
    }, forzar ? 60 : 120);
  }

  private enPantallaCompleta(): boolean {
    return pantallaCompletaNativa() === this.raiz || this.raiz.classList.contains('aalfb-fake-fullscreen');
  }

  private bloquearDesplazamiento(): void {
    document.documentElement.classList.add('aalfb-no-scroll');
    document.body.classList.add('aalfb-no-scroll');
  }

  private soltarDesplazamiento(): void {
    document.documentElement.classList.remove('aalfb-no-scroll');
    document.body.classList.remove('aalfb-no-scroll');
  }

  private alternarPantallaCompleta(): void {
    if (!this.enPantallaCompleta()) {
      const raiz = this.raiz as HTMLDivElement & { webkitRequestFullscreen?: () => void };
      if (raiz.requestFullscreen) {
        this.bloquearDesplazamiento();
        raiz.requestFullscreen().catch(() => this.entrarFalsa());
      } else if (raiz.webkitRequestFullscreen) {
        this.bloquearDesplazamiento();
        raiz.webkitRequestFullscreen();
      } else {
        this.entrarFalsa(); // iPhone: sin pantalla completa para un elemento, se ocupa la ventana.
      }
    } else if (pantallaCompletaNativa()) {
      const doc = document as Document & { webkitExitFullscreen?: () => void };
      if (document.exitFullscreen) document.exitFullscreen().catch(() => this.salirFalsa());
      else doc.webkitExitFullscreen?.();
    } else {
      this.salirFalsa();
    }
    setTimeout(() => { this.botonAmpliar(); this.alCambiarTamano(true); }, 160);
    setTimeout(() => this.alCambiarTamano(true), 420);
  }

  private entrarFalsa(): void {
    this.raiz.classList.add('aalfb-fake-fullscreen');
    this.bloquearDesplazamiento();
    this.raiz.focus({ preventScroll: true });
    this.botonAmpliar();
    this.alCambiarTamano(true);
  }

  private salirFalsa(): void {
    this.raiz.classList.remove('aalfb-fake-fullscreen');
    this.soltarDesplazamiento();
    this.botonAmpliar();
    this.alCambiarTamano(true);
  }

  private botonAmpliar(): void {
    const activa = this.enPantallaCompleta();
    this.ampliar.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${activa ? ICONOS.reducir : ICONOS.ampliar}"></path></svg>`;
    this.ampliar.append(crear('span', 'aalfb-fs-label', activa ? 'Salir' : 'Ampliar'));
    const nombre = activa ? 'Salir de pantalla completa' : 'Entrar en pantalla completa';
    this.ampliar.setAttribute('aria-label', nombre);
    this.ampliar.title = activa ? 'Salir de pantalla completa' : 'Pantalla completa';
  }

  /** En pantalla completa el libro ocupa lo que quepa sin salirse por abajo. */
  private ajustarPantallaCompleta(): void {
    if (!this.enPantallaCompleta()) {
      this.raiz.style.removeProperty('--aalfb-fs-book-width');
      return;
    }
    if (!this.altoBase) return;
    const caja = this.raiz.getBoundingClientRect();
    const estilo = getComputedStyle(this.funda);
    const relleno = (parseFloat(estilo.paddingLeft) || 0) + (parseFloat(estilo.paddingRight) || 0);
    const proporcion = (this.anchoBase / this.altoBase) * (this.vertical() ? 1 : 2);
    const ancho = Math.max(220, Math.min(Math.max(240, caja.width) - relleno, Math.max(240, caja.height - 28) * proporcion));
    this.raiz.style.setProperty('--aalfb-fs-book-width', Math.floor(ancho + relleno) + 'px');
  }
}

/** Los libros montados en la página que se ve, para soltarlos al salir de ella. */
const MONTADOS = new Set<Libro>();

/*
  Una sola escucha para todos, puesta al cargarse este módulo (lo carga
  montar.ts la primera vez que hay un libro cerca, y se evalúa una vez por
  pestaña). `astro:before-swap` es justo antes de quitar la página vieja: los
  libros de la nueva se montan después, en su `astro:page-load`.
*/
document.addEventListener('astro:before-swap', () => {
  for (const libro of MONTADOS) libro.desmontar();
  MONTADOS.clear();
});

/** Monta el libro de una tarjeta `.almanzora-flipbook[data-pdf]`. */
export function montarLibro(tarjeta: HTMLElement): Promise<void> {
  const enlace = tarjeta.querySelector<HTMLAnchorElement>('a[href]');
  const ruta = tarjeta.dataset.pdf;
  // Si este módulo llega cuando ya se ha cambiado de página, la tarjeta es de la vieja.
  if (!enlace || !ruta || !tarjeta.isConnected) return Promise.resolve();
  const libro = new Libro(tarjeta, ruta, enlace.href, enlace.textContent?.trim() || document.title);
  MONTADOS.add(libro);
  return libro.montar();
}
