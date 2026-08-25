/**
 * El catálogo comercial: qué vende este medio.
 *
 * Es la FUENTE ÚNICA, y eso es lo importante de este fichero. Lo leen tres
 * sitios que tienen que contar exactamente lo mismo:
 *
 *   · La página /contacto, que lo pinta.
 *   · El formulario, que ofrece elegir servicio y lo guarda con el contacto.
 *   · El agente, que responde consultas SOBRE ESTE TEXTO y sobre nada más.
 *
 * Con tres listas separadas, el día que se retire un formato el agente
 * seguiría vendiéndolo. Aquí no puede pasar: se retira una entrada y
 * desaparece de los tres a la vez.
 *
 * No importa nada del servidor a propósito: el formulario y el agente son
 * islas de React que corren en el navegador, y cualquier importación que
 * arrastrase `pg` hasta aquí dejaría la página sin montarse.
 *
 * SOBRE LOS PRECIOS. No hay ni uno, y es deliberado. Una tarifa es una
 * decisión de negocio que cambia por temporada, por volumen y por cliente, y
 * escribirla en el código la congela y la publica. Lo que se enseña es el
 * formato, dónde sale y qué alcance tiene; el precio se cierra hablando. El
 * formulario pregunta por presupuesto orientativo, que es lo que sirve para
 * cualificar sin comprometer una cifra.
 */

/** Las tres puertas de entrada. Nada que ver entre ellas. */
export type Intencion = 'anunciarse' | 'redaccion' | 'institucional';

export interface DefinicionIntencion {
  id: Intencion;
  titulo: string;
  /** La frase que hace que alguien se reconozca en esta puerta y no en otra. */
  gancho: string;
  /** Qué pasa después de escribir. Reduce el abandono. */
  respuesta: string;
}

export const INTENCIONES: DefinicionIntencion[] = [
  {
    id: 'anunciarse',
    titulo: 'Quiero anunciarme',
    gancho:
      'Publicidad en el diario, en Radio Actualidad y en el podcast. Llegamos al Levante almeriense todos los días.',
    respuesta: 'Te llamamos en 24 h laborables con una propuesta cerrada.',
  },
  {
    id: 'redaccion',
    titulo: 'Tengo una noticia',
    gancho:
      'Un aviso, una denuncia vecinal, una corrección o material gráfico de algo que ha pasado.',
    respuesta: 'Lo lee la redacción. Si hace falta, te llamamos para contrastar.',
  },
  {
    id: 'institucional',
    titulo: 'Nota de prensa o convocatoria',
    gancho:
      'Ayuntamientos, asociaciones, empresas y clubes: agenda, convocatorias y comunicados.',
    respuesta: 'Entra en la agenda de la redacción. Cuanto antes llegue, mejor.',
  },
];

/* ── Familias de servicio ───────────────────────────────────────────────── */

export type Familia = 'web' | 'radio' | 'contenido' | 'produccion';

export interface DefinicionFamilia {
  id: Familia;
  titulo: string;
  descripcion: string;
}

export const FAMILIAS: DefinicionFamilia[] = [
  {
    id: 'web',
    titulo: 'Publicidad en el diario',
    descripcion:
      'Banners en la web, con enlace a la tuya. Se ven en portada, en las secciones y en cada noticia.',
  },
  {
    id: 'radio',
    titulo: 'Radio Actualidad',
    descripcion:
      'Cuñas, menciones y patrocinio de espacios. Suena en FM y en directo desde la web del diario.',
  },
  {
    id: 'contenido',
    titulo: 'Contenido de marca',
    descripcion:
      'Reportajes, entrevistas y podcast patrocinado. Se publica identificado como contenido de marca.',
  },
  {
    id: 'produccion',
    titulo: 'Producción y cobertura',
    descripcion:
      'Cobertura de eventos, vídeo, fotografía y retransmisión en directo con el equipo del medio.',
  },
];

/* ── Los servicios ──────────────────────────────────────────────────────── */

export interface Servicio {
  id: string;
  familia: Familia;
  nombre: string;
  /** Qué es, en una línea que entienda quien no sabe de publicidad. */
  resumen: string;
  /**
   * Dónde sale exactamente. Es lo que más pregunta un anunciante local y lo
   * que más cuesta explicar por teléfono: «¿me sale en la portada o dentro?».
   */
  donde?: string;
  /** Medidas, para quien ya trae la creatividad hecha. */
  medidas?: string;
  /** Lo que lo hace distinto. Un solo argumento, el mejor. */
  fuerte?: string;
}

