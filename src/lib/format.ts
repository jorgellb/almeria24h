/** Formateo compartido por los adaptadores de fuente. */

export function formatDate(date: Date): string {
  return fechaLarga(date);
}

/** La zona de la redacción. El servidor va en UTC y el navegador puede estar en cualquiera. */
const ZONA = 'Europe/Madrid';

/**
 * «1 de julio de 2026»: la fecha que se lee bajo el titular de una noticia.
 *
 * EN LA HORA DE ALMERÍA (plan SEO, 18-dic). Se escribía en la del servidor,
 * que va en UTC, y lo publicado entre medianoche y las dos de la madrugada
 * salía con el día anterior: «30 de junio» para una noticia del 1 de julio a
 * las 00:29. Google pide que la fecha que se ve coincida con la de los datos
 * estructurados, y esa sí iba bien. Eran 21 noticias.
 */
export function fechaLarga(fecha: Date | string | null | undefined): string {
  if (!fecha) return '';
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA });
}

/** «2026-12»: el mes de una fecha en la hora de Almería, para agrupar listados. */
export function anioMesDe(fecha: Date | string): string {
  return new Date(fecha).toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', timeZone: ZONA });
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
    timeZone: ZONA,
  });
}

export function estimateReadTime(paragraphs: string[]): string {
  const words = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min lectura`;
}
