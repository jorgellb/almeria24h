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
