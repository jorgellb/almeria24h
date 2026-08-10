import type { CategoriaInput, EntradaInput, Relacionada } from './types';

/**
 * Validación de lo que llega del panel.
 *
 * Vive en el servidor y no sólo en el formulario: la API es alcanzable
 * directamente con curl, así que confiar en el navegador no protege nada.
 */

export class ErrorValidacion extends Error {}

const LIMITES = {
  titulo: 200,
  slug: 200,
  nombre: 120,
  entradilla: 400,
  cuerpo: 200_000,
  metaTitulo: 70,        // Google recorta los títulos por ahí
  metaDescripcion: 200,  // y las descripciones por ~160
  url: 500,
  autor: 120,
  descripcion: 600,
};

function texto(valor: unknown, max: number, campo: string): string | null {
  if (valor === null || valor === undefined) return null;
  const limpio = String(valor).trim();
  if (limpio.length === 0) return null;
  if (limpio.length > max) {
    throw new ErrorValidacion(`${campo}: máximo ${max} caracteres`);
  }
  return limpio;
}

function url(valor: unknown, campo: string): string | null {
  const limpio = texto(valor, LIMITES.url, campo);
  if (!limpio) return null;
  if (!/^(https?:\/\/|\/)/i.test(limpio)) {
    throw new ErrorValidacion(`${campo}: debe empezar por http://, https:// o /`);
  }
  return limpio;
}

function entero(valor: unknown, campo: string): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n)) throw new ErrorValidacion(`${campo}: debe ser un número`);
  return Math.round(n);
}

export function validarCategoria(input: Record<string, unknown>): CategoriaInput {
  const datos: CategoriaInput = {};

  if ('nombre' in input) {
    const nombre = texto(input.nombre, LIMITES.nombre, 'Nombre');
    if (!nombre) throw new ErrorValidacion('El nombre no puede quedar vacío');
    datos.nombre = nombre;
  }
  if ('slug' in input) datos.slug = texto(input.slug, LIMITES.slug, 'Slug') ?? undefined;
  if ('descripcion' in input) datos.descripcion = texto(input.descripcion, LIMITES.descripcion, 'Descripción');
  if ('orden' in input) datos.orden = entero(input.orden, 'Orden') ?? 100;
  if ('visible' in input) datos.visible = Boolean(input.visible);
  if ('metaTitulo' in input) datos.metaTitulo = texto(input.metaTitulo, LIMITES.metaTitulo, 'Meta título');
  if ('metaDescripcion' in input) datos.metaDescripcion = texto(input.metaDescripcion, LIMITES.metaDescripcion, 'Meta descripción');
  if ('metaImagen' in input) datos.metaImagen = url(input.metaImagen, 'Meta imagen');
  if ('noindex' in input) datos.noindex = Boolean(input.noindex);

  if ('padreId' in input) {
    // Cadena vacía o nulo significan «categoría principal».
    const padre = entero(input.padreId, 'Sección superior');
    datos.padreId = padre && padre > 0 ? padre : null;
  }

  return datos;
}

