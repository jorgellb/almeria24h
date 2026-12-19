/**
 * «Vera, ahora mismo»: las ocho cámaras del Ayuntamiento de Vera sobre una
 * carta de su término, en /tiempo cuando el municipio elegido es Vera.
 *
 * Lo ligero va aquí: las tarjetas con su imagen y el visor en grande. La
 * carta (CartaVera, con cerca de 90 KB de trazos) llega aparte y solo cuando
 * el lector se acerca al bloque; mientras, su sitio ya está guardado y no
 * salta nada.
 *
 * En la pantalla ancha cada tarjeta va encima de la carta, en el mar o junto
 * al pueblo, unida a su cámara por una línea; en el móvil y la tableta la
 * carta va arriba con las cámaras numeradas y las tarjetas debajo.
 *
 * Las imágenes vienen de nuestra web (/api/webcams/vera/…, ver
 * src/lib/webcams.ts) y se renuevan solas mientras se ven: las tarjetas cada
 * medio minuto y la vista grande, casi en directo, cada segundo. Con la
 * pestaña oculta o la tarjeta fuera de la pantalla no se pide nada.
 */
import React, { lazy, Suspense, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import '../../styles/camaras-vera.css';
import {
  ANCHO_TARJETA,
  CAMARAS_VERA,
  PAGINA_CAMARAS_VERA,
  VISTA,
  type CamaraVera,
} from '../../data/camarasVera';
import { useMedia } from './useMedia';

const CartaVera = lazy(() => import('./CartaVera'));

/** El municipio que tiene cámaras: Vera. */
export const MUNICIPIO_CON_CAMARAS = '04100';

const CADA_TARJETA = 30_000;
const CADA_VISOR = 1_000;
/** Una imagen de hace más de esto ya no lleva el punto de «ahora». */
const RECIENTE = 3 * 60_000;

const HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const HORA_EXACTA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Madrid' });

/* ------------------------------------------------------------------ */
/* Cuándo pedir                                                          */
/* ------------------------------------------------------------------ */

function usePaginaVisible(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      document.addEventListener('visibilitychange', avisar);
      return () => document.removeEventListener('visibilitychange', avisar);
    },
    () => document.visibilityState === 'visible',
    () => false
  );
}

