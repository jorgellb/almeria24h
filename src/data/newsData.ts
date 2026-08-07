export type CategoryId =
  | 'almeria-capital'
  | 'provincia'
  | 'sucesos'
  | 'politica'
  | 'deportes'
  | 'opinion'
  | 'cultura'
  | 'economia'
  // Secciones con banda propia en portada. Actualidad Almanzora ya las
  // categoriza así en WordPress, de modo que se clasifican solas.
  | 'entrevistas'
  | 'mancomunidad'
  | 'fiestas';

export interface Article {
  /** `aa-<id>` para Actualidad Almanzora, `ah-<id>` para Almería Hoy. */
  id: string;
  /** Ruta de la ficha: /noticia/<slug>. Estable entre builds. */
  slug: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  /** Antetítulo rojo: municipio o tema concreto, no la sección genérica. */
  categoryLabel: string;
  author: string;
  authorRole: string;
  authorAvatar?: string;
  /** Fecha ya formateada en español para pintar directamente. */
  date: string;
  /** ISO 8601, para ordenar y para <time datetime>. */
  publishedAt: string;
  timeAgo: string;
  readTime: string;
  imageUrl: string;
  imageCaption: string;
  isBreaking?: boolean;
  isLead?: boolean;
  isOpinion?: boolean;
  /** Marcado con la etiqueta 0PORTADA2 en Almería Hoy. */
  isFrontpagePick?: boolean;
  content: string[];
  tags: string[];
  /** Medio de origen y enlace al original (para el rel=canonical). */
  sourceName: string;
  sourceUrl?: string;
}

export interface CategoryDefinition {
  id: CategoryId | 'todas';
  label: string;
}

/** Única fuente de verdad de las secciones: la usan el Header y las rutas. */
export const CATEGORIES: CategoryDefinition[] = [
  { id: 'todas', label: 'PORTADA' },
  { id: 'almeria-capital', label: 'ALMERÍA CAPITAL' },
  { id: 'provincia', label: 'PROVINCIA & ALMANZORA' },
  { id: 'sucesos', label: 'SUCESOS' },
  { id: 'politica', label: 'POLÍTICA' },
  { id: 'deportes', label: 'DEPORTES' },
  { id: 'economia', label: 'ECONOMÍA & AGRO' },
  { id: 'cultura', label: 'CULTURA' },
  { id: 'opinion', label: 'OPINIÓN' },
];

/**
 * Datos de la emisora. La URL del stream vive en lib/radioStream.ts porque
 * depende del protocolo de la página y se resuelve en el navegador.
 */
export const RADIO_STATION_INFO = {
  name: 'Radio Actualidad',
  frequency: '105.6 FM',
  currentShow: 'Emisión continua Almería 24h',
  presenter: 'Redacción Almería 24h',
  bitrate: '128 kbps',
};

/**
 * Ruta de la página de contacto. Sustituye al teléfono y al WhatsApp, que se
 * retiran hasta tener números definitivos.
 */
export const CONTACT_PATH = '/contacto';
