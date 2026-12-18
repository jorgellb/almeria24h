/**
 * Fase 9 del plan SEO (18-dic): las páginas de tema (/tema/<slug>).
 *
 * La presentación la escribe la redacción en la descripción del tema, en el
 * gestor (Entradas → Temas); la cronología son las noticias marcadas con él.
 * Sin presentación no hay página: nada se publica sin texto de la redacción.
 *
 * Sin dependencias de servidor: se prueba suelto (scripts/probar-seo-temas.mjs).
 */

export interface PiezaDeTema {
  slug: string;
  titulo: string;
  /** ISO; null si no se sabe. */
  publicada: string | null;
}

const escapar = (texto: string) =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * La descripción del tema convertida en párrafos. WordPress la guarda como
 * texto con saltos de línea: una línea en blanco separa párrafos y un salto
 * simple es un salto de línea. Cualquier etiqueta se escribe como texto: la
 * presentación no lleva HTML (los enlaces van en la cronología).
 */
export function presentacionDeTema(descripcion: string | null | undefined): string[] {
  const texto = (descripcion ?? '').replace(/\r\n?/g, '\n').trim();
  if (!texto) return [];
  return texto
    .split(/\n\s*\n/)
    .map((parrafo) => parrafo.trim())
    .filter(Boolean)
    .map((parrafo) => escapar(parrafo).replace(/\n/g, '<br>'));
}

/** La cronología por años, lo más reciente primero; lo que no tiene fecha, al final. */
export function cronologiaPorAnios(piezas: readonly PiezaDeTema[]): Array<{ anio: string; piezas: PiezaDeTema[] }> {
  const cuando = (p: PiezaDeTema) => Date.parse(p.publicada ?? '') || 0;
  const ordenadas = [...piezas].sort((a, b) => cuando(b) - cuando(a));
  const grupos = new Map<string, PiezaDeTema[]>();
  for (const pieza of ordenadas) {
    const ms = cuando(pieza);
    // El año en Madrid: una noticia del 31-dic a las 23:30 es de ese año.
    const anio = ms
      ? new Intl.DateTimeFormat('es-ES', { year: 'numeric', timeZone: 'Europe/Madrid' }).format(new Date(ms))
      : 'Sin fecha';
    grupos.set(anio, [...(grupos.get(anio) ?? []), pieza]);
  }
  return [...grupos.entries()].map(([anio, lista]) => ({ anio, piezas: lista }));
}

/** El resumen para la meta descripción: el primer párrafo, en 160 caracteres como mucho. */
export function resumenDeTema(descripcion: string | null | undefined, nombre: string): string {
  const primero = (descripcion ?? '').replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ').trim() ?? '';
  if (!primero) return `${nombre}: todas las noticias de Actualidad Almanzora, en orden.`;
  if (primero.length <= 160) return primero;
  const corte = primero.slice(0, 159);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), 100)).replace(/[\s,;:]+$/, '')}…`;
}
