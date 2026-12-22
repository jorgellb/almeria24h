import { anioMesDe } from './format.ts';

/**
 * Agricultura: campo y agua (rediseño del 22-dic).
 *
 * Lo que la maqueta necesita saber de las piezas y que no es maqueta: cómo se
 * reparten entre la portada, «Lo más reciente» y el archivo; qué ASUNTOS del
 * agua se repiten en los titulares; qué piezas quedan con un filtro puesto, y
 * dónde cae cada una en la línea de tiempo de su asunto.
 */

/** Las que van en «Lo más reciente», tras la portada. */
export const RECIENTES = 4;

export function repartoDeAgricultura<T>(piezas: readonly T[]): { portada: T | undefined; recientes: T[]; archivo: T[] } {
  return {
    portada: piezas[0],
    recientes: piezas.slice(1, 1 + RECIENTES),
    archivo: piezas.slice(1 + RECIENTES),
  };
}

/* ── Los asuntos del agua ──────────────────────────────────────────────── */

/**
 * Los pleitos del agua que la sección lleva años contando, cada uno con la
 * prueba que lo reconoce EN EL TITULAR.
 *
 * Solo el titular, y no la entradilla, a propósito: la entradilla nombra el
 * Tajo de pasada en piezas que van de otra cosa —la de Acuamed y la
 * desaladora Bajo Almanzora II lo hace—, y un índice que cuela piezas ajenas
 * deja de servir. Leídos los 71 titulares del 22-dic, las 27 que reconocen
 * estas pruebas son todas de su asunto, y ninguna de otro.
 *
 * Con la misma cautela, cada prueba es estrecha:
 *   - el Tajo, con mayúscula: «volver al tajo» es ir a trabajar;
 *   - la desaladora, solo «de la vergüenza», que es como la llama el diario a
 *     la de Cuevas: la Bajo Almanzora II y la de Águilas son otras;
 *   - los pozos, solo los de Antas —el caso de la sobreexplotación—: unos
 *     pozos nuevos en Huércal Overa no son ese asunto.
 */
interface DefinicionDeAsunto {
  clave: string;
  nombre: string;
  /** `llano`: el titular sin tildes y en minúsculas. `pueblos`: los slugs de sus pueblos. */
  prueba: (titular: string, llano: string, pueblos: readonly string[]) => boolean;
}

const DEFINICIONES: readonly DefinicionDeAsunto[] = [
  {
    clave: 'trasvase-tajo',
    nombre: 'Trasvase Tajo-Segura',
    prueba: (titular) => /\bTajo\b|\bTAJO\b/.test(titular),
  },
  {
    clave: 'desaladora-verguenza',
    nombre: 'La desaladora de la vergüenza',
    prueba: (_, llano) => /desaladora de la\W*verguenza/.test(llano),
  },
  {
    clave: 'pozos-antas',
    nombre: 'Los pozos de Antas',
    prueba: (_, llano, pueblos) => /\bpozos?\b/.test(llano) && (/\b(antas|jauro)\b/.test(llano) || pueblos.includes('antas')),
  },
  {
    clave: 'negratin',
    nombre: 'El trasvase del Negratín',
    prueba: (_, llano) => /\bnegratin\b/.test(llano),
  },
  {
    clave: 'bajo-almanzora-ii',
    nombre: 'La desaladora Bajo Almanzora II',
    prueba: (_, llano) => /\bbajo almanzora ii\b/.test(llano),
  },
];

/** Por debajo de esto no es un asunto que se repita, es una pieza suelta. */
export const MINIMO_POR_ASUNTO = 3;

const llano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface ConTitular {
  title: string;
  publishedAt: string;
}

export interface Asunto<T> {
  clave: string;
  nombre: string;
  /** En el orden en que llegan, que es el de la redacción. */
  piezas: T[];
}

function esDelAsunto<T extends ConTitular>(d: DefinicionDeAsunto, p: T, pueblosDe: (p: T) => readonly string[]): boolean {
  return d.prueba(p.title, llano(p.title), pueblosDe(p));
}

/**
 * Los asuntos con piezas suficientes, del que más tiene al que menos y, a
 * igualdad, el que se movió más tarde antes. Se cuentan sobre TODAS las
 * piezas que se le den: la página manda el archivo entero (ARCHIVO_ENTERO en
 * la página de sección), así que el número es el de la sección.
 */
export function asuntosDe<T extends ConTitular>(piezas: readonly T[], pueblosDe: (p: T) => readonly string[]): Asunto<T>[] {
  const ultima = (a: Asunto<T>) => a.piezas.reduce((max, p) => (p.publishedAt > max ? p.publishedAt : max), '');
  return DEFINICIONES.map((d) => ({ clave: d.clave, nombre: d.nombre, piezas: piezas.filter((p) => esDelAsunto(d, p, pueblosDe)) }))
    .filter((a) => a.piezas.length >= MINIMO_POR_ASUNTO)
    .sort((a, b) => b.piezas.length - a.piezas.length || (ultima(b) > ultima(a) ? 1 : ultima(b) < ultima(a) ? -1 : 0));
}

/** Lo que el lector elige: un asunto o un pueblo, o nada. */
export type Filtro = { tipo: 'asunto' | 'pueblo'; clave: string } | null;

/** Las piezas que deja pasar el filtro, de TODAS: también las de la portada y lo más reciente. */
export function piezasDelFiltro<T extends ConTitular>(
  piezas: readonly T[],
  filtro: Filtro,
  pueblosDe: (p: T) => readonly string[]
): T[] {
  if (!filtro) return [...piezas];
  if (filtro.tipo === 'pueblo') return piezas.filter((p) => pueblosDe(p).includes(filtro.clave));
  const d = DEFINICIONES.find((x) => x.clave === filtro.clave);
  return d ? piezas.filter((p) => esDelAsunto(d, p, pueblosDe)) : [];
}

/* ── La línea de tiempo ────────────────────────────────────────────────── */

const indiceDeMes = (anioMes: string) => Number(anioMes.slice(0, 4)) * 12 + Number(anioMes.slice(5, 7)) - 1;

/**
 * Dónde cae cada pieza de un asunto en los últimos `meses` meses hasta `fin`
 * ('AAAA-MM', el mes de la pieza más reciente de la sección).
 *
 * Es la idea de toda la sección vista de un golpe: estos asuntos son pleitos
 * largos, y lo que dicen sus marcas es CUÁNDO volvieron a salir —en racimos,
 * con meses de silencio entre medias—. La escala es la misma para todos los
 * asuntos, para que se puedan comparar uno con otro.
 *
 * `marcas`: de 0 a 1, cada pieza en el centro de su mes. `anteriores`: las que
 * caen antes del tramo, que se cuentan y no se pintan. `anios`: dónde empieza
 * cada año dentro del tramo. El mes, en la hora de Madrid.
 */
export function lineaDeTiempo(
  fechas: readonly string[],
  fin: string,
  meses = 24
): { marcas: number[]; anteriores: number; anios: { anio: string; donde: number }[] } {
  const ultimo = indiceDeMes(fin);
  const primero = ultimo - meses + 1;
  const marcas: number[] = [];
  let anteriores = 0;
  for (const f of fechas) {
    const i = Math.min(indiceDeMes(anioMesDe(f)), ultimo);
    if (i < primero) anteriores++;
    else marcas.push((i - primero + 0.5) / meses);
  }
  const anios: { anio: string; donde: number }[] = [];
  for (let i = primero; i <= ultimo; i++) {
    if (i % 12 === 0) anios.push({ anio: String(i / 12), donde: (i - primero) / meses });
  }
  return { marcas, anteriores, anios };
}