/*
  Las medidas NO están escritas a mano: salen de data/ads.ts, que es donde el
  panel de publicidad define los huecos de verdad. Si mañana el carril pasa de
  300×600 a otra cosa, el catálogo comercial lo dice solo en vez de quedarse
  vendiendo una medida que ya no existe.
*/
import {
  AD_CENTRAL_ANCHO,
  AD_CENTRAL_PEQUENO,
  AD_HEIGHT,
  AD_WIDTH,
  SLOTS_PER_RAIL,
} from '../../data/ads';

const medida = (m: { width: number; height: number }) => `${m.width} × ${m.height} px`;

export const SERVICIOS: Servicio[] = [
  /* ── Web ── */
  {
    id: 'lateral',
    familia: 'web',
    nombre: 'Banner lateral',
    resumen:
      'El faldón vertical que acompaña a la lectura de principio a fin, a un lado del texto.',
    donde: `Portada, secciones y noticias. Hay ${SLOTS_PER_RAIL} huecos por columna, a izquierda y derecha.`,
    medidas: medida({ width: AD_WIDTH, height: AD_HEIGHT }),
    fuerte: 'Está a la vista todo el rato que dura la lectura, sin interrumpirla.',
  },
  {
    id: 'billboard',
    familia: 'web',
    nombre: 'Banda central',
    resumen: 'La pieza ancha que cruza la portada entre bloques de noticias.',
    donde: 'Portada, intercalada entre secciones. Es el formato más grande del diario.',
    medidas: medida(AD_CENTRAL_ANCHO),
    fuerte: 'Ocupa el ancho completo. Es el sitio de una campaña con fecha.',
  },
  {
    id: 'marquesina',
    familia: 'web',
    nombre: 'Marquesina de anunciantes',
    resumen: 'Tira de anunciantes que se desplaza sola en la portada, con tu logotipo y enlace.',
    donde: 'Portada, en el carril central.',
    medidas: medida(AD_CENTRAL_PEQUENO),
    fuerte: 'La entrada más económica para estar presente todo el mes.',
  },
  {
    id: 'seccion',
    familia: 'web',
    nombre: 'Patrocinio de sección',
    resumen:
      'Tu marca asociada a una sección entera: Sucesos, Agricultura, Turismo, Deportes, tu municipio.',
    donde: 'En la sección elegida y en las noticias que cuelgan de ella.',
    fuerte: 'Para llegar a un público concreto en vez de a todo el mundo.',
  },

  /* ── Radio ── */
  {
    id: 'cuna',
    familia: 'radio',
    nombre: 'Cuña publicitaria',
    resumen: 'El anuncio grabado de toda la vida, en la programación diaria.',
    donde: 'Radio Actualidad, en FM y en el directo de la web.',
    fuerte: 'Se produce aquí: guion, locución y montaje incluidos.',
  },
  {
    id: 'mencion',
    familia: 'radio',
    nombre: 'Mención en directo',
    resumen: 'El locutor te nombra dentro del programa, con sus palabras.',
    donde: 'En el informativo o en el magacín, según franja.',
    fuerte: 'Suena a recomendación, no a publicidad. Es lo que más convierte en radio local.',
  },
  {
    id: 'patrocinio-espacio',
    familia: 'radio',
    nombre: 'Patrocinio de espacio',
    resumen:
      'Un espacio lleva tu nombre: el tiempo, el deporte, la agenda cultural.',
    donde: 'Cabecera y cierre del espacio, cada emisión.',
    fuerte: 'Repetición diaria sobre la misma audiencia. Construye recuerdo de marca.',
  },

  /* ── Contenido ── */
  {
    id: 'reportaje',
    familia: 'contenido',
    nombre: 'Reportaje patrocinado',
    resumen:
      'Un reportaje sobre tu negocio, escrito por la redacción con criterio periodístico.',
    donde: 'Se publica en el diario y se difunde como cualquier otra pieza.',
    fuerte: 'Va identificado como contenido de marca. Eso es lo que hace que se lea sin recelo.',
  },
  {
    id: 'entrevista',
    familia: 'contenido',
    nombre: 'Entrevista',
    resumen: 'Entrevista en profundidad, en texto y en audio, publicada en el diario.',
    donde: 'Diario y archivo sonoro.',
    fuerte: 'Queda publicada. Se sigue encontrando en buscadores meses después.',
  },
  {
    id: 'podcast',
    familia: 'contenido',
    nombre: 'Podcast patrocinado',
    resumen: 'Patrocinio de un programa del archivo sonoro, o una serie propia.',
    donde: 'Archivo sonoro del diario y plataformas de podcast.',
    fuerte: 'Se escucha entero y a demanda, mucho después de emitirse.',
  },

  /* ── Producción ── */
  {
    id: 'cobertura',
    familia: 'produccion',
    nombre: 'Cobertura de evento',
    resumen: 'Vamos a tu evento: crónica, fotografía y difusión en el diario y la radio.',
    fuerte: 'Ferias, aniversarios, inauguraciones y presentaciones.',
  },
  {
    id: 'directo',
    familia: 'produccion',
    nombre: 'Retransmisión en directo',
    resumen: 'Emisión en directo del acto, por radio y por la web del diario.',
    fuerte: 'Para lo que sólo pasa una vez y quieres que llegue más allá de los asistentes.',
  },
  {
    id: 'audiovisual',
    familia: 'produccion',
    nombre: 'Vídeo y fotografía',
    resumen: 'Producción audiovisual con el equipo del medio, para ti o para tus redes.',
    fuerte: 'El mismo equipo que cubre la actualidad de la comarca.',
  },
];

