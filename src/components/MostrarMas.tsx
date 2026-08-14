import React, { useCallback, useState } from 'react';
import type { ArticuloEnPortada } from '../data/newsData';
import { POR_TANDA } from '../lib/tandas';

export { POR_TANDA };

/**
 * El botón de «mostrar más», y los dos enganches que lo alimentan.
 *
 * Hay DOS maneras de traer más piezas, y no es una inconsistencia: es que las
 * secciones no son iguales.
 *
 *   · Las que FILTRAN o AGRUPAN en el navegador —Opinión por firma, la
 *     Mancomunidad y Agricultura por pueblo, Turismo por destino— necesitan la
 *     lista completa desde el principio, porque sus índices cuentan sobre ella.
 *     Si sólo tuvieran la primera tanda, el índice diría «Antas 4» en vez de
 *     «Antas 15» y al pulsar saldrían cuatro. Ahí el botón sólo DESTAPA lo que
 *     ya está: `usarReveladas`.
 *
 *   · Las que no filtran nada —Sucesos, Cultura, Noticias— sí pueden traerse
 *     las siguientes del servidor cuando se piden, y así la página no manda de
 *     entrada lo que casi nadie va a bajar a leer: `usarTandas`. Sucesos son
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
  onMas: () => void;
  /** La tinta de la sección, para que el botón sea de la casa. */
  className?: string;
}

export const MostrarMas: React.FC<Props> = ({
  restantes,
  hay,
  conCifra,
  cargando,
  onMas,
  className = '',
}) => {
  if (!(hay ?? restantes > 0)) return null;
  return (
    <div className="flex justify-center pt-9">
      <button
        type="button"
        onClick={onMas}
        disabled={cargando}
        className={`inline-flex items-center gap-2.5 rounded-full border px-6 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] transition-colors disabled:opacity-60 ${className}`}
      >
        {cargando ? 'Cargando…' : 'Mostrar más noticias'}
        {!cargando && conCifra && (
          <span className="font-normal tabular-nums opacity-60">{restantes}</span>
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
export function usarReveladas<T>(lista: T[], porTanda: number) {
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
 * Si la petición falla no se rompe nada: se deja de ofrecer el botón y el
 * lector se queda con lo que ya tenía, que es mejor que un mensaje de error en
 * mitad de un listado.
 */
export function usarTandas(
  seccion: string,
  iniciales: ArticuloEnPortada[],
  porTanda: number,
  hayMasAlPrincipio: boolean
) {
  const [piezas, setPiezas] = useState(iniciales);
  const [hayMas, setHayMas] = useState(hayMasAlPrincipio);
  const [cargando, setCargando] = useState(false);

  const mas = useCallback(async () => {
    if (cargando || !hayMas) return;
    setCargando(true);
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
      setHayMas(false);
    } finally {
      setCargando(false);
    }
  }, [cargando, hayMas, piezas.length, porTanda, seccion]);

  return { piezas, hayMas, cargando, mas };
}
