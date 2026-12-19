import React, { useEffect, useRef, useState } from 'react';
import {
  AD_HEIGHT,
  AD_WIDTH,
  rotationSpeed,
  seAbreAqui,
  youtubeId,
  type AdMedia,
  type AdSlot,
} from '../data/ads';
import { DOMINIO } from '../data/legal';
import { contador } from '../lib/contadorAnuncios';
import { esImpresion, type VistaAnuncio } from '../lib/anunciosVistos';
import { fotoATamanoPropio } from '../lib/fotos';

/**
 * Pinta las piezas de un hueco: una imagen, un vídeo, o varias rotando.
 *
 * LAS PIEZAS SE ENCAJAN SIN RECORTAR (`object-contain`). Antes se recortaban
 * para llenar el hueco, y con el banner ancho eso se comía una cuarta parte del
 * alto de cada creatividad. En publicidad un recorte puede llevarse un teléfono
 * o un logotipo: si sobra un borde, sobra; lo que no puede faltar es lo que el
 * anunciante pagó por enseñar.
 *
 * Detalles que no son evidentes pero importan con 14 huecos en pantalla:
 *  - La rotación se para cuando la pestaña no está visible. Si no, un anuncio
 *    consumiría "pases" con nadie delante y las cuentas al anunciante saldrían
 *    infladas.
 *  - Los vídeos sólo se reproducen cuando el hueco entra en pantalla, y se
 *    pausan al salir: catorce vídeos a la vez arruinarían la carga y la batería.
 *  - El vídeo va silenciado y con playsinline porque es la única forma de que
 *    un navegador permita la reproducción automática.
 *  - Una vista se anota cuando el hueco está a la vista al menos a la mitad,
 *    y solo de la imagen que se ve: es lo que se le factura al anunciante. Si
 *    pasa a otra imagen con el hueco a la vista, se anota la nueva. El
 *    contador (`lib/contadorAnuncios`) no repite la misma imagen en una página.
 */

interface AdCreativeProps {
  slot: AdSlot;
}

/** Lo que se anota de una imagen: con id, la imagen y su empresa; sin id, solo el hueco. */
const vistaDe = (slot: AdSlot, piece?: AdMedia): VistaAnuncio =>
  piece?.id ? { slot: slot.id, pieza: piece.id, empresa: piece.advertiser ?? slot.advertiser } : { slot: slot.id };

