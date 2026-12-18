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

/**
 * Pieza del diario que se puede elegir a mano en el panel: la apertura de
 * portada, una relacionada del pie, un enlace desde el editor. La sirve
 * /api/admin/noticias, mezclando lo ingerido con lo que escribe la casa.
 *
 * Vive aquí porque la forma la escribían por separado el endpoint y los tres
 * componentes que la consumen, y habían divergido. `fecha` es el ejemplo de por
 * qué importa: el servidor manda `string | null` —una entrada propia puede no
 * tener fecha de publicación—, pero dos de los tres la declaraban `string`, así
 * que el compilador no podía avisar de que faltaba tratar el nulo. En
 * PanelPortada eso se veía en pantalla: `new Date(null)` no da fecha inválida,
 * da el 1 de enero de 1970, y el guardián de `Number.isNaN` no lo cazaba.
 */
export interface PiezaElegible {
  /** `entrada` es propia y permanente; `noticia` viene de la ingesta. */
  tipo: 'entrada' | 'noticia';
  slug: string;
  titulo: string;
  seccion: string;
  /** Nulo si es una entrada propia que aún no tiene fecha de publicación. */
  fecha: string | null;
  imagen: string;
  fuente: string;
  /** Publicación original. Nulo en las entradas propias. */
  urlOrigen: string | null;
}

export interface Entrada extends SeoMeta {
  id: number;
  slug: string;
  titulo: string;
  entradilla?: string | null;
  cuerpoHtml: string;
  imagenUrl?: string | null;
  imagenPie?: string | null;
  /** Medidas del original de la foto destacada: en Opinión dicen si es el retrato de quien firma. */
  imagenAncho?: number | null;
  imagenAlto?: number | null;
  /** Qué se ve en la imagen, para quien no la ve. Ver `schema.ts`. */
  imagenAlt?: string | null;
  /** Autor o agencia de la foto principal (Medios → Crédito, en el gestor). */
  imagenCredito?: string | null;
  /** Cuándo se apartó a la papelera. `null` si está en uso. */
  borradaEn?: string | null;
  autor?: string | null;
  /** Solo WordPress, en Entrevistas: quién habla y qué es (recuadro «Entrevista» del gestor). */
  entrevistado?: string | null;
  entrevistadoCargo?: string | null;
  /** El ALT revisado de la foto principal en esta noticia (fase 7 del plan SEO). */
  altDestacada?: string | null;
  estado: EstadoEntrada;
  publicadaEn?: string | null;
  canonical?: string | null;
  /** Categorías asignadas. Una entrada puede estar en varias. */
  categorias: number[];
  /** Los temas del gestor (fase 9 del plan SEO): solo en WordPress. */
  temas?: number[];
  /** Noticias elegidas a mano para el pie. Vacío = se eligen solas. */
  relacionadas: Relacionada[];
  /** Solo WordPress: los ID de las relacionadas elegidas en el gestor, antes de leerlas. */
  relacionadasIds?: number[];
  /** Solo WordPress: posición en «Entradas → Ordenar». Ver lib/ordenEditorial.ts. */
  orden?: number;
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
