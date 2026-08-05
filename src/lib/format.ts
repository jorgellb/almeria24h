/** Formateo compartido por los adaptadores de fuente. */

export function formatDate(date: Date): string {
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Se calcula en el build. Con rebuild horario el desfase máximo es de una
 * hora, aceptable para la portada; las fichas guardan además `publishedAt`.
 */
export function formatTimeAgo(date: Date, now = Date.now()): string {
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'Ahora mismo';
  if (minutes < 60) return `Hace ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Ayer';
  if (days < 30) return `Hace ${days} días`;

  const months = Math.floor(days / 30);
  return months === 1 ? 'Hace un mes' : `Hace ${months} meses`;
}

export function estimateReadTime(paragraphs: string[]): string {
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min lectura`;
}