/** Los servicios de una familia, en el orden del catálogo. */
export function serviciosDe(familia: Familia): Servicio[] {
  return SERVICIOS.filter((s) => s.familia === familia);
}

const IDS = new Set(SERVICIOS.map((s) => s.id));

export function esServicio(valor: string): boolean {
  return IDS.has(valor);
}

export function nombreDeServicio(id: string): string | null {
  return SERVICIOS.find((s) => s.id === id)?.nombre ?? null;
}

/* ── Presupuesto orientativo ────────────────────────────────────────────── */

/**
 * Tramos de presupuesto, no un campo libre.
 *
 * Sirve para cualificar antes de la llamada: no se prepara igual una propuesta
 * de marquesina mensual que una campaña de temporada. Y es opcional a
 * propósito —«no lo sé todavía» es una respuesta legítima y muy común en el
 * comercio local—: exigirlo espanta justo al cliente que aún no ha decidido
 * nada, que es la mayoría de los que escriben.
 */
export const PRESUPUESTOS: Array<{ id: string; etiqueta: string }> = [
  { id: 'no-se', etiqueta: 'Todavía no lo sé' },
  { id: 'hasta-150', etiqueta: 'Hasta 150 € al mes' },
  { id: '150-400', etiqueta: 'Entre 150 y 400 € al mes' },
  { id: '400-1000', etiqueta: 'Entre 400 y 1.000 € al mes' },
  { id: 'mas-1000', etiqueta: 'Más de 1.000 € al mes' },
  { id: 'puntual', etiqueta: 'Es una campaña puntual, no mensual' },
];

const PRESUPUESTOS_IDS = new Set(PRESUPUESTOS.map((p) => p.id));

export function esPresupuesto(valor: string): boolean {
  return PRESUPUESTOS_IDS.has(valor);
}

/**
 * El catálogo en texto plano, para dárselo al modelo.
 *
 * El agente responde SOBRE ESTO y sobre nada más. Generándolo desde el mismo
 * array que pinta la página, no hay forma de que hable de un servicio retirado
 * ni de que se invente una medida: si no está aquí, para él no existe.
 */
export function catalogoParaElModelo(): string {
  return FAMILIAS.map((f) => {
    const lineas = serviciosDe(f.id).map((s) => {
      const partes = [`- ${s.nombre}: ${s.resumen}`];
      if (s.donde) partes.push(`  Dónde: ${s.donde}`);
      if (s.medidas) partes.push(`  Medidas: ${s.medidas}`);
      if (s.fuerte) partes.push(`  Ventaja: ${s.fuerte}`);
      return partes.join('\n');
    });
    return `## ${f.titulo}\n${f.descripcion}\n${lineas.join('\n')}`;
  }).join('\n\n');
}
