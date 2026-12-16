import { recordar, wordpress } from '../wordpress/cliente';
import type { Frase, Tema } from '../escaleta/texto';

/**
 * La escaleta y la transcripción de una emisión, tal como las enseña cms
 * (almanzora/v1/escaleta/<id>). Si no la tiene todavía, o cms no contesta, la
 * ficha se ve igual sin esa parte: nunca se rompe por ella.
 */
export interface EscaletaPublica {
  temas: Tema[];
  frases: Frase[];
  oculta: boolean;
  duracion: number | null;
  hecha: string | null;
  editada: boolean;
}

function valida(datos: unknown): EscaletaPublica | null {
  const d = datos as Partial<EscaletaPublica> | null;
  if (!d || !Array.isArray(d.temas) || !d.temas.length || !Array.isArray(d.frases)) return null;
  const temas = d.temas.filter(
    (t): t is Tema => typeof t?.t === 'number' && typeof t?.titulo === 'string' && t.titulo !== ''
  );
  const frases = d.frases.filter(
    (f): f is Frase => Array.isArray(f) && typeof f[0] === 'number' && typeof f[1] === 'string'
  );
  if (!temas.length) return null;
  return {
    temas: temas.map((t) => ({ t: t.t, titulo: t.titulo, resumen: typeof t.resumen === 'string' ? t.resumen : '' })),
    frases,
    oculta: d.oculta === true,
    duracion: typeof d.duracion === 'number' ? d.duracion : null,
    hecha: typeof d.hecha === 'string' ? d.hecha : null,
    editada: d.editada === true,
  };
}

export function escaletaDe(id: number): Promise<EscaletaPublica | null> {
  if (!wordpress || !Number.isInteger(id) || id <= 0) return Promise.resolve(null);
  return recordar(`escaleta:${id}`, 300, async () => {
    try {
      const respuesta = await fetch(`${wordpress}/wp-json/almanzora/v1/escaleta/${id}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
      if (!respuesta.ok) return null;
      return valida(await respuesta.json());
    } catch {
      return null;
    }
  });
}
