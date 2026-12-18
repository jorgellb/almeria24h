/**
 * Relacionadas de respaldo, para la noticia en la que la redacción no eligió
 * ninguna.
 *
 * POR QUÉ (plan SEO, 18-dic). Sin relacionadas elegidas, el pie enseñaba «las
 * cuatro últimas del sitio»: 937 noticias enlazaban a las mismas cuatro, que
 * ya están en la portada, y ninguna enlazaba a su archivo. Ahora enseña las
 * ANTERIORES de su sección más concreta —su pueblo o su tema, nunca un cajón
 * como «Noticias»— que más se le parecen. Para el lector son los antecedentes;
 * para un buscador, cada noticia queda enlazada desde las que vinieron
 * después, y el archivo deja de ser un callejón sin salida.
 *
 * Lo elegido a mano en el gestor sigue mandando siempre.
 *
 * Sin dependencias: se prueba suelto (scripts/probar-seo.mjs).
 */

export interface Candidata {
  id: number;
  slug: string;
  titulo: string;
  fecha: string | null;
  categorias: number[];
  imagen: string | null;
}

export interface NoticiaActual {
  id: number;
  titulo: string;
  fecha: string | null;
  categorias: number[];
}

/** Categorías que agrupan de todo y no dicen de qué va una noticia. */
export const CAJONES = new Set(['noticias', 'actualidad', 'comarca', 'pueblos']);

/**
 * De qué categorías se sacan las candidatas: las dos más concretas (las de
 * menos piezas) que no sean un cajón y tengan alguna pieza además de esta.
 */
export function categoriasParaRelacionadas(
  suyas: Array<{ id: number; slug: string; numEntradas?: number | null }>,
  cuantas = 2,
): number[] {
  return suyas
    .filter((c) => !CAJONES.has(c.slug) && (c.numEntradas ?? 0) >= 2)
    .sort((a, b) => (a.numEntradas ?? 0) - (b.numEntradas ?? 0))
    .slice(0, cuantas)
    .map((c) => c.id);
}

/** Palabras que no dicen de qué va un titular. Solo las de cuatro letras o más: las cortas ya se descartan. */
const VACIAS = new Set(
  'para como este esta estos estas sobre entre desde hasta tras ante pero porque cuando donde todo todos toda todas tiene tienen sera puede pueden nuevo nueva nuevos nuevas anos hace otra otro otros mismo misma tambien ayer manana tarde noche dias semana primer primera segundo segunda tres cuatro cinco mucho muchos mas menos'.split(' '),
);

/** Las palabras con contenido de un titular, sin tildes ni mayúsculas. */
function palabras(titulo: string): Set<string> {
  const limpio = titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return new Set(limpio.split(/[^a-zñ]+/).filter((p) => p.length >= 4 && !VACIAS.has(p)));
}

const DIA = 86_400_000;

/**
 * Las `n` relacionadas de una noticia entre sus candidatas.
 *
 * Puntúan las palabras del titular en común (lo que más pesa), las categorías
 * en común y la cercanía en el tiempo (medio punto menos cada tres meses). Van
 * primero las anteriores; las posteriores solo completan si no hay bastantes.
 */
export function elegirRelacionadas(actual: NoticiaActual, candidatas: Candidata[], n = 4): Candidata[] {
  const suyas = palabras(actual.titulo);
  const categorias = new Set(actual.categorias);
  const momento = actual.fecha ? Date.parse(actual.fecha) : Date.now();

  const vistas = new Set<number>([actual.id]);
  const puntuadas = candidatas.flatMap((c) => {
    if (vistas.has(c.id)) return [];
    vistas.add(c.id);
    const cuando = c.fecha ? Date.parse(c.fecha) : 0;
    const enComun = [...palabras(c.titulo)].filter((p) => suyas.has(p)).length;
    const mismasCategorias = c.categorias.filter((id) => categorias.has(id)).length;
    const dias = Math.abs(momento - cuando) / DIA;
    return [{ c, anterior: cuando <= momento, puntos: 3 * enComun + 2 * mismasCategorias - dias / 180 }];
  });

  const porPuntos = (a: { puntos: number }, b: { puntos: number }) => b.puntos - a.puntos;
  const anteriores = puntuadas.filter((p) => p.anterior).sort(porPuntos);
  const posteriores = puntuadas.filter((p) => !p.anterior).sort(porPuntos);
  return [...anteriores, ...posteriores].slice(0, n).map((p) => p.c);
}
