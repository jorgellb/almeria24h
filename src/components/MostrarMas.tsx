import React, { useCallback, useRef, useState } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';
import { POR_TANDA } from '../lib/tandas';

export { POR_TANDA };

/**
 * El botón de «mostrar más», y los dos enganches que lo alimentan.
 *
 * Hay DOS maneras de traer más piezas, y no es una inconsistencia: es que las
 * secciones no son iguales.
 *
 *   · Las que FILTRAN o AGRUPAN en el navegador —Opinión por firma,
 *     Agricultura por pueblo, Turismo por destino— necesitan la lista
 *     completa desde el principio, porque sus índices cuentan sobre ella.
 *     Si sólo tuvieran la primera tanda, el índice diría «Antas 4» en vez de
 *     «Antas 15» y al pulsar saldrían cuatro. Ahí el botón sólo DESTAPA lo que
 *     ya está: `useReveladas`.
 *
 *   · Las que no filtran nada —Sucesos, Cultura, Noticias— sí pueden traerse
 *     las siguientes del servidor cuando se piden, y así la página no manda de
 *     entrada lo que casi nadie va a bajar a leer: `useTandas`. Sucesos son
 *     227 piezas y pesaba medio mega.
 *
 * Para el lector las dos se comportan igual, que es lo que importa.
 */

interface Props {
  /**
   * Cuántas quedan por enseñar, para ponerlo al lado del rótulo.
   *
   * Con las tandas del servidor no se sabe —sólo si hay más o no—, así que
   * ahí se pasa 1 y el número no se pinta: prometer «quedan 197» cuando no se
   * ha contado sería inventarse una cifra.
   */
  restantes: number;
  /** Si es falso el botón no se pinta. Por defecto, `restantes > 0`. */
  hay?: boolean;
  /** Poner el número al lado del rótulo. Sólo cuando se conoce de verdad. */
  conCifra?: boolean;
  cargando?: boolean;
  /** La última tanda no ha llegado: el botón ofrece probar otra vez. */
  fallo?: boolean;
  onMas: () => void;
  /** La tinta de la sección, para que el botón sea de la casa. */
  className?: string;
}

/** Un respiro entre la barra de navegación y el primer titular nuevo. */
const RESPIRO = 14;

/**
 * Lo que tapa por arriba: la barra de secciones va pegada al borde.
 *
 * Se mide en vez de escribirse un número porque la cabecera cambia de alto
 * entre móvil y sobremesa, y porque un valor a mano se queda viejo en cuanto
 * alguien le añade una línea. Se busca por posición calculada y no por clase:
 * así sigue valiendo aunque la cabecera se reescriba.
 */
function altoDeLoPegado(): number {
  let alto = 0;
  for (const el of document.querySelectorAll('header, nav')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
    const caja = el.getBoundingClientRect();
    if (caja.top <= 1 && caja.height > alto) alto = caja.height;
  }
  return alto;
}

/**
 * Llevar la vista al punto donde el lector se quedó.
 *
 * EL PROBLEMA: las piezas nuevas se añaden POR ENCIMA del botón, así que el
 * navegador mantiene el desplazamiento y en pantalla no cambia nada. El lector
 * pulsa, no ve ningún efecto y tiene que bajar a ciegas a buscar lo que acaba
 * de pedir.
 *
 * Se guarda dónde estaba el botón —ese punto es exactamente el final de lo ya
 * leído— y al llegar lo nuevo se lleva ahí la vista: el primer titular sin leer
 * queda arriba del todo.
 *
 * SE ESPERA A QUE CREZCA EL DOCUMENTO, y no a un render ni a que termine la
 * carga. Hay dos maneras de traer piezas —una destapa lo que ya está en el
 * navegador y la otra lo pide al servidor—, y esto sirve para las dos sin
 * preguntar cuál es. Además vale cuando llega la ÚLTIMA tanda: ahí el botón se
 * desmonta, así que cualquier solución colgada de él no llegaría a ejecutarse.
 *
 * Si no crece en cuatro segundos —la petición falló— no se mueve nada, que es
 * mejor que un salto sin motivo.
 */
