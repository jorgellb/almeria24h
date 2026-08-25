/**
 * Los estilos del bloque de apertura de la portada.
 *
 * Este fichero es el catálogo, y lo comparten tres sitios: el panel lo recorre
 * para pintar el selector, los ajustes lo usan para validar lo que se guarda y
 * la portada lo consulta para saber qué maqueta montar. Teniendo una sola
 * lista, añadir un estilo nuevo es añadir una entrada aquí y su caso en
 * `PortadaApertura.tsx`; no hay una segunda lista que se pueda desincronizar.
 *
 * No importa nada a propósito. Lo lee `ajustesTipos.ts`, que es la frontera
 * entre el panel —una isla de React en el navegador— y el acceso a la base:
 * cualquier importación que arrastrase `pg` hasta aquí dejaría el panel sin
 * montarse, y sin ningún error visible en pantalla.
 *
 * Qué cambia y qué no: SÓLO la maqueta de la apertura —la noticia principal y
 * sus titulares de apoyo—. El resto de la portada (la fila de tres, los
 * bloques de sección, las bandas destacadas y la lista final) no se toca. Es
 * deliberado: lo que el director quiere poder mover es la primera pantalla,
 * que es la que da carácter al diario, y hacerlo sin arriesgar el resto.
 */

export type EstiloPortada =
  | 'clasico'
  | 'cartel'
  | 'mosaico'
  | 'tipografico'
  | 'revista'
  | 'cinta'
  | 'contraste';

export interface DefinicionEstilo {
  id: EstiloPortada;
  /** Cómo se llama en el panel. */
  nombre: string;
  /** Qué hace, en una línea, para quien elige sin ver la portada delante. */
  descripcion: string;
  /** Cuándo conviene: la pista que convierte el catálogo en una decisión. */
  cuando: string;
  /**
   * Cuántos titulares de apoyo aprovecha de verdad.
   *
   * La portada siempre calcula seis. Cada maqueta usa los que le caben sin
   * romperse, y el sobrante se descarta en el propio componente. Se declara
   * aquí para que el panel pueda avisar —«usa 3 de 6»— en vez de que el
   * director descubra en producción que tres titulares desaparecieron.
   */
  apoyos: number;
}

/**
 * El orden importa: es el que ve el director en el panel, y empieza por el que
 * lleva puesto el diario desde siempre. `clasico` es el estilo 0 y el que se
 * usa cuando no hay nada guardado o lo guardado ya no vale.
 */
export const ESTILOS_PORTADA: DefinicionEstilo[] = [
  {
    id: 'clasico',
    nombre: 'Clásico',
    descripcion:
      'La apertura a la izquierda y seis titulares en columna a la derecha, separados por un filete.',
    cuando: 'El de siempre. Máxima densidad: siete noticias en la primera pantalla.',
    apoyos: 6,
  },
  {
    id: 'cartel',
    nombre: 'Cartel',
    descripcion:
      'Foto a sangre ocupando el ancho, con el titular encima sobre un degradado. Tres apoyos debajo.',
    cuando: 'Para un día de una sola noticia grande. Necesita una foto que aguante texto encima.',
    apoyos: 3,
  },
  {
    id: 'mosaico',
    nombre: 'Mosaico',
    descripcion:
      'Mosaico de tres tamaños: apertura grande, una pieza ancha y tres teselas, con el titular sobre cada foto.',
    cuando: 'Cuando hay buenas fotos. Todo entra por la imagen.',
    apoyos: 4,
  },
  {
    id: 'tipografico',
    nombre: 'Tipográfico',
    descripcion:
      'Manda el titular, enorme, con la foto panorámica justo debajo. Entradilla breve y apoyos numerados.',
    cuando: 'Diario de referencia. Sobrio y serio; funciona sin foto buena.',
    apoyos: 6,
  },
  {
    id: 'revista',
    nombre: 'Revista',
    descripcion:
      'Foto a un lado y el texto centrado al otro, con mucho aire. Los apoyos, a dos columnas.',
    cuando: 'Reportaje y tema propio. Respira; es el menos denso de los siete.',
    apoyos: 4,
  },
  {
    id: 'cinta',
    nombre: 'Cinta',
    descripcion:
      'Foto panorámica con el titular en una tarjeta que monta sobre ella, y los apoyos en una tira que se mueve sola.',
    cuando: 'Moderno. El texto va sobre fondo sólido: no necesita una foto que aguante letras encima.',
    apoyos: 6,
  },
  {
    id: 'contraste',
    nombre: 'Contraste',
    descripcion:
      'La apertura dentro de un panel oscuro que corta la página, con la foto sangrando por un lado.',
    cuando: 'Día de portada fuerte. Rompe la lectura y obliga a mirar.',
    apoyos: 4,
  },
];

/** El que manda cuando no hay nada elegido, o lo elegido ya no existe. */
export const ESTILO_POR_DEFECTO: EstiloPortada = 'clasico';

const IDS = new Set<string>(ESTILOS_PORTADA.map((e) => e.id));

/**
 * ¿Es un identificador de estilo de los que hay?
 *
 * Se pregunta en dos momentos distintos y por razones distintas: al guardar,
 * para rechazar lo que no vale; y al pintar, porque un estilo retirado del
 * catálogo puede seguir guardado en la base desde antes. En ese caso la
 * portada cae al clásico en lugar de quedarse sin apertura.
 */
export function esEstiloPortada(valor: string): valor is EstiloPortada {
  return IDS.has(valor);
}

/** El estilo guardado, o el clásico si lo guardado ya no sirve. */
export function estiloValido(valor: string | undefined): EstiloPortada {
  return valor && esEstiloPortada(valor) ? valor : ESTILO_POR_DEFECTO;
}

/** La ficha de un estilo, para el panel. */
export function definicionDe(id: EstiloPortada): DefinicionEstilo {
  return ESTILOS_PORTADA.find((e) => e.id === id) ?? ESTILOS_PORTADA[0];
}
