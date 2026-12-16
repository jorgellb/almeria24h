/**
 * Lo que la página del tiempo calcula por su cuenta, sin preguntar a nadie:
 * cómo se llama el viento, cuándo sale el sol, en qué fase está la luna, qué
 * cielo manda en la comarca y qué dibujo le toca a cada cielo.
 *
 * Sin importaciones: lo usan la isla de React y las pruebas tal cual.
 */

/* ------------------------------------------------------------------ */
/* El viento                                                            */
/* ------------------------------------------------------------------ */

/*
  Los nombres de la rosa de los vientos del Mediterráneo, que son los que se
  usan en esta costa: aquí nadie dice «viento del este», dice que hay levante.
  Van por el lado de DONDE VIENE el viento, como el dato de MET.
*/
const VIENTOS = [
  { nombre: 'tramontana', rumbo: 'N' },
  { nombre: 'gregal', rumbo: 'NE' },
  { nombre: 'levante', rumbo: 'E' },
  { nombre: 'siroco', rumbo: 'SE' },
  { nombre: 'mediodía', rumbo: 'S' },
  { nombre: 'lebeche', rumbo: 'SO' },
  { nombre: 'poniente', rumbo: 'O' },
  { nombre: 'mistral', rumbo: 'NO' },
] as const;

export type VientoLocal = (typeof VIENTOS)[number];

export function vientoLocal(grados: number | null | undefined): VientoLocal | null {
  if (grados == null || !Number.isFinite(grados)) return null;
  return VIENTOS[Math.round((((grados % 360) + 360) % 360) / 45) % 8];
}

/** La fuerza del viento con las palabras de los avisos de AEMET. */
export function fuerzaViento(kmh: number): string {
  if (kmh < 5) return 'en calma';
  if (kmh <= 20) return 'flojo';
  if (kmh <= 40) return 'moderado';
  if (kmh <= 70) return 'fuerte';
  if (kmh <= 120) return 'muy fuerte';
  return 'huracanado';
}

/**
 * El viento de toda la comarca: la media de los vientos de cada municipio
 * sumados como flechas. Sumar grados no vale: la media de 350° y 10° sería el
 * sur. La velocidad que se da es la media de las velocidades, no el largo de
 * la flecha suma, que mengua cuando los vientos no coinciden.
 */
export function vientoMedio(
  vientos: Array<{ kmh: number | null | undefined; grados: number | null | undefined }>
): { kmh: number; grados: number } | null {
  const validos = vientos.filter(
    (v): v is { kmh: number; grados: number } => v.kmh != null && v.grados != null && Number.isFinite(v.kmh) && Number.isFinite(v.grados)
  );
  if (validos.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const v of validos) {
    const r = (v.grados * Math.PI) / 180;
    x += v.kmh * Math.sin(r);
    y += v.kmh * Math.cos(r);
  }
  const grados = Math.round((((Math.atan2(x, y) * 180) / Math.PI) % 360 + 360) % 360) % 360;
  const kmh = Math.round(validos.reduce((s, v) => s + v.kmh, 0) / validos.length);
  return { kmh, grados };
}

/* ------------------------------------------------------------------ */
/* El sol y la luna                                                     */
/* ------------------------------------------------------------------ */

const RAD = Math.PI / 180;
const DIA_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLICUIDAD = RAD * 23.4397;

const aJuliano = (ms: number) => ms / DIA_MS - 0.5 + J1970;
const deJuliano = (j: number) => (j + 0.5 - J1970) * DIA_MS;

/**
 * Salida y puesta del sol del día de `instante`, con la ecuación del orto de
 * siempre: anomalía media, longitud eclíptica, declinación y ángulo horario
 * para el sol a −0,833° (el borde de arriba, con la refracción). Da el minuto
 * con un error de uno o dos, que para enseñarlo sobra.
 */
