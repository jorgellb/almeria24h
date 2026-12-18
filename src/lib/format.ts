/** Formateo compartido por los adaptadores de fuente. */

export function formatDate(date: Date): string {
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * «17 dic 2026»: la fecha de una entrada en tarjetas y listados.
 *
 * Fecha y no «Hace 7 h» (Jorge, 18-dic). Además, el «hace» se calculaba al
 * pintar la página y se quedaba viejo en cuanto la guardaba la caché.
 *
 * En la hora de Almería: el servidor va en UTC, y lo publicado a las 23:30 UTC
 * ya es del día siguiente aquí.
 */
export function fechaDeEntrada(fecha: Date | string): string {
  return new Date(fecha).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Madrid',
  });
}

export function estimateReadTime(paragraphs: string[]): string {
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min lectura`;
}
