import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Play,
  Share2,
  Volume2,
  VolumeX,
  X,
  MonitorPlay,
} from 'lucide-react';
import {
  CANAL_URL,
  miniaturaDe,
  ordenarAlReproductor,
  urlDeReproductor,
  urlPublica,
  type Video,
} from '../lib/video/youtube';
import { useFocoAtrapado, useFocoDeVentana } from '../lib/focoModal';
import { alSonarOtro, empiezaASonar } from '../lib/unSoloSonido';

/**
 * «En vídeo»: la fila de shorts del canal, y su visor.
 *
 * Va debajo del bloque de Fiestas porque ése es el final del recorrido
 * curado de la portada —después ya sólo queda la lista larga— y el vídeo es lo
 * que mejor funciona cuando el lector ya ha visto lo que ha pasado hoy.
 *
 * Los shorts son VERTICALES, y eso manda en toda la maqueta. Una tarjeta 9:16
 * en una rejilla de cuatro columnas sería una columna de 400px de alto: no
 * cabe. Por eso es una fila que se desliza, con las tarjetas estrechas y altas,
 * que además es como se consume este formato en todas partes.
 */

interface Props {
  videos: Video[];
}

export const BloqueVideos: React.FC<Props> = ({ videos }) => {
  const [abierto, setAbierto] = useState<number | null>(null);
  const carril = useRef<HTMLDivElement | null>(null);
  const [puedeIzq, setPuedeIzq] = useState(false);
  const [puedeDer, setPuedeDer] = useState(false);

  /**
   * Si hay desbordamiento a cada lado, para encender o apagar las flechas.
   *
   * Una flecha que no lleva a ninguna parte es peor que no tenerla: se pulsa,
   * no pasa nada y el lector concluye que el bloque está roto.
   */
  const medir = useCallback(() => {
    const c = carril.current;
    if (!c) return;
    setPuedeIzq(c.scrollLeft > 8);
    /* El margen de 8px absorbe los redondeos del navegador: sin él, la flecha
       derecha se queda encendida al llegar al final por medio píxel. */
    setPuedeDer(c.scrollLeft + c.clientWidth < c.scrollWidth - 8);
  }, []);

  useEffect(() => {
    medir();
    const c = carril.current;
    if (!c) return;
    c.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      c.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, [medir, videos.length]);

  /* Se desplaza por pantallas, no por una cantidad fija: en móvil se ven dos
     tarjetas y en escritorio seis, y un salto fijo dejaría medias tarjetas
     cortadas en una de las dos anchuras. */
  const mover = (sentido: -1 | 1) => {
    const c = carril.current;
    if (!c) return;
    c.scrollBy({ left: sentido * c.clientWidth * 0.85, behavior: 'smooth' });
  };

  if (videos.length === 0) return null;

  return (
    <section className="mt-2" aria-labelledby="en-video">
      {/* ── Cabecera ── */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-900 pb-1.5 dark:border-zinc-100">
        <h2
          id="en-video"
          className="font-serif-title text-lg font-black uppercase tracking-tight md:text-xl"
        >
          En vídeo
        </h2>

        <a
          href={CANAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white transition-colors hover:bg-brand-600 dark:bg-white dark:text-zinc-900 dark:hover:bg-brand-500 dark:hover:text-white"
        >
          <MonitorPlay className="h-3.5 w-3.5" />
          Mira el canal de Actualidad Almanzora TV
        </a>
      </div>

      {/* ── La fila ── */}
      <div className="relative mt-4">
        <Flecha lado="izquierda" activa={puedeIzq} onPulsar={() => mover(-1)} />
        <Flecha lado="derecha" activa={puedeDer} onPulsar={() => mover(1)} />

        {/*
          `-mx-4 px-4` en móvil: la fila sale de los márgenes para que la última
          tarjeta se vea cortada por el borde. Recortada limpia dentro del ancho
          parece una fila que acaba ahí y nadie la arrastra.

          `scrollbar-none` no se usa: la barra es la segunda pista de que hay
          más a la derecha, y con el ratón es la única además de las flechas.
        */}
        <div
          ref={carril}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
        >
          {videos.map((v, i) => (
            <Tarjeta key={v.id} video={v} onAbrir={() => setAbierto(i)} />
          ))}
        </div>
      </div>

      {abierto !== null && (
        <Visor
          videos={videos}
          indice={abierto}
          onIndice={setAbierto}
          onCerrar={() => setAbierto(null)}
        />
      )}
    </section>
  );
};

/* ── Piezas de la fila ──────────────────────────────────────────────────── */

const Flecha: React.FC<{
  lado: 'izquierda' | 'derecha';
  activa: boolean;
  onPulsar: () => void;
}> = ({ lado, activa, onPulsar }) => (
  <button
    type="button"
    onClick={onPulsar}
    disabled={!activa}
    aria-label={lado === 'izquierda' ? 'Ver vídeos anteriores' : 'Ver más vídeos'}
    /*
      Se esconde en móvil: ahí se arrastra con el dedo y dos botones flotando
      sobre las tarjetas sólo taparían contenido. Y cuando no hay a dónde ir se
      desvanece en vez de desaparecer, para que la fila no dé un salto al
      llegar al extremo.
    */
    className={`absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-zinc-200 bg-white/95 shadow-lg backdrop-blur transition-opacity sm:grid dark:border-zinc-700 dark:bg-zinc-900/95 ${
      activa ? 'opacity-100 hover:bg-white dark:hover:bg-zinc-800' : 'pointer-events-none opacity-0'
    } ${lado === 'izquierda' ? '-left-3' : '-right-3'}`}
  >
    {lado === 'izquierda' ? (
      <ChevronLeft className="h-5 w-5" />
    ) : (
      <ChevronRight className="h-5 w-5" />
    )}
  </button>
);

/*
  Dentro de un <button> solo vale contenido de frase: por eso todo son <span> con
  `block`, que se ven igual que un <div> (validador de HTML, 20-dic). Sin título,
  el botón se nombra con `aria-label`; con él, el propio texto lo nombra.
*/
const Tarjeta: React.FC<{ video: Video; onAbrir: () => void }> = ({ video, onAbrir }) => (
  <button
    type="button"
    onClick={onAbrir}
    aria-label={video.titulo ? undefined : 'Ver el vídeo'}
    className="group relative w-[9.5rem] shrink-0 snap-start overflow-hidden rounded-xl bg-zinc-900 text-left sm:w-44"
  >
    {/* 9/16: la proporción del short. La miniatura que da YouTube es apaisada
        —encaja el fotograma vertical con franjas negras—, así que se recorta al
        centro en vez de enseñarla entera. */}
    <span className="block aspect-9/16 w-full">
      <img
        src={miniaturaDe(video.youtube_id)}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
    </span>

    <span className="absolute inset-0 block bg-linear-to-t from-black via-black/30 to-transparent" />

    <span className="absolute left-1/2 top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/15 backdrop-blur transition-transform duration-300 group-hover:scale-110">
      <Play className="h-5 w-5 translate-x-px fill-white text-white" />
    </span>

    {video.titulo && (
      <span className="absolute inset-x-0 bottom-0 block p-2.5 font-serif-title text-[13px] font-bold leading-snug text-white">
        {video.titulo}
      </span>
    )}
  </button>
);

/* ── El visor ───────────────────────────────────────────────────────────── */

/**
 * El vídeo a pantalla completa, con los mandos FUERA del reproductor.
 *
 * Que estén fuera no es estético: dentro no se puede. El reproductor de YouTube
 * vive en un `iframe` de otro dominio, así que no se le puede dibujar nada
 * encima que responda al ratón ni añadirle botones. Lo que sí se puede es
 * mandarle órdenes.
 *
 * Y se le mandan con `postMessage` en crudo, no con la biblioteca de YouTube:
 * cargar su script exigiría abrir `script-src` a un dominio externo en la
 * política de contenido de TODO el diario, y eso por un botón de silencio no
 * sale a cuenta. Con `enablejsapi=1` en la dirección, el reproductor acepta las
 * órdenes por mensaje sin que haya que cargar nada.
 */
const Visor: React.FC<{
  videos: Video[];
  indice: number;
  onIndice: (i: number) => void;
  onCerrar: () => void;
}> = ({ videos, indice, onIndice, onCerrar }) => {
  const marco = useRef<HTMLIFrameElement | null>(null);
  const ventana = useRef<HTMLDivElement | null>(null);
  const botonCerrar = useRef<HTMLButtonElement | null>(null);
  const [sonando, setSonando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const video = videos[indice];

  /* El origen se calcula en el navegador: YouTube lo exige para aceptar las
     órdenes, y en el servidor no se sabe cuál es el dominio del visitante. */
  const [origen, setOrigen] = useState('');
  /* Y si el sistema trae su propio diálogo de compartir. Se mira en un efecto
     y no al pintar: `navigator` no existe al renderizar en el servidor, y
     comprobarlo en el cuerpo del componente reventaría el pintado. */
  const [compartirNativo, setCompartirNativo] = useState(false);
  useEffect(() => {
    setOrigen(window.location.origin);
    setCompartirNativo(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const alternarSonido = () => {
    // Al darle sonido, la radio o la lectura que hubiera se callan.
    if (!sonando) empiezaASonar(marco);
    ordenarAlReproductor(marco.current, sonando ? 'mute' : 'unMute');
    setSonando((s) => !s);
  };

  // Y al revés: si se enciende otra cosa —la radio, desde los auriculares—, el vídeo sigue sin sonido.
  useEffect(
    () =>
      alSonarOtro(marco, () => {
        ordenarAlReproductor(marco.current, 'mute');
        setSonando(false);
      }),
    []
  );

  const ir = useCallback(
    (paso: 1 | -1) => {
      /* Da la vuelta en los extremos: en una fila de shorts, llegar al último y
         que el botón deje de responder se lee como un fallo. */
      onIndice((indice + paso + videos.length) % videos.length);
      setSonando(false);
      setCopiado(false);
    },
    [indice, videos.length, onIndice]
  );

  /* Teclado: es lo que espera cualquiera en un visor a pantalla completa, y
     aquí importa más de lo normal porque el iframe se come las pulsaciones en
     cuanto tiene el foco. */
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') ir(1);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ir(-1);
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [ir, onCerrar]);

  /* Es una ventana modal: al abrir el foco entra por «Cerrar», con el
     tabulador no se sale a la página de debajo y al cerrar vuelve a la tarjeta
     del vídeo, que es de donde venía. */
  useFocoDeVentana(true, botonCerrar);
  useFocoAtrapado(ventana, true);

  /* La página de debajo no se desplaza mientras el visor está abierto. */
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const compartir = async () => {
    const url = urlPublica(video.youtube_id);
    /*
      Se intenta el compartir del sistema —en móvil abre WhatsApp, Telegram y
      lo que haya—, y si no existe se copia al portapapeles. Copiar en silencio
      no valdría: hay que decir que se ha copiado, o el lector pulsa tres veces
      creyendo que no funciona.
    */
    try {
      if (compartirNativo) {
        await navigator.share({ title: video.titulo || 'Actualidad Almanzora', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* Cancelar el diálogo de compartir lanza excepción. No es un error. */
    }
  };

  return (
    <div
      ref={ventana}
      role="dialog"
      aria-modal="true"
      aria-label={video.titulo || 'Vídeo de Actualidad Almanzora'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-3 backdrop-blur-sm sm:p-6"
    >
      {/* Pulsar el fondo cierra. Va como hermano y no envolviendo al vídeo:
          envolviéndolo, cualquier clic dentro del visor lo cerraría. Se queda
          en el orden del tabulador: es lo único del visor antes del vídeo, y
          sin él, volver atrás desde el reproductor (otro dominio, la trampa
          de foco no lo ve) sacaría el foco a la página de debajo. */}
      <button
        type="button"
        aria-label="Cerrar"
        onClick={onCerrar}
        className="absolute inset-0 cursor-default"
      />

      <div className="relative flex max-h-full items-center gap-3 sm:gap-5">
        {/* ── El short ── */}
        <div className="relative aspect-9/16 max-h-[86vh] w-auto overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl">
          {origen && (
            <iframe
              ref={marco}
              /* La clave fuerza a rehacer el marco al cambiar de vídeo: sin
                 ella el navegador reutiliza el documento anterior y el nuevo
                 no arranca. */
              key={video.youtube_id}
              src={urlDeReproductor(video.youtube_id, origen)}
              title={video.titulo || 'Vídeo de Actualidad Almanzora'}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          )}
        </div>

        {/* ── Los mandos, fuera ── */}
        <div className="flex shrink-0 flex-col gap-2.5">
          <Mando etiqueta="Cerrar" onPulsar={onCerrar} referencia={botonCerrar}>
            <X className="h-5 w-5" />
          </Mando>

          <Mando
            etiqueta={sonando ? 'Silenciar' : 'Activar sonido'}
            onPulsar={alternarSonido}
            destacado={!sonando}
          >
            {sonando ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </Mando>

          <Mando etiqueta={copiado ? 'Enlace copiado' : 'Compartir'} onPulsar={compartir}>
            {copiado ? (
              <Check className="h-5 w-5 text-emerald-400" />
            ) : compartirNativo ? (
              <Share2 className="h-5 w-5" />
            ) : (
              <Link2 className="h-5 w-5" />
            )}
          </Mando>

          {videos.length > 1 && (
            <>
              <span className="my-1 h-px bg-white/15" />
              <Mando etiqueta="Vídeo anterior" onPulsar={() => ir(-1)}>
                <ChevronLeft className="h-5 w-5" />
              </Mando>
              <Mando etiqueta="Vídeo siguiente" onPulsar={() => ir(1)}>
                <ChevronRight className="h-5 w-5" />
              </Mando>
              <span className="pt-1 text-center font-mono text-[11px] tabular-nums text-white/50">
                {indice + 1}/{videos.length}
              </span>
            </>
          )}
        </div>
      </div>

      {/* El título va abajo y a lo ancho, no al lado: junto a una columna de
          botones de 44px, un titular de tres líneas descuadraría los mandos. */}
      {video.titulo && (
        <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto max-w-xl px-4 text-center font-serif-title text-sm font-bold text-white/85 sm:bottom-5">
          {video.titulo}
        </p>
      )}
    </div>
  );
};

const Mando: React.FC<{
  etiqueta: string;
  onPulsar: () => void;
  destacado?: boolean;
  /** Para darle el foco al abrir el visor (el de «Cerrar»). */
  referencia?: React.Ref<HTMLButtonElement>;
  children: React.ReactNode;
}> = ({ etiqueta, onPulsar, destacado, referencia, children }) => (
  <button
    ref={referencia}
    type="button"
    onClick={onPulsar}
    title={etiqueta}
    aria-label={etiqueta}
    className={`grid h-11 w-11 place-items-center rounded-full transition-colors ${
      destacado
        ? 'bg-white text-zinc-900 hover:bg-zinc-200'
        : 'bg-white/10 text-white hover:bg-white/25'
    }`}
  >
    {children}
  </button>
);