export const AdCreative: React.FC<AdCreativeProps> = ({ slot }) => {
  const pieces = slot.media;
  const [index, setIndex] = useState(0);
  const caja = useRef<HTMLDivElement | null>(null);
  const [aLaVista, setALaVista] = useState(false);

  useEffect(() => {
    const nodo = caja.current;
    if (!nodo || !('IntersectionObserver' in window)) return;
    const observador = new IntersectionObserver(
      // La mitad visible y con tamaño: una caja de 0×0 nunca es una impresión.
      ([entrada]) => setALaVista(esImpresion(entrada)),
      { threshold: 0.5 }
    );
    observador.observe(nodo);
    return () => observador.disconnect();
  }, []);

  const actual = pieces[index];
  useEffect(() => {
    if (!aLaVista) return;
    if (slot.html) contador.vista({ slot: slot.id });
    else if (actual) contador.vista(vistaDe(slot, actual));
  }, [aLaVista, actual, slot]);

  useEffect(() => {
    if (pieces.length <= 1) return;

    const speed = rotationSpeed(slot);
    let timer: ReturnType<typeof setInterval> | undefined;

    const start = () => {
      stop();
      timer = setInterval(() => {
        setIndex((prev) => (prev + 1) % pieces.length);
      }, speed);
    };

    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };

    const onVisibility = () => (document.hidden ? stop() : start());

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pieces.length, slot]);

  if (slot.html) {
    /* Código de red publicitaria. Sólo pegar aquí redes de confianza. */
    return (
      <div
        ref={caja}
        // Recortado: en una banda de 160-300 px, un código de 300 px fijos no tapa la columna.
        className="w-full h-full overflow-hidden"
        // Los clics dentro de un iframe de la red no llegan aquí; los del resto, sí.
        onClickCapture={() => contador.clic({ slot: slot.id })}
        dangerouslySetInnerHTML={{ __html: slot.html }}
      />
    );
  }

  if (pieces.length === 0) return null;

  /*
    UN ENLACE POR IMAGEN. Desde la pantalla nueva del gestor cada imagen trae su
    propio enlace y su empresa: en un mismo hueco pueden ir empresas distintas,
    y cada clic tiene que llevar a la suya. Los huecos de antes (sin `id` en las
    piezas) siguen con un solo enlace para todo el hueco, como siempre.
  */
  const porPieza = pieces.some((piece) => piece.id);

  const body = (
    <div ref={caja} className="relative w-full h-full overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
      {pieces.map((piece, i) => {
        const visible = i === index;
        const advertiser = piece.advertiser ?? slot.advertiser;
        const alPulsar = () => contador.clic(vistaDe(slot, piece));
        // Si la pieza ya va dentro de un enlace: el suyo o, en los huecos de antes, el del hueco.
        const enlazado = Boolean(porPieza ? piece.href ?? slot.href : slot.href);
        const contenido = (
          <Piece piece={piece} advertiser={advertiser} isActive={visible} enlazado={enlazado} alPulsar={alPulsar} />
        );
        return (
          <div
            // La lista no se reordena mientras se ve, y sin id dos piezas pueden repetir dirección.
            // oxlint-disable-next-line react/no-array-index-key
            key={`${piece.id ?? piece.url}-${i}`}
            data-ad-pieza={piece.id}
            className={`absolute inset-0 transition-opacity duration-700 ${
              visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            /* Las piezas ocultas no se alcanzan con el tabulador ni con el ratón. */
            aria-hidden={!visible}
            inert={!visible}
          >
            {porPieza ? (
              <Enlace
                href={piece.href ?? slot.href}
                destino={piece.destino ?? slot.destino}
                advertiser={advertiser}
                alPulsar={alPulsar}
              >
                {contenido}
              </Enlace>
            ) : (
              contenido
            )}
          </div>
        );
      })}

      {pieces.length > 1 && (
        <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5 pointer-events-none">
          {pieces.map((_, i) => (
            <span
              // Un punto por posición: el índice es lo que representa.
              // oxlint-disable-next-line react/no-array-index-key
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (porPieza) return body;
  return (
    <Enlace href={slot.href} destino={slot.destino} advertiser={slot.advertiser} alPulsar={() => contador.clic({ slot: slot.id })}>
      {body}
    </Enlace>
  );
};

/**
 * El enlace de un anuncio, o nada si no tiene.
 *
 * DÓNDE SE ABRE, y por qué no es siempre en pestaña nueva.
 *
 * Un banner que lleva fuera del periódico sí debe abrirse aparte: el lector
 * estaba leyendo algo y no hay que sacarlo de ahí. Pero varios banners llevan a
 * páginas de la propia casa —el aniversario de Maraú, sin ir más lejos—, y para
 * eso una pestaña nueva sobra: deja dos pestañas del mismo sitio abiertas y
 * rompe el botón de volver.
 *
 * Por defecto lo decide la dirección. El panel puede forzarlo si hace falta.
 */
const Enlace: React.FC<{
  href?: string;
  destino?: AdSlot['destino'];
  advertiser?: string;
  alPulsar: () => void;
  children: React.ReactNode;
}> = ({ href, destino, advertiser, alPulsar, children }) => {
  if (!href) return <>{children}</>;
  const aqui = seAbreAqui(destino, href, DOMINIO);
  return (
    <a
      href={href}
      target={aqui ? undefined : '_blank'}
      /*
        `sponsored` marca el enlace como publicidad, que es lo correcto de cara a
        Google. `noopener noreferrer` sólo tiene sentido saliendo fuera: en una
        página propia, `noreferrer` nos borraría a nosotros mismos del referente
        y las estadísticas dirían que la visita llegó de la nada.
      */
      rel={aqui ? 'sponsored' : 'noopener noreferrer sponsored'}
      className="block w-full h-full"
      aria-label={advertiser ? `Publicidad: ${advertiser}` : 'Publicidad'}
      onClick={alPulsar}
    >
      {children}
    </a>
  );
};

const Piece: React.FC<{
  piece: AdMedia;
  advertiser?: string;
  isActive: boolean;
  enlazado: boolean;
  alPulsar: () => void;
}> = ({ piece, advertiser, isActive, enlazado, alPulsar }) => {
  if (piece.type === 'youtube') {
    return <AdYouTube piece={piece} isActive={isActive} enlazado={enlazado} advertiser={advertiser} alPulsar={alPulsar} />;
  }

  if (piece.type === 'video') {
    return <AdVideo piece={piece} isActive={isActive} />;
  }

  const imagen = (
    <img
      src={piece.url}
      alt={advertiser ?? ''}
      width={AD_WIDTH}
      height={AD_HEIGHT}
      loading="lazy"
      className="w-full h-full object-contain"
    />
  );
  /*
    La pieza en WebP, con sus mismos píxeles, hecha por la web (lib/fotos.ts):
    un GIF animado sigue animado y pesa unas cinco veces menos (el de 560 KB,
    108 KB). El navegador que no entienda WebP se queda con el original del
    `img`. Solo las piezas subidas al gestor; las demás, tal cual.
  */
  const webp = fotoATamanoPropio(piece.url);
  /*
    La imagen de móvil (300×250) de los huecos anchos va antes: por debajo de
    768 px el navegador se queda con la primera fuente que encaja. Se pide solo
    la que se ve, nunca las dos.
  */
  const MOVIL = '(max-width: 767.98px)'; // .98: con zoom, 767,5 px también es móvil
  const webpMovil = piece.urlMovil ? fotoATamanoPropio(piece.urlMovil) : undefined;
  if (!webp && !piece.urlMovil) return imagen;
  return (
    <picture className="block w-full h-full">
      {webpMovil && <source media={MOVIL} type="image/webp" srcSet={webpMovil} />}
      {piece.urlMovil && <source media={MOVIL} srcSet={piece.urlMovil} />}
      {webp && <source type="image/webp" srcSet={webp} />}
      {imagen}
    </picture>
  );
};

/**
 * YouTube no admite reproductores de menos de 200×200 px: es parte de sus condiciones
 * para incrustarlo (Required Minimum Functionality, «Embedded YouTube player size»).
 */
const YOUTUBE_MINIMO = 200;

/**
 * Vídeo de YouTube. No se aloja nada: se guarda el ID y se incrusta.
 *
 * El iframe sólo se monta cuando el hueco entra en pantalla y es la pieza
 * activa. Es importante: cada iframe de YouTube arrastra bastante peso, y
 * catorce a la vez hundirían la carga de la portada.
 *
 * Si el hueco mide menos de 200 px de ancho o de alto, no cabe el reproductor:
 * una banda lateral entre 1.280 y 1.358 px de pantalla, la tira de tres en una
 * tableta de 768 px, la de cuatro o cinco en el escritorio o un ancho en el
 * móvil. Sale entonces la portada del vídeo con un botón de reproducir, y lleva
 * al vídeo en YouTube en una pestaña aparte: el gestor no pide enlace a las
 * piezas de YouTube, y sin él la portada sería una imagen muerta.
 */
const AdYouTube: React.FC<{
  piece: AdMedia;
  isActive: boolean;
  enlazado: boolean;
  advertiser?: string;
  alPulsar: () => void;
}> = ({ piece, isActive, enlazado, advertiser, alPulsar }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [cabe, setCabe] = useState<boolean | null>(null);
  const id = youtubeId(piece.url);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: '200px',
    });
    observer.observe(node);
    const medida = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setCabe(width >= YOUTUBE_MINIMO && height >= YOUTUBE_MINIMO);
    });
    medida.observe(node);
    return () => {
      observer.disconnect();
      medida.disconnect();
    };
  }, []);

  if (!id) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-zinc-800 text-zinc-400 text-xs p-4 text-center">
        Enlace de YouTube no reconocido
      </div>
    );
  }

  const params = new URLSearchParams({
    autoplay: '1',
    mute: '1',
    loop: '1',
    playlist: id, // loop sólo funciona con playlist en un vídeo suelto
    controls: '0',
    modestbranding: '1',
    playsinline: '1',
    rel: '0',
  });

  /*
    La portada grande (4:3) cubre el hueco; sus franjas negras quedan sobre el fondo
    negro del reproductor. El botón dice que es un vídeo y que se puede abrir.
  */
  const portada = (
    <span className="relative block w-full h-full">
      <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="w-full h-full object-cover" />
      <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute inset-0 m-auto w-12 h-12 drop-shadow">
        <circle cx="24" cy="24" r="23" fill="rgb(0 0 0 / .6)" />
        <path d="M19 15.5v17l14-8.5z" fill="#fff" />
      </svg>
    </span>
  );

  return (
    <div ref={ref} className="w-full h-full bg-black">
      {inView && isActive && cabe === true && (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?${params}`}
          title="Publicidad en vídeo"
          allow="autoplay; encrypted-media; picture-in-picture"
          /*
            Lo justo para el reproductor: sus guiones, su origen y abrir YouTube en
            otra pestaña al pulsar su marca. allow-same-origin le deja SU origen
            (youtube-nocookie), no el nuestro: sin él, YouTube no reproduce. Probado
            el 19-dic contra YouTube de verdad, con y sin sandbox.
          */
          // oxlint-disable-next-line react/iframe-missing-sandbox
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
          className="w-full h-full border-0"
        />
      )}
      {inView && isActive && cabe === false && (enlazado ? portada : (
        <Enlace href={`https://www.youtube.com/watch?v=${id}`} destino="nueva" advertiser={advertiser} alPulsar={alPulsar}>
          {portada}
        </Enlace>
      ))}
    </div>
  );
};

const AdVideo: React.FC<{ piece: AdMedia; isActive: boolean }> = ({ piece, isActive }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (inView && isActive) {
      // Puede fallar por política de autoplay; no es motivo para romper nada.
      node.play().catch(() => {});
    } else {
      node.pause();
    }
  }, [inView, isActive]);

  return (
    <video
      ref={ref}
      src={piece.url}
      poster={piece.poster}
      width={AD_WIDTH}
      height={AD_HEIGHT}
      muted
      loop
      playsInline
      preload="none"
      className="w-full h-full object-contain"
    />
  );
};
