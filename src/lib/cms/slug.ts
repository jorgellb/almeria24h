import { getPool } from '../db';
import { slugify } from '../slug';

/**
 * Slugs editables, como en WordPress.
 *
 * Dos reglas que evitan disgustos:
 *  - Se normaliza siempre, aunque lo escriba una persona: sin tildes, sin
 *    espacios y en minúsculas, porque acaba en una URL.
 *  - Si ya existe, se añade un sufijo numérico en vez de fallar. Publicar no
 *    debe romperse porque dos artículos se titulen parecido.
 */
export async function uniqueSlug(
  tabla: 'entradas' | 'categorias',
  propuesto: string,
  excluirId?: number
): Promise<string> {
  const base = slugify(propuesto) || 'sin-titulo';

  for (let intento = 0; intento < 50; intento++) {
    const candidato = intento === 0 ? base : `${base}-${intento + 1}`;

    const { rows } = await getPool().query<{ id: number }>(
      `select id from ${tabla} where slug = $1 limit 1`,
      [candidato]
    );

    const libre = rows.length === 0 || (excluirId !== undefined && rows[0].id === excluirId);
    if (libre) return candidato;
  }

  // Salida de emergencia: con 50 colisiones algo raro pasa, pero publicar
  // no debe quedar bloqueado.
  return `${base}-${Date.now().toString(36)}`;
}
