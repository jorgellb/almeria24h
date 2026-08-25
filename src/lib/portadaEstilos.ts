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
   *
   * HOY LAS SIETE USAN LAS SEIS, así que ese aviso no aparece en ninguna. Se
   * mantiene el mecanismo a propósito: llegaron aquí porque cuatro maquetas se
   * dejaban titulares por el camino sin decirlo, y quitarlo ahora significa que
   * el próximo estilo que no quepa volvería a perderlos en silencio.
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
      'Foto a sangre ocupando el ancho, con el titular encima sobre un degradado. Seis apoyos en dos filas.',
    cuando: 'Para un día de una sola noticia grande. Necesita una foto que aguante texto encima.',
    apoyos: 6,
  },
  {
    id: 'mosaico',
    nombre: 'Mosaico',
    descripcion:
      'Retícula tipo bento: apertura grande, dos piezas altas al lado y cuatro teselas debajo. Todo con el titular sobre la foto.',
    cuando: 'Cuando hay buenas fotos. Todo entra por la imagen.',
    apoyos: 6,
  },
  {
    id: 'tipografico',
    nombre: 'Tipográfico',
    descripcion:
      'Titular enorme sobre una foto grande, sin más texto. Los seis apoyos van numerados debajo.',
    cuando: 'Diario de referencia. Sobrio y serio; funciona sin foto buena.',
    apoyos: 6,
  },
  {
    id: 'revista',
    nombre: 'Revista',
    descripcion:
      'Foto a un lado y el texto centrado al otro, con mucho aire. Los apoyos, a dos columnas.',
    cuando: 'Reportaje y tema propio. Respira; es el menos denso de los siete.',
    apoyos: 6,
  },
  {
    id: 'cinta',
    nombre: 'Cinta',
    descripcion:
      'Foto panorámica con el titular solo, en una tarjeta que monta sobre ella. Los apoyos, en una tira que se mueve sola.',
    cuando: 'Moderno. El texto va sobre fondo sólido: no necesita una foto que aguante letras encima.',
    apoyos: 6,
  },
  {
    id: 'contraste',
    nombre: 'Contraste',
    descripcion:
      'La apertura dentro de un panel oscuro que corta la página, con la foto sangrando por un lado.',
    cuando: 'Día de portada fuerte. Rompe la lectura y obliga a mirar.',
    apoyos: 6,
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

/* ── El color del estilo «Contraste» ────────────────────────────────────── */

/** El negro de siempre: zinc-950, el mismo del tema oscuro del diario. */
export const COLOR_CONTRASTE_POR_DEFECTO = '#09090b';

/**
 * Colores propuestos en el panel.
 *
 * No es una lista cerrada —se puede escribir cualquiera— pero sí la que evita
 * el error más probable: elegir un color a ojo en la rueda y acabar con un
 * fondo que pelea con el rojo de la marca o que deja el diario con aire de
 * folleto. Todos éstos son oscuros y sobrios, que es lo que este estilo pide.
 */
export const COLORES_CONTRASTE: Array<{ hex: string; nombre: string }> = [
  { hex: '#09090b', nombre: 'Negro' },
  { hex: '#1c1917', nombre: 'Tierra' },
  { hex: '#0c1a2b', nombre: 'Azul noche' },
  { hex: '#14251c', nombre: 'Verde bosque' },
  { hex: '#2a1215', nombre: 'Granate' },
  { hex: '#1e1b3a', nombre: 'Berenjena' },
];

/** ¿Es un color en forma `#rrggbb`? */
export function esColorValido(valor: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(valor.trim());
}

/** El color guardado, o el negro de siempre si lo guardado no sirve. */
export function colorValido(valor: string | undefined): string {
  return valor && esColorValido(valor) ? valor.trim().toLowerCase() : COLOR_CONTRASTE_POR_DEFECTO;
}

/**
 * ¿Hace falta escribir en oscuro sobre este fondo?
 *
 * El estilo «Contraste» nació con el panel negro y el texto blanco escrito a
 * mano. Desde que el color lo elige el director, ese blanco es una bomba de
 * relojería: basta con que alguien elija un beige o un amarillo para que el
 * titular del día quede ilegible en la portada, y desde el panel —donde la
 * miniatura es un dibujo— no se vería venir.
 *
 * Se calcula la luminancia relativa que define la WCAG: se deshace la curva
 * de sRGB y se pesa cada canal según lo que aporta a la sensación de brillo
 * —el verde mucho, el azul poco—. Un simple promedio de R, G y B daría por
 * oscuro un azul saturado que en realidad admite texto blanco de sobra.
 *
 * El umbral en 0,19 sale del contraste mínimo de 4,5:1 que exige la norma para
 * texto corriente: por encima de ahí, el blanco sobre ese fondo se queda corto
 * y hay que pasar a tinta oscura.
 */
export function pideTextoOscuro(hex: string): boolean {
  const limpio = colorValido(hex).slice(1);
  const canal = (desde: number) => {
    const v = parseInt(limpio.slice(desde, desde + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminancia = 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4);
  return luminancia > 0.19;
}
