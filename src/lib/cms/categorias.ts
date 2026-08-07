import { getPool } from '../db';
import { uniqueSlug } from './slug';
import type { Categoria, CategoriaInput } from './types';

interface Fila {
  id: number;
  slug: string;
  nombre: string;
  descripcion: string | null;
  orden: number;
  visible: boolean;
  meta_titulo: string | null;
  meta_descripcion: string | null;
  meta_imagen: string | null;
  noindex: boolean;
  num_entradas?: string;
}

function aCategoria(fila: Fila): Categoria {
  return {
    id: fila.id,
    slug: fila.slug,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    orden: fila.orden,
    visible: fila.visible,
    metaTitulo: fila.meta_titulo,
    metaDescripcion: fila.meta_descripcion,
    metaImagen: fila.meta_imagen,
    noindex: fila.noindex,
    // Postgres devuelve count() como texto: si no se convierte, el panel
    // acabaría ordenando "10" antes que "9".
    numEntradas: fila.num_entradas !== undefined ? Number(fila.num_entradas) : undefined,
  };
}

export async function listarCategorias(soloVisibles = false): Promise<Categoria[]> {
  const { rows } = await getPool().query<Fila>(
    `select c.*,
            (select count(*) from entrada_categoria ec
               join entradas e on e.id = ec.entrada_id
              where ec.categoria_id = c.id and e.estado = 'publicada') as num_entradas
       from categorias c
      ${soloVisibles ? 'where c.visible' : ''}
      order by c.orden, c.nombre`
  );
  return rows.map(aCategoria);
}

export async function obtenerCategoriaPorSlug(slug: string): Promise<Categoria | null> {
  const { rows } = await getPool().query<Fila>('select * from categorias where slug = $1', [slug]);
  return rows[0] ? aCategoria(rows[0]) : null;
}

export async function crearCategoria(datos: CategoriaInput): Promise<Categoria> {
  const nombre = (datos.nombre ?? '').trim();
  if (!nombre) throw new Error('La categoría necesita un nombre');

  const slug = await uniqueSlug('categorias', datos.slug || nombre);

  const { rows } = await getPool().query<Fila>(
    `insert into categorias
       (slug, nombre, descripcion, orden, visible, meta_titulo, meta_descripcion, meta_imagen, noindex)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     returning *`,
    [
      slug,
      nombre,
      datos.descripcion ?? null,
      datos.orden ?? 100,
      datos.visible ?? true,
      datos.metaTitulo ?? null,
      datos.metaDescripcion ?? null,
      datos.metaImagen ?? null,
      datos.noindex ?? false,
    ]
  );
  return aCategoria(rows[0]);
}

const CAMPOS_CATEGORIA: Record<keyof CategoriaInput, string> = {
  slug: 'slug',
  nombre: 'nombre',
  descripcion: 'descripcion',
  orden: 'orden',
  visible: 'visible',
  metaTitulo: 'meta_titulo',
  metaDescripcion: 'meta_descripcion',
  metaImagen: 'meta_imagen',
  noindex: 'noindex',
};

export async function actualizarCategoria(id: number, datos: CategoriaInput): Promise<Categoria> {
  const sets: string[] = [];
  const valores: unknown[] = [id];

  for (const [clave, columna] of Object.entries(CAMPOS_CATEGORIA) as [keyof CategoriaInput, string][]) {
    if (!(clave in datos)) continue;

    let valor = datos[clave] as unknown;
    // El slug se normaliza y se comprueba aquí, no en el navegador: va a la URL.
    if (clave === 'slug') valor = await uniqueSlug('categorias', String(valor ?? ''), id);

    valores.push(valor ?? null);
    sets.push(`${columna} = $${valores.length}`);
  }

  if (sets.length === 0) {
    const actual = await getPool().query<Fila>('select * from categorias where id = $1', [id]);
    if (!actual.rows[0]) throw new Error('La categoría no existe');
    return aCategoria(actual.rows[0]);
  }

  const { rows } = await getPool().query<Fila>(
    `update categorias set ${sets.join(', ')}, editada_en = now() where id = $1 returning *`,
    valores
  );
  if (!rows[0]) throw new Error('La categoría no existe');
  return aCategoria(rows[0]);
}

/**
 * Borra una categoría. Las entradas NO se borran: sólo pierden esa etiqueta,
 * porque la relación está declarada con `on delete cascade` sobre la tabla
 * intermedia. Perder un artículo por reorganizar secciones sería inaceptable.
 */
export async function borrarCategoria(id: number): Promise<void> {
  await getPool().query('delete from categorias where id = $1', [id]);
}
