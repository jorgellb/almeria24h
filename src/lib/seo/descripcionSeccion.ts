/**
 * La descripción para buscadores de una sección que no tiene texto propio.
 *
 * Las categorías del gestor no llevan descripción y la de Rank Math es
 * `%term_description%`, que sale vacía: todas caían en «Todas las noticias de
 * X en Actualidad Almanzora.» (51-70 caracteres, y en la sección Noticias,
 * «Todas las noticias de Noticias»). Esta dice qué es la sección y dónde, y
 * abre con el último titular, como ya hace la portada con su apertura: así
 * cambia con la sección y no es la misma frase en las cuarenta.
 *
 * Si la redacción escribe una descripción en WordPress (la de Rank Math o la
 * de la categoría), manda esa: esto es solo el respaldo.
 */
import { ANCHO_MAXIMO, anchoDeTitulo, MARCA } from './metadatos.ts';

const CASA = 'el periódico del Levante almeriense y el Almanzora, con Radio Actualidad en directo.';

export function descripcionDeSeccion({
  nombre,
  municipio,
  titular,
}: {
  nombre: string;
  municipio: boolean;
  titular: string | null | undefined;
}): string {
  const base =
    nombre === 'Noticias'
      ? 'Las últimas noticias del Levante almeriense y el Almanzora en Actualidad Almanzora, con Radio Actualidad en directo.'
      : municipio
        ? `Las noticias de ${nombre} en Actualidad Almanzora, ${CASA}`
        : `${nombre} en Actualidad Almanzora: lo último de la sección en ${CASA}`;
  const ultimo = titular?.trim();
  return ultimo ? `${ultimo} · ${base}` : base;
}

/*
  EL NOMBRE DE UNA SECCIÓN DE PUEBLO (20-dic). Se llamaba solo «Pulpí», en el
  título y en el encabezado, y quien busca «noticias de Pulpí» o «última hora
  Mojácar» no encontraba esas palabras en ninguna parte: Google enseñaba una
  noticia suelta o la portada (posiciones 14 a 38) y ninguna sección de pueblo.
  Las de tema siguen como estaban. Lo escrito en Rank Math manda siempre (lo
  decide la página).
*/

/** El encabezado (h1): «Noticias de Pulpí»; una de tema, su nombre. */
export function encabezadoDeSeccion({ nombre, municipio }: { nombre: string; municipio: boolean }): string {
  return municipio ? `Noticias de ${nombre}` : nombre;
}

/*
  Las de tema con un título propio, por lo que se busca (20-dic): «almeria
  sucesos» y «sucesos almeria» llegaban, en las posiciones 8 a 10 y casi sin
  clics, a una sección titulada solo «Sucesos». Solo la primera página.
*/
const TITULOS_DE_TEMA: Readonly<Record<string, string>> = {
  sucesos: 'Sucesos en Almería y el Levante',
};

/** El título para buscadores. Si con la marca no cabe en un resultado de escritorio, sin la marca. */
export function tituloDeSeccion({
  nombre,
  municipio,
  slug,
  pagina = 1,
}: {
  nombre: string;
  municipio: boolean;
  slug?: string;
  pagina?: number;
}): string {
  if (pagina > 1) return `${encabezadoDeSeccion({ nombre, municipio })} · página ${pagina} | ${MARCA}`;
  if (!municipio) return `${(slug && TITULOS_DE_TEMA[slug]) || nombre} | ${MARCA}`;
  const propio = `${nombre}: noticias y última hora`;
  const conMarca = `${propio} | ${MARCA}`;
  return anchoDeTitulo(conMarca) <= ANCHO_MAXIMO ? conMarca : propio;
}