/** Si el elemento está en la pantalla (o a `margen` de entrar). Con `unaVez`, se queda en sí. */
function useALaVista(ref: React.RefObject<Element | null>, margen: string, unaVez = false): boolean {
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

interface Imagen {
  src: string | null;
  /** Cuándo se tomó, según el servidor (Last-Modified). */
  captura: number | null;
  /** Si al llegar era de hace menos de RECIENTE: lleva el punto de «ahora». */
  reciente: boolean;
  sinSenal: boolean;
}

/**
 * La imagen de una cámara, renovada cada `cada` ms mientras `activa`. Se
 * descarga entera y se descodifica antes de cambiarla: así no parpadea. El
 * parámetro `t` cambia una vez por periodo, para que el navegador no se
 * quede con la anterior y para que los lectores del mismo periodo pidan la
 * misma dirección. Con `vivo`, el servidor la renueva cada segundo en vez de
 * cada diez (la vista grande).
 */
function useImagenEnVivo(id: string, ancho: number, cada: number, activa: boolean, vivo = false): Imagen {
  const [imagen, setImagen] = useState<Imagen>({ src: null, captura: null, reciente: false, sinSenal: false });
  const actual = useRef<string | null>(null);

  useEffect(() => () => {
    if (actual.current) URL.revokeObjectURL(actual.current);
  }, []);

  useEffect(() => {
    if (!activa) return;
    let viva = true;
    let siguiente: ReturnType<typeof setTimeout> | undefined;
    const corte = new AbortController();

    async function cargar() {
      const inicio = Date.now();
      try {
        const r = await fetch(`/api/webcams/vera/${id}?ancho=${ancho}${vivo ? '&vivo=1' : ''}&t=${Math.floor(inicio / cada)}`, {
          signal: corte.signal,
        });
        if (!r.ok) throw new Error(String(r.status));
        const tomada = Date.parse(r.headers.get('last-modified') ?? '');
        const captura = Number.isNaN(tomada) ? null : tomada;
        const url = URL.createObjectURL(await r.blob());
        const previa = new Image();
        previa.src = url;
        await previa.decode().catch(() => {});
        if (!viva) {
          URL.revokeObjectURL(url);
          return;
        }
        const vieja = actual.current;
        actual.current = url;
        setImagen({ src: url, captura, reciente: captura !== null && Date.now() - captura < RECIENTE, sinSenal: false });
        if (vieja) URL.revokeObjectURL(vieja);
      } catch {
        if (!viva) return;
        // Se queda la última que hubo, con su hora: así se ve que no es de ahora.
        setImagen((i) => ({ ...i, reciente: false, sinSenal: true }));
      }
      // Contado desde que se pidió: así va a su paso aunque la imagen tarde en llegar.
      if (viva) siguiente = setTimeout(cargar, Math.max(250, cada - (Date.now() - inicio)));
    }

    void cargar();
    return () => {
      viva = false;
      corte.abort();
      clearTimeout(siguiente);
    };
  }, [id, ancho, cada, activa, vivo]);

  return imagen;
}

/* ------------------------------------------------------------------ */
/* El bloque                                                             */
/* ------------------------------------------------------------------ */

export function CamarasVera({ quieto }: { quieto: boolean }) {
  const titulo = useId();
  const escena = useRef<HTMLDivElement>(null);
  const cerca = useALaVista(escena, '900px 0px', true);
  const vista = useALaVista(escena, '0px 0px -20% 0px', true);
  const ancha = useMedia('(min-width: 1024px)');
  const [realzada, setRealzada] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<number | null>(null);

  return (
    <section id="camaras-vera" className="camaras-v" aria-labelledby={titulo}>
      <header className="cabecera-v">
        <p className="antetitulo-t">
          <span className="directo-v" aria-hidden="true" />
          Cámaras en directo
        </p>
        <h2 id={titulo}>Vera, ahora mismo</h2>
        <p className="entradilla-v">Las ocho cámaras del Ayuntamiento, cada una en su sitio de la carta. Pulsa una para verla en grande.</p>
      </header>

      <figure className={`carta-v${vista ? ' vista' : ''}${quieto ? ' quieta' : ''}`}>
        <div ref={escena} className="escena-v">
          <div className="lienzo-v">
            {cerca && (
              <Suspense fallback={null}>
                <CartaVera ancha={ancha} realzada={realzada} />
              </Suspense>
            )}
          </div>
          <ol className="tarjetas-v">
            {CAMARAS_VERA.map((c, i) => (
              <Tarjeta
                key={c.id}
                c={c}
                numero={i + 1}
                realzada={realzada === c.id}
                onAbrir={() => setAbierta(i)}
                onRealzar={(si) => setRealzada((r) => (si ? c.id : r === c.id ? null : r))}
              />
            ))}
          </ol>
        </div>
        <figcaption className="creditos-v">
          Imágenes de las{' '}
          <a href={PAGINA_CAMARAS_VERA} target="_blank" rel="noopener">
            cámaras del Ayuntamiento de Vera
          </a>
          . Carta: © colaboradores de OpenStreetMap (ODbL); curvas de nivel, Copernicus.
        </figcaption>
      </figure>

      {abierta !== null && (
        <Visor
          indice={abierta}
          onMover={(paso) => setAbierta((a) => (a === null ? a : (a + paso + CAMARAS_VERA.length) % CAMARAS_VERA.length))}
          onCerrar={() => setAbierta(null)}
        />
      )}
    </section>
  );
}

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(3)}%`;

function Tarjeta({
  c,
  numero,
  realzada,
  onAbrir,
  onRealzar,
}: {
  c: CamaraVera;
  numero: number;
  realzada: boolean;
  onAbrir: () => void;
  onRealzar: (si: boolean) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  const aLaVista = useALaVista(ref, '200px 0px');
  const visible = usePaginaVisible();
  const { src, captura, reciente, sinSenal } = useImagenEnVivo(c.id, 480, CADA_TARJETA, aLaVista && visible);
  const sitio = {
    '--x': pct(c.tarjeta[0], VISTA.ancho),
    '--y': pct(c.tarjeta[1], VISTA.alto),
    '--w': pct(ANCHO_TARJETA, VISTA.ancho),
  } as React.CSSProperties;

  return (
    <li ref={ref} style={sitio} className={realzada ? 'realzada' : undefined}>
      <button
        type="button"
        className="tarjeta-v"
        onClick={onAbrir}
        onPointerEnter={() => onRealzar(true)}
        onPointerLeave={() => onRealzar(false)}
        onFocus={() => onRealzar(true)}
        onBlur={() => onRealzar(false)}
      >
        {src ? <img src={src} alt="" width={480} height={270} decoding="async" /> : <span className="vacia-v" />}
        <span className="n-v" aria-hidden="true">
          {numero}
        </span>
        <span className="pie-v">
          <span className="nombre-v">
            <span className="oculto-v">Ver en grande la cámara de </span>
            {c.nombre}
          </span>
        </span>
        <span className="hora-v">
          {captura !== null ? (
            <>
              <i className={reciente ? 'vivo-v' : 'parado-v'} aria-hidden="true" />
              <span className="oculto-v">imagen de las </span>
              {HORA.format(captura)}
            </>
          ) : sinSenal ? (
            'Sin señal'
          ) : (
            <span aria-hidden="true">··:··</span>
          )}
        </span>
      </button>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* En grande                                                             */
/* ------------------------------------------------------------------ */

function Visor({ indice, onMover, onCerrar }: { indice: number; onMover: (paso: number) => void; onCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const c = CAMARAS_VERA[indice];
  const anterior = CAMARAS_VERA[(indice - 1 + CAMARAS_VERA.length) % CAMARAS_VERA.length];
  const siguiente = CAMARAS_VERA[(indice + 1) % CAMARAS_VERA.length];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // Al cerrar, el foco vuelve a la tarjeta de la que se vino (lo hace el navegador con showModal).
  }, []);

  /* Las flechas pasan de cámara y pulsar fuera de la ventana (en el fondo
     oscuro) la cierra. Van en el propio diálogo, que es quien tiene el foco. */
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onMover(1);
      else if (e.key === 'ArrowLeft') onMover(-1);
    };
    const fuera = (e: MouseEvent) => {
      if (e.target === d) d.close();
    };
    d.addEventListener('keydown', tecla);
    d.addEventListener('click', fuera);
    return () => {
      d.removeEventListener('keydown', tecla);
      d.removeEventListener('click', fuera);
    };
  }, [onMover]);

  return (
    <dialog
      ref={ref}
      className="visor-v"
      aria-labelledby={titulo}
      onClose={onCerrar}
    >
      <div className="marco-visor-v">
        <header className="cabeza-visor-v">
          <span className="n-visor-v" aria-hidden="true">
            {indice + 1}
          </span>
          <h3 id={titulo}>{c.nombre}</h3>
          <button type="button" className="cerrar-v" onClick={() => ref.current?.close()} aria-label="Cerrar">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <FotoGrande key={c.id} c={c} />
        <footer className="pie-visor-v">
          <button type="button" className="anterior-v" onClick={() => onMover(-1)}>
            <span aria-hidden="true">←</span> {anterior.nombre}
          </button>
          <a href={PAGINA_CAMARAS_VERA} target="_blank" rel="noopener">
            Todas en la web del Ayuntamiento
          </a>
          <button type="button" className="siguiente-v" onClick={() => onMover(1)}>
            {siguiente.nombre} <span aria-hidden="true">→</span>
          </button>
        </footer>
      </div>
    </dialog>
  );
}

function FotoGrande({ c }: { c: CamaraVera }) {
  const visible = usePaginaVisible();
  const { src, captura, sinSenal } = useImagenEnVivo(c.id, 960, CADA_VISOR, visible, true);
  return (
    <>
      <div className="foto-visor-v">
        {src ? (
          <img src={src} alt={`${c.nombre}, en Vera: imagen de la cámara del Ayuntamiento`} width={960} height={540} />
        ) : (
          <span className="vacia-v">{sinSenal ? 'Esta cámara no da imagen ahora mismo.' : ''}</span>
        )}
      </div>
      {/* Cambia cada segundo: no se anuncia. Lo que sí se avisa es que la cámara se cae. */}
      <p className="hora-visor-v">
        {captura !== null ? (
          <>
            {!sinSenal && <i className="vivo-v" aria-hidden="true" />}
            {`Imagen de las ${HORA_EXACTA.format(captura)}${sinSenal ? ', la última que llegó' : ''}. Casi en directo: una nueva cada segundo.`}
          </>
        ) : sinSenal ? (
          'Sin señal.'
        ) : (
          'Cargando la imagen…'
        )}
      </p>
      <p className="oculto-v" role="status">
        {sinSenal ? `La cámara de ${c.nombre} ha dejado de dar imagen.` : ''}
      </p>
    </>
  );
}
