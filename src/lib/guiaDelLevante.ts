import { anioMesDe } from './format.ts';
import { MUNICIPIOS_LEVANTE, type MunicipioMapa } from '../data/levante.ts';

/**
 * Turismo (/seccion/turismo), rediseño del 22-dic: la guía del Levante.
 *
 * Leída entera, la sección no va de «cuándo» sino de DÓNDE —de sus sesenta y
 * nueve piezas, sesenta y siete llevan pueblo y todas traen foto— y de EN QUÉ
 * ÉPOCA: veintidós de la primavera de 2026 (la Semana Santa, las banderas
 * azules), trece del verano (la ocupación), casi nada en otoño. Por eso el
 * mapa de la comarca hace de índice y el archivo va por temporadas.
 */

/** La postal y las cuatro de «Lo más reciente». */
export const RECIENTES = 4;

export function repartoDeTurismo<T>(piezas: readonly T[]): { portada: T | undefined; recientes: T[]; archivo: T[] } {
  return { portada: piezas[0], recientes: piezas.slice(1, 1 + RECIENTES), archivo: piezas.slice(1 + RECIENTES) };
}

/* ── Las temporadas ────────────────────────────────────────────────────── */

export type NombreDeTemporada = 'Primavera' | 'Verano' | 'Otoño' | 'Invierno';

export interface Temporada {
  /** Ordenable: «2026-1» es el verano de 2026; el invierno es del año en que empieza. */
  clave: string;
  nombre: NombreDeTemporada;
  /** «2026», o «2026-2027» para el invierno, que cruza el año. */
  anios: string;
}

const NOMBRES: NombreDeTemporada[] = ['Primavera', 'Verano', 'Otoño', 'Invierno'];

/**
 * Las de calendario turístico, no las astronómicas: la primavera de marzo a
 * mayo (la Semana Santa cae siempre dentro), el verano de junio a agosto, el
 * otoño de septiembre a noviembre y el invierno de diciembre a febrero. En
 * hora de Madrid: una pieza del 31 de mayo a las once de la noche, hora
 * universal, ya es de junio.
 */
export function temporadaDe(iso: string): Temporada {
  const [anio, mes] = anioMesDe(iso).split('-').map(Number);
  const orden = mes === 12 || mes <= 2 ? 3 : Math.floor((mes - 3) / 3);
  const empieza = mes <= 2 ? anio - 1 : anio;
  return {
    clave: `${empieza}-${orden}`,
    nombre: NOMBRES[orden],
    anios: orden === 3 ? `${empieza}-${empieza + 1}` : String(empieza),
  };
}

/* ── Los destinos ──────────────────────────────────────────────────────── */

export interface Destino {
  slug: string;
  nombre: string;
  cuenta: number;
}

/**
 * Los pueblos de la sección con sus piezas, del que más tiene al que menos y,
 * a igualdad, por nombre, como en una guía. Una pieza de Garrucha y Vera
 * cuenta en los dos: quien busca Garrucha la quiere ver.
 */
export function destinosDe<T>(piezas: readonly T[], pueblosDe: (p: T) => readonly { slug: string; nombre: string }[]): Destino[] {
  const cuenta = new Map<string, Destino>();
  for (const p of piezas) {
    for (const { slug, nombre } of pueblosDe(p)) {
      const d = cuenta.get(slug) ?? { slug, nombre, cuenta: 0 };
      d.cuenta += 1;
      cuenta.set(slug, d);
    }
  }
  return [...cuenta.values()].sort((a, b) => b.cuenta - a.cuenta || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Las piezas de un destino, de todas las de la sección y en el orden en que llegan. */
export function piezasDelDestino<T>(piezas: readonly T[], slug: string, slugsDe: (p: T) => readonly string[]): T[] {
  return piezas.filter((p) => slugsDe(p).includes(slug));
}

/* ── El mapa ───────────────────────────────────────────────────────────── */

/**
 * El recorte del lienzo de `data/levante.ts` (mil por 1.214) que se ve: la
 * comarca y el mar, sin el norte de Murcia ni el oeste de los Filabres. Llega
 * de Taberno, arriba, a Carboneras, abajo, para que quepa el círculo de
 * cualquiera de los catorce municipios el día que salga una pieza suya.
 */
export const ENCUADRE = { x: 140, y: 110, ancho: 740, alto: 980 } as const;

export type Rotulo = 'derecha' | 'izquierda' | 'abajo';

export interface Pin extends Destino {
  /** Código INE del municipio. */
  codigo: string;
  /** Centro del círculo, en tanto por ciento del ancho y del alto del mapa. */
  x: number;
  y: number;
  /** En píxeles del móvil; en pantallas anchas la hoja de estilos lo agranda. */
  diametro: number;
  rotulo: Rotulo;
}

/**
 * Dónde va cada círculo y hacia dónde su nombre. Por defecto, en el punto
 * donde el término es más ancho y con el nombre debajo. Las excepciones son
 * las de la costa, que quedan muy juntas: Garrucha y Mojácar van en su núcleo
 * y con el nombre hacia el mar, y así Vera, Garrucha y Mojácar no se pisan en
 * un móvil de 390 píxeles (lo comprueba scripts/probar-turismo.mjs).
 */
const ANCLAS: Record<string, { punto: 'nucleo' | 'polo'; rotulo: Rotulo }> = {
  vera: { punto: 'polo', rotulo: 'derecha' },
  garrucha: { punto: 'nucleo', rotulo: 'derecha' },
  mojacar: { punto: 'nucleo', rotulo: 'derecha' },
  bedar: { punto: 'polo', rotulo: 'izquierda' },
  'los-gallardos': { punto: 'nucleo', rotulo: 'abajo' },
};

/** «Huércal-Overa» → «huercal-overa»: el slug de su categoría en el gestor. */
export const slugDelMunicipio = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

const POR_SLUG = new Map<string, MunicipioMapa>(MUNICIPIOS_LEVANTE.map((m) => [slugDelMunicipio(m.nombre), m]));

/** El municipio del mapa de un destino; la Mancomunidad no es un sitio y no tiene. */
export const municipioDelMapa = (slug: string) => POR_SLUG.get(slug);

/**
 * El tamaño del círculo: de 22 píxeles —lo mínimo que se toca con el dedo—
 * a 48 los veintitrés de Vera, por la raíz cuadrada de las piezas, que es
 * como el ojo compara superficies.
 */
export const diametroDelPin = (cuenta: number) => Math.round(22 + 5.5 * Math.sqrt(Math.max(0, cuenta - 1)));

export function pinesDelMapa(destinos: readonly Destino[]): Pin[] {
  return destinos.flatMap((d) => {
    const m = municipioDelMapa(d.slug);
    if (!m) return [];
    const ancla = ANCLAS[d.slug] ?? { punto: 'polo', rotulo: 'abajo' };
    const { x, y } = ancla.punto === 'nucleo' ? m.nucleo : { x: m.cx, y: m.cy };
    return [
      {
        ...d,
        codigo: m.codigo,
        x: ((x - ENCUADRE.x) / ENCUADRE.ancho) * 100,
        y: ((y - ENCUADRE.y) / ENCUADRE.alto) * 100,
        diametro: diametroDelPin(d.cuenta),
        rotulo: ancla.rotulo,
      },
    ];
  });
}
