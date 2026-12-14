/**
 * Lectura del User-Agent: navegador, sistema y tipo de dispositivo.
 *
 * Se resuelve con expresiones regulares en vez de con una librería porque las
 * que hay pesan cientos de kilobytes —traen tablas con miles de dispositivos—
 * y aquí sólo interesa el reparto grueso: qué navegador usa la gente y si
 * entra desde el móvil. Un «Otro» ocasional no cambia ninguna decisión.
 *
 * El orden importa mucho. Edge se anuncia como Chrome y Safari a la vez, y
 * Chrome se anuncia como Safari, así que hay que preguntar de lo más
 * específico a lo más general.
 */

export interface Agente {
  navegador: string;
  sistema: string;
  dispositivo: 'Móvil' | 'Tablet' | 'Escritorio';
  esBot: boolean;
}

const BOTS =
  /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|whatsapp|telegram|preview|monitor|curl|wget|python-requests|headless|lighthouse|pingdom|gtmetrix|semrush|ahrefs|dataprovider|petalbot|applebot|yandex/i;

export function leerAgente(ua: string | null): Agente {
  const cadena = ua ?? '';

  if (!cadena || BOTS.test(cadena)) {
    return { navegador: 'Otro', sistema: 'Otro', dispositivo: 'Escritorio', esBot: true };
  }

  return {
    navegador: navegador(cadena),
    sistema: sistema(cadena),
    dispositivo: dispositivo(cadena),
    esBot: false,
  };
}

function navegador(ua: string): string {
  // De más específico a más general: todos mienten sobre los anteriores.
  if (/Edg[A-Z]?\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Vivaldi/.test(ua)) return 'Vivaldi';
  if (/Brave/.test(ua)) return 'Brave';
  if (/FxiOS|Firefox/.test(ua)) return 'Firefox';
  if (/CriOS|Chrome|Chromium/.test(ua)) return 'Chrome';
  if (/Safari/.test(ua)) return 'Safari';
  return 'Otro';
}

function sistema(ua: string): string {
  if (/Windows NT/.test(ua)) return 'Windows';
  // Antes que «Mac»: un iPad reciente se anuncia como Macintosh.
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Otro';
}

function dispositivo(ua: string): Agente['dispositivo'] {
  if (/iPad|Tablet|PlayBook|Silk/.test(ua)) return 'Tablet';
  if (/Android(?!.*Mobile)/.test(ua)) return 'Tablet';
  if (/Mobi|iPhone|iPod|Android|Windows Phone/.test(ua)) return 'Móvil';
  return 'Escritorio';
}

/**
 * De dónde llega la visita, a partir del referente y las etiquetas UTM.
 *
 * Se guarda sólo el dominio, nunca la URL completa: la ruta de origen puede
 * llevar términos de búsqueda o identificadores de sesión de terceros, y no
 * hacen falta para saber que alguien vino de Facebook.
 */
export interface Procedencia {
  referente: string | null;
  tipo: 'Directo' | 'Buscador' | 'Redes' | 'Campaña' | 'Enlace';
}

const BUSCADORES = /google|bing|duckduckgo|yahoo|ecosia|yandex|baidu|qwant|brave/i;
const REDES = /facebook|instagram|twitter|^t\.co$|x\.com|linkedin|whatsapp|telegram|tiktok|youtube|reddit|pinterest|threads|bsky/i;

export function leerProcedencia(
  referenteBruto: string | null | undefined,
  utmSource: string | null | undefined,
  propioHost: string
): Procedencia {
  if (utmSource) return { referente: utmSource, tipo: 'Campaña' };

  const bruto = (referenteBruto ?? '').trim();
  if (!bruto) return { referente: null, tipo: 'Directo' };

  let host: string;
  try {
    host = new URL(bruto).hostname.replace(/^www\./, '');
  } catch {
    return { referente: null, tipo: 'Directo' };
  }

  // Navegación dentro del propio sitio: no es una procedencia.
  if (host === propioHost.replace(/^www\./, '')) return { referente: null, tipo: 'Directo' };

  if (BUSCADORES.test(host)) return { referente: host, tipo: 'Buscador' };
  if (REDES.test(host)) return { referente: host, tipo: 'Redes' };
  return { referente: host, tipo: 'Enlace' };
}

/*
  Cabeceras de geolocalización del borde.

  Las ponía Vercel. En un servidor propio detrás de Coolify no las pone nadie,
  así que país, región y ciudad salen vacíos y el desglose por procedencia del
  panel se queda en blanco. No se inventa una alternativa aquí: hace falta un
  proxy que resuelva la IP, y eso es una decisión de infraestructura.
*/
export function geoDe(cabeceras: Headers) {
  const decodificar = (valor: string | null) => {
    if (!valor) return null;
    try {
      return decodeURIComponent(valor);
    } catch {
      return valor;
    }
  };

  return {
    pais: cabeceras.get('x-vercel-ip-country'),
    region: decodificar(cabeceras.get('x-vercel-ip-country-region')),
    ciudad: decodificar(cabeceras.get('x-vercel-ip-city')),
  };
}
