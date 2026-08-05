export type CategoryId =
  | 'almeria-capital'
  | 'provincia'
  | 'sucesos'
  | 'politica'
  | 'deportes'
  | 'opinion'
  | 'cultura'
  | 'economia';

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

export const RADIO_STATION_INFO = {
  name: 'Radio Almería 24h Noticias',
  frequency: '94.177 FM / Emisión Online HD',
  /**
   * El Icecast sólo sirve por HTTP. Al publicar la web en HTTPS el navegador
   * bloquea el audio por mixed content, así que la URL se inyecta por entorno
   * (PUBLIC_RADIO_STREAM_URL) para poder apuntar a un proxy TLS.
   */
  streamUrl:
    import.meta.env.PUBLIC_RADIO_STREAM_URL ?? 'http://94.177.245.40:8000/actualidadalmanzora',
  currentShow: 'Emisión continua Almería 24h',
  presenter: 'Redacción Almería 24h',
  bitrate: '128 kbps Stereo',
  whatsappNumber: '+34 600 24 24 24',
  schedule: [
    { time: '07:00 - 09:00', title: 'Primer Titular & Noticias de la Mañana', host: 'Redacción' },
    { time: '09:00 - 13:00', title: 'La Mañana de Almería 24h (Directo)', host: 'Redacción' },
    { time: '13:00 - 14:00', title: 'Informativo Mediodía', host: 'Redacción' },
    { time: '14:00 - 16:00', title: 'Deportes Almería 24h', host: 'Redacción' },
    { time: '16:00 - 20:00', title: 'La Tarde en la Costa & Almanzora', host: 'Redacción' },
    { time: '20:00 - 23:00', title: 'Tertulia & Resumen 24h', host: 'Redacción' },
  ],
};
