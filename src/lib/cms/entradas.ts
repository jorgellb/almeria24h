import { wordpress } from '../wordpress/cliente';
import { entradasWP, relacionadasWP, vistaPreviaWP } from '../wordpress/noticias';
import { getPool } from '../db';
import { sanitizeBody, toPlainText } from './sanitize';
import { uniqueSlug } from './slug';
import type { Entrada, EntradaInput, EstadoEntrada, Relacionada } from './types';

interface Fila {
  id: number;
  slug: string;
  titulo: string;
  entradilla: string | null;
  cuerpo_html: string;
  imagen_url: string | null;
  imagen_pie: string | null;
  imagen_alt: string | null;
  borrada_en: Date | null;
  autor: string | null;
  estado: EstadoEntrada;
  publicada_en: Date | null;
  meta_titulo: string | null;
  meta_descripcion: string | null;
  meta_imagen: string | null;
  canonical: string | null;
  noindex: boolean;
  editada_en: Date;
  categorias: number[] | null;
  relacionadas: Relacionada[] | null;
}

function aEntrada(fila: Fila): Entrada {
  return {
    id: fila.id,
    slug: fila.slug,
    titulo: fila.titulo,
    entradilla: fila.entradilla,
    cuerpoHtml: fila.cuerpo_html,
    imagenUrl: fila.imagen_url,
    imagenPie: fila.imagen_pie,
    imagenAlt: fila.imagen_alt,
    borradaEn: fila.borrada_en ? fila.borrada_en.toISOString() : null,
    autor: fila.autor,
    estado: fila.estado,
    publicadaEn: fila.publicada_en ? fila.publicada_en.toISOString() : null,
    metaTitulo: fila.meta_titulo,
    metaDescripcion: fila.meta_descripcion,
    metaImagen: fila.meta_imagen,
    canonical: fila.canonical,
    noindex: fila.noindex,
    editadaEn: fila.editada_en?.toISOString(),
    categorias: fila.categorias ?? [],
    relacionadas: Array.isArray(fila.relacionadas) ? fila.relacionadas : [],
  };
}

/** Las columnas de la entrada, sin el cuerpo. Se listan a mano a propósito:
    con `e.*` el cuerpo volvería a colarse la próxima vez que se añada. */
const COLUMNAS_SIN_CUERPO = `
  e.id, e.slug, e.titulo, e.entradilla, '' as cuerpo_html, e.imagen_url,
  e.imagen_pie, e.imagen_alt, e.borrada_en, e.autor, e.estado, e.publicada_en, e.meta_titulo,
  e.meta_descripcion, e.meta_imagen, e.canonical, e.noindex, e.creada_en,
  e.editada_en, e.relacionadas`;

const CATEGORIAS_AGREGADAS = `
  coalesce(
    (select array_agg(ec.categoria_id) from entrada_categoria ec where ec.entrada_id = e.id),
    '{}'
  ) as categorias`;

const SELECT_SIN_CUERPO = `
  select ${COLUMNAS_SIN_CUERPO}, ${CATEGORIAS_AGREGADAS}
    from entradas e
`;

/** Las categorías se agregan en la consulta para no hacer una por entrada. */
const SELECT_BASE = `
  select e.*,
         coalesce(
           (select array_agg(ec.categoria_id) from entrada_categoria ec where ec.entrada_id = e.id),
           '{}'
         ) as categorias
    from entradas e
`;

export async function listarEntradas(opciones: {
  soloPublicadas?: boolean;
  categoriaId?: number;
  limite?: number;
  /**
   * Enseñar SÓLO lo que está en la papelera.
   *
   * Por defecto no sale nada apartado: lo borrado no debe asomar ni en la web
   * ni en la lista del panel. La papelera es la única pantalla que lo pide.
   */
  enPapelera?: boolean;
  /**
   * No traer el cuerpo del artículo.
   *
   * Para pintar un archivo de sección sólo hacen falta titular, entradilla,
   * imagen y fecha; el cuerpo se usaba nada más que para estimar el tiempo de
   * lectura, y ese dato ni siquiera llega a la portada —`paraLaPortada` lo
   * descarta—. En Sucesos, que son 227 piezas, eso significaba traerse 529 kB
   * de artículos de la base en cada visita para tirarlos.
   */
  sinCuerpo?: boolean;
} = {}): Promise<Entrada[]> {
  if (wordpress) return opciones.enPapelera ? [] : entradasWP(opciones);
  const condiciones: string[] = [];
  const valores: unknown[] = [];

  /* Lo apartado no sale por defecto en ningún sitio. */
  condiciones.push(opciones.enPapelera ? 'e.borrada_en is not null' : 'e.borrada_en is null');

  if (opciones.soloPublicadas) {
    // Una entrada programada a futuro no debe aparecer todavía.
    condiciones.push(`e.estado = 'publicada' and e.publicada_en <= now()`);
  }

  if (opciones.categoriaId !== undefined) {
    valores.push(opciones.categoriaId);
    condiciones.push(
      `exists (select 1 from entrada_categoria ec
                where ec.entrada_id = e.id and ec.categoria_id = $${valores.length})`
    );
  }

  const where = condiciones.length ? `where ${condiciones.join(' and ')}` : '';
  /*
    Tope duro, para que nadie pida la tabla entera por descuido. Estaba en 200
    y recortaba en silencio: la sección de Sucesos pedía 400, recibía 200 y su
    registro por meses se acababa de golpe sin decir por qué.
  */
  const limite = opciones.limite ? `limit ${Math.min(500, Math.max(1, opciones.limite))}` : '';

  const { rows } = await getPool().query<Fila>(
    `${opciones.sinCuerpo ? SELECT_SIN_CUERPO : SELECT_BASE} ${where}
     order by coalesce(e.publicada_en, e.creada_en) desc
     ${limite}`,
    valores
  );
  return rows.map(aEntrada);
}