export function validarEntrada(input: Record<string, unknown>): EntradaInput {
  const datos: EntradaInput = {};

  if ('titulo' in input) {
    const titulo = texto(input.titulo, LIMITES.titulo, 'Título');
    if (!titulo) throw new ErrorValidacion('El título no puede quedar vacío');
    datos.titulo = titulo;
  }
  if ('slug' in input) datos.slug = texto(input.slug, LIMITES.slug, 'Slug') ?? undefined;
  if ('entradilla' in input) datos.entradilla = texto(input.entradilla, LIMITES.entradilla, 'Entradilla');
  if ('cuerpoHtml' in input) {
    // El saneado va en la capa de datos; aquí sólo se acota el tamaño.
    const cuerpo = String(input.cuerpoHtml ?? '');
    if (cuerpo.length > LIMITES.cuerpo) throw new ErrorValidacion('El cuerpo es demasiado largo');
    datos.cuerpoHtml = cuerpo;
  }
  if ('imagenUrl' in input) datos.imagenUrl = url(input.imagenUrl, 'Imagen');
  if ('imagenPie' in input) datos.imagenPie = texto(input.imagenPie, LIMITES.entradilla, 'Pie de foto');
  if ('autor' in input) datos.autor = texto(input.autor, LIMITES.autor, 'Autor');

  if ('estado' in input) {
    const estado = String(input.estado);
    if (estado !== 'borrador' && estado !== 'publicada') {
      throw new ErrorValidacion('Estado no válido');
    }
    datos.estado = estado;
  }

  if ('publicadaEn' in input) {
    if (!input.publicadaEn) {
      datos.publicadaEn = null;
    } else {
      const fecha = new Date(String(input.publicadaEn));
      if (Number.isNaN(fecha.getTime())) throw new ErrorValidacion('Fecha de publicación no válida');
      datos.publicadaEn = fecha.toISOString();
    }
  }

  if ('metaTitulo' in input) datos.metaTitulo = texto(input.metaTitulo, LIMITES.metaTitulo, 'Meta título');
  if ('metaDescripcion' in input) datos.metaDescripcion = texto(input.metaDescripcion, LIMITES.metaDescripcion, 'Meta descripción');
  if ('metaImagen' in input) datos.metaImagen = url(input.metaImagen, 'Meta imagen');
  if ('canonical' in input) datos.canonical = url(input.canonical, 'Canonical');
  if ('noindex' in input) datos.noindex = Boolean(input.noindex);

  if ('categorias' in input) {
    if (!Array.isArray(input.categorias)) throw new ErrorValidacion('Las categorías deben ser una lista');
    datos.categorias = input.categorias
      .map((c) => Number(c))
      .filter((c) => Number.isInteger(c) && c > 0);
  }

  if ('relacionadas' in input) {
    datos.relacionadas = validarRelacionadas(input.relacionadas);
  }

  return datos;
}

/** Tope de relacionadas. Más de ocho al pie de una noticia no las lee nadie. */
const MAX_RELACIONADAS = 8;

/**
 * Relacionadas elegidas a mano.
 *
 * Se reconstruye cada objeto campo a campo en lugar de aceptar el que llega:
 * esto acaba guardado como jsonb y luego pintado en la web, así que dejar
 * pasar claves ajenas sería meter en la base lo que quiera quien llame a la
 * API. Lo que no cuadre se descarta en silencio; lo que importa es que no
 * entre nada raro.
 */
function validarRelacionadas(valor: unknown): Relacionada[] {
  if (!Array.isArray(valor)) {
    throw new ErrorValidacion('Las relacionadas deben ser una lista');
  }

  const vistas = new Set<string>();
  const salida: Relacionada[] = [];

  for (const bruto of valor) {
    if (!bruto || typeof bruto !== 'object') continue;
    const item = bruto as Record<string, unknown>;

    const tipo = item.tipo === 'entrada' || item.tipo === 'noticia' ? item.tipo : null;
    const slug = texto(item.slug, LIMITES.slug, 'Slug de relacionada');
    const titulo = texto(item.titulo, LIMITES.titulo, 'Titular de relacionada');
    if (!tipo || !slug || !titulo) continue;

    // Ni repetidas ni la misma noticia dos veces por distinto tipo.
    const clave = `${tipo}:${slug}`;
    if (vistas.has(clave)) continue;
    vistas.add(clave);

    salida.push({
      tipo,
      slug,
      titulo,
      imagen: url(item.imagen, 'Imagen de relacionada'),
      fecha: texto(item.fecha, 40, 'Fecha de relacionada'),
      urlOrigen: url(item.urlOrigen, 'Origen de relacionada'),
    });

    if (salida.length >= MAX_RELACIONADAS) break;
  }

  return salida;
}
