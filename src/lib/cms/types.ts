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
  /** Cuántas entradas publicadas tiene. Sólo se rellena al listar. */
  numEntradas?: number;
}

export type EstadoEntrada = 'borrador' | 'publicada';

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
  editadaEn?: string;
}

/** Lo que acepta el panel al crear o editar. */
export type EntradaInput = Partial<Omit<Entrada, 'id' | 'editadaEn'>>;
export type CategoriaInput = Partial<Omit<Categoria, 'id' | 'numEntradas'>>;