export async function obtenerEntradaPorSlug(slug: string): Promise<Entrada | null> {
  if (wordpress) {
    if (!slug) return null;
    const entrada = (await entradasWP({ slug, limite: 1 }))[0];
    if (!entrada) return null;
    // Si fallan las relacionadas, la noticia se pinta igual con las últimas publicadas.
    const relacionadas = await relacionadasWP(entrada.relacionadasIds ?? []).catch((error) => {
      console.error('[wordpress] relacionadas de', slug, error);
      return [];
    });
    return { ...entrada, relacionadas };
  }
  const { rows } = await getPool().query<Fila>(
    `${SELECT_BASE} where e.slug = $1 and e.borrada_en is null`,
    [slug]
  );
  return rows[0] ? aEntrada(rows[0]) : null;
}

/** Vista previa de un borrador del gestor (solo WordPress), con sus relacionadas. */
export async function obtenerVistaPrevia(q: URLSearchParams): Promise<Entrada | null> {
  if (!wordpress) return null;
  const entrada = await vistaPreviaWP(q);
  if (!entrada) return null;
  const relacionadas = await relacionadasWP(entrada.relacionadasIds ?? []).catch(() => []);
  return { ...entrada, relacionadas };
}

export async function obtenerEntrada(id: number): Promise<Entrada | null> {
  const { rows } = await getPool().query<Fila>(`${SELECT_BASE} where e.id = $1`, [id]);
  return rows[0] ? aEntrada(rows[0]) : null;
}

/**
 * Fecha de publicación.
 * Al pasar de borrador a publicada se sella la fecha si no había ninguna:
 * así la portada puede ordenar por ella desde el primer momento.
 */
function resolverFecha(datos: EntradaInput, actual?: Entrada | null): Date | null {
  if (datos.publicadaEn) return new Date(datos.publicadaEn);
  if (actual?.publicadaEn) return new Date(actual.publicadaEn);
  return datos.estado === 'publicada' ? new Date() : null;
}

export async function crearEntrada(datos: EntradaInput): Promise<Entrada> {
  const titulo = (datos.titulo ?? '').trim();
  if (!titulo) throw new Error('La entrada necesita un título');

  const slug = await uniqueSlug('entradas', datos.slug || titulo);
  const cuerpo = sanitizeBody(datos.cuerpoHtml ?? '');
  const estado: EstadoEntrada = datos.estado === 'publicada' ? 'publicada' : 'borrador';

  const cliente = await getPool().connect();
  try {
    await cliente.query('begin');

    const { rows } = await cliente.query<Fila>(
      `insert into entradas
         (slug, titulo, entradilla, cuerpo_html, imagen_url, imagen_pie, imagen_alt, autor,
          estado, publicada_en, meta_titulo, meta_descripcion, meta_imagen, canonical, noindex,
          relacionadas)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       returning *`,
      [
        slug,
        titulo,
        datos.entradilla ?? entradillaAutomatica(cuerpo),
        cuerpo,
        datos.imagenUrl ?? null,
        datos.imagenPie ?? null,
        datos.imagenAlt ?? null,
        datos.autor ?? null,
        estado,
        resolverFecha({ ...datos, estado }),
        datos.metaTitulo ?? null,
        datos.metaDescripcion ?? null,
        datos.metaImagen ?? null,
        datos.canonical ?? null,
        datos.noindex ?? false,
        JSON.stringify(datos.relacionadas ?? []),
      ]
    );

    await sincronizarCategorias(cliente, rows[0].id, datos.categorias ?? []);
    await cliente.query('commit');

    return (await obtenerEntrada(rows[0].id))!;
  } catch (error) {
    await cliente.query('rollback');
    throw error;
  } finally {
    cliente.release();
  }
}

