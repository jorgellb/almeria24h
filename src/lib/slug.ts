/** Genera un slug URL-safe a partir de un título en español (quita tildes y ñ). */
export function slugify(input: string, maxLength = 72): string {
  const base = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!base) return 'noticia';
  if (base.length <= maxLength) return base;

  // Corta por guion para no partir una palabra por la mitad.
  const cut = base.slice(0, maxLength).replace(/-[^-]*$/, '');
  return cut || base.slice(0, maxLength);
}
