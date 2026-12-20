import { ALL_SLOTS, visiblesDe, type AdSlot, type AdMedia, type DestinoEnlace } from '../../data/ads';
import { idDeYoutube, type Video } from '../video/youtube';
import { AJUSTES_POR_DEFECTO, LIMITES_AJUSTES, TEXTOS_AJUSTES, acotarAjuste } from '../cms/ajustesTipos';
import { envSecreto } from '../env';
import { leerWP, recordar, urlHttp } from './cliente';
import { sanitizeBody } from '../cms/sanitize';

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
  vueltaS?: number;
  activo?: boolean;
  // Desde la pantalla nueva: una ficha por imagen, ya filtrada a las que se ven hoy.
  piezas?: {
    id?: string; tipo?: string; url?: string; poster?: string; urlMovil?: string; empresa?: string; destino?: string; apertura?: string;
  }[];
  // Solo los pequeños del centro: cuántas imágenes se ven a la vez en cada aparato (19-dic).
  visibles?: Partial<Record<'escritorio' | 'tableta' | 'movil', unknown>>;
}

const APERTURAS: readonly string[] = ['auto', 'misma', 'nueva'] satisfies DestinoEnlace[];

// El complemento opcional sólo aporta datos de portada y campañas. Ni siquiera
// se consulta en el WordPress actual hasta que el administrador lo habilite.
//
// Un fallo del gestor no se guarda como si fuera la configuración: se sigue
// sirviendo la última buena hasta una hora (`MARGEN_PORTAL_S`) mientras se
// reintenta. Antes se guardaba `{}` medio minuto y la web se quedaba sin
// publicidad, y Cloudflare guardaba así las páginas (revisión del 20-dic).
const MARGEN_PORTAL_S = 3600;

async function portal(): Promise<Configuracion> {
  if (envSecreto('WORDPRESS_PORTAL') !== '1') return {};
  return recordar('configuracion', 30, async () => (await leerWP<Configuracion>('almanzora/v1/portal')).datos, MARGEN_PORTAL_S);
}

/** Para ajustes y vídeos: sin gestor ni copia, los valores de fábrica (la página sale igual). */
async function portalOVacio(): Promise<Configuracion> {
  try {
    return await portal();
  } catch (error) {
    console.warn('[portal] No se pudieron leer los ajustes de WordPress', error);
    return {};
  }
}

// Las 16 claves de `AjustesSitio`, con las mismas reglas que en Postgres: lo
// que no valga se queda en el valor de fábrica. `portadaSlug` no viene del
// gestor: allí la apertura la decide la entrada fijada.
export async function ajustesWP() {
  const { ajustes } = await portalOVacio();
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
  const { videos = [] } = await portalOVacio();
  return videos.slice(0, 40).flatMap(({ titulo, url }, orden) => {
    const youtube_id = idDeYoutube(url);
    return youtube_id ? [{ id: orden + 1, titulo, youtube_id, orden, activo: true }] : [];
  });
}

/**
 * El enlace de un banner: una URL http(s) o una página de este periódico
 * (`/marau-9-aniversario`), con la misma regla que el gestor. «//» y «/\» llevan
 * a otro sitio y no valen.
 */
export function enlaceAnuncio(valor?: string): string | undefined {
  const limpio = valor?.trim();
  if (!limpio) return;
  if (limpio.startsWith('/')) return /^\/(?![/\\])[\p{L}\p{N}\-._~!$&()*+,;=:@%/?#]*$/u.test(limpio) ? limpio : undefined;
  return urlHttp(limpio);
}

const apertura = (valor?: string) => (APERTURAS.includes(valor ?? '') ? (valor as DestinoEnlace) : undefined);
const tipoDe = (valor?: string): AdMedia['type'] => (valor === 'video' || valor === 'youtube' ? valor : 'image');

// Cada ficha trae su enlace y su empresa; el hueco ya no tiene enlace propio.
function huecoDePiezas(slot: AdSlot, anuncio: CampanaWP, piezas: NonNullable<CampanaWP['piezas']>): AdSlot {
  const formato = slot.formato && (anuncio.formato === 'ancho' ? 'ancho' : 'pequeno');
  const media = piezas.flatMap((pieza): AdMedia[] => {
    const url = urlHttp(pieza?.url);
    if (!url) return [];
    const type = tipoDe(pieza.tipo);
    const poster = urlHttp(pieza.poster);
    // La imagen de móvil solo cuenta en las imágenes de un hueco ancho.
    const urlMovil = type === 'image' && formato === 'ancho' ? urlHttp(pieza.urlMovil) : undefined;
    return [{
      type, url, id: pieza.id, href: enlaceAnuncio(pieza.destino), destino: apertura(pieza.apertura),
      advertiser: pieza.empresa || undefined, ...(poster ? { poster } : {}), ...(urlMovil ? { urlMovil } : {}),
    }];
  });
  return {
    ...slot, media, advertiser: media[0]?.advertiser ?? (anuncio.anunciante || undefined), href: undefined,
    html: htmlDeAnuncio(anuncio.html),
    rotationMs: typeof anuncio.rotacionMs === 'number' ? anuncio.rotacionMs : undefined,
    marquesinaS: typeof anuncio.vueltaS === 'number' ? anuncio.vueltaS : undefined,
    active: anuncio.activo !== false,
    formato,
    ...(formato === 'pequeno' ? { visibles: visiblesDe(anuncio.visibles) } : {}),
  };
}

/*
  El HTML propio de un hueco se pinta tal cual en todas las páginas: pasa por la misma
  lista blanca que el cuerpo de las noticias (sin scripts, sin atributos de evento,
  solo http y https, vídeo solo de YouTube). Así una cuenta de la redacción robada no
  basta para meter código en la web (auditoría del 18-dic, hallazgo 20).
*/
function htmlDeAnuncio(html: unknown): string | undefined {
  if (typeof html !== 'string' || !html.trim()) return undefined;
  return sanitizeBody(html) || undefined;
}

/** Sin gestor ni copia, lanza: /api/ads.json responde «degradado» y sin caché, no huecos vacíos guardados. */
export async function anunciosWP(): Promise<AdSlot[]> {
  const { anuncios } = await portal();
  return ALL_SLOTS.map(slot => {
    const anuncio = anuncios?.[slot.id];
    if (!anuncio) return slot;
    if (Array.isArray(anuncio.piezas)) return huecoDePiezas(slot, anuncio, anuncio.piezas);
    const media = (Array.isArray(anuncio.medios) ? anuncio.medios : []).flatMap((medio): AdMedia[] => {
      const url = urlHttp(medio?.url);
      if (!url) return [];
      const type = tipoDe(medio.tipo);
      const poster = urlHttp(medio.poster);
      return [poster ? { type, url, poster } : { type, url }];
    });
    return {
      ...slot, media, advertiser: anuncio.anunciante, href: enlaceAnuncio(anuncio.destino),
      destino: apertura(anuncio.apertura),
      html: htmlDeAnuncio(anuncio.html),
      rotationMs: typeof anuncio.rotacionMs === 'number' ? anuncio.rotacionMs : undefined,
      active: anuncio.activo !== false,
      formato: slot.formato && (anuncio.formato === 'ancho' ? 'ancho' : 'pequeno'),
    };
  });
}
