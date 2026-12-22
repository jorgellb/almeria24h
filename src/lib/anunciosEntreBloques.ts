import { repartirCandidatas } from './adPlacement.ts';

/**
 * La publicidad de las secciones que van por bloques y luego un registro por
 * filas (Sucesos y Cultura, 22-dic). Jorge: «respeta el despliegue de la
 * publicidad que sea correcto». Los centrales, en orden entre bloques y por el
 * registro; bajo 1.280 px, los de las bandas intercalados entre las filas en
 * vez de los once seguidos al final. Ninguno se queda sin salir.
 */

export interface EntradaPlanDeAnuncios {
  /** Piezas del bloque que va tras la apertura (Sucesos: las tres destacadas; Cultura: «Lo más reciente»). */
  destacadas: number;
  /** Filas del registro (o archivo) AL CARGAR: las de «mostrar más» no mueven ningún anuncio. */
  filas: number;
  /** Huecos de las bandas con campaña: bajo 1.280 px salen intercalados. */
  laterales: number;
  /** Campañas del carril central. */
  centrales: number;
}

/**
 * Sitio → número de campaña. Los sitios:
 *   - `apertura`    tras la apertura (en Sucesos, con sus «Más recientes»);
 *   - `destacadas`  tras el bloque que la sigue, si lleva piezas;
 *   - `fila:N`      tras la fila N del registro (desde 1).
 * Los mapas van en el orden de la página.
 */
export interface PlanDeAnuncios {
  centro: Map<string, number>;
  /** Solo bajo 1.280 px, donde no caben las bandas. */
  movil: Map<string, number>;
  /** Los que no tienen sitio: van al final del registro, para que ninguno se quede sin salir. */
  centroSobrantes: number[];
  movilSobrantes: number[];
}

/** Antes del primer central del registro, al menos estas filas: tras las destacadas ya va uno. */
const FILAS_ANTES = 3;

function rango(desde: number, hasta: number): number[] {
  return Array.from({ length: Math.max(0, hasta - desde) }, (_, i) => desde + i);
}

export function planDeAnunciosEntreBloques({ destacadas, filas, laterales, centrales }: EntradaPlanDeAnuncios): PlanDeAnuncios {
  /*
    EL CARRIL CENTRAL, en orden: el primero tras la apertura, el segundo tras
    las destacadas, y los demás repartidos por el registro con el reparto de
    siempre (repartirCandidatas): espaciados, y nunca detrás de la última fila,
    que es donde acaba la página y ya no lee nadie. Lo que no cabe, al final.
  */
  const fijos = ['apertura', ...(destacadas > 0 ? ['destacadas'] : [])].slice(0, centrales);
  const enRegistro = repartirCandidatas(rango(FILAS_ANTES, filas), centrales - fijos.length);
  const centro = new Map([...fijos, ...enRegistro.map((f) => `fila:${f}`)].map((sitio, n) => [sitio, n] as const));
  const centroSobrantes = rango(centro.size, centrales);

  /*
    EL MÓVIL. Bajo 1.280 px los anuncios de las bandas salían los once seguidos
    al final, unos 6.500 px de publicidad donde ya casi nadie llega. Ahora van
    EN MEDIO de cada dos centrales del registro —nunca en el mismo hueco, para
    que siempre haya noticia entre anuncio y anuncio— y uno más entre el último
    central y el final. Los que no caben, al final, como antes.
  */
  const posiciones = [0, ...enRegistro]; // 0: el arranque del registro, tras el central de las destacadas.
  const huecos: number[] = [];
  for (let i = 0; i < posiciones.length; i++) {
    const desde = posiciones[i];
    const hasta = i + 1 < posiciones.length ? posiciones[i + 1] : filas;
    const medio = Math.floor((desde + hasta) / 2);
    if (medio > desde && medio < hasta) huecos.push(medio);
  }
  const movil = new Map(huecos.slice(0, laterales).map((f, n) => [`fila:${f}`, n] as const));
  const movilSobrantes = rango(movil.size, laterales);

  return { centro, movil, centroSobrantes, movilSobrantes };
}
