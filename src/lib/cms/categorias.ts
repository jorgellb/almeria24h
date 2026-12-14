import { getPool } from '../db';
import { wordpress } from '../wordpress/cliente';
import { categoriasWP, ramaWP } from '../wordpress/noticias';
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
  padre_id: number | null;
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
    padreId: fila.padre_id,
    // Postgres devuelve count() como texto: si no se convierte, el panel
    // acabaría ordenando "10" antes que "9".
    numEntradas: fila.num_entradas !== undefined ? Number(fila.num_entradas) : undefined,
  };
}

export async function listarCategorias(soloVisibles = false): Promise<Categoria[]> {
  if (wordpress) return (await categoriasWP()).filter((c) => !soloVisibles || c.visible);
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

/**
 * Slugs de una categoría y de todo lo que cuelga de ella.
 *
 * Hace falta para que una sección padre no salga vacía: «Pueblos» no tiene
 * noticias propias —las tienen sus catorce municipios—, así que su archivo
 * mostraba una página en blanco con catorce secciones llenas justo debajo.
 *
 * El recorrido es recursivo aunque hoy sólo haya un nivel: si mañana alguien
 * cuelga una pedanía de un municipio, sigue funcionando sin tocar nada.
 */
export async function slugsConDescendientes(slug: string): Promise<string[]> {
  if (wordpress) {
    const categoria = await obtenerCategoriaPorSlug(slug);
    return categoria ? (await ramaWP(categoria.id)).map(c => c.slug) : [];
  }
  const { rows } = await getPool().query<{ slug: string }>(
    `with recursive rama as (
       select id, slug from categorias where slug = $1
       union all
       select c.id, c.slug from categorias c join rama r on c.padre_id = r.id
     )
     select slug from rama`,
    [slug]
  );
  return rows.map((r) => r.slug);
}

export async function obtenerCategoriaPorSlug(slug: string): Promise<Categoria | null> {
  if (wordpress) return (await categoriasWP()).find((c) => c.slug === slug) ?? null;
  const { rows } = await getPool().query<Fila>('select * from categorias where slug = $1', [slug]);
  return rows[0] ? aCategoria(rows[0]) : null;
}

export async function crearCategoria(datos: CategoriaInput): Promise<Categoria> {
  const nombre = (datos.nombre ?? '').trim();
  if (!nombre) throw new Error('La categoría necesita un nombre');

  const slug = await uniqueSlug('categorias', datos.slug || nombre);

  const { rows } = await getPool().query<Fila>(
    `insert into categorias
       (slug, nombre, descripcion, orden, visible, meta_titulo, meta_descripcion, meta_imagen, noindex, padre_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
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
      datos.padreId ?? null,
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
  padreId: 'padre_id',
};

export async function actualizarCategoria(id: number, datos: CategoriaInput): Promise<Categoria> {
  /*
    Una categoría no puede colgar de sí misma ni de una de sus descendientes.
    Sin esta guarda quedaría un ciclo en el árbol, y cualquier recorrido que
    subiera buscando el padre se quedaría dando vueltas para siempre.
  */
  if (datos.padreId != null) {
    if (Number(datos.padreId) === id) {
      throw new Error('Una categoría no puede ser su propia sección superior');
    }
    const { rows } = await getPool().query<{ existe: boolean }>(
      `with recursive rama as (
         select id, padre_id from categorias where id = $1
         union all
         select c.id, c.padre_id from categorias c join rama r on c.id = r.padre_id
       )
       select exists (select 1 from rama where id = $2) as existe`,
      [datos.padreId, id]
    );
    if (rows[0]?.existe) {
      throw new Error('Esa sección cuelga de la que estás editando: se haría un bucle');
    }
  }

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
