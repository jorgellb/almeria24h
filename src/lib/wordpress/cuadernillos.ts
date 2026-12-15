import { DOMINIO } from '../../data/legal';
import { leerWP, recordar, urlHttp, wordpress } from './cliente';

/**
 * Los cuadernillos del gestor (Cuadernillos, tipo aa_edicion): ferias, fiestas
 * y ediciones especiales con su portada. Los publica almanzora/v1/cuadernillos
 * sin los protegidos ni los que no tienen destino, en el orden del gestor.
 */
export interface Cuadernillo {
  id: number;
  titulo: string;
  url: string;
  tipo: string;
  nuevaPestana: boolean;
  portada: string | null;
}

interface CuadernilloREST {
  id?: number;
  titulo?: string;
  url?: string;
  tipo?: string;
  nuevaPestana?: boolean;
  portada?: string | null;
}

/** Cinco minutos de caché: la portada y las páginas especiales los piden a la vez. */
export function cuadernillosWP(): Promise<Cuadernillo[]> {
  if (!wordpress) return Promise.resolve([]);
  return recordar('cuadernillos', 300, async () => {
    const { datos } = await leerWP<CuadernilloREST[]>('almanzora/v1/cuadernillos');
    if (!Array.isArray(datos)) return [];
    return datos.flatMap((c) => {
      const url = urlHttp(c.url);
      if (!url || typeof c.id !== 'number') return [];
      return [{
        id: c.id,
        titulo: typeof c.titulo === 'string' ? c.titulo : '',
        url,
        tipo: typeof c.tipo === 'string' ? c.tipo : '',
        nuevaPestana: c.nuevaPestana === true,
        portada: urlHttp(c.portada ?? undefined) ?? null,
      }];
    });
  });
}

/**
 * Un enlace al propio periódico, en relativo. Los cuadernillos apuntan a
 * www.actualidadalmanzora.es; en relativo valen igual en la web de prueba y
 * el día del cambio de dominio.
 */
export function enlacePropio(url: string): string {
  const destino = new URL(url);
  return destino.hostname === DOMINIO || destino.hostname === 'www.' + DOMINIO
    ? destino.pathname + destino.search + destino.hash
    : url;
}
