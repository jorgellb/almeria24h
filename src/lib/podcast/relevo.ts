/**
 * El relevo del archivo sonoro a la ficha.
 *
 * Quien escucha un programa en la cabina del archivo y pulsa «Abrir la ficha»
 * sigue por el mismo segundo, no desde 0:00. El archivo deja aquí qué programa
 * y por dónde iba; la ficha lo recoge al cargar si es el suyo. Caduca al
 * minuto: un relevo olvidado no puede adelantar una visita de mañana.
 */

export const CLAVE_RELEVO = 'archivo-sonoro:relevo';
const VIGENCIA_MS = 60_000;

export function crearRelevo(id: number, t: number, sonando: boolean, ahora: number): string {
  return JSON.stringify({ id, t, sonando, hasta: ahora + VIGENCIA_MS });
}

export function leerRelevo(texto: string | null, id: number, ahora: number): { t: number; sonando: boolean } | null {
  if (!texto) return null;
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!datos || typeof datos !== 'object') return null;
  const r = datos as Record<string, unknown>;
  if (r.id !== id || typeof r.t !== 'number' || !Number.isFinite(r.t) || r.t < 0) return null;
  if (typeof r.hasta !== 'number' || r.hasta < ahora) return null;
  return { t: r.t, sonando: r.sonando === true };
}