const CAMPOS_ENTRADA: Record<string, string> = {
  slug: 'slug',
  titulo: 'titulo',
  entradilla: 'entradilla',
  cuerpoHtml: 'cuerpo_html',
  imagenUrl: 'imagen_url',
  imagenPie: 'imagen_pie',
  imagenAlt: 'imagen_alt',
  autor: 'autor',
  estado: 'estado',
  publicadaEn: 'publicada_en',
  metaTitulo: 'meta_titulo',
  metaDescripcion: 'meta_descripcion',
  metaImagen: 'meta_imagen',
  canonical: 'canonical',
  noindex: 'noindex',
  relacionadas: 'relacionadas',
};

export async function actualizarEntrada(id: number, datos: EntradaInput): Promise<Entrada> {
  const actual = await obtenerEntrada(id);
  if (!actual) throw new Error('La entrada no existe');

  const sets: string[] = [];
  const valores: unknown[] = [id];

  for (const [clave, columna] of Object.entries(CAMPOS_ENTRADA)) {
    if (!(clave in datos)) continue;

    let valor = (datos as Record<string, unknown>)[clave];

    if (clave === 'slug') {
      valor = await uniqueSlug('entradas', String(valor ?? ''), id);
    } else if (clave === 'cuerpoHtml') {
      // Se sanea SIEMPRE al guardar, venga de donde venga.
      valor = sanitizeBody(String(valor ?? ''));
    } else if (clave === 'publicadaEn') {
      valor = valor ? new Date(String(valor)) : null;
    } else if (clave === 'relacionadas') {
      // jsonb: pg necesita el texto, no el array de JavaScript.
      valor = JSON.stringify(valor ?? []);
    }

    valores.push(valor ?? null);
    sets.push(`${columna} = $${valores.length}`);
  }

  // Si se publica y no había fecha, se sella ahora.
  if (datos.estado === 'publicada' && !actual.publicadaEn && !('publicadaEn' in datos)) {
    valores.push(new Date());
    sets.push(`publicada_en = $${valores.length}`);
  }

  const cliente = await getPool().connect();
  try {
    await cliente.query('begin');

    if (sets.length > 0) {
      await cliente.query(
        `update entradas set ${sets.join(', ')}, editada_en = now() where id = $1`,
        valores
      );
    }

    if (datos.categorias) {
      await sincronizarCategorias(cliente, id, datos.categorias);
    }

    await cliente.query('commit');
    return (await obtenerEntrada(id))!;
  } catch (error) {
    await cliente.query('rollback');
    throw error;
  } finally {
    cliente.release();
  }
}

/**
 * Aparta una entrada. NO la borra.
 *
 * Borrar era definitivo y además se llevaba su historial por delante —las
 * versiones cuelgan con `on delete cascade`—, así que un clic de más dejaba el
 * artículo y todas sus copias sin recuperación posible. Ahora deja de verse en
 * la web y en los listados, y espera en la papelera.
 */
export async function borrarEntrada(id: number): Promise<void> {
  await getPool().query('update entradas set borrada_en = now() where id = $1', [id]);
}

/** La devuelve de la papelera, tal como estaba. */
export async function restaurarEntrada(id: number): Promise<void> {
  await getPool().query('update entradas set borrada_en = null where id = $1', [id]);
}

/**
 * Esto sí borra de verdad, y se lleva el historial.
 *
 * Sólo se llama desde la papelera y con una confirmación delante: es la única
 * operación del panel que no tiene vuelta atrás.
 */
export async function borrarDeVerdad(id: number): Promise<void> {
  await getPool().query('delete from entradas where id = $1', [id]);
}

/** Reemplaza las categorías de una entrada por las indicadas. */
async function sincronizarCategorias(
  cliente: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
  entradaId: number,
  categorias: number[]
): Promise<void> {
  await cliente.query('delete from entrada_categoria where entrada_id = $1', [entradaId]);

  const limpias = [...new Set(categorias.filter((c) => Number.isInteger(c)))];
  if (limpias.length === 0) return;

  await cliente.query(
    `insert into entrada_categoria (entrada_id, categoria_id)
     select $1, unnest($2::int[])
     on conflict do nothing`,
    [entradaId, limpias]
  );
}

function entradillaAutomatica(cuerpoHtml: string): string | null {
  const texto = toPlainText(cuerpoHtml);
  if (!texto) return null;
  return texto.length > 220 ? `${texto.slice(0, 217).trimEnd()}…` : texto;
}