function irDondeSeQuedo(y: number): void {
  const altoAntes = document.documentElement.scrollHeight;
  const limite = performance.now() + 4000;

  /*
    SE ATERRIZA EN UN ELEMENTO, no en una coordenada.

    Anclar a un número no sobrevive a lo que se recoloca después: los anuncios
    son islas que montan cuando el navegador tiene un rato libre y las fotos
    entran en diferido, así que el desplazamiento salía bien y acto seguido
    todo bajaba dos dedos. Se comprobó en pantalla: el cabecillo acababa a
    doscientos píxeles del borde con el rabo de un anuncio encima.

    Guardando el ELEMENTO y volviendo a alinearlo cuando la página se asienta,
    la posición aguanta pase lo que pase por encima.

    Qué elemento: lo primero que empiece en el punto guardado o por debajo. Un
    `data-corte` si lo hay —en Noticias lo lleva el cabecillo de cada jornada,
    así que se reanuda en la cabecera de una edición y no a mitad de plana— y
    si no, el primer titular sin leer. La publicidad NO cuenta como destino:
    pedir noticias y aterrizar sobre un anuncio parece hecho aposta, y se vio
    pasar en Cultura.
  */
  const dondeAterrizar = (): Element | null => {
    let mejor: Element | null = null;
    let mejorY = Infinity;
    for (const el of document.querySelectorAll('[data-corte], article a[href], a[href^="/entrada/"]')) {
      const caja = (el.closest('article, li') ?? el).getBoundingClientRect();
      const arriba = caja.top + window.scrollY;
      if (arriba >= y - 4 && arriba < mejorY) {
        mejor = el.closest('article, li') ?? el;
        mejorY = arriba;
      }
    }
    return mejor;
  };

  const mirar = () => {
    if (document.documentElement.scrollHeight > altoAntes + 8) {
      const destino = dondeAterrizar();
      const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!destino) {
        window.scrollTo({
          top: Math.max(0, y - altoDeLoPegado() - RESPIRO),
          behavior: suave ? 'smooth' : 'auto',
        });
        return;
      }

      const alinear = (comportamiento: ScrollBehavior) => {
        (destino as HTMLElement).style.scrollMarginTop = `${altoDeLoPegado() + RESPIRO}px`;
        destino.scrollIntoView({ block: 'start', behavior: comportamiento });
      };

      alinear(suave ? 'smooth' : 'auto');

      /* La corrección, ya sin animación: si nada se ha movido no se nota, y si
         un anuncio ha montado por encima devuelve el titular a su sitio. */
      window.setTimeout(() => alinear('auto'), 900);
      return;
    }
    if (performance.now() < limite) requestAnimationFrame(mirar);
  };

  requestAnimationFrame(mirar);
}

export const MostrarMas: React.FC<Props> = ({
  restantes,
  hay,
  conCifra,
  cargando,
  fallo,
  onMas,
  className = '',
}) => {
  const boton = useRef<HTMLButtonElement>(null);

  const pulsar = () => {
    /* Dónde está el botón AHORA. Ahí acaba lo leído y empieza lo que viene. */
    if (boton.current) {
      irDondeSeQuedo(boton.current.getBoundingClientRect().top + window.scrollY);
    }
    onMas();
  };

  if (!(hay ?? restantes > 0)) return null;
  return (
    <div className="flex justify-center pt-9">
      <button
        ref={boton}
        type="button"
        onClick={pulsar}
        disabled={cargando}
        className={`inline-flex items-center gap-2.5 rounded-full border px-6 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] transition-colors disabled:opacity-60 ${className}`}
      >
        {cargando ? 'Cargando…' : fallo ? 'No se han cargado. Probar otra vez' : 'Mostrar más noticias'}
        {!cargando && !fallo && conCifra && (
          <span className="font-normal tabular-nums opacity-80">{restantes}</span>
        )}
      </button>
    </div>
  );
};

/**
 * Destapar de tanda en tanda una lista que ya está entera en el navegador.
 *
 * `total` se pasa aparte y no se saca de `lista.length` porque las secciones
 * con filtro le dan la lista YA FILTRADA: si el lector elige un pueblo, lo que
 * queda por destapar es lo de ese pueblo, no lo de la sección.
 */
export function useReveladas<T>(lista: T[], porTanda: number) {
  const [visibles, setVisibles] = useState(porTanda);

  /* Al cambiar de filtro se vuelve a empezar: dejar el contador arriba haría
     que un pueblo con tres piezas apareciera «ya desplegado» sin motivo. */
  const reiniciar = useCallback(() => setVisibles(porTanda), [porTanda]);

  return {
    visibles: lista.slice(0, visibles),
    restantes: Math.max(0, lista.length - visibles),
    mas: () => setVisibles((v) => v + porTanda),
    reiniciar,
  };
}

/**
 * Pedir las siguientes tandas al servidor.
 *
 * Si la petición falla no se rompe nada: el lector se queda con lo que ya tenía
 * y el mismo botón le ofrece probar otra vez. Quitarlo —como se hacía— daba la
 * sección por terminada cuando lo que había era un corte de un segundo.
 */
export function useTandas(
  seccion: string,
  iniciales: ArticuloEnPortada[],
  porTanda: number,
  hayMasAlPrincipio: boolean
) {
  const [piezas, setPiezas] = useState(iniciales);
  const [hayMas, setHayMas] = useState(hayMasAlPrincipio);
  const [cargando, setCargando] = useState(false);
  const [fallo, setFallo] = useState(false);

  const mas = useCallback(async () => {
    if (cargando || !hayMas) return;
    setCargando(true);
    setFallo(false);
    try {
      const r = await fetch(
        `/api/seccion/${encodeURIComponent(seccion)}.json?desde=${piezas.length}&cuantas=${porTanda}`
      );
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const datos = await r.json();
      const nuevas: ArticuloEnPortada[] = datos.piezas ?? [];

      /* Por si acaso: si el servidor devolviera algo ya pintado —una pieza
         nueva publicada entre tanda y tanda desplaza a las demás— no se
         duplica en pantalla. */
      setPiezas((antes) => {
        const vistas = new Set(antes.map((p) => p.id));
        return [...antes, ...nuevas.filter((p) => !vistas.has(p.id))];
      });
      setHayMas(Boolean(datos.hayMas) && nuevas.length > 0);
    } catch {
      setFallo(true);
    } finally {
      setCargando(false);
    }
  }, [cargando, hayMas, piezas.length, porTanda, seccion]);

  return { piezas, hayMas, cargando, fallo, mas };
}
