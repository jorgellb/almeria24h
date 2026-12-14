import { ALL_SLOTS, type AdSlot, type AdMedia, type DestinoEnlace } from '../../data/ads';
import { idDeYoutube, type Video } from '../video/youtube';
import { AJUSTES_POR_DEFECTO, LIMITES_AJUSTES, TEXTOS_AJUSTES, acotarAjuste } from '../cms/ajustesTipos';
import { envSecreto } from '../env';
import { leerWP, recordar, urlHttp } from './cliente';

interface Configuracion {
  ajustes?: Record<string, string>;
  videos?: { titulo: string; url: string }[];
  anuncios?: Record<string, CampanaWP>;
}

// La campaña tal como la publica el plugin (`inc/publicidad.php`), con
// `activo` ya evaluado para hoy según el interruptor y las fechas.
interface CampanaWP {
  anunciante?: string;
  destino?: string;
  apertura?: string;
  formato?: string | null;
  medios?: { tipo?: string; url?: string; poster?: string }[];
  html?: string;
  rotacionMs?: number;
  activo?: boolean;
}

const APERTURAS: readonly string[] = ['auto', 'misma', 'nueva'] satisfies DestinoEnlace[];

// El complemento opcional sólo aporta datos de portada y campañas. Ni siquiera
// se consulta en el WordPress actual hasta que el administrador lo habilite.
async function portal(): Promise<Configuracion> {
  if (envSecreto('WORDPRESS_PORTAL') !== '1') return {};
  return recordar('configuracion', 30, async () => {
    try {
      return (await leerWP<Configuracion>('almanzora/v1/portal')).datos;
    } catch (error) {
      console.warn('[portal] No se pudieron leer los ajustes de WordPress', error);
      return {};
    }
  });
}

// Las 16 claves de `AjustesSitio`, con las mismas reglas que en Postgres: lo
// que no valga se queda en el valor de fábrica. `portadaSlug` no viene del
// gestor: allí la apertura la decide la entrada fijada.
export async function ajustesWP() {
  const { ajustes } = await portal();
  const resultado = { ...AJUSTES_POR_DEFECTO, contactoEmail: 'redaccion@grupoactualidadalmanzora.com' };
  for (const nombre of Object.keys(LIMITES_AJUSTES) as (keyof typeof LIMITES_AJUSTES)[]) {
    const bruto = ajustes?.[nombre];
    if (typeof bruto === 'string' && bruto.trim() !== '') {
      resultado[nombre] = acotarAjuste(Number(bruto), LIMITES_AJUSTES[nombre]);
    }
  }
  for (const nombre of Object.keys(TEXTOS_AJUSTES) as (keyof typeof TEXTOS_AJUSTES)[]) {
    const bruto = ajustes?.[nombre];
    if (nombre === 'portadaSlug' || typeof bruto !== 'string') continue;
    resultado[nombre] = TEXTOS_AJUSTES[nombre].validar(bruto) || resultado[nombre];
  }
  return resultado;
}

export async function videosWP(): Promise<Video[]> {
  const { videos = [] } = await portal();
  return videos.slice(0, 40).flatMap(({ titulo, url }, orden) => {
    const youtube_id = idDeYoutube(url);
    return youtube_id ? [{ id: orden + 1, titulo, youtube_id, orden, activo: true }] : [];
  });
}

export async function anunciosWP(): Promise<AdSlot[]> {
  const { anuncios } = await portal();
  return ALL_SLOTS.map(slot => {
    const anuncio = anuncios?.[slot.id];
    if (!anuncio) return slot;
    const media = (Array.isArray(anuncio.medios) ? anuncio.medios : []).flatMap((medio): AdMedia[] => {
      const url = urlHttp(medio?.url);
      if (!url) return [];
      const type = medio.tipo === 'video' || medio.tipo === 'youtube' ? medio.tipo : 'image';
      const poster = urlHttp(medio.poster);
      return [poster ? { type, url, poster } : { type, url }];
    });
    return {
      ...slot, media, advertiser: anuncio.anunciante, href: urlHttp(anuncio.destino),
      destino: APERTURAS.includes(anuncio.apertura ?? '') ? (anuncio.apertura as DestinoEnlace) : undefined,
      html: anuncio.html || undefined,
      rotationMs: typeof anuncio.rotacionMs === 'number' ? anuncio.rotacionMs : undefined,
      active: anuncio.activo !== false,
      formato: slot.formato && (anuncio.formato === 'ancho' ? 'ancho' : 'pequeno'),
    };
  });
}
