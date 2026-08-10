/** Metas de SEO. Las comparten categorías y entradas. */
export interface SeoMeta {
  metaTitulo?: string | null;
  metaDescripcion?: string | null;
  metaImagen?: string | null;
  noindex?: boolean;
}

export interface Categoria extends SeoMeta {
  id: number;
  slug: string;
  nombre: string;
  descripcion?: string | null;
  orden: number;
  visible: boolean;
  /**
   * Categoría de la que cuelga, si es una subsección. Sólo lo usan los
   * municipios, que cuelgan de Pueblos. `null` es una categoría principal.
   */
  padreId?: number | null;
  /** Cuántas entradas publicadas tiene. Sólo se rellena al listar. */
  numEntradas?: number;
}

export type EstadoEntrada = 'borrador' | 'publicada';

/**
 * Noticia elegida a mano para el pie de una entrada.
 *
 * Se guarda una copia del titular, la foto y la fecha en vez de sólo la
 * referencia. El motivo: las noticias ingeridas no viven en esta base, sino en
 * la ingesta, que sólo trae las últimas. Una que se elija hoy puede salir de
 * esa ventana en unas semanas, y entonces su página deja de generarse. Con la
 * copia, el bloque se sigue pintando igual y el enlace cae al medio de origen
 * en vez de a un 404.
 */
export interface Relacionada {
  /** `entrada` es propia y permanente; `noticia` viene de la ingesta. */
  tipo: 'entrada' | 'noticia';
  slug: string;
  titulo: string;
  imagen?: string | null;
  fecha?: string | null;
  /** Publicación original. Es el respaldo si la ficha local desaparece. */
  urlOrigen?: string | null;
}

export interface Entrada extends SeoMeta {
  id: number;
  slug: string;
  titulo: string;
  entradilla?: string | null;
  cuerpoHtml: string;
  imagenUrl?: string | null;
  imagenPie?: string | null;
  autor?: string | null;
  estado: EstadoEntrada;
  publicadaEn?: string | null;
  canonical?: string | null;
  /** Categorías asignadas. Una entrada puede estar en varias. */
  categorias: number[];
  /** Noticias elegidas a mano para el pie. Vacío = se eligen solas. */
  relacionadas: Relacionada[];
  editadaEn?: string;
}

/** Lo que acepta el panel al crear o editar. */
export type EntradaInput = Partial<Omit<Entrada, 'id' | 'editadaEn'>>;
export type CategoriaInput = Partial<Omit<Categoria, 'id' | 'numEntradas'>>;

/**
 * Sección de la portada. Vive aquí y no junto a la consulta que las lee
 * porque lo consumen componentes de cliente: si el tipo estuviera en el módulo
 * que importa `getPool`, bastaría quitar la palabra `type` de un import para
 * arrastrar `pg` al navegador y dejar la portada sin montar.
 */
export interface SeccionPortada {
  slug: string;
  nombre: string;
}
