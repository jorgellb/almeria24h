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
 *
 * Las dos primeras siguen valiendo en todas partes. Las otras dos NO rigen ya
 * en el cuerpo de una noticia: ahí va un anuncio por bloque, y el motivo está
 * escrito junto a `REGLAS_ARTICULO`. Siguen valiendo en la portada y en la
 * cascada de sección, donde cada bloque es mucho más alto que un párrafo.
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

/**
 * Cuerpo de una noticia: un anuncio cada tres bloques.
 *
 * CADA TRES DESDE EL 17-DIC (Jorge: «en las noticias vamos a poner la
 * publicidad cada 3 párrafos»). El primero se queda tras el segundo bloque:
 * si esperase al tercero, ocho de las sesenta noticias de la muestra de ese
 * día —casi todas de tres bloques— no llevarían ninguno, por la guarda del
 * final que se explica abajo. Medido con esas sesenta:
 * 174 anuncios con la regla de dos, 127 con ésta, y ninguna noticia sin
 * anuncio. Las entrevistas tienen regla propia: uno cada dos preguntas con sus
 * respuestas (lib/entrevistas.ts).
 *
 * Lo que sigue es la historia de las reglas anteriores.
 *
 * ESTAS REGLAS ERAN OTRAS, y las de antes dejaban media portada sin vender.
 * Estaban pensadas para reportajes largos —`minimoAntes: 3`, `cada: 4`,
 * `minimoDespues: 2`— y la noticia de este diario no lo es. Midiendo ocho
 * piezas publicadas salió una media de CUATRO párrafos, entre tres y siete, y
 * con aquellos números eso significaba esto:
 *
 *     3 párrafos → ningún anuncio      6 párrafos → uno
 *     4 párrafos → ningún anuncio      7 párrafos → uno
 *     5 párrafos → uno
 *
 * O sea que una noticia corriente de tres o cuatro párrafos no llevaba ni un
 * anuncio central. En la muestra, cuatro de ocho piezas no enseñaban ninguno:
 * la guarda de «si el texto es corto, no se mete ninguno» se estaba tragando
 * el caso normal en vez de la excepción.
 *
 * Se probó uno por bloque, y de la lectura salió que era demasiado: la ficha
 * quedaba con más superficie de publicidad que de texto. Ahora va uno cada dos,
 * y el primero después del segundo bloque, no del primero. Eso último recupera
 * la regla de arriba —nunca antes de haber leído algo— que la versión de uno
 * por bloque se saltaba: un banner pegado a la entradilla interrumpe justo
 * cuando el lector decide si la noticia le interesa.
 *
 * Con los tamaños reales de este diario, la regla de cada tres da:
 *
 *     3 bloques → 1 anuncio       7 bloques → 2
 *     4 bloques → 1               8 bloques → 2
 *     5 bloques → 1              10 bloques → 3
 *     6 bloques → 2              14 bloques → 4
 *
 * La guarda del final: un anuncio nunca va detrás del último bloque, porque
 * ahí queda fuera de la lectura empujando al pie.
 *
 * `minimoDespues: 1` es esa guarda, y se conserva por lo dicho.
 */
export const REGLAS_ARTICULO: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 2,
  cada: 3,
  minimoDespues: 1,
};

