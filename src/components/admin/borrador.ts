import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Copia de seguridad del cuerpo en el propio navegador.
 *
 * El editor vive en una página con pestañas: basta cambiar a Categorías, o que
 * se recargue la sesión del panel, para perder lo escrito si aún no se había
 * guardado. Con textos largos eso es una hora de trabajo.
 *
 * Se guarda en el navegador y no en el servidor a propósito: no hay que pedir
 * permiso, funciona sin conexión y no ensucia la base con versiones a medias.
 * Lo que hay guardado se ofrece, no se impone: al abrir una entrada se avisa de
 * que existe una copia más nueva y quien escribe decide si la recupera o la
 * descarta, porque puede ser de un cambio que ya no quiere.
 */

const PREFIJO = 'a24h:borrador:';
/** Cada dos segundos de silencio. Guardar en cada tecla no aporta nada. */
const ESPERA_MS = 2000;
/** Una semana. Pasado ese tiempo, el borrador ya no es de nadie. */
const CADUCA_MS = 7 * 24 * 60 * 60 * 1000;

interface Guardado {
  html: string;
  cuando: number;
}

function leer(clave: string): Guardado | null {
  try {
    const crudo = localStorage.getItem(PREFIJO + clave);
    if (!crudo) return null;
    const dato = JSON.parse(crudo) as Guardado;
    if (!dato?.html || Date.now() - dato.cuando > CADUCA_MS) {
      localStorage.removeItem(PREFIJO + clave);
      return null;
    }
    return dato;
  } catch {
    return null;
  }
}

export function useBorrador(clave: string, htmlActual: string) {
  const [recuperable, setRecuperable] = useState<Guardado | null>(null);
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null);
  const primeraVez = useRef(true);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);

  /*
    Al abrir, se mira si hay una copia distinta de lo que viene de la base. Sólo
    se ofrece si difiere: si coinciden, no hay nada que recuperar y el aviso
    sería ruido.
  */
  useEffect(() => {
    const guardado = leer(clave);
    if (guardado && guardado.html.trim() !== (htmlActual ?? '').trim()) {
      setRecuperable(guardado);
    } else {
      setRecuperable(null);
    }
    primeraVez.current = true;
    // Sólo al cambiar de entrada, no en cada tecleo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  useEffect(() => {
    /*
      El primer valor que llega es el que ha cargado la propia página. Guardarlo
      marcaría como «cambio sin guardar» algo que está igual que en la base.
    */
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }

    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = setTimeout(() => {
      try {
        const cuando = Date.now();
        localStorage.setItem(PREFIJO + clave, JSON.stringify({ html: htmlActual, cuando }));
        setGuardadoEn(cuando);
      } catch {
        /* Sin sitio o en modo privado: el editor sigue funcionando igual. */
      }
    }, ESPERA_MS);

    return () => {
      if (reloj.current) clearTimeout(reloj.current);
    };
  }, [clave, htmlActual]);

  /** Al guardar de verdad en la base, la copia local sobra. */
  const olvidar = useCallback(() => {
    try {
      localStorage.removeItem(PREFIJO + clave);
    } catch {
      /* ignorado */
    }
    setRecuperable(null);
    setGuardadoEn(null);
  }, [clave]);

  const descartar = useCallback(() => {
    olvidar();
  }, [olvidar]);

  return { recuperable, guardadoEn, olvidar, descartar };
}
