import { tipoDelTitulo } from '../cms/episodios';
import { esPublico, fechaUTC, leerWP, recordar, urlHttp, wordpress } from './cliente';
import { textoWP } from './noticias';
import { segundosDeDuracion } from '../informativoDelDia';

/**
 * El podcast del día de una noticia (antes, el snippet «Podcast automático»).
 * Es el episodio publicado el mismo día de Madrid que la noticia: el
 * Informativo si lo hay y, si no, cualquiera de ese día.
 */

export interface PodcastDelDia {
  id: number;
  slug: string;
  titulo: string;
  /** La duración que guarda WordPress, en segundos; null si no la tiene. */
  duracion: number | null;
}

interface EpisodioWP {
  id: number;
  slug: string;
  status: string;
  date_gmt: string;
  title: { rendered: string };
  meta?: { audio_file?: string; duration?: string };
}

const DIA_DE_MADRID = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** `YYYY-MM-DD` del día de Madrid de un instante. */
export function diaDeMadrid(iso: string): string {
  return DIA_DE_MADRID.format(new Date(iso));
}

function sumarDias(dia: string, dias: number): string {
  const fecha = new Date(dia + 'T00:00:00Z');
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/** Null si no hay episodio ese día o si el gestor falla: la noticia sale igual, sin el recuadro. */
export async function podcastDelDia(publicadaEn: string): Promise<PodcastDelDia | null> {
  if (!wordpress) return null;
  const dia = diaDeMadrid(publicadaEn);
  try {
    return await recordar('podcast-del-dia:' + dia, 600, async () => {
      // Ventana ancha a propósito: el día se decide aquí, sin depender de la zona con que WordPress lea las fechas.
      const { datos } = await leerWP<EpisodioWP[]>('wp/v2/podcast', {
        status: 'publish',
        after: sumarDias(dia, -1) + 'T00:00:00',
        before: sumarDias(dia, 2) + 'T00:00:00',
        per_page: 20,
        _fields: 'id,slug,title,status,date_gmt,meta',
      });
      if (!Array.isArray(datos)) return null;
      const delDia = datos
        .filter((ep) => esPublico(ep) && urlHttp(ep.meta?.audio_file) && diaDeMadrid(fechaUTC(ep.date_gmt)!) === dia)
        .map((ep) => ({
          id: ep.id,
          slug: ep.slug,
          titulo: textoWP(ep.title.rendered),
          duracion: segundosDeDuracion(ep.meta?.duration),
        }));
      return delDia.find((ep) => tipoDelTitulo(ep.titulo) === 'informativo') ?? delDia[0] ?? null;
    });
  } catch (error) {
    console.error('[wordpress] podcast del día', dia, (error as Error).message);
    return null;
  }
}