/*
  LADILLOS. Un anuncio entre el ladillo y el párrafo que encabeza lo deja
  huérfano: el lector ve el rótulo, un banner, y tiene que reconstruir de qué
  hablaba. La redacción los escribe casi siempre como un párrafo corto en
  negrita («EL CONTEXTO: LAS ENMIENDAS RECHAZADAS») y alguna vez como título.
  En las sesenta noticias del 17-dic, siete anuncios caían justo detrás de uno.
*/
const LADILLO_MAXIMO = 120;
const sinEtiquetas = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&[#a-z0-9]+;/gi, 'x').replace(/\s+/g, '');

function esLadillo(bloque: string): boolean {
  if (/^<h[2-4][\s>]/i.test(bloque)) return true;
  if (!/^<p[\s>]/i.test(bloque)) return false;
  const todo = sinEtiquetas(bloque);
  if (todo.length === 0 || todo.length > LADILLO_MAXIMO) return false;
  const enNegrita = [...bloque.matchAll(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => sinEtiquetas(m[2]))
    .join('');
  return enNegrita.length / todo.length >= 0.8;
}

/**
 * Dónde van los anuncios en el cuerpo de una noticia: cada tres bloques
 * (REGLAS_ARTICULO), y el que caería detrás de un ladillo va delante de él.
 *
 * Antes, detrás de un título se quitaba el anuncio; delante del ladillo está
 * en un corte natural del texto y no se pierde.
 */
export function posicionesDeNoticia(bloques: string[]): number[] {
  const posiciones = calcularPosiciones(bloques.length, {
    ...REGLAS_ARTICULO,
    /*
      Sin tope: con tope, `calcularPosiciones` reparte las que caben y el ritmo
      deja de ser uno cada tres.
    */
    maximo: bloques.length,
  }).map((posicion) => {
    // La posición N va DETRÁS del bloque N-1.
    let p = posicion;
    while (p > 1 && esLadillo(bloques[p - 1])) p--;
    return p;
  });
  return [...new Set(posiciones)].filter((p) => !esLadillo(bloques[p - 1]));
}

/**
 * Qué campaña central lleva un hueco: la de su número, empezando por la que
 * marque el giro y volviendo a empezar al acabarlas. -1 si no hay ninguna.
 *
 * EL GIRO EXISTE POR EL TEXTO DE LAS NOTICIAS (17-dic, Jorge: «si, cámbialo»).
 * Sin él, el primer hueco de cada noticia llevaba siempre la primera campaña,
 * el segundo la segunda… y como la noticia corriente tiene dos o tres
 * anuncios, las últimas campañas casi no salían: con las ocho de entonces y
 * la regla de cada tres, en las sesenta últimas noticias la primera salía en
 * las sesenta y la séptima y la octava en ninguna. Con un giro distinto en cada visita, todas salen lo
 * mismo, y dentro de una página ninguna se repite hasta haber salido todas.
 */
export function unidadDelHueco(hueco: number, unidades: number, giro = 0): number {
  if (unidades <= 0) return -1;
  return (hueco + (giro % unidades)) % unidades;
}

/** Portada: bloques de sección, que son mucho más altos que un párrafo. */
export const REGLAS_PORTADA: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 1,
  cada: 1,
  minimoDespues: 1,
};

/*
  Hubo unas reglas propias para el archivo de sección, cuando tenía su propia
  rejilla. Se retiraron cuando las secciones pasaron a montar la maqueta de la
  portada, y vuelven ahora porque las secciones con cascada propia —Agricultura
  la primera— no son ninguna de las dos cosas.
*/

/**
 * Cascada de una sección: filas de titular, más bajas que un bloque de portada.
 *
 * `minimoAntes` sube a tres porque aquí el lector viene de una apertura grande
 * y de un índice de pueblos: metiéndole un anuncio en la primera fila del
 * archivo, lo que interrumpe es justo el momento en que empieza a leer la
 * lista. Y `cada: 3` porque una fila de la cascada mide un tercio que un bloque
 * de portada: con la separación de allí, los anuncios saldrían encadenados.
 */
export const REGLAS_CASCADA: Omit<ReglasColocacion, 'maximo'> = {
  minimoAntes: 3,
  cada: 3,
  minimoDespues: 2,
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
 * Dónde va la publicidad central de la portada.
 *
 * Primero, entre bloques y con las reglas de siempre. Si hay más campañas que
 * sitios entre bloques, se usa también el de detrás del último: en la portada
 * no es el final de la página, porque debajo sigue «El cierre» con el resto
 * de noticias. Hace falta con los ocho huecos del centro llenos, como en la
 * web de siempre: la portada suele tener ocho bloques y, entre ellos, solo
 * siete sitios. Así no se quedaba fuera el octavo anuncio.
 */
export function posicionesDePortada(totalBloques: number, campanas: number): number[] {
  const reglas = { ...REGLAS_PORTADA, maximo: campanas };
  const entreBloques = calcularPosiciones(totalBloques, reglas);
  if (entreBloques.length >= campanas) return entreBloques;
  return calcularPosiciones(totalBloques, { ...reglas, minimoDespues: 0 });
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
