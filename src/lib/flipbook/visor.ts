/**
 * El libro de las ferias: convierte la tarjeta del PDF en un cuadernillo que se hojea.
 *
 * Nació del visor del plugin «Actualidad Almanzora Flipbook» (1.0.1), que solo
 * funciona dentro de WordPress y con librerías de otros dominios que la política
 * de contenido no deja cargar. Aquí PDF.js y page-flip van en la propia web y el
 * PDF se pide por `/pdf/…`, a trozos.
 *
 * Reparto: page-flip dobla las hojas; PDF.js las dibuja; los gestos (pasar,
 * pellizcar, arrastrar) los lleva este fichero, porque los de page-flip no saben
 * nada del zoom; y el papel (lomo, canto, sombras) es cosa de flipbook.css.
 */
import {
  GlobalWorkerOptions, getDocument,
  type PDFDocumentLoadingTask, type PDFDocumentProxy, type PDFPageProxy, type RenderTask,
} from 'pdfjs-dist';
// `?url` es de Vite: la exportación por defecto la pone el empaquetador, no el módulo.
// oxlint-disable-next-line import/default
import trabajador from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import {
  ZOOM_MAXIMO, acercarEn, encuadrar, enlacesCompartir, escalaDeDibujo, grosorHojas, lugarDelLibro,
  paginasAPreparar, paginasVisibles, rotuloPaginas, rotulosAmpliar, siguienteZoom, textoLegible, ultimaPosicion,
  type Vista,
} from './logica';

GlobalWorkerOptions.workerSrc = trabajador;

const AJUSTES = {
  /** Lo que tarda una hoja en pasar (ms). flipbook.css mueve el libro a la vez: --aalfb-paso. */
  paso: 900,
  sombra: 0.4,
  /** Por debajo de este ancho de página (parte del PDF) se ve una sola, no el libro abierto. */
  anchoMinimo: 0.44,
  maxDpr: 2,
  trozo: 131_072,
  /** Tope de cada lienzo al ampliar: el Safari del iPhone no pasa de 16,7 millones. */
  maxPixeles: 12e6,
  maxPixelesMovil: 7e6,
  /** Un toque: ni se mueve más de esto (px) ni espera más de esto al segundo (ms). */
  temblor: 8,
  dobleToque: 280,
  deslizar: 24,
};

const SIN_MOVIMIENTO = matchMedia('(prefers-reduced-motion: reduce)');

const ICONOS = {
  facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.532-4.697 1.313 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.887v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>',
  copiar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>',
  descargar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
  ampliar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10V5h5v2H7v3H5zm9-5h5v5h-2V7h-3V5zM7 17h3v2H5v-5h2v3zm10-3h2v5h-5v-2h3v-3z"/></svg>',
  reducir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v3H5v2h5V5H8zm6 0v5h5V8h-3V5h-2zM5 14v2h3v3h2v-5H5zm14 0h-5v5h2v-3h3v-2z"/></svg>',
  anterior: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/></svg>',
  siguiente: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 5.4 10 4l8 8-8 8-1.4-1.4 6.6-6.6z"/></svg>',
  menos: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v2H5z"/></svg>',
  mas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
};

/** Un elemento con su clase y, si se da, su texto. */
function crear<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function crearBoton(clase: string, icono: string, nombre: string, alPulsar: () => void): HTMLButtonElement {
  const b = crear('button', clase);
  b.type = 'button';
  b.title = nombre;
  b.setAttribute('aria-label', nombre);
  b.innerHTML = icono;
  b.addEventListener('click', alPulsar);
  return b;
}

