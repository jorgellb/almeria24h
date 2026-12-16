/**
 * Los catorce términos municipales del mapa del Levante almeriense, y de cuál
 * de ellos es una noticia.
 *
 * Son los mismos catorce del mapa del tiempo (src/data/levante.ts). No se dice
 * en ningún sitio que sean «los municipios de la Mancomunidad»: las fuentes
 * públicas no coinciden en la lista de socios (el 16-dic unas daban trece, con
 * Lubrín o con Taberno según cuál), así que el mapa enseña el territorio y no
 * afirma una pertenencia.
 *
 * Sin importaciones: lo usan la isla de la portada en el navegador, el servidor
 * y la prueba con Node (scripts/probar-pueblos.mjs) tal cual.
 */

export interface PuebloLevante {
  /** El de su categoría en WordPress y su página /seccion/{slug}. */
  slug: string;
  nombre: string;
  /**
   * Si tiene categoría en WordPress y por tanto página propia. Sorbas y
   * Taberno no la tenían el 16-dic-2026: si se crean, basta con cambiarlo aquí.
   */
  conSeccion: boolean;
}

/** Minúsculas, sin tildes y con guiones: «Huércal-Overa» → «huercal-overa». */
export function slugPueblo(nombre: string): string {
  return sinTildes(nombre).toLowerCase().trim().replace(/[\s-]+/g, '-');
}

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const NOMBRES: Array<[string, boolean]> = [
  ['Antas', true],
  ['Bédar', true],
  ['Carboneras', true],
  ['Cuevas del Almanzora', true],
  ['Garrucha', true],
  ['Huércal-Overa', true],
  ['Los Gallardos', true],
  ['Lubrín', true],
  ['Mojácar', true],
  ['Pulpí', true],
  ['Sorbas', false],
  ['Taberno', false],
  ['Turre', true],
  ['Vera', true],
];

export const PUEBLOS_LEVANTE: PuebloLevante[] = NOMBRES.map(([nombre, conSeccion]) => ({
  slug: slugPueblo(nombre),
  nombre,
  conSeccion,
}));

export const PUEBLO_POR_SLUG = new Map(PUEBLOS_LEVANTE.map((p) => [p.slug, p]));

/**
 * Pedanías que salen en los titulares con su nombre y no con el del
 * municipio. Solo las que ya han salido en la banda: la lista no pretende ser
 * un nomenclátor.
 */
const PEDANIAS: Array<[string, string]> = [
  ['Villaricos', 'cuevas-del-almanzora'],
  ['Palomares', 'cuevas-del-almanzora'],
];

/*
  Qué se busca en el titular. Se compara sin tildes pero respetando mayúsculas:
  un pueblo se escribe con mayúscula y así «a la vera del río» no es Vera. El
  guion y el espacio valen igual («Huércal Overa» también es Huércal-Overa).
*/
const BUSCADORES: Array<{ slug: string; patron: RegExp }> = [
  ...PUEBLOS_LEVANTE.map((p) => [p.nombre, p.slug] as const),
  ...PEDANIAS.map(([nombre, slug]) => [nombre, slug] as const),
].map(([nombre, slug]) => ({
  slug,
  patron: new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${sinTildes(nombre).replace(/[\s-]+/g, '[\\s-]+')}(?=$|[^\\p{L}\\p{N}])`,
    'u'
  ),
}));

/** Dónde nombra el titular a cada pueblo, del primero al último. */
function nombradosEn(titulo: string): string[] {
  const texto = sinTildes(titulo);
  return BUSCADORES.map(({ slug, patron }) => ({ slug, en: texto.search(patron) }))
    .filter((b) => b.en >= 0)
    .sort((a, b) => a.en - b.en)
    .map((b) => b.slug);
}

/**
 * De qué pueblo del Levante es una noticia, o `null` si de ninguno en concreto.
 *
 * Manda la categoría del pueblo, que la pone la redacción. Si hay varias, la
 * que el titular nombra antes; si no nombra ninguna, la primera. Sin categoría
 * de pueblo, el primero que nombre el titular.
 */
export function puebloDe(titulo: string, categorias: readonly string[] = []): string | null {
  const enCategorias = categorias.filter((c) => PUEBLO_POR_SLUG.has(c));
  const enTitular = nombradosEn(titulo ?? '');

  if (enCategorias.length === 1) return enCategorias[0];
  if (enCategorias.length > 1) return enTitular.find((s) => enCategorias.includes(s)) ?? enCategorias[0];
  return enTitular[0] ?? null;
}