export function solDelDia(instante: number, lat: number, lon: number): { salida: number; puesta: number; mediodia: number } {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = aJuliano(instante) - J2000;
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const transito = (h: number) => 0.0009 + (h + lw) / (2 * Math.PI) + n;
  const ds = transito(0);
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(OBLICUIDAD) * Math.sin(L));
  const jMediodia = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const w = Math.acos((Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
  const jPuesta = J2000 + transito(w) + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const jSalida = jMediodia - (jPuesta - jMediodia);
  return { salida: deJuliano(jSalida), puesta: deJuliano(jPuesta), mediodia: deJuliano(jMediodia) };
}

/**
 * Si en un instante el sol está bajo el horizonte. MET marca de noche los
 * símbolos que tienen dos versiones, pero la niebla o el cielo cubierto no las
 * tienen, y por el símbolo no se sabría.
 */
export function esDeNoche(instante: number, lat: number, lon: number): boolean {
  const { salida, puesta } = solDelDia(instante, lat, lon);
  return instante < salida || instante >= puesta;
}

/** Un mes lunar medio, en días, y una luna nueva conocida: 6 de enero de 2000, 18:14 UTC. */
const MES_LUNAR = 29.530588853;
const LUNA_NUEVA_2000 = 2451550.26;

/**
 * La fase de la luna con el mes lunar medio. Se desvía unas horas de la fase
 * exacta, que no se ve en un dibujo de treinta píxeles.
 *
 * `fraccion` va de 0 (nueva) a 0,5 (llena) y de vuelta a 1.
 */
export function faseLunar(instante: number): { fraccion: number; iluminada: number; nombre: string } {
  const ciclos = (aJuliano(instante) - LUNA_NUEVA_2000) / MES_LUNAR;
  const fraccion = ciclos - Math.floor(ciclos);
  const iluminada = (1 - Math.cos(2 * Math.PI * fraccion)) / 2;
  const nombre =
    fraccion < 0.03 || fraccion > 0.97 ? 'Luna nueva'
    : fraccion < 0.22 ? 'Creciente'
    : fraccion < 0.28 ? 'Cuarto creciente'
    : fraccion < 0.47 ? 'Gibosa creciente'
    : fraccion < 0.53 ? 'Luna llena'
    : fraccion < 0.72 ? 'Gibosa menguante'
    : fraccion < 0.78 ? 'Cuarto menguante'
    : 'Menguante';
  return { fraccion, iluminada, nombre };
}

/* ------------------------------------------------------------------ */
/* La comarca de un vistazo                                             */
/* ------------------------------------------------------------------ */

type Familia = 'sol' | 'nubes' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla';

const CIELO_DE: Record<Familia, string> = {
  sol: 'Sol',
  nubes: 'Nubes',
  lluvia: 'Lluvia',
  tormenta: 'Tormenta',
  nieve: 'Nieve',
  niebla: 'Niebla',
};

const lista = (nombres: string[]) =>
  nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;

/**
 * El cielo que manda y los dos extremos de temperatura.
 *
 * Si llueve, nieva o hay tormenta en pocos sitios, se dicen esos sitios: en
 * una comarca seca lo que importa es DÓNDE cae. Si no, el cielo más repetido,
 * en «toda» o «casi toda» la comarca.
 */
export function resumenComarca(
  filas: Array<{ nombre: string; temperatura: number | null; icono: Familia | string }>,
  { noche = false }: { noche?: boolean } = {}
): { cielo: string; frio: { nombre: string; temperatura: number }; calor: { nombre: string; temperatura: number } } | null {
  const conDato = filas.filter((f): f is { nombre: string; temperatura: number; icono: Familia } => f.temperatura != null);
  if (conDato.length === 0) return null;

  let cielo: string;
  const cae = (['tormenta', 'nieve', 'lluvia'] as const).find((familia) => conDato.some((f) => f.icono === familia));
  const donde = cae ? conDato.filter((f) => f.icono === cae).map((f) => f.nombre) : [];
  if (cae && donde.length <= 3) {
    cielo = `${CIELO_DE[cae]} en ${lista(donde)}`;
  } else {
    const cuenta = new Map<string, number>();
    for (const f of conDato) cuenta.set(f.icono, (cuenta.get(f.icono) ?? 0) + 1);
    const [familia, veces] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
    // De noche no hay sol que valga: el mismo cielo es «despejado».
    const nombre = familia === 'sol' && noche ? 'Cielo despejado' : (CIELO_DE[familia as Familia] ?? 'Cielo variable');
    cielo =
      veces === conDato.length ? `${nombre} en toda la comarca`
      : veces / conDato.length >= 0.6 ? `${nombre} en casi toda la comarca`
      : `${nombre} en buena parte de la comarca`;
  }

  const ordenadas = [...conDato].sort((a, b) => a.temperatura - b.temperatura);
  const frio = ordenadas[0];
  const calor = ordenadas.at(-1)!;
  return {
    cielo,
    frio: { nombre: frio.nombre, temperatura: frio.temperatura },
    calor: { nombre: calor.nombre, temperatura: calor.temperatura },
  };
}

/* ------------------------------------------------------------------ */
/* El dibujo de cada cielo                                              */
/* ------------------------------------------------------------------ */

export type Glifo =
  | 'despejado'
  | 'pocasNubes'
  | 'entreNubes'
  | 'nuboso'
  | 'niebla'
  | 'llovizna'
  | 'chubascos'
  | 'lluvia'
  | 'tormenta'
  | 'nieve';

const POR_FAMILIA: Record<string, Glifo> = {
  sol: 'despejado',
  nubes: 'nuboso',
  lluvia: 'lluvia',
  tormenta: 'tormenta',
  nieve: 'nieve',
  niebla: 'niebla',
};

/**
 * Qué dibujo le toca a un cielo. El símbolo de MET afina (no es lo mismo «poco
 * nuboso» que «nuboso», ni un chubasco con claros que un día de lluvia); si no
 * llega, basta la familia.
 */
export function glifoDe(simbolo: string | null | undefined, icono: string | null | undefined): Glifo {
  const s = simbolo ?? '';
  if (/thunder/.test(s)) return 'tormenta';
  if (/snow|sleet/.test(s)) return 'nieve';
  if (s === 'clearsky') return 'despejado';
  if (s === 'fair') return 'pocasNubes';
  if (s === 'partlycloudy') return 'entreNubes';
  if (s === 'cloudy') return 'nuboso';
  if (s === 'fog') return 'niebla';
  if (/showers/.test(s)) return 'chubascos';
  if (s === 'lightrain') return 'llovizna';
  if (/rain/.test(s)) return 'lluvia';
  return POR_FAMILIA[icono ?? ''] ?? 'nuboso';
}

/* ------------------------------------------------------------------ */
/* Lo que se enseña según el día elegido                                */
/* ------------------------------------------------------------------ */

/** «ahora», «hoy» o la fecha de uno de los próximos días. */
export type Modo = 'ahora' | 'hoy' | string;

export interface Vista {
  /** La temperatura grande: la de ahora, o la máxima del día. */
  principal: number | null;
  /** La mínima del día; en «ahora», nada. */
  secundaria: number | null;
  glifo: Glifo;
  noche: boolean;
  cielo: string | null;
  vientoKmh: number | null;
  vientoGrados: number | null;
  lluviaMm: number | null;
}

/** Lo mínimo de la predicción de un municipio que hace falta aquí: así no se importa nada. */
interface DiaMinimo {
  fecha?: string;
  maxima: number | null;
  minima: number | null;
  cielo: string | null;
  icono: string;
  simbolo?: string | null;
  lluviaMm?: number | null;
  vientoKmh?: number | null;
  vientoGrados?: number | null;
}
interface TiempoMinimo extends DiaMinimo {
  ahora?: {
    temperatura: number | null;
    vientoKmh: number | null;
    vientoGrados: number | null;
    simbolo: string | null;
    noche: boolean;
    cielo: string | null;
    icono: string;
  } | null;
  horas?: Array<{ lluviaMm: number | null }>;
  proximos?: DiaMinimo[];
}

const delDia = (d: DiaMinimo): Vista => ({
  principal: d.maxima,
  secundaria: d.minima,
  glifo: glifoDe(d.simbolo, d.icono),
  noche: false,
  cielo: d.cielo,
  vientoKmh: d.vientoKmh ?? null,
  vientoGrados: d.vientoGrados ?? null,
  lluviaMm: d.lluviaMm ?? null,
});

/**
 * Lo que se pinta de un municipio para el día elegido. «Ahora» es la hora en
 * curso, y su lluvia la de esa hora; si la respuesta es de antes de que
 * existiera «ahora», se enseña el día, que es mejor que un hueco.
 */
export function vistaDe(t: TiempoMinimo | null | undefined, modo: Modo): Vista | null {
  if (!t) return null;
  if (modo === 'ahora' && t.ahora) {
    const a = t.ahora;
    return {
      principal: a.temperatura,
      secundaria: null,
      glifo: glifoDe(a.simbolo, a.icono),
      noche: a.noche,
      cielo: a.cielo,
      vientoKmh: a.vientoKmh,
      vientoGrados: a.vientoGrados,
      lluviaMm: t.horas?.[0]?.lluviaMm ?? t.lluviaMm ?? null,
    };
  }
  if (modo === 'ahora' || modo === 'hoy') return delDia(t);
  const dia = t.proximos?.find((d) => d.fecha === modo);
  return dia ? delDia(dia) : null;
}

/* ------------------------------------------------------------------ */
/* Dibujos                                                              */
/* ------------------------------------------------------------------ */

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Una curva suave que pasa por todos los puntos sin pasarse: interpolación
 * cúbica monótona (Fritsch-Carlson). Con la de Catmull-Rom, entre una hora a
 * 9° y otra a 9° la línea podía bajar a 8,6°, una mínima que no existe.
 */
export function curvaSuave(puntos: Array<[number, number]>): string {
  if (puntos.length === 0) return '';
  const [x0, y0] = puntos[0];
  if (puntos.length === 1) return `M${r2(x0)},${r2(y0)}`;
  const n = puntos.length;
  const dx = (i: number) => puntos[i + 1][0] - puntos[i][0];
  const pendiente = Array.from({ length: n - 1 }, (_, i) => (puntos[i + 1][1] - puntos[i][1]) / dx(i));
  const tangente: number[] = Array.from({ length: n }, () => 0);
  tangente[0] = pendiente[0];
  tangente[n - 1] = pendiente[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const a = pendiente[i - 1];
    const b = pendiente[i];
    tangente[i] = a * b <= 0 ? 0 : (3 * (dx(i - 1) + dx(i))) / ((2 * dx(i) + dx(i - 1)) / a + (dx(i) + 2 * dx(i - 1)) / b);
  }
  let d = `M${r2(x0)},${r2(y0)}`;
  for (let i = 0; i < n - 1; i++) {
    const [xa, ya] = puntos[i];
    const [xb, yb] = puntos[i + 1];
    const h = dx(i) / 3;
    // Los extremos de la serie llevan la pendiente del tramo; se recortan para no salirse.
    const limita = (y: number) => Math.min(Math.max(y, Math.min(ya, yb)), Math.max(ya, yb));
    d += ` C${r2(xa + h)},${r2(limita(ya + tangente[i] * h))} ${r2(xb - h)},${r2(limita(yb - tangente[i + 1] * h))} ${r2(xb)},${r2(yb)}`;
  }
  return d;
}

/**
 * La parte iluminada de la luna como trazado SVG centrado en el origen. Desde
 * aquí, al norte del ecuador, la luna crece por la derecha y mengua por la
 * izquierda. El terminador es media elipse de semieje |cos(2π·fase)|·r.
 * Luna nueva: nada que dibujar.
 */
export function rutaLuna(fraccion: number, r: number): string | null {
  // En los cuartos el coseno sale como 1e-16 en vez de 0: se redondea para que caigan siempre igual.
  const k = Math.abs(Math.cos(2 * Math.PI * fraccion)) < 1e-9 ? 0 : Math.cos(2 * Math.PI * fraccion);
  const iluminada = (1 - k) / 2;
  if (iluminada < 0.02) return null;
  if (iluminada > 0.98) return `M0,-${r} A${r},${r} 0 1 1 0,${r} A${r},${r} 0 1 1 0,-${r}Z`;
  const rx = r2(Math.abs(k) * r);
  const creciente = fraccion < 0.5;
  const borde = `M0,-${r} A${r},${r} 0 0 ${creciente ? 1 : 0} 0,${r}`;
  // De abajo arriba: por la derecha es barrido 0 y por la izquierda 1. La
  // creciente fina se curva hacia la derecha; la gibosa, hacia la izquierda.
  const porLaDerecha = creciente ? k >= 0 : k < 0;
  return `${borde} A${rx},${r} 0 0 ${porLaDerecha ? 0 : 1} 0,-${r}Z`;
}
