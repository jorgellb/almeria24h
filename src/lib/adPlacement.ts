/**
 * Dónde se intercala la publicidad.
 *
 * La colocación no es "cada N a ciegas": un anuncio mal puesto molesta al
 * lector y además rinde peor. Las reglas que se aplican:
 *
 *  - Nunca antes de haber leído algo. Un anuncio pegado al titular interrumpe
 *    justo cuando el lector está decidiendo si la noticia le interesa.
 *  - Nunca al final. Un anuncio tras el último párrafo queda fuera de la
 *    lectura y encima empuja al pie.
 *  - Separación mínima entre anuncios, para no encadenarlos.
 *  - Si el texto es corto, no se mete ninguno: en una nota de cuatro párrafos
 *    cualquier inserción parte la lectura por la mitad.
 */

export interface ReglasColocacion {
  /** Bloques que deben leerse antes del primer anuncio. */
  minimoAntes: number;
  /** Separación entre anuncios, en bloques. */
  cada: number;
  /** Bloques que deben quedar después del último anuncio. */
  minimoDespues: number;
  /** Tope de anuncios, normalmente el número de campañas disponibles. */
  maximo: number;
}

/** Cuerpo de una noticia: párrafos seguidos. */
export const REGLAS_ARTICULO: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 3,
  cada: 4,
  minimoDespues: 2,
};

/** Portada: bloques de sección, que son mucho más altos que un párrafo. */
export const REGLAS_PORTADA: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 1,
  cada: 1,
  minimoDespues: 1,
};

/**
 * Archivo de sección: una rejilla de fichas, tres por fila en pantalla ancha.
 *
 * Se cuenta por fichas y no por filas porque la rejilla cambia de ancho —una
 * columna en el móvil, dos en tableta, tres en escritorio— y las cuentas
 * tienen que valer para las tres. Tres fichas es una fila completa arriba y
 * tres pantallas en el móvil: en ambos casos, algo ya leído.
 */
export const REGLAS_SECCION: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 3,
  cada: 6,
  minimoDespues: 3,
};

/**
 * Índices DESPUÉS de los cuales va un anuncio.
 *
 * Devolver posiciones en vez de repartir sobre la marcha permite decidir de
 * antemano si caben y cuántas, y que quien pinta no tenga que llevar cuentas.
 */
export function calcularPosiciones(
  totalBloques: number,
  reglas: ReglasColocacion
): number[] {
  const { minimoAntes, cada, minimoDespues, maximo } = reglas;

  if (maximo <= 0 || cada <= 0) return [];

  // Sin espacio para cumplir las dos guardas, no se coloca nada.
  const ultimaPosible = totalBloques - minimoDespues;
  if (ultimaPosible < minimoAntes) return [];

  const candidatas: number[] = [];
  for (let i = minimoAntes; i <= ultimaPosible; i += cada) {
    candidatas.push(i);
  }

  if (candidatas.length <= maximo) return candidatas;

  /*
    Hay más huecos posibles que campañas. En vez de coger los primeros —que
    dejaría los anuncios apelotonados arriba y la mitad inferior vacía— se
    reparten a lo largo del contenido.

    El primero se mantiene en su sitio: es el más visto, y adelantarlo o
    atrasarlo sólo perdería visibilidad. Los demás se espacian por igual
    entre las candidatas restantes.
  */
  const elegidas = [candidatas[0]];

  /*
    El paso se calcula sobre el total de candidatas dividido entre anuncios, y
    no entre los huecos que quedan. La diferencia importa: repartiendo "entre
    huecos" el último anuncio aterriza siempre en la última posición posible
    —en un texto de 40 párrafos, en el 35— donde ya queda poca gente leyendo.
    Así los anuncios se distribuyen por el cuerpo sin irse al final.
  */
  const paso = candidatas.length / maximo;

  for (let n = 1; n < maximo; n++) {
    const indice = Math.min(candidatas.length - 1, Math.round(n * paso));
    const posicion = candidatas[indice];
    if (!elegidas.includes(posicion)) elegidas.push(posicion);
  }

  return elegidas;
}

/**
 * Trocea el HTML de una entrada en sus bloques de primer nivel.
 *
 * El cuerpo llega saneado con lista blanca, así que es una secuencia plana de
 * <p>, <h2>, <ul>… Se recorre contando apertura y cierre para no partir por
 * dentro de una lista o una cita, que es justo donde un anuncio quedaría mal.
 */
export function dividirEnBloques(html: string): string[] {
  const bloques: string[] = [];
  const regex = /<(\/?)([a-z0-9]+)([^>]*?)(\/?)>/gi;

  let profundidad = 0;
  let inicio = 0;
  let coincidencia: RegExpExecArray | null;

  // Etiquetas que se cierran solas: no alteran la profundidad.
  const vacias = new Set(['br', 'hr', 'img']);

  while ((coincidencia = regex.exec(html)) !== null) {
    const [completa, barra, etiqueta, , autocierre] = coincidencia;
    const nombre = etiqueta.toLowerCase();

    if (vacias.has(nombre) || autocierre === '/') {
      // Un <hr> o una <img> sueltos en la raíz son un bloque por sí mismos.
      if (profundidad === 0) {
        const fin = coincidencia.index + completa.length;
        bloques.push(html.slice(inicio, fin).trim());
        inicio = fin;
      }
      continue;
    }

    if (barra === '/') {
      profundidad--;
      if (profundidad === 0) {
        const fin = coincidencia.index + completa.length;
        bloques.push(html.slice(inicio, fin).trim());
        inicio = fin;
      }
    } else {
      profundidad++;
    }
  }

  // Texto suelto que quede al final, sin envolver.
  const resto = html.slice(inicio).trim();
  if (resto) bloques.push(resto);

  return bloques.filter((b) => b.length > 0);
}
