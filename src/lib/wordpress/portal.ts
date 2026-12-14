import { ALL_SLOTS, type AdSlot, type AdMedia } from '../../data/ads';
import { idDeYoutube, type Video } from '../video/youtube';
import { AJUSTES_POR_DEFECTO, TEXTOS_AJUSTES } from '../cms/ajustesTipos';
import { envSecreto } from '../env';
import { leerWP, recordar, urlHttp } from './cliente';

interface Configuracion {
  ajustes?: Record<string, string>;
  videos?: { titulo: string; url: string }[];
  anuncios?: Record<string, { anunciante: string; destino: string; formato: string; medios: string[] }>;
}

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

export async function ajustesWP() {
  const { ajustes } = await portal();
  const resultado = { ...AJUSTES_POR_DEFECTO, contactoEmail: 'redaccion@grupoactualidadalmanzora.com' };
  const textos = ['portadaEstilo', 'portadaContrasteColor', 'director', 'contactoEmail',
    'contactoTelefono', 'radioFrecuencia', 'descripcionDiario'] as const;
  for (const nombre of textos) {
    const bruto = ajustes?.[nombre];
    if (typeof bruto === 'string') {
      resultado[nombre] = TEXTOS_AJUSTES[nombre].validar(bruto) || resultado[nombre];
    }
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
    const media = anuncio.medios.flatMap((src): AdMedia[] => {
      const url = urlHttp(src);
      if (!url) return [];
      return [{ type: /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : 'image', url }];
    });
    return {
      ...slot, media, advertiser: anuncio.anunciante, href: urlHttp(anuncio.destino),
      formato: slot.formato && (anuncio.formato === 'ancho' ? 'ancho' : 'pequeno'),
    };
  });
}