function pantallaCompletaNativa(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

interface Pagina {
  numero: number;
  caja: HTMLDivElement;
  lienzo: HTMLCanvasElement;
  aviso: HTMLDivElement;
  texto: HTMLDivElement;
  /** Tamaño y nitidez con que está dibujada; vacía si no lo está. */
  clave: string;
  pdf: PDFPageProxy | null;
  tarea: RenderTask | null;
  leida: boolean;
}

interface Punto { x: number; y: number }

/** Lo que están haciendo los dedos (o el ratón) sobre el libro. */
type Gesto =
  | { tipo: 'hoja'; inicio: Punto; cuando: number; dedo: boolean }
  | { tipo: 'mover'; inicio: Punto; vista: Vista; cuando: number; dedo: boolean }
  | { tipo: 'pinza'; distancia: number; centro: Punto; vista: Vista };

class Libro {
  private raiz = crear('div', 'aalfb');
  private carga = crear('div', 'aalfb-load');
  private barraCarga = crear('div', 'aalfb-bar-fill');
  private textoCarga = crear('div', 'aalfb-load-txt', 'Preparando cuadernillo…');
  private error = crear('div', 'aalfb-error');
  private escena = crear('div', 'aalfb-stage');
  /** El marco por el que se mira el libro: recorta lo ampliado y recoge los gestos. */
  private marco = crear('div', 'aalfb-view');
  private lupa = crear('div', 'aalfb-zoom');
  private libro = crear('div', 'aalfb-book');
  private controles = crear('div', 'aalfb-controls');
  private anteriores: HTMLButtonElement[];
  private siguientes: HTMLButtonElement[];
  private rotulo = crear('span', 'aalfb-count');
  private regla = crear('input', 'aalfb-range');
  private alejar: HTMLButtonElement;
  private acercar: HTMLButtonElement;
  private porcentaje = crear('span', 'aalfb-percent', '100 %');
  private ampliar: HTMLButtonElement;
  private pista = crear('p', 'aalfb-hint');
  /** Lo que el lector de pantalla dice al pasar página o cambiar el zoom. */
  private estado = crear('div', 'aalfb-sr');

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
  private medida = '';
  private relojMedida: ReturnType<typeof setTimeout> | undefined;
  private relojNitidez: ReturnType<typeof setTimeout> | undefined;
  private relojToque: ReturnType<typeof setTimeout> | undefined;

  private vista: Vista = { zoom: 1, x: 0, y: 0 };
  private dedos = new Map<number, Punto>();
  private gesto: Gesto | null = null;

  constructor(private tarjeta: HTMLElement, private ruta: string, enlace: string, titulo: string) {
    this.raiz.tabIndex = 0;
    this.raiz.dataset.aalfbState = 'loading';
    this.raiz.setAttribute('role', 'region');
    this.raiz.setAttribute('aria-roledescription', 'cuadernillo');
    this.raiz.setAttribute('aria-label', titulo);

    this.carga.setAttribute('role', 'status');
    const giro = crear('div', 'aalfb-spin');
    giro.setAttribute('aria-hidden', 'true');
    const fondoBarra = crear('div', 'aalfb-bar');
    fondoBarra.setAttribute('aria-hidden', 'true');
    fondoBarra.append(this.barraCarga);
    this.carga.append(giro, fondoBarra, this.textoCarga);

    this.error.hidden = true;
    this.error.setAttribute('role', 'alert');
    const directo = crear('a', 'aalfb-error-download', 'abrirlo directamente');
    directo.href = enlace;
    directo.target = '_blank';
    directo.rel = 'noopener';
    const explicacion = crear('p', '', 'No se ha podido cargar el PDF. Puedes ');
    explicacion.append(directo, '.');
    this.error.append(crear('p', 'aalfb-error-title', 'No se pudo mostrar el cuadernillo'), explicacion);

    // Las flechas van a los lados del libro y, en el móvil, en la barra: el CSS enseña unas u otras.
    const atras = (clase: string) => crearBoton(clase, ICONOS.anterior, 'Página anterior', () => this.retroceder());
    const adelante = (clase: string) => crearBoton(clase, ICONOS.siguiente, 'Página siguiente', () => this.avanzar());
    this.anteriores = [atras('aalfb-side aalfb-prev'), atras('aalfb-btn aalfb-solo-movil')];
    this.siguientes = [adelante('aalfb-side aalfb-next'), adelante('aalfb-btn aalfb-solo-movil')];

    this.escena.hidden = true;
    this.lupa.append(this.libro);
    this.marco.append(this.lupa);
    this.escena.append(this.anteriores[0], this.marco, this.siguientes[0]);

    this.regla.type = 'range';
    this.regla.min = '1';
    this.regla.step = '1';
    this.regla.setAttribute('aria-label', 'Ir a la página');
    this.regla.addEventListener('input', () => this.rotularRegla());
    this.regla.addEventListener('change', () => this.irA(Number(this.regla.value) - 1));
    this.rotulo.setAttribute('aria-hidden', 'true'); // lo mismo que ya dicen la regla y `estado`
    const paso = crear('div', 'aalfb-group aalfb-pages');
    paso.append(this.anteriores[1], this.rotulo, this.regla, this.siguientes[1]);

    this.alejar = crearBoton('aalfb-btn', ICONOS.menos, 'Alejar', () => this.escalon(-1));
    this.acercar = crearBoton('aalfb-btn', ICONOS.mas, 'Acercar', () => this.escalon(1));
    this.porcentaje.setAttribute('aria-hidden', 'true');
    const zoom = crear('div', 'aalfb-group');
    zoom.append(this.alejar, this.porcentaje, this.acercar);

    this.ampliar = crearBoton('aalfb-btn aalfb-btn-txt', '', '', () => this.alternarPantallaCompleta());
    const descargar = crear('a', 'aalfb-btn aalfb-btn-txt aalfb-solo-pagina');
    descargar.href = enlace;
    descargar.target = '_blank';
    descargar.rel = 'noopener';
    descargar.setAttribute('aria-label', 'Descargar el PDF');
    descargar.title = 'Descargar el PDF';
    descargar.innerHTML = ICONOS.descargar;
    descargar.append(crear('span', '', 'Descargar'));
    const acciones = crear('div', 'aalfb-group');
    acciones.append(this.ampliar, descargar);

    this.controles.hidden = true;
    this.controles.append(paso, zoom, acciones, this.crearCompartir(titulo));

    this.pista.hidden = true;
    this.pista.append(
      crear('span', 'aalfb-solo-raton', 'Pulsa una página para pasarla. Para acercar, usa + y − o Ctrl y la rueda.'),
      crear('span', 'aalfb-solo-dedo', 'Desliza para pasar la página. Pellizca o toca dos veces para acercar.'),
    );
    this.estado.setAttribute('role', 'status');

    this.raiz.append(this.carga, this.error, this.escena, this.controles, this.pista, this.estado);
    this.botonAmpliar();
    this.escuchar();
  }

  private crearCompartir(titulo: string): HTMLDivElement {
    const compartir = crear('div', 'aalfb-group aalfb-solo-pagina');
    const url = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || location.href;
    const enlaces = enlacesCompartir(url, titulo);
    for (const [red, nombre] of [['facebook', 'Facebook'], ['x', 'X'], ['whatsapp', 'WhatsApp']] as const) {
      const a = crear('a', 'aalfb-btn');
      a.href = enlaces[red];
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = 'Compartir en ' + nombre;
      a.setAttribute('aria-label', 'Compartir en ' + nombre);
      a.innerHTML = ICONOS[red];
      compartir.append(a);
    }
    const copiar = crearBoton('aalfb-btn', ICONOS.copiar, 'Copiar enlace', () => {
      navigator.clipboard?.writeText(url).then(() => {
        copiar.textContent = '✓';
        this.estado.textContent = 'Enlace copiado';
        setTimeout(() => { copiar.innerHTML = ICONOS.copiar; }, 1400);
      }, () => undefined);
    });
    compartir.append(copiar);
    return compartir;
  }

  /** Cambia la tarjeta por el libro y lo carga. */
  async montar(): Promise<void> {
    this.tarjeta.replaceWith(this.raiz);
    try {
      await this.cargar();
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
    for (const reloj of [this.relojMedida, this.relojNitidez, this.relojToque]) clearTimeout(reloj);
    this.cola = [];
    if (this.hojear) {
      try { this.hojear.destroy(); } catch { /* ya no estaba */ }
      this.hojear = null;
    }
    // Destruir la tarea cierra también el documento y su trabajador, cargado o a medias.
    void this.tarea?.destroy().catch(() => undefined);
    this.tarea = null;
    this.pdf = null;
    this.bloquearDesplazamiento(false);
  }

  /* ---------- Carga ---------- */

  private progreso(pct: number, texto: string): void {
    this.barraCarga.style.width = pct + '%';
    this.textoCarga.textContent = texto;
  }

  private fallo(e: unknown): void {
    this.raiz.dataset.aalfbState = 'error';
    this.carga.hidden = true;
    this.escena.hidden = true;
    this.controles.hidden = true;
    this.error.hidden = false;
    console.error('[libro]', e);
  }

  private async cargar(): Promise<void> {
    this.progreso(15, 'Abriendo el cuadernillo…');
    this.tarea = getDocument({
      url: this.ruta,
      rangeChunkSize: AJUSTES.trozo,
      // A trozos y solo los que hacen falta: el de la feria de Vera pesa 50 MB.
      disableAutoFetch: true,
      disableStream: true,
      enableXfa: false,
    });
    this.pdf = await this.tarea.promise;
    if (this.desmontado) return;
    if (!this.pdf.numPages) throw new Error('El PDF no tiene páginas');

    const primera = (await this.pdf.getPage(1)).getViewport({ scale: 1 });
    if (this.desmontado) return;
    this.anchoBase = Math.round(primera.width);
    this.altoBase = Math.round(primera.height);

    this.progreso(60, 'Preparando la portada…');
    this.crearPaginas(this.pdf.numPages);
    // Montado pero sin verse: page-flip necesita medidas.
    this.escena.hidden = false;
    this.escena.classList.add('is-measuring');
    this.crearLibro();
    this.colocar();
    // Solo la portada: el libro se enseña ya, y las hojas siguientes se preparan detrás.
    await this.dibujar(0);
    if (this.desmontado) return;

    this.carga.hidden = true;
    this.escena.classList.remove('is-measuring');
    this.controles.hidden = false;
    this.pista.hidden = false;
    this.raiz.dataset.aalfbState = 'ready';
    this.preparar();
    this.observador = new ResizeObserver(() => this.alCambiarTamano());
    this.observador.observe(this.marco);
  }

  private crearPaginas(total: number): void {
    this.regla.max = String(total);
    this.paginas = Array.from({ length: total }, (_, i) => {
      // Las impares van a la derecha: el lomo queda a su izquierda (flipbook.css).
      const caja = crear('div', `aalfb-page ${i % 2 ? 'is-left' : 'is-right'}`);
      const dentro = crear('div', 'aalfb-page-inner');
      const lienzo = crear('canvas', 'aalfb-page-canvas');
      lienzo.width = lienzo.height = 1;
      const aviso = crear('div', 'aalfb-page-ph', String(i + 1));
      aviso.setAttribute('aria-hidden', 'true');
      const texto = crear('div', 'aalfb-sr');
      dentro.append(lienzo, aviso, texto);
      caja.append(dentro);
      return { numero: i + 1, caja, lienzo, aviso, texto, clave: '', pdf: null, tarea: null, leida: false };
    });
    if (total > 1) {
      this.paginas[0].caja.classList.add('is-cover');
      if (total % 2 === 0) this.paginas[total - 1].caja.classList.add('is-cover');
    }
    this.libro.replaceChildren(...this.paginas.map((p) => p.caja));
  }

  private crearLibro(): void {
    const hojear = new PageFlip(this.libro, {
      width: this.anchoBase,
      height: this.altoBase,
      size: 'stretch',
      minWidth: Math.round(this.anchoBase * AJUSTES.anchoMinimo),
      maxWidth: 8000,
      minHeight: Math.round(this.altoBase * AJUSTES.anchoMinimo),
      maxHeight: 12_000,
      drawShadow: true,
      maxShadowOpacity: AJUSTES.sombra,
      flippingTime: SIN_MOVIMIENTO.matches ? 1 : AJUSTES.paso,
      usePortrait: true,
      autoSize: true,
      useMouseEvents: false, // los gestos son de este fichero
      showCover: true,
    });
    this.hojear = hojear;
    hojear.on('flip', () => this.alPasar());
    hojear.on('changeOrientation', () => this.alPasar());
    hojear.on('changeState', ({ data }) => {
      // Al empezar a abrir (o cerrar) el libro se va moviendo a su sitio, a la vez que la hoja.
      if (data === 'user_fold' || data === 'flipping') {
        if (this.libro.dataset.lugar !== 'suelta') this.libro.dataset.lugar = 'abierto';
      } else if (data === 'read') this.colocar();
    });
    hojear.loadFromHTML(this.paginas.map((p) => p.caja));
    // page-flip acaba de fijar un mínimo que en un móvil tumbado no cabe.
    this.libro.style.minWidth = this.libro.style.minHeight = '0';
    // Su escucha de `resize`, fuera: con una hoja en el aire la devolvía a la página de antes, y al
    // desmontar no la quita. Del tamaño se encarga `alCambiarTamano`.
    const { onResize } = hojear.getUI() as unknown as { onResize?: () => void };
    if (onResize) window.removeEventListener('resize', onResize);
    // El canto de las hojas y la sombra sobre la mesa: detrás de las páginas.
    this.libro.append(crear('div', 'aalfb-ground'), crear('div', 'aalfb-edge is-left'), crear('div', 'aalfb-edge is-right'));
  }

  /* ---------- Páginas ---------- */

  private actual(): number {
    return this.hojear?.getCurrentPageIndex() ?? 0;
  }

  private vertical(): boolean {
    return this.hojear?.getOrientation() === 'portrait';
  }

  private visibles(): number[] {
    return paginasVisibles(this.actual(), this.paginas.length, this.vertical());
  }

  private alPasar(): void {
    if (!this.hojear) return;
    const antes = this.rotulo.textContent;
    this.colocar();
    if (antes && antes !== this.rotulo.textContent) this.estado.textContent = rotuloPaginas(this.visibles(), this.paginas.length).largo;
    if (this.raiz.dataset.aalfbState === 'ready') this.preparar();
  }

  /** Pone el libro, sus cantos y los controles según la página en que está. */
  private colocar(): void {
    const total = this.paginas.length;
    const actual = this.actual();
    const vertical = this.vertical();
    this.libro.dataset.lugar = lugarDelLibro(actual, total, vertical);
    this.libro.dataset.lado = actual % 2 ? 'izquierda' : 'derecha';
    const { izquierda, derecha } = grosorHojas(actual, total);
    this.libro.style.setProperty('--aalfb-izq', izquierda + 'px');
    this.libro.style.setProperty('--aalfb-der', derecha + 'px');
    const visibles = this.visibles();
    const { corto, largo } = rotuloPaginas(visibles, total);
    this.rotulo.textContent = corto;
    this.regla.value = String(actual + 1);
    this.regla.setAttribute('aria-valuetext', largo);
    this.regla.style.setProperty('--aalfb-leido', (total > 1 ? (visibles[visibles.length - 1] / (total - 1)) * 100 : 100) + '%');
    this.apagar(this.anteriores, actual <= 0);
    this.apagar(this.siguientes, actual >= ultimaPosicion(total, vertical));
    this.encuadre();
  }

  /** Con `aria-disabled` y no `disabled`: al llegar al final, el botón pulsado no suelta el foco. */
  private apagar(botones: HTMLButtonElement[], si: boolean): void {
    for (const b of botones) b.setAttribute('aria-disabled', String(si));
  }

  private rotularRegla(): void {
    const n = Number(this.regla.value);
    this.rotulo.textContent = `${n} / ${this.paginas.length}`;
    this.regla.setAttribute('aria-valuetext', `Página ${n} de ${this.paginas.length}`);
    this.regla.style.setProperty('--aalfb-leido', ((n - 1) / Math.max(1, this.paginas.length - 1)) * 100 + '%');
  }

  private avanzar(): void {
    if (this.actual() < ultimaPosicion(this.paginas.length, this.vertical())) this.hojear?.flipNext('bottom');
  }

  private retroceder(): void {
    if (this.actual() > 0) this.hojear?.flipPrev('bottom');
  }

  private irA(indice: number): void {
    if (!this.hojear) return;
    const i = Math.max(0, Math.min(this.paginas.length - 1, indice));
    if (this.visibles().includes(i)) this.colocar();
    else if (SIN_MOVIMIENTO.matches) this.hojear.turnToPage(i);
    else this.hojear.flip(i, 'bottom');
  }

  /* ---------- Dibujo ---------- */

  /** Pone en cola lo que se ve y las hojas vecinas, y suelta lo demás. */
  private preparar(): void {
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const orden = conexion?.saveData ? this.visibles() : paginasAPreparar(this.actual(), this.paginas.length, this.vertical());
    const guardar = new Set(orden);
    this.paginas.forEach((p, i) => { if (!guardar.has(i)) this.soltar(p); });
    this.cola = orden;
    void this.vaciarCola();
  }

  private async vaciarCola(): Promise<void> {
    if (this.colaEnMarcha) return;
    this.colaEnMarcha = true;
    while (this.cola.length && !this.desmontado) {
      const i = this.cola.shift()!;
      try {
        await this.dibujar(i);
        if (this.visibles().includes(i)) await this.leer(this.paginas[i]);
      } catch (e) {
        if (this.desmontado || (e as Error)?.name === 'RenderingCancelledException') continue;
        console.error('[libro] página', i + 1, e);
        this.paginas[i].aviso.textContent = 'No se pudo cargar la página ' + (i + 1);
      }
    }
    this.colaEnMarcha = false;
  }

  /** Dibuja la página al tamaño en que se ve; si es una de las visibles, también con el zoom. */
  private async dibujar(indice: number): Promise<void> {
    const p = this.paginas[indice];
    if (!p || !this.pdf || !this.hojear) return;
    // La página oculta mide 0: se mide el libro.
    const ancho = Math.max(1, Math.round(this.hojear.getUI().getDistElement().offsetWidth / (this.vertical() ? 1 : 2)));
    const escala = escalaDeDibujo({
      ancho,
      alto: (ancho * this.altoBase) / this.anchoBase,
      dpr: Math.min(devicePixelRatio || 1, AJUSTES.maxDpr),
      zoom: this.visibles().includes(indice) ? this.vista.zoom : 1,
      maxPixeles: matchMedia('(pointer: coarse)').matches ? AJUSTES.maxPixelesMovil : AJUSTES.maxPixeles,
    });
    const clave = `${ancho}|${escala.toFixed(2)}`;
    if (p.clave === clave) return;
    p.pdf ??= await this.pdf.getPage(p.numero);
    const viewport = p.pdf.getViewport({ scale: (ancho * escala) / p.pdf.getViewport({ scale: 1 }).width });
    // En un lienzo aparte y se cambia al terminar: la página no se queda en blanco mientras gana nitidez.
    const lienzo = crear('canvas', 'aalfb-page-canvas');
    lienzo.width = Math.round(viewport.width);
    lienzo.height = Math.round(viewport.height);
    lienzo.setAttribute('role', 'img');
    lienzo.setAttribute('aria-label', `Página ${p.numero} de ${this.paginas.length}`);
    p.tarea = p.pdf.render({ canvas: lienzo, viewport, background: '#ffffff' });
    try {
      await p.tarea.promise;
    } finally {
      p.tarea = null;
    }
    this.cambiarLienzo(p, lienzo);
    p.clave = clave;
    p.aviso.classList.add('is-hidden');
  }

  private cambiarLienzo(p: Pagina, lienzo: HTMLCanvasElement): void {
    p.lienzo.replaceWith(lienzo);
    p.lienzo.width = p.lienzo.height = 0; // Safari no devuelve la memoria hasta que el lienzo encoge
    p.lienzo = lienzo;
  }

  /** El texto de la página, para quien la escucha en vez de verla. */
  private async leer(p: Pagina): Promise<void> {
    if (p.leida || !p.pdf) return;
    p.leida = true;
    const { items } = await p.pdf.getTextContent();
    p.texto.textContent = textoLegible(items.map((t) => ('str' in t ? t.str : '')));
  }

  /** Vacía una página lejana: así un cuadernillo largo no se come la memoria del móvil. */
  private soltar(p: Pagina): void {
    p.tarea?.cancel();
    if (!p.clave) return;
    const vacio = crear('canvas', 'aalfb-page-canvas');
    vacio.width = vacio.height = 1;
    this.cambiarLienzo(p, vacio);
    p.clave = '';
    p.pdf?.cleanup();
    p.aviso.classList.remove('is-hidden');
  }

  /* ---------- Zoom ---------- */

  private encuadre(): void {
    const { zoom } = this.vista;
    if (zoom <= 1) this.vista = { zoom: 1, x: 0, y: 0 };
    else {
      const ancho = this.lupa.offsetWidth;
      const lugar = this.libro.dataset.lugar;
      const cerrado = lugar === 'portada' || lugar === 'contraportada';
      this.vista.x = encuadrar(this.vista.x, zoom, {
        marco: this.marco.clientWidth, origen: this.lupa.offsetLeft, margen: 12,
        desde: cerrado ? ancho / 4 : 0, hasta: cerrado ? (ancho * 3) / 4 : ancho,
      });
      this.vista.y = encuadrar(this.vista.y, zoom, {
        marco: this.marco.clientHeight, origen: this.lupa.offsetTop, margen: 12, desde: 0, hasta: this.lupa.offsetHeight,
      });
    }
    const { x, y } = this.vista;
    this.lupa.style.transform = zoom > 1 ? `translate(${x}px, ${y}px) scale(${zoom})` : '';
    this.raiz.classList.toggle('is-zoomed', zoom > 1);
    this.porcentaje.textContent = Math.round(this.vista.zoom * 100) + ' %';
    this.apagar([this.alejar], zoom <= 1);
    this.apagar([this.acercar], zoom >= ZOOM_MAXIMO);
  }

  private ponerZoom(zoom: number, punto: Punto, suave: boolean): void {
    if (!this.hojear) return;
    // Una hoja a medio doblar no se amplía bien: se espera a que se pose.
    if (this.vista.zoom === 1 && this.hojear.getState() === 'flipping') return;
    this.lupa.classList.toggle('is-smooth', suave);
    this.vista = acercarEn(this.vista, zoom, punto);
    this.encuadre();
    // Mientras se pellizca se estira lo dibujado; al parar, se dibuja nítido.
    clearTimeout(this.relojNitidez);
    this.relojNitidez = setTimeout(() => this.preparar(), 180);
  }

  private escalon(sentido: 1 | -1): void {
    const zoom = siguienteZoom(this.vista.zoom, sentido);
    if (zoom === this.vista.zoom) return;
    const r = this.marco.getBoundingClientRect();
    this.ponerZoom(zoom, this.enLupa({ x: r.left + r.width / 2, y: r.top + r.height / 2 }), true);
    this.estado.textContent = `Zoom al ${Math.round(this.vista.zoom * 100)} %`;
  }

  private mover(dx: number, dy: number): void {
    this.lupa.classList.remove('is-smooth');
    this.vista = { ...this.vista, x: this.vista.x + dx, y: this.vista.y + dy };
    this.encuadre();
  }

  /** De la ventana a la lupa sin mover: donde se mide el zoom. */
  private enLupa({ x, y }: Punto): Punto {
    const r = this.marco.getBoundingClientRect();
    return { x: x - r.left - this.lupa.offsetLeft, y: y - r.top - this.lupa.offsetTop };
  }

  /** De la ventana al libro: donde page-flip mide las hojas. Solo vale sin zoom. */
  private enLibro({ x, y }: Punto): Punto {
    const r = this.hojear!.getUI().getDistElement().getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  }

  /* ---------- Gestos y teclas ---------- */

  private escuchar(): void {
    const { signal } = this.parar;
    this.raiz.addEventListener('keydown', (e) => this.tecla(e));
    this.marco.addEventListener('pointerdown', (e) => this.alTocar(e));
    this.marco.addEventListener('pointermove', (e) => this.alMover(e));
    this.marco.addEventListener('pointerup', (e) => this.alSoltar(e, false));
    this.marco.addEventListener('pointercancel', (e) => this.alSoltar(e, true));
    this.marco.addEventListener('pointerleave', () => {
      if (!this.gesto && this.hojear?.getState() === 'fold_corner') this.hojear.userMove({ x: -999, y: -999 }, false);
    });
    // Con dos dedos, o ampliado, manda el libro; con uno y sin ampliar, la página se desplaza como siempre.
    this.marco.addEventListener('touchmove', (e) => {
      if (e.cancelable && (e.touches.length > 1 || this.vista.zoom > 1)) e.preventDefault();
    }, { passive: false });
    this.marco.addEventListener('wheel', (e) => this.rueda(e), { passive: false });
    this.marco.addEventListener('dragstart', (e) => e.preventDefault());
    for (const evento of ['fullscreenchange', 'webkitfullscreenchange']) {
      document.addEventListener(evento, () => this.ponerCompleta(pantallaCompletaNativa() === this.raiz), { signal });
    }
  }

  private tecla(e: KeyboardEvent): void {
    if (!this.hojear || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Tab' && this.completa() && !pantallaCompletaNativa()) return this.darLaVuelta(e);
    const enRegla = e.target === this.regla;
    const ampliado = this.vista.zoom > 1;
    const acciones: Record<string, () => void> = {
      '+': () => this.escalon(1),
      '-': () => this.escalon(-1),
      0: () => this.ponerZoom(1, { x: 0, y: 0 }, true),
    };
    if (this.completa() && !pantallaCompletaNativa()) acciones.Escape = () => this.ponerCompleta(false);
    if (!enRegla) {
      Object.assign(acciones, {
        PageDown: () => this.avanzar(),
        PageUp: () => this.retroceder(),
        Home: () => this.irA(0),
        End: () => this.irA(this.paginas.length - 1),
        ArrowRight: () => (ampliado ? this.mover(-90, 0) : this.avanzar()),
        ArrowLeft: () => (ampliado ? this.mover(90, 0) : this.retroceder()),
      });
      if (ampliado) Object.assign(acciones, { ArrowDown: () => this.mover(0, -90), ArrowUp: () => this.mover(0, 90) });
    }
    const accion = acciones[e.key];
    if (!accion) return;
    e.preventDefault();
    accion();
  }

  /** En la pantalla completa del iPhone, que no es la del sistema, el tabulador no se va detrás del libro. */
  private darLaVuelta(e: KeyboardEvent): void {
    const paradas = [...this.raiz.querySelectorAll<HTMLElement>('button, a, input')].filter((el) => el.offsetParent);
    const primera = paradas[0];
    const ultima = paradas[paradas.length - 1];
    if (e.shiftKey && (e.target === primera || e.target === this.raiz)) { e.preventDefault(); ultima?.focus(); }
    if (!e.shiftKey && e.target === ultima) { e.preventDefault(); primera?.focus(); }
  }

  private rueda(e: WheelEvent): void {
    if (!this.hojear) return;
    if (e.ctrlKey || e.metaKey) { // así llega también el pellizco de un panel táctil
      e.preventDefault();
      this.ponerZoom(this.vista.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 150), this.enLupa({ x: e.clientX, y: e.clientY }), false);
    } else if (this.vista.zoom > 1 && this.completa()) {
      e.preventDefault();
      this.mover(-e.deltaX, -e.deltaY);
    }
  }

  private alTocar(e: PointerEvent): void {
    if (!this.hojear || e.button !== 0) return;
    this.raiz.focus({ preventScroll: true });
    this.marco.setPointerCapture(e.pointerId);
    const punto = { x: e.clientX, y: e.clientY };
    this.dedos.set(e.pointerId, punto);
    const dedo = e.pointerType !== 'mouse';
    if (this.dedos.size === 2) {
      if (this.gesto?.tipo === 'hoja') this.dejarHoja(this.gesto.inicio);
      const { distancia, centro } = this.entreDedos();
      this.gesto = { tipo: 'pinza', distancia, centro, vista: { ...this.vista } };
    } else if (this.dedos.size === 1 && this.vista.zoom > 1) {
      this.gesto = { tipo: 'mover', inicio: punto, vista: { ...this.vista }, cuando: e.timeStamp, dedo };
    } else if (this.dedos.size === 1) {
      this.gesto = { tipo: 'hoja', inicio: punto, cuando: e.timeStamp, dedo };
      this.hojear.startUserTouch(this.enLibro(punto));
    }
  }

  private alMover(e: PointerEvent): void {
    if (!this.hojear) return;
    const punto = { x: e.clientX, y: e.clientY };
    if (!this.gesto) {
      // El ratón cerca de una esquina la levanta un poco: se ve que la hoja se pasa.
      if (e.pointerType === 'mouse' && this.vista.zoom === 1 && !SIN_MOVIMIENTO.matches) this.hojear.userMove(this.enLibro(punto), false);
      return;
    }
    if (!this.dedos.has(e.pointerId)) return;
    this.dedos.set(e.pointerId, punto);
    const { gesto } = this;
    if (gesto.tipo === 'pinza') {
      if (this.dedos.size < 2) return;
      const { distancia, centro } = this.entreDedos();
      this.vista = { ...gesto.vista };
      this.ponerZoom(gesto.vista.zoom * (distancia / gesto.distancia), this.enLupa(gesto.centro), false);
      this.mover(centro.x - gesto.centro.x, centro.y - gesto.centro.y);
    } else if (gesto.tipo === 'mover') {
      this.vista = { ...gesto.vista };
      this.mover(punto.x - gesto.inicio.x, punto.y - gesto.inicio.y);
    } else if (!gesto.dedo || e.timeStamp - gesto.cuando > 140) {
      // Un deslizamiento rápido no arrastra la hoja: la pasa entera al soltar.
      this.hojear.userMove(this.enLibro(punto), true);
    }
  }

  private alSoltar(e: PointerEvent, cortado: boolean): void {
    if (!this.dedos.delete(e.pointerId) || !this.hojear || !this.gesto) return;
    const { gesto } = this;
    const punto = { x: e.clientX, y: e.clientY };
    if (gesto.tipo === 'pinza') {
      if (this.vista.zoom < 1.05) this.ponerZoom(1, { x: 0, y: 0 }, true);
      // El dedo que queda sigue moviendo lo ampliado, sin saltos.
      const [resto] = this.dedos.values();
      this.gesto = resto && this.vista.zoom > 1
        ? { tipo: 'mover', inicio: resto, vista: { ...this.vista }, cuando: 0, dedo: true }
        : null;
      return;
    }
    if (this.dedos.size) return;
    this.gesto = null;
    const dx = punto.x - gesto.inicio.x;
    const dy = punto.y - gesto.inicio.y;
    const quieto = Math.hypot(dx, dy) < AJUSTES.temblor;
    const rapido = e.timeStamp - gesto.cuando < 350;
    if (gesto.tipo === 'mover') {
      if (!cortado && gesto.dedo && quieto && rapido) this.toque(punto);
      return;
    }
    if (cortado || !gesto.dedo && !quieto) return this.dejarHoja(punto);
    if (!gesto.dedo) return this.hojear.userStop(this.enLibro(punto)); // clic: page-flip pasa la hoja de ese lado
    this.dejarHoja(punto);
    if (rapido && Math.abs(dx) > AJUSTES.deslizar && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) this.avanzar();
      else this.retroceder();
    } else if (quieto && rapido) this.toque(punto);
  }

  /** Suelta la hoja que se llevaba con el dedo: cae a su lado, o no pasa nada si no se llegó a mover. */
  private dejarHoja(punto: Punto): void {
    this.hojear?.userStop(this.enLibro(punto), this.hojear.getState() !== 'user_fold');
  }

  /** Un toque pasa la página; dos seguidos acercan ahí mismo, o alejan si ya estaba cerca. */
  private toque(punto: Punto): void {
    if (this.relojToque) {
      clearTimeout(this.relojToque);
      this.relojToque = undefined;
      this.ponerZoom(this.vista.zoom > 1 ? 1 : 2.5, this.enLupa(punto), true);
      return;
    }
    this.relojToque = setTimeout(() => {
      this.relojToque = undefined;
      if (this.vista.zoom > 1 || !this.hojear) return;
      this.hojear.startUserTouch(this.enLibro(punto));
      this.hojear.userStop(this.enLibro(punto));
    }, AJUSTES.dobleToque);
  }

  private entreDedos(): { distancia: number; centro: Punto } {
    const [a, b] = this.dedos.values();
    return { distancia: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), centro: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  /* ---------- Tamaño y pantalla completa ---------- */

  private alCambiarTamano(): void {
    const medida = this.marco.clientWidth + 'x' + this.marco.clientHeight;
    if (!this.hojear || medida === this.medida) return;
    this.medida = medida;
    clearTimeout(this.relojMedida);
    this.relojMedida = setTimeout(() => this.reajustar(), 90);
  }

  private reajustar(): void {
    if (!this.hojear) return;
    // Con una hoja en el aire, `update` la devolvería a la página de antes: se espera a que se pose.
    if (this.hojear.getState() !== 'read') {
      this.relojMedida = setTimeout(() => this.reajustar(), 90);
      return;
    }
    this.ajustarCompleta();
    this.hojear.update();
    this.colocar();
    this.preparar();
  }

  private completa(): boolean {
    return this.raiz.classList.contains('is-full');
  }

  private bloquearDesplazamiento(si: boolean): void {
    document.documentElement.classList.toggle('aalfb-no-scroll', si);
  }

  private alternarPantallaCompleta(): void {
    const raiz = this.raiz as HTMLDivElement & { webkitRequestFullscreen?: () => void };
    const doc = document as Document & { webkitExitFullscreen?: () => void };
    if (pantallaCompletaNativa()) {
      if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
      else doc.webkitExitFullscreen?.();
    } else if (this.completa()) this.ponerCompleta(false);
    else if (raiz.requestFullscreen) raiz.requestFullscreen().catch(() => this.ponerCompleta(true));
    else if (raiz.webkitRequestFullscreen) raiz.webkitRequestFullscreen();
    else this.ponerCompleta(true); // iPhone: sin pantalla completa para un elemento, se ocupa la ventana.
  }

  /** Un solo aspecto para la del sistema y la del iPhone: la clase `is-full`. */
  private ponerCompleta(si: boolean): void {
    if (si === this.completa()) return;
    this.vista = { zoom: 1, x: 0, y: 0 };
    this.lupa.classList.remove('is-smooth');
    this.raiz.classList.toggle('is-full', si);
    this.bloquearDesplazamiento(si);
    this.encuadre();
    this.botonAmpliar();
    this.medida = '';
    this.alCambiarTamano();
  }

  private botonAmpliar(): void {
    const activa = this.completa();
    const { texto, nombre, titulo } = rotulosAmpliar(activa);
    this.ampliar.innerHTML = activa ? ICONOS.reducir : ICONOS.ampliar;
    this.ampliar.append(crear('span', '', texto));
    this.ampliar.setAttribute('aria-label', nombre);
    this.ampliar.title = titulo;
  }

  /** En pantalla completa el libro ocupa lo que quepa a lo ancho y a lo alto. */
  private ajustarCompleta(): void {
    if (!this.completa()) {
      this.lupa.style.width = '';
      return;
    }
    const estilo = getComputedStyle(this.marco);
    const ancho = this.marco.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
    const alto = this.marco.clientHeight - parseFloat(estilo.paddingTop) - parseFloat(estilo.paddingBottom);
    const proporcion = this.anchoBase / this.altoBase;
    const abierto = Math.min(ancho, alto * proporcion * 2);
    const cabeAbierto = abierto >= 2 * Math.round(this.anchoBase * AJUSTES.anchoMinimo);
    this.lupa.style.width = Math.floor(cabeAbierto ? abierto : Math.min(ancho, alto * proporcion)) + 'px';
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
